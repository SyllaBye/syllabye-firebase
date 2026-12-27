const { randomUUID } = require("crypto")
const { onCall, HttpsError } = require("firebase-functions/v2/https")
const { getFirestore, Timestamp } = require("firebase-admin/firestore")
const { requireAdmin } = require("#utils/authorization.js")
const {
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY
} = require("#config/secrets.js")

const {
    AWS_REGION,
    REPLY_DOMAIN,
    SYSTEM_FROM_ADDRESS,
    REMINDER_FROM_ADDRESS,
    APP_URL
} = require("./config.js")
const { renderTemplate } = require("./templates/index.js")
const { hashEmailBuffer } = require("./utils/shared/hashEmailBuffer.js")
const { formatDisplayName, formatSenderDisplayName, getCurrentSemesterKey } = require("./utils/shared/reminderHelpers.js")
const { uploadRawEmailToStorage } = require("./utils/shared/uploadRawEmailToStorage.js")
const { createEmailMessageRecord } = require("./utils/shared/createEmailMessageRecord.js")
const { composeRawEmail } = require("./utils/outbound/composeRawEmail.js")
const { broadcastTicketEmail } = require("./utils/outbound/broadcastTicketEmail.js")
const { sendNoticeEmail } = require("./utils/outbound/sendNoticeEmail.js")

const db = getFirestore()
const PENDING_STATUS_KEYS = ["NOT_UPLOADED", "DENIED"]
const awsConfig = {
    awsRegion: AWS_REGION,
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY
}
const errorResult = (professorName, professorEmail, ticketKey, error) => ({
    professorName,
    professorEmail,
    ticketKey,
    status: "ERROR",
    error
})


/**
 * Validates and normalizes the sendSyllabusReminders callable payload.
 * Rejects duplicate professorKeys within the same batch.
 *
 * @param {*} data - Incoming request.data payload.
 * @returns {{
 *     professorKeys: string[],
 *     collectionGroup: string,
 *     assignedRespondentKeys: string[],
 *     extraNote: string|undefined
 * }} Normalized payload values.
 */
function validateReminderPayload(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new HttpsError("invalid-argument", "Request payload must be an object.")
    }

    if (!Array.isArray(data.professorKeys) || data.professorKeys.length === 0) {
        throw new HttpsError("invalid-argument", "professorKeys must be a non-empty array.")
    }

    const seenProfessors = new Set()
    const professorKeys = data.professorKeys.map((rawKey, index) => {
        const professorKey = typeof rawKey === "string" ? rawKey.trim() : ""
        if (!professorKey || professorKey.includes("/")) {
            throw new HttpsError(
                "invalid-argument",
                `professorKeys[${index}] must be a valid user document ID.`
            )
        }

        if (seenProfessors.has(professorKey)) {
            throw new HttpsError(
                "invalid-argument",
                `Duplicate professorKey "${professorKey}" in batch.`
            )
        }

        seenProfessors.add(professorKey)
        return professorKey
    })

    const collectionGroup = typeof data.collectionGroup === "string"
        ? data.collectionGroup.trim()
        : ""
    if (!collectionGroup) {
        throw new HttpsError("invalid-argument", "collectionGroup must be a non-empty string.")
    }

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

    if (
        data.extraNote !== undefined &&
        data.extraNote !== null &&
        typeof data.extraNote !== "string"
    ) {
        throw new HttpsError("invalid-argument", "extraNote must be a string when provided.")
    }

    return {
        professorKeys,
        collectionGroup,
        assignedRespondentKeys,
        extraNote: typeof data.extraNote === "string" ? data.extraNote : undefined
    }
}


/**
 * Fetches and validates assigned respondent user documents, keeping only active developers.
 *
 * @param {string[]} respondentKeys - Deduplicated respondent user IDs.
 * @returns {Promise<{
 *     validRespondentKeys: string[],
 *     assignedRespondents: Array<{ name: string, email: string }>
 * }>} Validated respondent keys and display metadata.
 */
