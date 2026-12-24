const { cleanLine, mailtoLink, wrapEmailLayout } = require("./layout.js")

/**
 * Renders the notice sent when an unexpected error prevents processing an inbound email.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.supportEmail] - Support email address for assistance.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function processingError({ supportEmail } = {}) {
    // 1. Normalize dynamic fields.
    const cleanSupport = cleanLine(supportEmail) || "support@syllabye.org"
    const subject = "We Encountered a Problem Processing Your Email"

    // 2. Build plain-text body.
    const text = [
        "Hello,",
        "",
        "We ran into an unexpected error while processing your recent email to Syllabye, so it could not be delivered to the syllabus ticket.",
        "",
        `Please try sending your message again shortly. If the issue persists, contact us at ${cleanSupport} for assistance.`,
        "",
        "Thank you,",
        "Syllabye"
    ].join("\n")

    // 3. Build escaped HTML body using the shared layout.
    const bodyHtml = `<p style="margin:0 0 12px 0;">Hello,</p>
                            <p style="margin:0 0 12px 0;">We ran into an unexpected error while processing your recent email to Syllabye, so it could not be delivered to the syllabus ticket.</p>
                            <p style="margin:0 0 12px 0;">Please try sending your message again shortly. If the issue persists, contact us at ${mailtoLink(cleanSupport)} for assistance.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>Syllabye</p>`

    return { subject, text, html: wrapEmailLayout({ title: subject, bodyHtml }) }
}

module.exports = {
    processingError
}
