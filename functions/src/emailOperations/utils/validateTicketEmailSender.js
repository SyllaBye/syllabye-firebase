const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()


/**
 * Validates whether the given sender email belongs to a user authorized
 * to reply to the ticket (professorKey or assignedRespondentKeys).
 *
 * Skips any referenced user documents that do not exist.
 *
 * @param {string} senderEmail - The email address of the inbound sender.
 * @param {Object} ticket - The ticket Firestore document snapshot (has .id and .data()).
 * @returns {Promise<{ allowed: boolean, senderKey: string | null }>} Authorization result.
 * @throws {Error} If the sender email or ticket snapshot is invalid.
 */
async function validateTicketEmailSender(senderEmail, ticket) {
    // 1. Validate inputs.
    if (typeof senderEmail !== "string" || !senderEmail.trim()) {
        throw new Error("A valid sender email is required.")
    }

    const ticketData = ticket?.data?.()
    if (!ticketData) {
        throw new Error("A valid ticket document snapshot is required.")
    }

    // 2. Normalize the sender email for comparison.
    const normalizedSender = senderEmail.trim().toLowerCase()

    // 3. Collect unique allowed user document IDs from the ticket.
    const assignedRespondentKeys = Array.isArray(ticketData.assignedRespondentKeys)
        ? ticketData.assignedRespondentKeys
        : []

    const allowedUserKeys = [
        ...new Set(
            [ticketData.professorKey, ...assignedRespondentKeys]
                .filter(key => typeof key === "string" && key.trim())
                .map(key => key.trim())
        )
    ]

    if (allowedUserKeys.length === 0) {
        return { allowed: false, senderKey: null }
    }

    // 4. Fetch all referenced user documents in a single batch read.
    const userRefs = allowedUserKeys.map(key => db.collection("users").doc(key))
    const userDocs = await db.getAll(...userRefs)

    // 5. Find a matching user document by normalized email, skipping missing docs.
    for (const userDoc of userDocs) {
        if (!userDoc.exists) {
            console.warn(
                `Ticket "${ticket.id}" references missing user document "${userDoc.id}".`
            )
            continue
        }

        const userEmail = userDoc.data()?.email
        if (typeof userEmail === "string" && userEmail.trim().toLowerCase() === normalizedSender) {
            return { allowed: true, senderKey: userDoc.id }
        }
    }

    // 6. No authorized user matched the sender email.
    return { allowed: false, senderKey: null }
}

module.exports = {
    validateTicketEmailSender
}
