# `emailOperations` Guide

Welcome to Syllabye's email system! This module powers **syllabus reminder emails** and **ticketed email reply threads** (an *email reflector*) so professors and admins can communicate by replying right from their inbox.

---

## What This Module Does

There are three deployed Cloud Functions (exported from `index.js`):

1. **`sendSyllabusReminders`** (`onCall`, admin-only) — Sends syllabus reminder emails to a batch of professors from `"{adminName} via SyllaBye" <reminder@syllabye.org>` with `Reply-To: {ticketKey}@reply.syllabye.org`. **Every reminder creates its own standalone ticket** so reply threads stay self-contained. The admin and assigned developer respondents get **one** combined summary email from `no-reply@syllabye.org`.
2. **`previewSyllabusReminder`** (`onCall`, admin-only) — Returns the live rendered `syllabusReminder` HTML/text/subject for the frontend preview dialog.
3. **`receiveInboundEmail`** (`onRequest`, AWS SNS webhook, `1GiB` memory) — Receives replies sent to `{ticketKey}@reply.syllabye.org`. It validates the ticket and sender, archives the raw `.eml` file, records metadata in Firestore, broadcasts approved replies from `"{senderName} via SyllaBye" <reminder@syllabye.org>` to the other ticket participants, and sends system notices when a reply is rejected.

All shared AWS, domain, support, and app URL constants live in **`config.js`**.

---

## How AWS SES, S3, and SNS Fit Together

Firebase handles our database, file storage, and Cloud Functions, while **AWS** handles sending and receiving actual emails (in `us-east-2`):

- **AWS SES (Simple Email Service)** — Our mail server.
  - *Inbound:* Accepts incoming emails addressed to `*@reply.syllabye.org`.
  - *Outbound:* Sends our composed raw MIME emails (reminders, reflected replies, summary emails, and denial/error notices) using `@aws-sdk/client-sesv2`.
- **AWS S3 (Simple Storage Service)** — Temporary drop-off bucket (`syllabye-inbound-email`).
  - When an email arrives, SES writes the raw `.eml` file to S3 because SNS notifications are too small to hold full emails and attachments.
  - `receiveInboundEmail` downloads the raw email from S3, archives it permanently to **Firebase Storage**, and deletes the temporary S3 object once processing finishes.
- **AWS SNS (Simple Notification Service)** — The doorbell.
  - As soon as SES saves a new email to S3, SNS sends a signed HTTPS POST notification to `receiveInboundEmail` with the S3 object key and envelope recipients.
  - `verifySnsMessage.js` checks the cryptographic signature and topic ARN so only real notifications from our AWS topic are accepted.

```mermaid
flowchart LR
    PROF["Professor / Admin Inbox"]
    SES["AWS SES\n(mail in & out)"]
    S3["AWS S3\n(temp .eml bucket)"]
    SNS["AWS SNS\n(signed webhook)"]
    RCV["receiveInboundEmail\n(Cloud Function)"]
    SR["sendSyllabusReminders\n(Cloud Function)"]
    FS["Firestore\n(email-tickets & users)"]
    ST["Firebase Storage\n(archived .eml files)"]

    PROF -- "reply to {ticketKey}@reply.syllabye.org" --> SES
    SES -- "save raw .eml" --> S3
    SES -- "publish event" --> SNS
    SNS -- "HTTPS POST" --> RCV
    RCV -- "download & later delete" --> S3
    RCV -- "archive .eml" --> ST
    RCV -- "validate & record" --> FS
    RCV -- "broadcast / notices" --> SES

    SR -- "create tickets" --> FS
    SR -- "archive .eml" --> ST
    SR -- "send reminders & summary" --> SES
    SES -- "deliver email" --> PROF
```

---

## Data Model (Firestore & Storage)

### Firestore: `email-tickets/{ticketKey}`
| Field | Type | Notes |
| --- | --- | --- |
| `professorKey` | `string` | `users` document ID for the professor. |
| `assignedRespondentKeys` | `string[]` | `users` document IDs for developer respondents (`activeDeveloper: true`). |
| `collectionGroup` | `string` | Collection period group for the reminder (e.g. `"first-eight-and-sixteen"`). |
| `createdBy` | `string` | `users` document ID of the admin who sent the reminder (`loadTicketParticipants` auto-includes them). |
| `createdAt` | `Timestamp` | When the ticket/reminder was created. |
| `semesterKey` | `string` | Active `semesters` doc ID; ticket expires when `semesterKey !== currentSemesterKey` (Remote Config). |

> **Note:** `replyAddress` and `lastRemindedAt` are **not** stored—`replyAddress` is derived as `{ticketKey}@reply.syllabye.org`, and last-reminded dates are queried from the most recent `email-tickets` doc matching `(professorKey, semesterKey, collectionGroup)` ordered by `createdAt desc`.

### Firestore: `email-tickets/{ticketKey}/messages/{messageKey}`
| Field | Type | Notes |
| --- | --- | --- |
| `createdAt` | `Timestamp` | When Syllabye recorded the message. |
| `messageId` | `string \| null` | Raw RFC `Message-ID` header (used for threading). |
| `senderEmail` | `string` | Normalized lowercase sender email address. |
| `senderKey` | `string \| null` | Matching `users` document ID, or `null` if unrecognized. |
| `status` | `string` | `"PENDING"`, `"SUCCESS"`, `"DENIED"`, or `"ERROR"`. |
| `successfulRecipients` | `string[]` | Addresses SES accepted. |
| `failedRecipients` | `string[]` | Addresses that failed to send. |

