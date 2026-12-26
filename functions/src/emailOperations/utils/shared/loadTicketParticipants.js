const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()


/**
 * Loads and normalizes the professor and assigned respondent user records
 * referenced by a ticket document snapshot in a single Firestore batch read.
 *
 * @param {Object} ticket - The ticket Firestore document snapshot (has .id and .data()).
 * @returns {Promise<{
 *     professor: { key: string, email: string, nameFirst: string, nameLast: string } | null,
 *     respondents: Array<{ key: string, email: string, nameFirst: string, nameLast: string }>,
 *     allParticipants: Array<{ key: string, email: string, nameFirst: string, nameLast: string }>,
 *     missingUserKeys: string[]
 * }>} Normalized participant records and any missing user document IDs.
 * @throws {Error} If the ticket document snapshot is invalid.
 */
async function loadTicketParticipants(ticket) {
    // 1. Validate the ticket snapshot and read its data.
    const ticketData = ticket?.data?.()
    if (!ticketData) {
        throw new Error("A valid ticket document snapshot is required.")
    }

    // 2. Extract and deduplicate valid user document IDs from the ticket.
    const professorKey = typeof ticketData.professorKey === "string" && ticketData.professorKey.trim()
        ? ticketData.professorKey.trim()
        : null

    const createdBy = typeof ticketData.createdBy === "string" && ticketData.createdBy.trim()
        ? ticketData.createdBy.trim()
        : null

    const rawRespondentKeys = Array.isArray(ticketData.assignedRespondentKeys)
        ? ticketData.assignedRespondentKeys
        : []

    const respondentKeys = [
        ...new Set(
            [createdBy, ...rawRespondentKeys]
                .filter(key => typeof key === "string" && key.trim())
                .map(key => key.trim())
        )
    ]

    const uniqueUserKeys = [
        ...new Set([
            ...(professorKey ? [professorKey] : []),
            ...respondentKeys
        ])
    ]

    if (uniqueUserKeys.length === 0) {
        return {
            professor: null,
            respondents: [],
            allParticipants: [],
            missingUserKeys: []
        }
    }

    // 3. Fetch all referenced user documents in a single batch read.
    const userRefs = uniqueUserKeys.map(key => db.collection("users").doc(key))
    const userDocs = await db.getAll(...userRefs)

    // 4. Normalize existing user documents and record any missing IDs.
    const participantMap = new Map()
    const missingUserKeys = []

    for (const userDoc of userDocs) {
        if (!userDoc.exists) {
            console.warn(
                `Ticket "${ticket.id}" references missing user document "${userDoc.id}".`
            )
            missingUserKeys.push(userDoc.id)
            continue
        }

        const data = userDoc.data() || {}
        const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : ""
        if (!email) {
            console.warn(
                `User document "${userDoc.id}" referenced by ticket "${ticket.id}" has no valid email.`
            )
        }

        participantMap.set(userDoc.id, {
            key: userDoc.id,
            email,
            nameFirst: typeof data.nameFirst === "string" ? data.nameFirst.trim() : "",
            nameLast: typeof data.nameLast === "string" ? data.nameLast.trim() : ""
        })
    }

    // 5. Build structured return arrays deduplicated by user key.
    const professor = professorKey ? (participantMap.get(professorKey) || null) : null
    const respondents = respondentKeys
        .map(key => participantMap.get(key))
        .filter(Boolean)

    const allParticipantsMap = new Map()
    if (professor) {
        allParticipantsMap.set(professor.key, professor)
    }
    for (const respondent of respondents) {
        if (!allParticipantsMap.has(respondent.key)) {
            allParticipantsMap.set(respondent.key, respondent)
        }
    }

    return {
        professor,
        respondents,
        allParticipants: [...allParticipantsMap.values()],
        missingUserKeys
    }
}

module.exports = {
    loadTicketParticipants
}