async function loadAssignedRespondents(respondentKeys) {
    if (respondentKeys.length === 0) {
        return { validRespondentKeys: [], assignedRespondents: [] }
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
        if (userData.activeDeveloper !== true) {
            console.warn(`Skipping non-developer assigned respondent "${userDoc.id}".`)
            continue
        }

        const email = userData.email.trim().toLowerCase()

        validRespondentKeys.push(userDoc.id)
        assignedRespondents.push({
            name: formatDisplayName(userData.nameFirst, userData.nameLast),
            email
        })
    }

    return { validRespondentKeys, assignedRespondents }
}


/**
 * Queries pending offerings for the active semester and collection group,
 * formatted as "SUBJECT CODE-SECTION: Course Name" grouped by professorKey.
 *
 * @param {string} currentSemesterKey - Active semester document key.
 * @param {string} collectionGroup - Target collection group identifier.
 * @param {Set<string>} targetProfessorKeys - Professors included in this batch.
 * @returns {Promise<Map<string, string[]>>} Map of professorKey to formatted offering strings.
 */
async function loadPendingOfferingsByProfessor(currentSemesterKey, collectionGroup, targetProfessorKeys) {
    const periodsSnap = await db.collection("periods")
        .where("collectionGroup", "==", collectionGroup)
        .get()
    const matchingTermKeys = new Set(periodsSnap.docs.map(doc => doc.id))

    if (matchingTermKeys.size === 0) {
        return new Map()
    }

    const offeringsSnap = await db.collection("offerings")
        .where("semesterKey", "==", currentSemesterKey)
        .where("statusKey", "in", PENDING_STATUS_KEYS)
        .get()

    const relevantOfferings = offeringsSnap.docs
        .map(doc => doc.data() || {})
        .filter(data =>
            matchingTermKeys.has(data.termKey) &&
            targetProfessorKeys.has(data.professorKey)
        )

    if (relevantOfferings.length === 0) {
        return new Map()
    }

    const coursesSnap = await db.collection("courses").get()
    const courseNames = new Map()
    for (const doc of coursesSnap.docs) {
        const course = doc.data() || {}
        courseNames.set(`${course.subjectKey}|${course.courseCode}`, course.name || "")
    }

    const byProfessor = new Map()
    for (const offering of relevantOfferings) {
        const codeLabel = `${offering.subjectKey} ${offering.courseCode}-${offering.sectionCodeKey}`
        const courseName = courseNames.get(`${offering.subjectKey}|${offering.courseCode}`)
        const formatted = courseName ? `${codeLabel}: ${courseName}` : codeLabel

        if (!byProfessor.has(offering.professorKey)) {
            byProfessor.set(offering.professorKey, [])
        }
        byProfessor.get(offering.professorKey).push(formatted)
    }

    return byProfessor
}


