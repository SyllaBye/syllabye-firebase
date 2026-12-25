const { onRequest } = require("firebase-functions/v2/https")
const {
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY
} = require("#config/secrets.js")

const {
    INBOUND_EMAIL_BUCKET,
    AWS_REGION,
    EXPECTED_TOPIC_ARN,
    REPLY_DOMAIN,
    SYSTEM_FROM_ADDRESS,
    REMINDER_FROM_ADDRESS,
    SUPPORT_EMAIL
} = require("./config.js")
const { verifySnsMessage } = require("./utils/inbound/verifySnsMessage.js")
const { downloadRawEmailFromS3 } = require("./utils/inbound/downloadRawEmailFromS3.js")
const { deleteInboundEmailFromS3 } = require("./utils/inbound/deleteInboundEmailFromS3.js")
const { parseInboundEmail } = require("./utils/inbound/parseInboundEmail.js")
const {
    TicketNotFoundError,
    findTicketByReplyAddress
} = require("./utils/inbound/findTicketByReplyAddress.js")
const { validateTicketEmailSender } = require("./utils/inbound/validateTicketEmailSender.js")
const { hashEmailBuffer } = require("./utils/shared/hashEmailBuffer.js")
const { loadTicketParticipants } = require("./utils/shared/loadTicketParticipants.js")
const { getCurrentSemesterKey, getTicketExpirationStatus } = require("./utils/shared/reminderHelpers.js")
const { uploadRawEmailToStorage } = require("./utils/shared/uploadRawEmailToStorage.js")
const { createEmailMessageRecord } = require("./utils/shared/createEmailMessageRecord.js")
const { updateEmailMessageDelivery } = require("./utils/shared/updateEmailMessageDelivery.js")
const { composeRawEmail } = require("./utils/outbound/composeRawEmail.js")
const { broadcastTicketEmail } = require("./utils/outbound/broadcastTicketEmail.js")
const { sendNoticeEmail } = require("./utils/outbound/sendNoticeEmail.js")

const awsConfig = {
    awsRegion: AWS_REGION,
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY
}


/**
 * Receives and processes inbound email notifications from Amazon SNS.
 *
 * Verifies SNS notifications, retrieves and parses the original email,
 * identifies the associated ticket, enforces expiration and sender
 * authorization, archives the original email in Firebase Storage, records
 * message metadata in Firestore idempotently, sends system notices or
 * broadcasts approved replies to other ticket participants via SESv2, and
 * removes the temporary S3 object once processing completes.
 *
 * @param {Object} request - The incoming HTTPS request from Amazon SNS.
 * @param {Object} response - The HTTPS response used to acknowledge the notification.
 * @returns {Promise<void>}
 */
