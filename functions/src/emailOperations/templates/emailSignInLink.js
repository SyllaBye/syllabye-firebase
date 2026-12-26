const { escapeHtml } = require("./escapeHtml.js")
const { cleanLine, isSafeHttpUrl, mailtoLink, wrapEmailLayout } = require("./layout.js")

/**
 * Renders the passwordless sign-in link email sent from no-reply@syllabye.org.
 *
 * @param {Object} data - Template data.
 * @param {string} data.signInUrl - Firebase-generated one-time sign-in URL.
 * @param {string} [data.supportEmail] - Support email address for assistance.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function emailSignInLink({ signInUrl, supportEmail } = {}) {
    // 1. Normalize dynamic fields.
    const cleanUrl = cleanLine(signInUrl)
    const cleanSupport = cleanLine(supportEmail) || "support@syllabye.org"
    const subject = "Your SyllaBye Sign-In Link"

    // 2. Build plain-text body.
    const text = [
        "Hello,",
        "",
        "Use the link below to sign in to SyllaBye:",
        cleanUrl,
        "",
        "For your security, this link works only once. If you did not request it, you can safely ignore this email.",
        "",
        `Need help? Contact us at ${cleanSupport}.`,
        "",
        "Thank you,",
        "SyllaBye"
    ].join("\n")

    // 3. Build escaped HTML body with a button and plain-link fallback.
    const safeLink = isSafeHttpUrl(cleanUrl) ? escapeHtml(cleanUrl) : ""
    const buttonHtml = safeLink
        ? `<p style="margin:20px 0;"><a href="${safeLink}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;background-color:#171717;color:#fafafa;text-decoration:none;border-radius:6px;font-weight:600;font-size:14px;">Sign in to SyllaBye</a></p>
                            <p style="margin:0 0 12px 0;font-size:12px;color:#52525b;word-break:break-all;">Or copy and paste this link:<br><a href="${safeLink}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;">${safeLink}</a></p>`
        : `<p style="margin:0 0 12px 0;">${escapeHtml(cleanUrl)}</p>`

    const bodyHtml = `<p style="margin:0 0 12px 0;">Hello,</p>
                            <p style="margin:0 0 12px 0;">Use the button below to sign in to SyllaBye—no password required.</p>
                            ${buttonHtml}
                            <p style="margin:0 0 12px 0;">For your security, this link works only once. If you did not request it, you can safely ignore this email.</p>
                            <p style="margin:0 0 12px 0;">Need help? Contact us at ${mailtoLink(cleanSupport)}.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>SyllaBye</p>`

    return { subject, text, html: wrapEmailLayout({ title: subject, bodyHtml }) }
}

module.exports = {
    emailSignInLink
}
