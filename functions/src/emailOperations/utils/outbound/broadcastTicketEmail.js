const { deliverIndividually } = require("./deliverIndividually.js")
const { updateEmailMessageDelivery } = require("../shared/updateEmailMessageDelivery.js")


/**
 * Broadcasts a ticket email individually to each recipient via Amazon SESv2
 * and persists delivery tracking on the message document when keys are provided.
 *
 * @param {Object} params
 * @param {string} [params.ticketKey] - Optional parent ticket document ID for delivery tracking.
 * @param {string} [params.messageKey] - Optional message document ID for delivery tracking.
 * @param {string[]} params.recipientEmails - Recipient email addresses to deliver to.
 * @param {string} params.fromAddress - Verified SES sender email address.
 * @param {function(string): (Buffer|Uint8Array|Promise<Buffer|Uint8Array>)} [params.buildRawEmail] - Optional per-recipient raw email builder.
 * @param {Buffer|Uint8Array} [params.rawEmailBuffer] - Shared raw email buffer when buildRawEmail is omitted.
 * @param {string} params.awsRegion - AWS region hosting the SES identity.
 * @param {Object|string} params.accessKeyId - Firebase secret or string containing AWS access key ID.
 * @param {Object|string} params.secretAccessKey - Firebase secret or string containing AWS secret access key.
 * @returns {Promise<{ status: "SUCCESS"|"ERROR", successfulRecipients: string[], failedRecipients: string[] }>} Delivery summary.
 * @throws {Error} If Firestore status persistence fails.
 */
async function broadcastTicketEmail({
    ticketKey,
    messageKey,
    recipientEmails,
    fromAddress,
    buildRawEmail,
    rawEmailBuffer,
    awsRegion,
    accessKeyId,
    secretAccessKey
}) {
    // 1. Deliver individually to each recipient so one failure never blocks others.
    const { successfulRecipients, failedRecipients } = await deliverIndividually({
        recipientEmails,
        fromAddress,
        buildRawEmail: typeof buildRawEmail === "function" ? buildRawEmail : () => rawEmailBuffer,
        awsRegion,
        accessKeyId,
        secretAccessKey,
        emptyWarning: `No valid recipient emails provided for broadcast${ticketKey ? ` (ticket "${ticketKey}")` : ""}.`,
        onFailure: (recipientEmail, reason) => {
            console.error(
                `Failed to deliver email to "${recipientEmail}"${ticketKey ? ` for ticket "${ticketKey}"` : ""}${messageKey ? ` message "${messageKey}"` : ""}:`,
                reason
            )
        }
    })

    // 2. Any delivery failure marks the overall message status as ERROR.
    const status = failedRecipients.length > 0 ? "ERROR" : "SUCCESS"

    // 3. Persist delivery tracking on the message document when keys are provided.
    if (ticketKey && messageKey) {
        await updateEmailMessageDelivery({
            ticketKey,
            messageKey,
            successfulRecipients,
            failedRecipients,
            status
        })
    }

    return {
        status,
        successfulRecipients,
        failedRecipients
    }
}

module.exports = {
    broadcastTicketEmail
}
