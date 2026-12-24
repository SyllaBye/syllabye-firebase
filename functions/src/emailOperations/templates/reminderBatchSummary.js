const { escapeHtml } = require("./escapeHtml.js")
const { cleanLine, wrapEmailLayout } = require("./layout.js")

/**
 * Formats a person object ({ name, email }) into clean name and email fields.
 *
 * @param {Object|string|null|undefined} person - Person metadata.
 * @returns {{ name: string, email: string }} Normalized person fields.
 */
function normalizePerson(person) {
    if (typeof person === "string") {
        return { name: "", email: cleanLine(person) }
    }

    if (!person || typeof person !== "object") {
        return { name: "", email: "" }
    }

    return {
        name: cleanLine(person.name),
        email: cleanLine(person.email)
    }
}

/**
 * Formats a normalized person for plain-text display.
 *
 * @param {{ name: string, email: string }} person - Normalized person object.
 * @returns {string} Display label containing name and email when available.
 */
function formatPersonText(person) {
    if (person.name && person.email) {
        return `${person.name} <${person.email}>`
    }

    return person.name || person.email || "Unknown"
}

/**
 * Formats a normalized person as escaped HTML.
 *
 * @param {{ name: string, email: string }} person - Normalized person object.
 * @returns {string} Escaped HTML display label.
 */
function formatPersonHtml(person) {
    if (person.name && person.email) {
        return `${escapeHtml(person.name)} &lt;${escapeHtml(person.email)}&gt;`
    }

    return escapeHtml(person.name || person.email || "Unknown")
}

/**
 * Classifies a batch result entry as succeeded or failed.
 *
 * @param {Object} result - Single professor reminder result.
 * @returns {{ succeeded: boolean, label: string, rawStatus: string, error: string }} Normalized status info.
 */
function normalizeResult(result) {
    const rawStatus = cleanLine(result?.status)
    const upperStatus = rawStatus.toUpperCase()
    const error = result?.error === null || result?.error === undefined
        ? ""
        : String(result.error).trim()
    const isSuccessStatus =
        upperStatus === "SUCCESS" ||
        upperStatus === "SUCCEEDED" ||
        upperStatus === "SENT"
    const succeeded = isSuccessStatus && !error

    return {
        succeeded,
        label: succeeded ? "SUCCEEDED" : "FAILED",
        rawStatus: rawStatus || (succeeded ? "SUCCESS" : "FAILED"),
        error
    }
}

