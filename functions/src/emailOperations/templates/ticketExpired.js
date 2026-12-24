const { escapeHtml } = require("./escapeHtml.js")
const { cleanLine, mailtoLink, wrapEmailLayout } = require("./layout.js")

/**
 * Renders the notice sent when someone replies to an expired syllabus ticket.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.supportEmail] - Support email address for assistance.
 * @param {string} [data.replyAddress] - Expired ticket reply address.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function ticketExpired({ supportEmail, replyAddress } = {}) {
    // 1. Normalize dynamic fields.
    const cleanSupport = cleanLine(supportEmail) || "support@syllabye.org"
    const cleanReply = cleanLine(replyAddress)
    const subject = "Syllabus Ticket Expired: Your Email Could Not Be Delivered"

    // 2. Build plain-text body.
    const targetPhrase = cleanReply
        ? `your email to ${cleanReply}`
        : "your email"
    const text = [
        "Hello,",
        "",
        `We could not deliver ${targetPhrase} because this syllabus ticket has expired and is no longer accepting email replies.`,
        "",
        `If you still need to submit a syllabus or have questions, please contact us at ${cleanSupport}.`,
        "",
        "Thank you,",
        "Syllabye"
    ].join("\n")

    // 3. Build escaped HTML fragments and full HTML body.
    const targetPhraseHtml = cleanReply
        ? `your email to <strong>${escapeHtml(cleanReply)}</strong>`
        : "your email"
    const bodyHtml = `<p style="margin:0 0 12px 0;">Hello,</p>
                            <p style="margin:0 0 12px 0;">We could not deliver ${targetPhraseHtml} because this syllabus ticket has expired and is no longer accepting email replies.</p>
                            <p style="margin:0 0 12px 0;">If you still need to submit a syllabus or have questions, please contact us at ${mailtoLink(cleanSupport)}.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>Syllabye</p>`

    return { subject, text, html: wrapEmailLayout({ title: subject, bodyHtml }) }
}

module.exports = {
    ticketExpired
}
