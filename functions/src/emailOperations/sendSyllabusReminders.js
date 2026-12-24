const { randomUUID } = require("crypto")
const { onCall, HttpsError } = require("firebase-functions/v2/https")
const { getFirestore, Timestamp, FieldValue } = require("firebase-admin/firestore")
const { requireAdmin } = require("#utils/authorization.js")
const {
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY
} = require("#config/secrets.js")

const {
    AWS_REGION,
    REPLY_DOMAIN,
    SYSTEM_FROM_ADDRESS,
    APP_URL
} = require("./config.js")
const { renderTemplate } = require("./templates/index.js")
const { hashEmailBuffer } = require("./utils/shared/hashEmailBuffer.js")
const { formatDisplayName, normalizeOfferings } = require("./utils/shared/reminderHelpers.js")
const { uploadRawEmailToStorage } = require("./utils/shared/uploadRawEmailToStorage.js")
const { createEmailMessageRecord } = require("./utils/shared/createEmailMessageRecord.js")
const { composeRawEmail } = require("./utils/outbound/composeRawEmail.js")
const { broadcastTicketEmail } = require("./utils/outbound/broadcastTicketEmail.js")
const { sendNoticeEmail } = require("./utils/outbound/sendNoticeEmail.js")

const db = getFirestore()
const awsConfig = {
    awsRegion: AWS_REGION,
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY
}
const errorResult = (professorName, professorEmail, ticketKey, type, error) => ({
    professorName,
    professorEmail,
    ticketKey,
    type,
    status: "ERROR",
    error
})


/**
 * Parses and validates an expiration timestamp from an ISO string or epoch ms.
 *
 * @param {*} rawExpiresAt - Incoming expiresAt payload value.
 * @returns {Date} Valid future Date instance.
 */
function parseFutureExpiresAt(rawExpiresAt) {
    if (
        (typeof rawExpiresAt !== "string" || !rawExpiresAt.trim()) &&
        (typeof rawExpiresAt !== "number" || !Number.isFinite(rawExpiresAt))
    ) {
        throw new HttpsError(
            "invalid-argument",
            "expiresAt must be a valid future ISO date string or epoch timestamp in milliseconds."
        )
    }

    const expiresDate = new Date(rawExpiresAt)
    if (Number.isNaN(expiresDate.getTime())) {
        throw new HttpsError("invalid-argument", "expiresAt could not be parsed as a valid date.")
    }

    if (expiresDate.getTime() <= Date.now()) {
        throw new HttpsError("invalid-argument", "expiresAt must be a date in the future.")
    }

    return expiresDate
}


/**
 * Validates and normalizes the sendSyllabusReminders callable payload.
 * Rejects duplicate professorKey entries within the same batch.
 *
 * @param {*} data - Incoming request.data payload.
 * @returns {{
 *     items: Array<{ professorKey: string, offerings: string[], customNote?: string, isFollowUp?: boolean }>,
 *     assignedRespondentKeys: string[],
 *     expiresDate: Date,
 *     deadline: string,
 *     customNote: string|undefined
 * }} Normalized payload values.
 */
function validateReminderPayload(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new HttpsError("invalid-argument", "Request payload must be an object.")
    }

    if (!Array.isArray(data.items) || data.items.length === 0) {
        throw new HttpsError("invalid-argument", "items must be a non-empty array.")
    }

    const seenProfessors = new Set()
    const items = data.items.map((item, index) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            throw new HttpsError("invalid-argument", `items[${index}] must be an object.`)
        }

        const professorKey = typeof item.professorKey === "string"
            ? item.professorKey.trim()
            : ""
        if (!professorKey || professorKey.includes("/")) {
            throw new HttpsError(
                "invalid-argument",
                `items[${index}].professorKey must be a valid user document ID.`
            )
        }

        if (seenProfessors.has(professorKey)) {
            throw new HttpsError(
                "invalid-argument",
                `Duplicate professorKey "${professorKey}" in batch.`
            )
        }
        seenProfessors.add(professorKey)

        const offerings = normalizeOfferings(item.offerings, `items[${index}].offerings`)

        if (
            item.customNote !== undefined &&
            item.customNote !== null &&
            typeof item.customNote !== "string"
        ) {
            throw new HttpsError(
                "invalid-argument",
                `items[${index}].customNote must be a string when provided.`
            )
        }

        if (item.isFollowUp !== undefined && typeof item.isFollowUp !== "boolean") {
            throw new HttpsError(
                "invalid-argument",
                `items[${index}].isFollowUp must be a boolean when provided.`
            )
        }

        return {
            professorKey,
            offerings,
            customNote: typeof item.customNote === "string" ? item.customNote : undefined,
            isFollowUp: item.isFollowUp
        }
    })

    let assignedRespondentKeys = []
    if (data.assignedRespondentKeys !== undefined && data.assignedRespondentKeys !== null) {
        if (!Array.isArray(data.assignedRespondentKeys)) {
            throw new HttpsError(
                "invalid-argument",
                "assignedRespondentKeys must be an array of user ID strings."
            )
        }

        const uniqueKeys = new Set()
        for (const rawKey of data.assignedRespondentKeys) {
            if (typeof rawKey !== "string" || !rawKey.trim() || rawKey.includes("/")) {
                throw new HttpsError(
                    "invalid-argument",
                    "assignedRespondentKeys must contain only valid user ID strings."
                )
            }

            uniqueKeys.add(rawKey.trim())
        }

        assignedRespondentKeys = [...uniqueKeys]
    }

    const expiresDate = parseFutureExpiresAt(data.expiresAt)

    if (data.deadline !== undefined && data.deadline !== null && typeof data.deadline !== "string") {
        throw new HttpsError("invalid-argument", "deadline must be a string when provided.")
    }

    const formattedFallbackDeadline = new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "UTC"
    }).format(expiresDate)

    const deadline = typeof data.deadline === "string" && data.deadline.trim()
        ? data.deadline.trim()
        : formattedFallbackDeadline

    if (
        data.customNote !== undefined &&
        data.customNote !== null &&
        typeof data.customNote !== "string"
    ) {
        throw new HttpsError("invalid-argument", "customNote must be a string when provided.")
    }

    return {
        items,
        assignedRespondentKeys,
        expiresDate,
        deadline,
        customNote: typeof data.customNote === "string" ? data.customNote : undefined
    }
}