### Firebase Storage
- Path: `email-tickets/{ticketKey}/{messageKey}.eml`
- `messageKey` is the **SHA-256 hex digest** of the raw `.eml` bytes.

---

## Directory Map & Suggested Reading Order

If you're new to this module, read the files in this order:

1. **`config.js` & `index.js`** — All constants and the three exported Cloud Functions.
2. **`receiveInboundEmail.js`** — Step-by-step inbound webhook (SNS → S3 → parse → validate → archive → record → broadcast or notice → delete S3).
3. **`sendSyllabusReminders.js` & `previewSyllabusReminder.js`** — Admin-only batch reminder sender (validate payload & professors → read `currentSemesterKey` → load pending offerings & developer respondents → create tickets → send professor reminders → send one summary email) and live preview callable.
4. **`templates/`** — Pure functions returning `{ subject, text, html }`:
   - `layout.js` & `escapeHtml.js` — Shared HTML email card (for notices/summaries), URL/line sanitization, and XSS escaping.
   - `syllabusReminder.js` — Single unified reminder template (minimal HTML + plain-text fallback).
   - `reminderBatchSummary.js` — Admin/respondent batch summary.
   - `unauthorizedSender.js`, `ticketExpired.js`, `ticketNotFound.js` — System notice templates.
5. **`utils/`** — Focused helpers grouped by role:
   - **`inbound/`** — `verifySnsMessage`, `downloadRawEmailFromS3`, `deleteInboundEmailFromS3`, `parseInboundEmail`, `findTicketByReplyAddress` (exports `TicketNotFoundError`), `validateTicketEmailSender` (pure in-memory check), `isAutomatedEmail`.
   - **`shared/`** — `hashEmailBuffer`, `loadTicketParticipants`, `reminderHelpers` (`formatDisplayName`, `getCurrentSemesterKey`, `getTicketExpirationStatus`), `uploadRawEmailToStorage`, `createEmailMessageRecord`, `updateEmailMessageDelivery`.
   - **`outbound/`** — `composeRawEmail` (uses `mail-mime-builder`), `sendRawEmailViaSes`, `deliverIndividually`, `broadcastTicketEmail`, `sendNoticeEmail`.

---

## Key Design Decisions ("Why It's Built This Way")

- **One standalone ticket per reminder:** Avoids complex open-ticket lookups and respondent merging; each reminder keeps its own clean reply thread.
- **SHA-256 of raw `.eml` as `messageKey`:** Protects against invalid characters (like `/`) in RFC `Message-ID` headers, acts as an integrity hash, and makes SNS retries idempotent so messages are never double-broadcast.
- **DMARC-safe `From` rewriting:** Reflected replies and reminders cannot spoof a sender's `@lewisu.edu` address through SES without failing spam checks. Both are sent as `"Sender Name via SyllaBye" <reminder@syllabye.org>` with `Reply-To: {ticketKey}@reply.syllabye.org`.
- **One SES call per recipient (`deliverIndividually`):** If one recipient's email is invalid or deleted, everyone else still receives the email—and we accurately record `successfulRecipients` vs. `failedRecipients`. Any failure sets the message's `status` to `"ERROR"`.
- **Loop prevention:** System notices always send from `no-reply@syllabye.org` (never a ticket reply address) and are skipped for automated senders/headers (bounces, out-of-office, `Auto-Submitted`, `Precedence: bulk`) via `isAutomatedEmail`.
- **HTTP `200` vs `500` on SNS:** Permanent outcomes (missing ticket, expired ticket, unauthorized sender, duplicate SNS retry) return `200 OK` after handling so SNS stops retrying them. Only unexpected transient infrastructure errors return `500`.
- **Pure `validateTicketEmailSender`:** Takes pre-loaded participants so `receiveInboundEmail` only queries `users` from Firestore once per email.
- **`mail-mime-builder` for MIME composing:** Zero transitive dependencies and clean CommonJS/ESM support on Node 24, avoiding hand-rolled MIME boundaries and `nodemailer`'s heavier parser attack surface.

---

## Running Tests & Pre-Deploy Checklist

### Run Unit Tests
From the repo root:
```powershell
node --test functions/test/emailOperations.test.js functions/test/importLogic.test.js
```

### Before Deploying
1. **Firebase secrets:** Confirm `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are configured in Firebase Secrets (`functions/src/config/secrets.js`).
2. **AWS IAM permissions (`us-east-2`):** Credentials need S3 read/delete access on `syllabye-inbound-email` and SES send permissions (`ses:SendEmail` / `ses:SendRawEmail`).
3. **AWS SES verification:** Confirm `syllabye.org` and `reply.syllabye.org` are verified identities in SES (`us-east-2`), and check whether the account is still in **sandbox mode** (sandbox mode blocks sending to unverified recipient addresses).
4. **End-to-end check:** Send a reminder via `sendSyllabusReminders` → verify ticket doc (`collectionGroup`, `semesterKey`) and `.eml` in Storage → reply as the professor (verify broadcast + sender exclusion + attachments) → reply from an unauthorized address (`DENIED` + notice) → reply to an expired ticket (notice + `200 OK`).
