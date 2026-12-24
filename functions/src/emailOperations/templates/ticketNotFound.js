const { escapeHtml } = require("./escapeHtml.js")
const { cleanLine, mailtoLink, wrapEmailLayout } = require("./layout.js")

/**
 * Renders the notice sent when an inbound email targets an unknown ticket reply address.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.supportEmail] - Support email address for assistance.
 * @param {string} [data.replyAddress] - Unmatched reply address.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function ticketNotFound({ supportEmail, replyAddress } = {}) {
    // 1. Normalize dynamic fields.
    const cleanSupport = cleanLine(supportEmail) || "support@syllabye.org"
    const cleanReply = cleanLine(replyAddress)
    const subject = "Syllabus Ticket Not Found: Your Email Could Not Be Delivered"

    // 2. Build plain-text body.
    const targetPhrase = cleanReply
        ? `your email to ${cleanReply}`
        : "your email"
    const text = [
        "Hello,",
        "",
        `We could not deliver ${targetPhrase} because we could not find a matching syllabus ticket for that address.`,
        "",
        "Please double-check the recipient address or reply directly to your most recent Syllabye reminder email.",
        "",
        `If you continue to have trouble, please contact us at ${cleanSupport}.`,
        "",
        "Thank you,",
        "Syllabye"
    ].join("\n")

    // 3. Build escaped HTML fragments and full HTML body.
    const targetPhraseHtml = cleanReply
        ? `your email to <strong>${escapeHtml(cleanReply)}</strong>`
        : "your email"
    const bodyHtml = `<p style="margin:0 0 12px 0;">Hello,</p>
                            <p style="margin:0 0 12px 0;">We could not deliver ${targetPhraseHtml} because we could not find a matching syllabus ticket for that address.</p>
                            <p style="margin:0 0 12px 0;">Please double-check the recipient address or reply directly to your most recent Syllabye reminder email.</p>
                            <p style="margin:0 0 12px 0;">If you continue to have trouble, please contact us at ${mailtoLink(cleanSupport)}.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>Syllabye</p>`

    return { subject, text, html: wrapEmailLayout({ title: subject, bodyHtml }) }
}

module.exports = {
    ticketNotFound
}
