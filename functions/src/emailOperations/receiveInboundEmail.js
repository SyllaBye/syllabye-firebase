const { createHash } = require("crypto")
const { onRequest } = require("firebase-functions/v2/https")
const {
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY
} = require("#config/secrets.js")

const { verifySnsMessage } = require("./utils/verifySnsMessage.js")
const { downloadRawEmailFromS3 } = require("./utils/downloadRawEmailFromS3.js")
const { parseEmailMetadata } = require("./utils/parseEmailMetadata.js")
const { findTicketByReplyAddress } = require("./utils/findTicketByReplyAddress.js")
const { validateTicketEmailSender } = require("./utils/validateTicketEmailSender.js")
const { uploadRawEmailToStorage } = require("./utils/uploadRawEmailToStorage.js")
const { createEmailMessageRecord } = require("./utils/createEmailMessageRecord.js")
const { deleteInboundEmailFromS3 } = require("./utils/deleteInboundEmailFromS3.js")

const INBOUND_EMAIL_BUCKET = "syllabye-inbound-email" // S3 bucket where SES stores inbound emails.
const AWS_REGION = "us-east-2"                         // AWS region containing the S3 bucket.
const EXPECTED_TOPIC_ARN = "arn:aws:sns:us-east-2:610641316716:syllabye-inbound-email"
const REPLY_DOMAIN = "@reply.syllabye.org"

/**
 * Receives and processes inbound email notifications from Amazon SNS.
 *
 * Verifies SNS notifications, retrieves and parses the original email,
 * identifies the associated ticket, validates the sender, archives the
 * original email in Firebase Storage, records message metadata in Firestore,
 * and removes the temporary S3 object after successful archival.
 *
 * @param {Object} request - The incoming HTTPS request from Amazon SNS.
 * @param {Object} response - The HTTPS response used to acknowledge the notification.
 * @returns {Promise<void>}
 */
exports.receiveInboundEmail = onRequest({
    secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY]
}, async (request, response) => {
    try {
        // 1. Verify SNS notification authenticity and expected topic.
        const message = await verifySnsMessage(request.body, EXPECTED_TOPIC_ARN)
        const messageType = request.get("x-amz-sns-message-type")

        if (message.Type !== messageType) {
            throw new Error("SNS message type mismatch.")
        }

        // 2. Handle non-notification SNS message types.
        if (message.Type !== "Notification") {
            if (message.Type === "SubscriptionConfirmation") {
                console.log("SNS confirmation URL:", message.SubscribeURL)
            } else {
                console.log("Ignoring SNS message type:", message.Type)
            }

            response.status(200).send("OK")
            return
        }

        // 3. Extract the S3 object key and envelope recipients.
        const sesNotification = JSON.parse(message.Message)
        const s3Key = sesNotification.receipt.action.objectKey
        const recipients = sesNotification.receipt.recipients

        // 4. Find the Syllabye ticket reply address among the envelope recipients.
        if (!Array.isArray(recipients)) {
            throw new Error("Invalid SES envelope recipients.")
        }

        const replyRecipients = recipients.filter(recipient =>
            typeof recipient === "string" &&
            recipient.trim().toLowerCase().endsWith(REPLY_DOMAIN)
        )

        if (replyRecipients.length !== 1) {
            throw new Error("Expected exactly one Syllabye reply address.")
        }

        // Preserve local-part casing so case-sensitive ticketKeys still match.
        const recipient = replyRecipients[0].trim()

        // 5. Download the original email from S3.
        const emailBuffer = await downloadRawEmailFromS3(
            s3Key,
            INBOUND_EMAIL_BUCKET,
            AWS_REGION,
            AWS_ACCESS_KEY_ID,
            AWS_SECRET_ACCESS_KEY
        )

        // 6. Parse the email headers and metadata using PostalMime.
        const email = await parseEmailMetadata(emailBuffer)

        // 7. Find the ticket associated with the envelope recipient address.
        const ticket = await findTicketByReplyAddress(recipient, REPLY_DOMAIN)

        // 8. Reject replies for expired tickets.
        const expiresAt = ticket.data()?.expiresAt
        if (!expiresAt || typeof expiresAt.toMillis !== "function") {
            throw new Error(`Ticket "${ticket.id}" is missing a valid expiresAt timestamp.`)
        }

        if (Date.now() > expiresAt.toMillis()) {
            throw new Error(`Ticket "${ticket.id}" has expired and is no longer accepting replies.`)
        }

        // 9. Derive a deterministic, Firestore-safe messageKey from the raw
        //    email bytes for idempotency and data integrity.
        const messageKey = createHash("sha256").update(emailBuffer).digest("hex")

        // 10. Validate that the sender matches professorKey or assignedRespondentKeys.
        //     Expected return shape: { allowed: boolean, senderKey: string | null }
        const { allowed, senderKey } = await validateTicketEmailSender(email.sender, ticket)
        const status = allowed ? "PENDING" : "DENIED"

        // 11. Upload the original email to Firebase Storage at:
        //     email-tickets/{ticketKey}/{messageKey}.eml
        await uploadRawEmailToStorage(
            emailBuffer,
            ticket.id,
            messageKey
        )

        // 12. Create the email message metadata record in Firestore.
        await createEmailMessageRecord({
            ticketKey: ticket.id,
            messageKey,
            messageId: email.messageId,
            senderEmail: email.sender,
            senderKey,
            status
        })

        // 13. Delete the temporary S3 object after successful archival.
        await deleteInboundEmailFromS3(
            s3Key,
            INBOUND_EMAIL_BUCKET,
            AWS_REGION,
            AWS_ACCESS_KEY_ID,
            AWS_SECRET_ACCESS_KEY
        )

        // 14. Acknowledge successful processing.
        response.status(200).send("OK")
    } catch (error) {
        console.error("Inbound email processing failed:", error)

        // TODO: Eventually include the ability to send an email response to
        //       the user whose email was denied due to an error. It should
        //       direct them to a general support email for further assistance

        response.status(500).send("Email processing failed.")
    }
})