/**
 * Sends syllabus reminders to a batch of professors, creating a standalone
 * email-tickets document per reminder using semesterKey-based ticket lifetime.
 *
 * Blocks developer accounts from emailing non-developers and dispatches one
 * batch summary email from no-reply@syllabye.org.
 *
 * @param {Object} request - Firebase callable request object.
 * @returns {Promise<{
 *     results: Array<{ professorName: string, professorEmail: string, ticketKey: string|null, status: string, error: string|null }>,
 *     notification: { skipped: boolean, successfulRecipients: string[], failedRecipients: string[] }
 * }>} Per-professor results and summary notification outcome.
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
    const isDeveloperCaller = adminData.activeDeveloper === true

    if (!adminEmail) {
        throw new HttpsError(
            "failed-precondition",
            "Admin account does not have a valid email address."
        )
    }

    // 2. Validate payload (rejecting duplicate professorKeys in the same batch).
    const {
        professorKeys,
        collectionGroup,
        assignedRespondentKeys,
        extraNote
    } = validateReminderPayload(request.data)

    // 3. Read active semester key from Firebase Remote Config.
    const currentSemesterKey = await getCurrentSemesterKey()
    if (!currentSemesterKey) {
        throw new HttpsError(
            "failed-precondition",
            "Remote Config parameter currentSemesterKey is not configured."
        )
    }

    // 4. Load developer respondents and authoritative pending offerings.
    const [
        { validRespondentKeys, assignedRespondents },
        offeringsByProfessor
    ] = await Promise.all([
        loadAssignedRespondents(assignedRespondentKeys),
        loadPendingOfferingsByProfessor(currentSemesterKey, collectionGroup, new Set(professorKeys))
    ])

    // 5. Create a standalone ticket and send each professor's reminder independently.
    const results = []

    for (const professorKey of professorKeys) {
        let ticketKey = null
        let professorName = professorKey
        let professorEmail = ""

        try {
            // 5A. Load the target professor user document and verify their email address.
            const professorRef = db.collection("users").doc(professorKey)
            const professorSnap = await professorRef.get()

            if (!professorSnap.exists) {
                results.push(errorResult(
                    professorKey,
                    "",
                    null,
                    `Professor user document "${professorKey}" was not found`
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
                    professorName || professorKey,
                    "",
                    null,
                    `Professor user document "${professorKey}" has no valid email address`
                ))
                continue
            }

            // 5B. Hard safeguard: developer accounts may only email other developers.
            if (isDeveloperCaller && professorData.activeDeveloper !== true) {
                results.push(errorResult(
                    professorName || professorKey,
                    professorEmail,
                    null,
                    "Developer accounts can only send reminders to other developers."
                ))
                continue
            }

            // 5C. Confirm the professor has pending offerings in this collection group.
            const offerings = offeringsByProfessor.get(professorKey) || []
            if (offerings.length === 0) {
                results.push(errorResult(
                    professorName || professorKey,
                    professorEmail,
                    null,
                    "No pending offerings found for this professor in the selected collection period."
                ))
                continue
            }

            // 5D. Create a standalone email-tickets document (expires when semesterKey !== currentSemesterKey).
            const ticketRef = db.collection("email-tickets").doc()
            ticketKey = ticketRef.id

            await ticketRef.set({
                assignedRespondentKeys: validRespondentKeys,
                collectionGroup,
                createdAt: Timestamp.now(),
                createdBy: adminDoc.id,
                professorKey,
                semesterKey: currentSemesterKey
            })

            // 5E. Render reminder, compose raw MIME, archive .eml, and create PENDING message metadata.
            const replyAddress = `${ticketKey}${REPLY_DOMAIN}`
            const { subject, text, html } = renderTemplate("syllabusReminder", {
                professorName,
                professorEmail,
                senderName: adminName,
                offerings,
                appUrl: APP_URL,
                ticketKey,
                extraNote
            })

            const messageId = `<${randomUUID()}${REPLY_DOMAIN}>`
            const rawEmailBuffer = composeRawEmail({
                from: REMINDER_FROM_ADDRESS,
                fromName: formatSenderDisplayName(adminName),
                to: professorEmail,
                replyTo: replyAddress,
                subject,
                text,
                html,
                messageId,
                entityRefId: ticketKey
            })
            const messageKey = hashEmailBuffer(rawEmailBuffer)

            await uploadRawEmailToStorage(rawEmailBuffer, ticketKey, messageKey)
            // Uses Firestore create() so duplicate messageKeys never overwrite existing records.
            await createEmailMessageRecord({
                ticketKey,
                messageKey,
                messageId,
                senderEmail: adminEmail,
                senderKey: adminDoc.id,
                status: "PENDING"
            })

            // 5F. Send via SESv2 (updates message status to SUCCESS/ERROR) and record batch result.
            const delivery = await broadcastTicketEmail({
                ticketKey,
                messageKey,
                recipientEmails: [professorEmail],
                rawEmailBuffer,
                ...awsConfig
            })

            results.push({
                professorName: professorName || professorEmail,
                professorEmail,
                ticketKey,
                status: delivery.status,
                error: delivery.status === "ERROR" ? "Failed to deliver email" : null
            })
        } catch (error) {
            console.error(
                `Failed to create ticket or send reminder for professor "${professorKey}":`,
                error
            )
            results.push(errorResult(
                professorName || professorKey,
                professorEmail,
                ticketKey,
                error?.message || "Unexpected error while processing ticket"
            ))
        }
    }

    // 6. Send one non-ticket batch summary email to the admin and developer respondents.
    const summaryRecipients = [
        ...new Set(
            [
                adminEmail,
                ...assignedRespondents.map(respondent => respondent.email)
            ].filter(Boolean)
        )
    ]

    // sendNoticeEmail suppresses automated senders and catches per-recipient errors without throwing.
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

    return { results, notification }
})
