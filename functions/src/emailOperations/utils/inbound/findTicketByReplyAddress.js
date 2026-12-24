const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()


/**
 * Error thrown when no email ticket document matches a reply address ticket key.
 */
class TicketNotFoundError extends Error {
    /**
     * @param {string} ticketKey - The ticket key extracted from the reply address.
     */
    constructor(ticketKey) {
        super(`No ticket found for ticket key "${ticketKey}".`)
        this.name = "TicketNotFoundError"
        this.ticketKey = ticketKey
    }
}


/**
 * Finds the ticket associated with the given reply address.
 *
 * Extracts the ticketKey from "{ticketKey}{replyDomain}" and fetches
 * the corresponding document directly from the email-tickets collection.
 *
 * @param {string} replyAddress - The reply address (e.g. "{ticketKey}@reply.syllabye.org").
 * @param {string} replyDomain - The expected reply domain suffix (e.g. "@reply.syllabye.org").
 * @returns {Promise<Object>} The matching ticket document snapshot (has .id and .data()).
 * @throws {TicketNotFoundError} If no matching ticket document exists.
 * @throws {Error} If the reply address or reply domain is invalid.
 */
async function findTicketByReplyAddress(replyAddress, replyDomain) {
    // 1. Validate the untrusted reply address input.
    if (typeof replyAddress !== "string" || !replyAddress.trim()) {
        throw new Error("A valid reply address is required.")
    }

    // 2. Validate the domain and extract the ticketKey (preserving local-part case
    //    in case ticketKeys are case-sensitive Firestore document IDs).
    const trimmedReplyAddress = replyAddress.trim()
    const normalizedReplyDomain = replyDomain.trim().toLowerCase()

    if (!trimmedReplyAddress.toLowerCase().endsWith(normalizedReplyDomain)) {
        throw new Error(`Reply address "${trimmedReplyAddress}" does not end with "${normalizedReplyDomain}".`)
    }

    const ticketKey = trimmedReplyAddress.slice(0, -normalizedReplyDomain.length)

    if (!ticketKey || ticketKey.includes("/")) {
        throw new Error(`Invalid ticket key extracted from reply address "${trimmedReplyAddress}".`)
    }

    // 3. Fetch the ticket document directly by ID.
    const ticketDoc = await db.collection("email-tickets").doc(ticketKey).get()

    // 4. Ensure the ticket exists.
    if (!ticketDoc.exists) {
        throw new TicketNotFoundError(ticketKey)
    }

    // 5. Return the matching ticket document snapshot.
    return ticketDoc
}

module.exports = {
    TicketNotFoundError,
    findTicketByReplyAddress
}
