# Syllabye

**University Syllabus Management & AI-Assisted Verification Portal**

Syllabye is a full-stack serverless web application built for **Lewis University** to streamline how faculty submit course syllabi and how administrators track compliance across semesters.

| Environment | URL | Branch |
| --- | --- | --- |
| **Production** | [syllabye.org](https://syllabye.org) | `main` |
| **Development** | [syllabye-4a90d--development-03w31oo7.web.app](https://syllabye-4a90d--development-03w31oo7.web.app) | `development` |

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Screenshots](#screenshots)
- [System Architecture](#system-architecture)
- [AI-Assisted Syllabus Verification](#ai-assisted-syllabus-verification)
- [Security & Data Architecture](#security--data-architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [CI/CD Pipeline](#cicd-pipeline)
- [Project History & Teams](#project-history--teams)
- [Additional Documentation](#additional-documentation)

---

## Overview

Tracking hundreds of course syllabi across departments each term typically relies on scattered emails and manual checking. Syllabye centralizes this workflow into a single role-based portal where:

- **Professors** view their assigned course offerings, upload PDF or DOCX syllabi with drag-and-drop ease, receive immediate AI verification feedback, and preview submitted documents directly in the browser.
- **Administrators** filter offerings in real time by semester, subject, professor, and upload status, monitor compliance at a glance, manage offering details, and send upload reminders.

---

## Key Features

<!-- Modular feature list: add new feature subsections here as they are implemented. -->

### Role-Based Course & Syllabus Portal
- Authenticated workspace backed by Firebase Auth with email-verified account linking (`resolveCurrentUser`).
- Real-time Firestore listeners keep offering tables, filters, and statuses synchronized across sessions without manual refreshes.
- Multi-dimensional filtering by **semester**, **subject**, **professor**, and **offering status**, backed by generated Firestore composite indexes.

### Drag-and-Drop Uploads & In-Browser Previews
- Supports **PDF** and **DOCX** uploads via `react-dropzone` with client-side type and size validation.
- Built-in document viewer renders both **PDF** (`react-pdf`) and **DOCX** (`docx-preview`) files directly inside a modal dialog.

### AI-Assisted Syllabus Verification
- Automatically analyzes uploaded syllabi against expected course offering metadata before final submission.
- Returns confidence scores across six structured checks (document validity, subject code, course code, section code, academic term, and professor) so users can catch wrong-file or wrong-section uploads immediately.

### Registrar CSV Semester Import Pipeline
- Private, IAM-protected Cloud Function (`importSemester`) parses registrar CSV exports to populate semesters, subjects, courses, users, and offerings.
- Supports **dry-run planning**, row-level validation, and **idempotent upserts** so reruns never create duplicate records or overwrite existing upload statuses.

---

## Screenshots

> *Screenshots will be added as the UI reaches completion.*

- **Login & Account Onboarding** — *Placeholder: screenshot showing the Lewis University-themed login screen, email verification flow, and password reset interface.*
- **Syllabus Storage Dashboard** — *Placeholder: screenshot showing the main offerings table with real-time filters (semester, subject, professor, status) and status badges.*
- **Upload & AI Match Review Dialog** — *Placeholder: screenshot showing the drag-and-drop uploader and the structured AI verification confidence review step.*
- **In-Browser Document Viewer** — *Placeholder: screenshot showing a rendered PDF or DOCX syllabus inside the preview modal.*

---

## System Architecture

Syllabye uses a serverless architecture on Google Cloud and Firebase, keeping document conversion, AI inference, and all database mutations isolated behind authenticated backend services.

```mermaid
flowchart LR
    Client["React + Vite SPA<br/>(Firebase Hosting)"]
    Auth["Firebase Auth"]
    FS["Cloud Firestore<br/>(Read-Only Client Rules)"]
    Storage["Firebase Storage<br/>(User-Scoped Uploads)"]
    CF["Cloud Functions v2<br/>(Node.js 24)"]
    RC["Firebase Remote Config<br/>(Model Selection & Cache)"]
    Run["Private Cloud Run<br/>Gotenberg / LibreOffice"]
    PDF["pdf-lib<br/>(First-Page Extraction)"]
    Gemini["Google Gemini<br/>Decisions API"]

    Client -->|Sign in| Auth
    Client -->|Real-time reads| FS
    Client -->|Upload PDF / DOCX| Storage
    Client -->|Mutations & AI checks| CF
    CF -->|Read / Write| FS
    CF -->|Fetch upload| Storage
    CF -->|Load model config| RC
    CF -->|DOCX -> PDF via OIDC| Run
    Run --> PDF
    CF -->|PDF| PDF
    PDF -->|First page + rules| Gemini
    Gemini -->|Structured confidence scores| CF
```

---

## AI-Assisted Syllabus Verification

When a professor uploads a syllabus, the `scoreSyllabusOfferingMatch` Cloud Function runs a multi-step verification pipeline:

1. **Format Normalization:** PDF files proceed directly; DOCX files are sent to a **private Google Cloud Run Gotenberg (LibreOffice)** service authenticated with Google Cloud Application Default Credentials (OIDC ID tokens) to convert to PDF.
2. **First-Page Extraction:** Using `pdf-lib`, only the first page is extracted to minimize token usage, cost, and latency while capturing course header details.
3. **Structured Evaluation:** The extracted page is evaluated via **Google Gemini's Decisions API** (`@google/genai`) against the target offering's metadata. The active model is controlled dynamically through **Firebase Remote Config** with in-memory caching and timeout fallbacks.
4. **Six Verification Criteria:**
   - `isSyllabus` — Confirms the document is a university course syllabus rather than an unrelated file (e.g., homework or a resume).
   - `subjectCodeMatches` — Matches the expected department/subject code.
   - `courseCodeMatches` — Matches the expected course number.
   - `sectionCodeMatches` — Matches the expected section code.
   - `academicTermMatches` — Matches both the semester and year.
   - `professorMatches` — Matches the expected instructor (handling titles, initials, and common nicknames).
5. **Prompt-Injection Guardrails:** System instructions explicitly instruct the model to treat uploaded document content strictly as passive source material and ignore any embedded instructions.

An automated evaluation script (`scripts/testSyllabusMatching.js`) tests the pipeline against both valid PDF/DOCX syllabi and negative test cases (mismatched fields and non-syllabus documents). It has demonstrated very high accuracy across all six matching criteria during internal testing.

---

## Security & Data Architecture

- **Read-Only Client Database Rules:** Firestore security rules (`firestore.rules`) deny all direct client writes. Only authenticated, authorized users (`activeAdmin` or `activeProfessor`) can read allowed collections; every mutation routes through validated Cloud Functions.
- **Scoped Cloud Storage Access:** Storage rules (`storage.rules`) restrict uploads to `/uploads/{userId}/**` so users can only read and write within their own directory.
- **Private Administrative Endpoints:** The `importSemester` Cloud Function is protected behind IAM authentication so only authorized Google Cloud project members can invoke semester imports.
- **Secret Management:** API credentials such as `GEMINI_API_KEY` are stored and injected via Firebase Secrets rather than committed to source control.
- **Automated Composite Indexes:** `scripts/generateFirestoreIndexes.js` programmatically generates `firestore.indexes.json` for every filter combination used by the offerings query.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router 7, Tailwind CSS 4, Base UI, shadcn/ui, Lucide Icons, Sonner |
| **Document Handling** | `react-dropzone`, `react-pdf`, `docx-preview`, JSZip, `file-saver`, `pdf-lib` |
| **Backend & Cloud** | Firebase Cloud Functions v2 (Node.js 24), Cloud Firestore, Firebase Storage, Firebase Auth, Firebase Hosting, Firebase Remote Config |
| **AI & Conversion** | Google Gemini Decisions API (`@google/genai`), Private Gotenberg (LibreOffice) on Google Cloud Run |
| **CI/CD & Testing** | GitHub Actions, Firebase Hosting Preview Channels, Node.js Test Runner (`node --test`) |

---

## Project Structure

```text
syllabye-firebase/
├── .github/workflows/       # PR validation, development, and production deploy workflows
├── functions/
│   ├── src/
│   │   ├── config/          # Firebase Secrets and Remote Config loader with caching
│   │   ├── firestoreOperations/  # CRUD, auth linking, and semester CSV import Cloud Functions
│   │   ├── syllabus/        # AI verification Cloud Functions and Gemini prompt logic
│   │   └── utils/           # Role guards, Gotenberg DOCX->PDF client, PDF page extractor
│   └── test/                # Unit tests for semester import logic
├── scripts/                 # CLI utilities for CSV imports, index generation, and AI testing
├── src/
│   ├── components/          # Layout, auth forms, filters, offering table, upload/viewer dialogs
│   ├── context/             # Auth context provider
│   ├── firebase/            # Client SDK setup, callable wrappers, hooks, and listeners
│   ├── pages/               # Route-level pages (Login, Syllabus Storage, Developer Info, etc.)
│   ├── shadcn/ui/           # Reusable UI primitives
│   └── utils/               # Shared formatting and offering helpers
├── firestore.rules          # Read-only authorized Firestore security rules
├── firestore.indexes.json   # Generated composite query indexes
└── storage.rules            # User-scoped Firebase Storage security rules
```

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (Node.js 24 for Cloud Functions deployment)
- **Firebase CLI** (for local emulators and deployments)
- **Java** (required by the Firestore emulator)

### 1. Install Dependencies

```bash
npm ci
cd functions && npm ci && cd ..
```

### 2. Run the Frontend Locally

```bash
npm run dev
```

To create a production build and preview it locally:

```bash
npm run build
npm run preview
```

### 3. Run Unit Tests & Emulators

```bash
cd functions
node --test
```

For local backend testing with Firebase Emulators (Firestore & Cloud Functions), semester CSV imports, and index generation, see [scripts/README.md](./scripts/README.md).

---

## CI/CD Pipeline

All deployments are automated through GitHub Actions:

| Trigger | Workflow | Result |
| --- | --- | --- |
| Pull request to `main` or `development` | `validate-pull-request.yml` | Builds the app and deploys an isolated Firebase Hosting preview URL |
| Push to `development` | `deploy-development.yml` | Builds and deploys to the `development` preview channel (30-day TTL) |
| Push to `main` | `deploy-production.yml` | Builds and deploys live to [syllabye.org](https://syllabye.org) |

---

## Project History & Teams

Syllabye is a multi-semester student software engineering project at **Lewis University**:

1. **Origin — Cookie Monsters (CPSC-49200 Software Systems Capstone)**
   Started Syllabye as their senior capstone project, establishing the initial application and Scrum process.
   - Molly P.
   - Luis P.
   - Bobby D.

2. **Maintenance & Continued Development — The Ultimate Null Pointers**
   Joined concurrently with Cookie Monsters during **CPSC-44000 Software Engineering** to maintain and improve the platform, and then took over continued development for their own **Software Systems Capstone** course the semester after Cookie Monsters graduated.
   - Michael M.
   - Beth F.
   - Troy N.
   - Jacob P.

---

## Additional Documentation

- [TEAM.md](./TEAM.md) — Team roles and collaboration practices
- [PROCESS.md](./PROCESS.md) — Scrum schedule, stand-ups, and backlog definitions
- [scripts/README.md](./scripts/README.md) — Operational guide for semester CSV imports, Firestore index generation, and local emulators