/**
 * Fetches and validates assigned respondent user documents in a single batch read.
 * Missing user documents are skipped with a warning log.
 *
 * @param {string[]} respondentKeys - Deduplicated respondent user IDs.
 * @returns {Promise<{
 *     validRespondentKeys: string[],
 *     assignedRespondents: Array<{ name: string, email: string }>
 * }>} Validated respondent keys and display metadata.
 */
async function loadAssignedRespondents(respondentKeys) {
    if (respondentKeys.length === 0) {
        return {
            validRespondentKeys: [],
            assignedRespondents: []
        }
    }

    const respondentDocs = await db.getAll(
        ...respondentKeys.map(key => db.collection("users").doc(key))
    )

    const validRespondentKeys = []
    const assignedRespondents = []

    for (const userDoc of respondentDocs) {
        if (!userDoc.exists) {
            console.warn(`Skipping missing assigned respondent user document "${userDoc.id}".`)
            continue
        }

        const userData = userDoc.data() || {}
        const email = typeof userData.email === "string"
            ? userData.email.trim().toLowerCase()
            : ""

        if (!email) {
            console.warn(`Assigned respondent user document "${userDoc.id}" has no valid email.`)
        }

        validRespondentKeys.push(userDoc.id)
        assignedRespondents.push({
            name: formatDisplayName(userData.nameFirst, userData.nameLast),
            email
        })
    }

    return {
        validRespondentKeys,
        assignedRespondents
    }
}


/**
 * Sends syllabus reminders to an arbitrary batch of professors, creating a
 * standalone email-tickets document for every reminder (initial or follow-up).
 *
 * Updates users/{professorKey}.lastRemindedAt only when delivery succeeds,
 * and dispatches one batch summary email from no-reply@syllabye.org to the
 * deduplicated admin and assigned respondents.
 *
 * @param {Object} request - Firebase callable request object.
 * @returns {Promise<{
 *     results: Array<{ professorName: string, professorEmail: string, ticketKey: string|null, type: string, status: string, error: string|null }>,
 *     notification: { skipped: boolean, successfulRecipients: string[], failedRecipients: string[] }
 * }>} Per-item results and summary notification outcome.
 */
