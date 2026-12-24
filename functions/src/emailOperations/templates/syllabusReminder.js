const { escapeHtml } = require("./escapeHtml.js")
const {
    cleanLine,
    isSafeHttpUrl,
    mailtoLink,
    renderOfferingsHtml,
    renderCustomNoteHtml,
    wrapEmailLayout
} = require("./layout.js")

/**
 * Renders the syllabus reminder email sent to a professor.
 *
 * Uses one shared body for both initial requests and follow-up reminders;
 * only the email header (subject line and card subtitle) varies with isFollowUp.
 *
 * @param {Object} data - Template data.
 * @param {string} [data.professorName] - Display name of the professor.
 * @param {string[]} [data.offerings] - Course offerings still needing syllabi.
 * @param {string} [data.deadline] - Formatted submission deadline string.
 * @param {string} [data.replyAddress] - Ticket-specific reply-to email address.
 * @param {string} [data.appUrl] - Base URL for the Syllabye web application.
 * @param {string} [data.customNote] - Optional text-only note from the sender.
 * @param {boolean} [data.isFollowUp=false] - When true, uses follow-up wording in the header/subject.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function syllabusReminder({
    professorName,
    offerings,
    deadline,
    replyAddress,
    appUrl,
    customNote,
    isFollowUp = false
} = {}) {
    // 1. Normalize all dynamic fields.
    const cleanName = cleanLine(professorName)
    const greeting = cleanName ? `Hello ${cleanName},` : "Hello Professor,"
    const cleanDeadline = cleanLine(deadline)
    const cleanReplyAddress = cleanLine(replyAddress)
    const cleanAppUrl = cleanLine(appUrl) || "https://syllabye.org"
    const normalizedOfferings = Array.isArray(offerings)
        ? offerings.map(cleanLine).filter(item => item.length > 0)
        : []
    const noteText = customNote === null || customNote === undefined
        ? ""
        : String(customNote).trim()

    // 2. Vary only the email header (subject + card subtitle) for follow-ups.
    const subjectPrefix = isFollowUp ? "Follow-Up Reminder" : "Action Needed"
    const headerSubtitle = isFollowUp ? "Follow-Up Reminder" : "Syllabus Submission Request"
    const subject = cleanDeadline
        ? `${subjectPrefix}: Please Submit Your Syllabi by ${cleanDeadline}`
        : `${subjectPrefix}: Please Submit Your Syllabi`

    // 3. Build plain-text body.
    const textLines = [
        greeting,
        "",
        "Please submit your syllabi for the course offerings listed below in Syllabye."
    ]

    if (cleanDeadline) {
        textLines.push("", `Submission deadline: ${cleanDeadline}`)
    }

    textLines.push("", "Course offerings still needed:")
    if (normalizedOfferings.length > 0) {
        for (const offering of normalizedOfferings) {
            textLines.push(`- ${offering}`)
        }
    } else {
        textLines.push("- Please view your pending course offerings in Syllabye.")
    }

    if (noteText) {
        textLines.push("", "Note from sender:", noteText)
    }

    textLines.push("", `Upload in Syllabye: ${cleanAppUrl}`)

    if (cleanReplyAddress) {
        textLines.push(
            "",
            `Prefer to send by email? Simply reply to this email (${cleanReplyAddress}) with your syllabus file(s) attached.`
        )
    }

    textLines.push(
        "",
        "If you have already submitted these, please disregard this message or let us know by replying.",
        "",
        "Thank you,",
        "Syllabye"
    )
    const text = textLines.join("\n")

    // 4. Build escaped HTML fragments using the shared layout helpers.
    const offeringsHtml = renderOfferingsHtml(normalizedOfferings)

    const deadlineHtml = cleanDeadline
        ? `<p style="margin:0 0 16px 0;"><strong>Submission deadline:</strong> ${escapeHtml(cleanDeadline)}</p>`
        : ""

    const noteHtml = renderCustomNoteHtml(noteText)

    const appLinkHtml = isSafeHttpUrl(cleanAppUrl)
        ? `<a href="${escapeHtml(cleanAppUrl)}" style="color:#1d4ed8;text-decoration:underline;">${escapeHtml(cleanAppUrl)}</a>`
        : escapeHtml(cleanAppUrl)

    const replyHtml = cleanReplyAddress
        ? `<p style="margin:0 0 12px 0;">Prefer to send by email? Simply reply to this message (${mailtoLink(cleanReplyAddress)}) with your syllabus file(s) attached.</p>`
        : ""

    // 5. Assemble the full HTML email using the shared layout.
    const bodyHtml = `<p style="margin:0 0 12px 0;">${escapeHtml(greeting)}</p>
                            <p style="margin:0 0 16px 0;">Please submit your syllabi for the course offerings listed below in Syllabye.</p>
                            ${deadlineHtml}
                            <p style="margin:0 0 4px 0;"><strong>Course offerings still needed:</strong></p>
                            ${offeringsHtml}
                            ${noteHtml}
                            <p style="margin:16px 0 12px 0;">You can upload your syllabi directly at ${appLinkHtml}.</p>
                            ${replyHtml}
                            <p style="margin:12px 0 0 0;color:#475569;font-size:14px;">If you have already submitted these, please disregard this message or let us know by replying.</p>
                            <p style="margin:20px 0 0 0;">Thank you,<br>Syllabye</p>`

    return {
        subject,
        text,
        html: wrapEmailLayout({
            title: subject,
            subtitle: headerSubtitle,
            bodyHtml
        })
    }
}

module.exports = {
    syllabusReminder
}
