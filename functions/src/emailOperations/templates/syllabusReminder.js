const { escapeHtml, textToHtmlParagraphs } = require("./escapeHtml.js")
const { cleanLine, isSafeHttpUrl } = require("./layout.js")

const MAX_COLON_PADDING = 5
const EMAIL_FONT_STACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

/**
 * Splits normalized offering strings into { code, name } pairs on the first colon.
 *
 * @param {string[]} offerings - Normalized offering strings.
 * @returns {Array<{ code: string|null, name: string }>} Parsed offering entries.
 */
function parseOfferings(offerings) {
    return offerings.map((offering) => {
        const colonIndex = offering.indexOf(":")
        if (colonIndex === -1) {
            return { code: null, name: offering }
        }

        return {
            code: offering.slice(0, colonIndex).trim(),
            name: offering.slice(colonIndex + 1).trim()
        }
    })
}

/**
 * Formats course offering strings for plain-text display, padding after the
 * first colon (up to 5 spaces) so course names align where possible.
 */
function formatAlignedOfferingsText(parsedOfferings) {
    const maxCodeLength = parsedOfferings.reduce(
        (max, item) => (item.code ? Math.max(max, item.code.length) : max),
        0
    )

    return parsedOfferings.map((item) => {
        if (!item.code) {
            return `• ${item.name}`
        }

        const gap = Math.min(MAX_COLON_PADDING, Math.max(1, maxCodeLength - item.code.length + 1))
        return `• ${item.code}:${" ".repeat(gap)}${item.name}`
    })
}

/**
 * Renders course offerings as a borderless aligned HTML table with real bullets.
 */
function renderAlignedOfferingsHtml(parsedOfferings) {
    if (parsedOfferings.length === 0) {
        return `<p style="margin:4px 0 16px 0;">• Please view your pending course offerings in SyllaBye.</p>`
    }

    const rows = parsedOfferings.map((item) => {
        if (!item.code) {
            return `<tr><td style="vertical-align:top;padding:0 6px 2px 8px;">•</td><td colspan="2" style="vertical-align:top;padding:0 0 2px 0;">${escapeHtml(item.name)}</td></tr>`
        }

        return `<tr><td style="vertical-align:top;padding:0 6px 2px 8px;">•</td><td style="vertical-align:top;padding:0 16px 2px 0;white-space:nowrap;">${escapeHtml(item.code)}:</td><td style="vertical-align:top;padding:0 0 2px 0;">${escapeHtml(item.name)}</td></tr>`
    }).join("\n")

    return `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:4px 0 16px 0;font-family:${EMAIL_FONT_STACK};font-size:14px;color:#1e293b;">\n${rows}\n</table>`
}

/**
 * Renders the syllabus reminder email sent to a professor as minimal HTML
 * (matching a normal personal email) with a plain-text fallback.
 *
 * Uses a single unified subject and body for both initial requests and follow-ups.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.professorName] - Display name of the professor.
 * @param {string} data.professorEmail - Email address used to pre-fill the sign-in deep-link.
 * @param {string} [data.senderName] - Display name of the admin sending the reminder.
 * @param {string[]} [data.offerings] - Course offerings still needing syllabi.
 * @param {string} [data.appUrl] - Base URL for the SyllaBye web application.
 * @param {string} [data.ticketKey] - Ticket ID whose first 6 characters are appended to the subject to prevent cross-ticket threading.
 * @param {string} [data.extraNote] - Optional unlabeled plain-text note paragraph.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function syllabusReminder({
    professorName,
    professorEmail,
    senderName,
    offerings,
    appUrl,
    ticketKey,
    extraNote
} = {}) {
    // 1. Normalize all dynamic fields.
    const cleanProfessor = cleanLine(professorName)
    const cleanProfessorEmail = cleanLine(professorEmail).toLowerCase()
    if (!cleanProfessorEmail) {
        throw new Error("professorEmail is required for syllabusReminder.")
    }

    const cleanSender = cleanLine(senderName)
    const baseAppUrl = cleanLine(appUrl) || "https://syllabye.org"
    const cleanAppUrl = `${baseAppUrl.replace(/\/+$/, "")}/?email=${encodeURIComponent(cleanProfessorEmail)}`
    const normalizedOfferings = Array.isArray(offerings)
        ? offerings.map(cleanLine).filter(item => item.length > 0)
        : []
    const parsedOfferings = parseOfferings(normalizedOfferings)
    const noteText = extraNote === null || extraNote === undefined
        ? ""
        : String(extraNote).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim()

    const greeting = cleanProfessor ? `Hello ${cleanProfessor},` : "Hello Professor,"
    const shortTicketId = cleanLine(ticketKey).slice(0, 6)
    const subject = shortTicketId
        ? `Action Required: Submit Your Syllabi [${shortTicketId}]`
        : "Action Required: Submit Your Syllabi"

    // 2. Build plain-text fallback body.
    const textLines = [
        greeting,
        "",
        "Please submit your syllabi for the course offerings listed below in SyllaBye."
    ]

    textLines.push("", "Course offerings still needed:")
    if (parsedOfferings.length > 0) {
        textLines.push(...formatAlignedOfferingsText(parsedOfferings))
    } else {
        textLines.push("• Please view your pending course offerings in SyllaBye.")
    }

    if (noteText) {
        textLines.push("", noteText)
    }

    textLines.push(
        "",
        `You can upload your syllabi at ${cleanAppUrl}.`,
        "",
        "If you run into any issues or have questions, please reply to this email. SyllaBye is a Computer Science capstone project built by Lewis University students, so your feedback helps us improve it!",
        "",
        "Thank you,"
    )

    if (cleanSender) {
        textLines.push(cleanSender, "and the SyllaBye team")
    } else {
        textLines.push("the SyllaBye team")
    }

    // 3. Build minimal HTML email body (no banner card; clean system sans-serif).
    const noteHtml = noteText
        ? `<div style="margin:0 0 16px 0;">\n${textToHtmlParagraphs(noteText)}\n</div>`
        : ""
    const appLinkHtml = isSafeHttpUrl(cleanAppUrl)
        ? `<a href="${escapeHtml(cleanAppUrl)}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:underline;">${escapeHtml(cleanAppUrl)}</a>`
        : escapeHtml(cleanAppUrl)
    const signOffHtml = cleanSender
        ? `Thank you,<br>${escapeHtml(cleanSender)}<br>and the SyllaBye team`
        : "Thank you,<br>the SyllaBye team"

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:16px;background-color:#ffffff;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.5;color:#1e293b;">
<p style="margin:0 0 14px 0;">${escapeHtml(greeting)}</p>
<p style="margin:0 0 16px 0;">Please submit your syllabi for the course offerings listed below in SyllaBye.</p>
<p style="margin:0 0 4px 0;"><strong>Course offerings still needed:</strong></p>
${renderAlignedOfferingsHtml(parsedOfferings)}
${noteHtml}
<p style="margin:0 0 14px 0;">You can upload your syllabi at ${appLinkHtml}.</p>
<p style="margin:0 0 16px 0;">If you run into any issues or have questions, please reply to this email. SyllaBye is a Computer Science capstone project built by Lewis University students, so your feedback helps us improve it!</p>
<p style="margin:0;">${signOffHtml}</p>
</body>
</html>`

    return {
        subject,
        text: textLines.join("\n"),
        html
    }
}

module.exports = {
    syllabusReminder
}