exports.sendSyllabusReminders = onCall({
    secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY]
}, async (request) => {
    // 1. Authorize caller as an active admin and extract sender identity.
    const adminDoc = await requireAdmin(request)
    const adminData = adminDoc.data() || {}
    const adminEmail = typeof adminData.email === "string"
        ? adminData.email.trim().toLowerCase()
        : ""
    const adminName = formatDisplayName(adminData.nameFirst, adminData.nameLast)

    if (!adminEmail) {
        throw new HttpsError(
            "failed-precondition",
            "Admin account does not have a valid email address."
        )
    }

    // 2. Validate payload (rejecting duplicate professorKeys in the same batch).
    const {
        items,
        assignedRespondentKeys,
        expiresDate,
        deadline,
        customNote
    } = validateReminderPayload(request.data)

    // 3. Batch-read assigned respondent user documents once.
    const {
        validRespondentKeys,
        assignedRespondents
    } = await loadAssignedRespondents(assignedRespondentKeys)

    // 4. Create a standalone ticket and send each professor's reminder independently.
    const results = []
    const expiresAtTimestamp = Timestamp.fromDate(expiresDate)

    for (const item of items) {
        let ticketKey = null
        let professorName = item.professorKey
        let professorEmail = ""
        let type = item.isFollowUp ? "FOLLOW-UP" : "INITIAL"

        try {
            // 4a. Validate the professor doc and email before creating a ticket doc.
            const professorRef = db.collection("users").doc(item.professorKey)
            const professorSnap = await professorRef.get()

            if (!professorSnap.exists) {
                results.push(errorResult(
                    item.professorKey,
                    "",
                    null,
                    type,
                    `Professor user document "${item.professorKey}" was not found`
                ))
                continue
            }

            const professorData = professorSnap.data() || {}
            professorName = formatDisplayName(professorData.nameFirst, professorData.nameLast)
            professorEmail = typeof professorData.email === "string"
                ? professorData.email.trim().toLowerCase()
                : ""

            if (!professorEmail) {
                results.push(errorResult(
                    professorName || item.professorKey,
                    "",
                    null,
                    type,
                    `Professor user document "${item.professorKey}" has no valid email address`
                ))
                continue
            }

            // 4b. Auto-detect follow-up header from users.lastRemindedAt unless explicitly set.
            const isFollowUp = item.isFollowUp !== undefined
                ? item.isFollowUp
                : Boolean(professorData.lastRemindedAt)
            type = isFollowUp ? "FOLLOW-UP" : "INITIAL"

            // 4c. Create a standalone ticket document (lastRemindedAt lives on users/{professorKey}).
            const ticketRef = db.collection("email-tickets").doc()
            ticketKey = ticketRef.id

            await ticketRef.set({
                assignedRespondentKeys: validRespondentKeys,
                createdAt: Timestamp.now(),
                createdBy: adminDoc.id,
                expiresAt: expiresAtTimestamp,
                professorKey: item.professorKey
            })

            // 4d. Render the single syllabusReminder template (header varies by isFollowUp).
            const replyAddress = `${ticketKey}${REPLY_DOMAIN}`
            const resolvedCustomNote = item.customNote !== undefined
                ? item.customNote
                : customNote

            const { subject, text, html } = renderTemplate("syllabusReminder", {
                professorName,
                offerings: item.offerings,
                deadline,
                replyAddress,
                appUrl: APP_URL,
                customNote: resolvedCustomNote,
                isFollowUp
            })

            // 4e. Compose raw MIME, hash deterministic messageKey, archive, and record PENDING.
            const messageId = `<${randomUUID()}${REPLY_DOMAIN}>`
            const rawEmailBuffer = composeRawEmail({
                from: SYSTEM_FROM_ADDRESS,
                fromName: "Syllabye",
                to: professorEmail,
                replyTo: replyAddress,
                subject,
                text,
                html,
                messageId
            })
            const messageKey = hashEmailBuffer(rawEmailBuffer)

            await uploadRawEmailToStorage(rawEmailBuffer, ticketKey, messageKey)
            await createEmailMessageRecord({
                ticketKey,
                messageKey,
                messageId,
                senderEmail: adminEmail,
                senderKey: adminDoc.id,
                status: "PENDING"
            })

            // 4f. Deliver the full reminder email ONLY to the professor.
            const delivery = await broadcastTicketEmail({
                ticketKey,
                messageKey,
                recipientEmails: [professorEmail],
                fromAddress: SYSTEM_FROM_ADDRESS,
                rawEmailBuffer,
                ...awsConfig
            })

            // 4g. Record lastRemindedAt on users/{professorKey} only after a successful send.
            if (delivery.status === "SUCCESS") {
                await professorRef.update({
                    lastRemindedAt: FieldValue.serverTimestamp()
                })
            }

            results.push({
                professorName: professorName || professorEmail,
                professorEmail,
                ticketKey,
                type,
                status: delivery.status,
                error: delivery.status === "ERROR" ? "Failed to deliver email" : null
            })
        } catch (error) {
            console.error(
                `Failed to create ticket or send reminder for professor "${item.professorKey}":`,
                error
            )
            results.push(errorResult(
                professorName || item.professorKey,
                professorEmail,
                ticketKey,
                type,
                error?.message || "Unexpected error while processing ticket"
            ))
        }
    }

    // 5. Send one non-ticket batch summary email to the admin and assigned respondents.
    const summaryRecipients = [
        ...new Set(
            [
                adminEmail,
                ...assignedRespondents.map(respondent => respondent.email)
            ].filter(Boolean)
        )
    ]

    const notification = await sendNoticeEmail({
        templateName: "reminderBatchSummary",
        templateData: {
            sender: {
                name: adminName,
                email: adminEmail
            },
            assignedRespondents,
            results
        },
        recipientEmails: summaryRecipients,
        fromAddress: SYSTEM_FROM_ADDRESS,
        ...awsConfig
    })

    return {
        results,
        notification
    }
})
