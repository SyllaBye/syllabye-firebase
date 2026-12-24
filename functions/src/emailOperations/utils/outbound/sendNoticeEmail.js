const { isAutomatedEmail } = require("../inbound/isAutomatedEmail.js")
const { renderTemplate } = require("../../templates/index.js")
const { composeRawEmail } = require("./composeRawEmail.js")
const { deliverIndividually } = require("./deliverIndividually.js")


/**
 * Renders and sends a non-ticket notice email individually to each recipient.
 *
 * Skips sending when inboundEmail is provided and identified as automated to
 * prevent bounce/auto-reply loops. Always sends from the caller-provided
 * system address (never a ticket reply address) and catches per-recipient
 * send failures without throwing.
 *
 * @param {Object} params
 * @param {string} params.templateName - Template key recognized by renderTemplate.
 * @param {Object} [params.templateData] - Dynamic data object passed to the template.
 * @param {string[]} params.recipientEmails - Recipient email addresses.
 * @param {string} params.fromAddress - System From address (e.g., no-reply@syllabye.org).
 * @param {string} params.awsRegion - AWS region hosting the SES identity.
 * @param {Object|string} params.accessKeyId - Firebase secret or string containing AWS access key ID.
 * @param {Object|string} params.secretAccessKey - Firebase secret or string containing AWS secret access key.
 * @param {Object} [params.inboundEmail] - Optional inbound email metadata ({ sender, headers }) for loop suppression.
 * @returns {Promise<{ skipped: boolean, successfulRecipients: string[], failedRecipients: string[] }>} Send summary.
 * @throws {Error} If template rendering fails.
 */
async function sendNoticeEmail({
    templateName,
    templateData = {},
    recipientEmails,
    fromAddress,
    awsRegion,
    accessKeyId,
    secretAccessKey,
    inboundEmail
}) {
    // 1. Suppress automated notice replies to prevent bounce and auto-responder loops.
    if (
        inboundEmail &&
        isAutomatedEmail({ sender: inboundEmail.sender, headers: inboundEmail.headers })
    ) {
        console.log(
            `Skipping notice email "${templateName}" for automated inbound sender "${inboundEmail.sender || ""}".`
        )
        return {
            skipped: true,
            successfulRecipients: [],
            failedRecipients: []
        }
    }

    // 2. Render the template once (renderTemplate validates templateName).
    const { subject, text, html } = renderTemplate(templateName, templateData)

    // 3. Compose and send individually to each recipient, logging failures without throwing.
    const { successfulRecipients, failedRecipients } = await deliverIndividually({
        recipientEmails,
        fromAddress,
        buildRawEmail: recipientEmail => composeRawEmail({
            from: fromAddress,
            to: recipientEmail,
            subject,
            text,
            html
        }),
        awsRegion,
        accessKeyId,
        secretAccessKey,
        emptyWarning: `No valid recipient emails provided for notice template "${templateName}".`,
        onFailure: (recipientEmail, reason) => {
            console.error(
                `Failed to send notice email "${templateName}" to "${recipientEmail}":`,
                reason
            )
        }
    })

    return {
        skipped: false,
        successfulRecipients,
        failedRecipients
    }
}

module.exports = {
    sendNoticeEmail
}