/**
 * Renders the batch summary email sent from no-reply@syllabye.org to the
 * deduplicated sender and assigned respondents after a reminder batch completes.
 *
 * @param {Object} data - Template data.
 * @param {{ name?: string, email?: string }} [data.sender] - User who initiated the batch.
 * @param {Array<{ name?: string, email?: string }>} [data.assignedRespondents] - Assigned respondents on the batch.
 * @param {Array<{ professorName?: string, professorEmail?: string, ticketKey?: string, status?: string, error?: string }>} [data.results] - Per-professor delivery results.
 * @param {boolean} [data.isFollowUp] - True for follow-up reminder batches, false for initial reminder batches.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function reminderBatchSummary({
    sender,
    assignedRespondents,
    results,
    isFollowUp
} = {}) {
    // 1. Normalize sender, respondents, batch type, and per-professor results.
    const normalizedSender = normalizePerson(sender)
    const normalizedRespondents = Array.isArray(assignedRespondents)
        ? assignedRespondents.map(normalizePerson)
        : []
    const normalizedResults = (Array.isArray(results) ? results : []).map(entry => {
        const statusInfo = normalizeResult(entry)
        const rawType = cleanLine(entry?.type).toUpperCase()
        const type = rawType === "FOLLOW-UP" || rawType === "INITIAL"
            ? rawType
            : (isFollowUp ? "FOLLOW-UP" : "INITIAL")
        return {
            professorName: cleanLine(entry?.professorName) || "Unknown",
            professorEmail: cleanLine(entry?.professorEmail) || "—",
            ticketKey: cleanLine(entry?.ticketKey) || "—",
            type,
            succeeded: statusInfo.succeeded,
            statusLabel: statusInfo.label,
            rawStatus: statusInfo.rawStatus,
            error: statusInfo.error
        }
    })

    const totalCount = normalizedResults.length
    const succeededCount = normalizedResults.filter(item => item.succeeded).length
    const failedCount = totalCount - succeededCount
    const initialCount = normalizedResults.filter(item => item.type === "INITIAL").length
    const followUpCount = normalizedResults.filter(item => item.type === "FOLLOW-UP").length
    const batchType = initialCount > 0 && followUpCount > 0
        ? "Reminder Batch"
        : (followUpCount > 0 || (totalCount === 0 && isFollowUp))
            ? "Follow-Up Reminder Batch"
            : "Initial Reminder Batch"

    // 2. Build subject line clearly reflecting batch type and outcome.
    const subject = failedCount > 0
        ? `Syllabye ${batchType} Summary: ${succeededCount} Succeeded, ${failedCount} Failed`
        : `Syllabye ${batchType} Summary: ${succeededCount}/${totalCount} Succeeded`

    // 3. Build plain-text body listing sender, respondents, batch type, and every result.
    const textLines = [
        `Syllabye ${batchType} Summary`,
        "",
        `Batch type: ${batchType}`,
        `Sender: ${formatPersonText(normalizedSender)}`,
        "Assigned respondents:"
    ]

    if (normalizedRespondents.length > 0) {
        for (const respondent of normalizedRespondents) {
            textLines.push(`- ${formatPersonText(respondent)}`)
        }
    } else {
        textLines.push("- None")
    }

    textLines.push(
        "",
        `Results: ${totalCount} total (${initialCount} initial, ${followUpCount} follow-up | ${succeededCount} succeeded, ${failedCount} failed)`,
        ""
    )

    if (normalizedResults.length > 0) {
        normalizedResults.forEach((item, index) => {
            const errorSuffix = item.error
                ? ` | Error: ${item.error}`
                : item.succeeded
                    ? ""
                    : ` | Error: Status ${item.rawStatus}`
            textLines.push(
                `${index + 1}. [${item.type}] [${item.statusLabel}] ${item.professorName} <${item.professorEmail}> | Ticket: ${item.ticketKey}${errorSuffix}`
            )
        })
    } else {
        textLines.push("No professor results were recorded for this batch.")
    }

    textLines.push(
        "",
        "This is an automated summary email from no-reply@syllabye.org and is not part of a syllabus ticket. Replies to this email are not monitored."
    )
    const text = textLines.join("\n")

    // 4. Build escaped HTML sections for respondents and result rows.
    const respondentsHtml = normalizedRespondents.length > 0
        ? `<ul style="margin:4px 0 0 0;padding-left:20px;">${normalizedRespondents
            .map(respondent => `<li style="margin:0 0 2px 0;">${formatPersonHtml(respondent)}</li>`)
            .join("")}</ul>`
        : `<p style="margin:4px 0 0 0;color:#64748b;">None</p>`

    const resultsTableHtml = normalizedResults.length > 0
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background-color:#f1f5f9;">
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Professor</th>
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Email</th>
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Type</th>
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Ticket</th>
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Status</th>
                        <th align="left" style="padding:8px;border:1px solid #e2e8f0;">Error</th>
                    </tr>
                </thead>
                <tbody>
                    ${normalizedResults.map(item => {
        const badgeStyle = item.succeeded
            ? "color:#166534;background-color:#dcfce7;"
            : "color:#991b1b;background-color:#fee2e2;"
        const detailText = item.error
            ? escapeHtml(item.error).replace(/\r?\n/g, "<br>")
            : item.succeeded
                ? "—"
                : escapeHtml(`Status: ${item.rawStatus}`)
        return `<tr>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(item.professorName)}</td>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(item.professorEmail)}</td>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(item.type)}</td>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(item.ticketKey)}</td>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;"><span style="display:inline-block;padding:2px 6px;border-radius:4px;font-weight:600;font-size:11px;${badgeStyle}">${escapeHtml(item.statusLabel)}</span></td>
                        <td style="padding:8px;border:1px solid #e2e8f0;vertical-align:top;color:#475569;">${detailText}</td>
                    </tr>`
    }).join("\n")}
                </tbody>
            </table>`
        : `<p style="margin:0;color:#64748b;">No professor results were recorded for this batch.</p>`

    // 5. Assemble the full HTML email using the shared layout.
    const bodyHtml = `<p style="margin:0 0 8px 0;"><strong>Batch type:</strong> ${escapeHtml(batchType)}</p>
                            <p style="margin:0 0 8px 0;"><strong>Sender:</strong> ${formatPersonHtml(normalizedSender)}</p>
                            <div style="margin:0 0 16px 0;">
                                <strong>Assigned respondents:</strong>
                                ${respondentsHtml}
                            </div>
                            <p style="margin:0 0 12px 0;">
                                <strong>Results:</strong> ${totalCount} total &mdash;
                                <span style="color:#166534;font-weight:600;">${succeededCount} succeeded</span>,
                                <span style="color:${failedCount > 0 ? "#991b1b" : "#475569"};font-weight:600;">${failedCount} failed</span>
                            </p>
                            ${resultsTableHtml}
                            <p style="margin:20px 0 0 0;font-size:12px;color:#64748b;">This is an automated summary email from no-reply@syllabye.org and is not part of a syllabus ticket. Replies to this email are not monitored.</p>`

    const html = wrapEmailLayout({
        title: subject,
        subtitle: `${batchType} Summary`,
        bodyHtml,
        maxWidth: 720
    })

    return { subject, text, html }
}

module.exports = {
    reminderBatchSummary
}
