const { escapeHtml, textToHtmlParagraphs } = require("./escapeHtml.js")

/**
 * Strips CR/LF characters from header-bound or single-line display strings.
 *
 * @param {*} value - Input value.
 * @returns {string} Trimmed single-line string.
 */
function cleanLine(value) {
    if (value === null || value === undefined) {
        return ""
    }

    return String(value).replace(/[\r\n]+/g, " ").trim()
}

/**
 * Validates that a URL uses http or https before rendering it as a clickable link.
 *
 * @param {string} url - Candidate URL string.
 * @returns {boolean} True when the URL has a safe http/https scheme.
 */
function isSafeHttpUrl(url) {
    try {
        const parsed = new URL(url)
        return parsed.protocol === "http:" || parsed.protocol === "https:"
    } catch {
        return false
    }
}

/**
 * Renders an escaped mailto link for an email address.
 *
 * @param {string} email - Email address to link.
 * @returns {string} Safe HTML anchor element.
 */
function mailtoLink(email) {
    const escaped = escapeHtml(email)
    return `<a href="mailto:${escaped}" style="color:#1d4ed8;text-decoration:underline;">${escaped}</a>`
}

/**
 * Wraps email body HTML inside the shared Syllabye card layout.
 *
 * @param {Object} params
 * @param {string} params.title - Document <title> (matches email subject).
 * @param {string} params.bodyHtml - Inner HTML content (already escaped).
 * @param {string} [params.subtitle] - Optional subtitle shown below the Syllabye header.
 * @param {number} [params.maxWidth=600] - Maximum card width in pixels.
 * @returns {string} Full HTML email document.
 */
function wrapEmailLayout({ title, bodyHtml, subtitle, maxWidth = 600 }) {
    const subtitleHtml = subtitle
        ? `\n                            <p style="margin:4px 0 0 0;font-size:14px;color:#cbd5e1;">${escapeHtml(subtitle)}</p>`
        : ""

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.5;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:${maxWidth}px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                    <tr>
                        <td style="padding:20px 24px;background-color:#0f172a;color:#ffffff;">
                            <h1 style="margin:0;font-size:20px;font-weight:600;">Syllabye</h1>${subtitleHtml}
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px;">
                            ${bodyHtml}
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`
}

/**
 * Renders a list of course offerings as an escaped HTML bullet list, or a
 * fallback message when empty.
 *
 * @param {string[]} offerings - Normalized offering strings.
 * @returns {string} Escaped HTML fragment.
 */
function renderOfferingsHtml(offerings) {
    if (offerings.length === 0) {
        return `<p style="margin:8px 0 16px 0;color:#475569;">Please view your pending course offerings in Syllabye.</p>`
    }

    const items = offerings
        .map(offering => `<li style="margin:0 0 4px 0;">${escapeHtml(offering)}</li>`)
        .join("")
    return `<ul style="margin:8px 0 16px 0;padding-left:20px;">${items}</ul>`
}

/**
 * Renders an optional text-only sender note callout box with safe HTML escaping.
 *
 * @param {string} noteText - Trimmed plain-text note.
 * @returns {string} Escaped HTML fragment, or empty string when blank.
 */
function renderCustomNoteHtml(noteText) {
    if (!noteText) {
        return ""
    }

    return `<div style="margin:16px 0;padding:12px 16px;background-color:#f8fafc;border-left:4px solid #334155;border-radius:4px;">
                <p style="margin:0 0 6px 0;font-weight:600;color:#0f172a;">Note from sender</p>
                ${textToHtmlParagraphs(noteText)}
            </div>`
}

module.exports = {
    cleanLine,
    isSafeHttpUrl,
    mailtoLink,
    renderOfferingsHtml,
    renderCustomNoteHtml,
    wrapEmailLayout
}