exports.receiveInboundEmail = onRequest({
    memory: "1GiB",
    secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY]
}, async (request, response) => {
    try {
        // 1. Verify SNS notification authenticity, expected topic, and message type.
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

        // 3. Extract the S3 object key, envelope recipients, and single reply address.
        const sesNotification = JSON.parse(message.Message)
        const s3Key = sesNotification.receipt.action.objectKey
        const recipients = sesNotification.receipt.recipients

        if (!Array.isArray(recipients)) {
            throw new Error("Invalid SES envelope recipients.")
        }

        const normalizedReplyDomain = REPLY_DOMAIN.toLowerCase()
        const replyRecipients = recipients.filter(recipient =>
            typeof recipient === "string" &&
            recipient.trim().toLowerCase().endsWith(normalizedReplyDomain)
        )

        if (replyRecipients.length !== 1) {
            throw new Error("Expected exactly one Syllabye reply address.")
        }

        // Preserve local-part casing so case-sensitive ticketKeys still match.
        const recipient = replyRecipients[0].trim()

        // 4. Download the raw email from S3 and parse headers, body, and attachments.
        const emailBuffer = await downloadRawEmailFromS3(
            s3Key,
            INBOUND_EMAIL_BUCKET,
            AWS_REGION,
            AWS_ACCESS_KEY_ID,
            AWS_SECRET_ACCESS_KEY
        )

        const email = await parseInboundEmail(emailBuffer)

        // Shared exit helper: optionally sends a system notice, deletes S3, returns 200 OK.
        const finish = async (templateName) => {
            if (templateName) {
                await sendNoticeEmail({
                    templateName,
                    templateData: {
                        supportEmail: SUPPORT_EMAIL,
                        replyAddress: recipient
                    },
                    recipientEmails: [email.sender],
                    fromAddress: SYSTEM_FROM_ADDRESS,
                    inboundEmail: email,
                    ...awsConfig
                })
            }

            await deleteInboundEmailFromS3(
                s3Key,
                INBOUND_EMAIL_BUCKET,
                AWS_REGION,
                AWS_ACCESS_KEY_ID,
                AWS_SECRET_ACCESS_KEY
            )
            response.status(200).send("OK")
        }

        // 5. Find the ticket associated with the envelope recipient address.
        let ticket
        try {
            ticket = await findTicketByReplyAddress(recipient, REPLY_DOMAIN)
        } catch (error) {
            if (error instanceof TicketNotFoundError) {
                console.warn(`Inbound email received for missing ticket "${error.ticketKey}".`)
                await finish("ticketNotFound")
                return
            }

            throw error
        }

        // 6. Validate that the ticket belongs to the current active semester.
        const currentSemesterKey = await getCurrentSemesterKey()
        const expirationStatus = getTicketExpirationStatus(ticket, currentSemesterKey)
        if (expirationStatus === "INVALID") {
            throw new Error(`Ticket "${ticket.id}" or Remote Config is missing a valid semesterKey.`)
        }

        if (expirationStatus === "EXPIRED") {
            console.warn(`Inbound email rejected for expired ticket "${ticket.id}".`)
            await finish("ticketExpired")
            return
        }

        // 7. Derive a deterministic messageKey and load ticket participants once.
        const messageKey = hashEmailBuffer(emailBuffer)
        const participants = await loadTicketParticipants(ticket)

        // 8. Validate that the sender matches professorKey, createdBy, or assignedRespondentKeys.
        const { allowed, senderKey, senderName } = validateTicketEmailSender(email.sender, participants)
        const status = allowed ? "PENDING" : "DENIED"

        // 9. Archive the raw email and atomically record message metadata in Firestore.
        await uploadRawEmailToStorage(emailBuffer, ticket.id, messageKey)
        const { created } = await createEmailMessageRecord({
            ticketKey: ticket.id,
            messageKey,
            messageId: email.messageId,
            senderEmail: email.sender,
            senderKey,
            status
        })

        // 10. Short-circuit SNS retries so broadcasts and denial notices are never duplicated.
        if (!created) {
            await finish()
            return
        }

        // 11. Notify unauthorized senders from the system address and stop processing.
        if (status === "DENIED") {
            await finish("unauthorizedSender")
            return
        }

        // 12. Broadcast approved replies to all other ticket participants (excluding sender).
        const normalizedSender = email.sender.trim().toLowerCase()
        const recipientEmails = participants.allParticipants
            .map(participant =>
                typeof participant?.email === "string"
                    ? participant.email.trim().toLowerCase()
                    : ""
            )
            .filter(address => address && address !== normalizedSender)

        if (recipientEmails.length === 0) {
            await updateEmailMessageDelivery({
                ticketKey: ticket.id,
                messageKey,
                successfulRecipients: [],
                failedRecipients: [],
                status: "SUCCESS"
            })
        } else {
            const rawSenderName = senderName || email.senderName || email.sender
            const safeSenderName = rawSenderName.replace(/[\x00-\x1F\x7F<>"]/g, " ").replace(/\s+/g, " ").trim()
            const displayName = safeSenderName ? `${safeSenderName} via SyllaBye` : "SyllaBye"
            const references = [
                ...new Set([
                    ...(email.references || []),
                    ...(email.messageId ? [email.messageId] : [])
                ])
            ]
            const hasText = Boolean(email.text)
            const hasHtml = Boolean(email.html)
            const hasAttachments = Array.isArray(email.attachments) && email.attachments.length > 0

            await broadcastTicketEmail({
                ticketKey: ticket.id,
                messageKey,
                recipientEmails,
                fromAddress: REMINDER_FROM_ADDRESS,
                buildRawEmail: recipientEmail => composeRawEmail({
                    from: REMINDER_FROM_ADDRESS,
                    fromName: displayName,
                    to: recipientEmail,
                    replyTo: recipient,
                    subject: email.subject,
                    inReplyTo: email.messageId || email.inReplyTo,
                    references,
                    text: hasText ? email.text : (!hasHtml && !hasAttachments ? "" : undefined),
                    html: hasHtml ? email.html : undefined,
                    attachments: email.attachments
                }),
                ...awsConfig
            })
        }

        // 13. Remove the temporary S3 object and acknowledge successful processing.
        await finish()
    } catch (error) {
        console.error("Inbound email processing failed:", error)

        // Intentionally do not send processingError on transient 500 responses so
        // users are not spammed across automatic Amazon SNS retry attempts.
        response.status(500).send("Email processing failed.")
    }
})
