const { escapeHtml } = require("./escapeHtml.js")
const { cleanLine, mailtoLink, wrapEmailLayout } = require("./layout.js")

/**
 * Renders the notice sent when an unauthorized email address replies to a ticket.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.supportEmail] - Support email address for assistance.
 * @param {string} [data.replyAddress] - Reply address the sender attempted to email.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function unauthorizedSender({ supportEmail, replyAddress } = {}) {
    // 1. Normalize dynamic fields.
    const cleanSupport = cleanLine(supportEmail) || "support@syllabye.org"
    const cleanReply = cleanLine(replyAddress)
    const subject = "Action Required: Your Email Could Not Be Delivered to Syllabye"

    // 2. Build plain-text body.
    const targetPhrase = cleanReply
        ? `your email to ${cleanReply}`
        : "your email"
    const text = [
        "Hello,",
        "",
        `We could not deliver ${targetPhrase} because your email address is not authorized to reply to this syllabus ticket.`,
        "",
        "Only the professor and assigned staff respondents associated with a ticket can send replies. If you have another email address registered with Syllabye, please resend your message from that address.",
        "",
        `If you believe this is a mistake or need assistance, please contact us at ${cleanSupport}.`,
        "",
        "Thank you,",
        "Syllabye"
    ].join("\n")

    // 3. Build escaped HTML fragments and full HTML body.
    const targetPhraseHtml = cleanReply
        ? `your email to <strong>${escapeHtml(cleanReply)}</strong>`
        : "your email"
    const bodyHtml = `<p style="margin:0 0 12px 0;">Hello,</p>
                            <p style="margin:0 0 12px 0;">We could not deliver ${targetPhraseHtml} because your email address is not authorized to reply to this syllabus ticket.</p>
                            <p style="margin:0 0 12px 0;">Only the professor and assigned staff respondents associated with a ticket can send replies. If you have another email address registered with Syllabye, please resend your message from that address.</p>
                            <p style="margin:0 0 12px 0;">If you believe this is a mistake or need assistance, please contact us at ${mailtoLink(cleanSupport)}.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>Syllabye</p>`

    return { subject, text, html: wrapEmailLayout({ title: subject, bodyHtml }) }
}

module.exports = {
    unauthorizedSender
}
