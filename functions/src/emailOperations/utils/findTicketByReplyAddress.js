const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()


/**
 * Finds the ticket associated with the given reply address.
 *
 * Queries the email-tickets collection for a document whose replyAddress
 * field matches the given reply address (case-insensitive).
 *
 * @param {string} replyAddress - The reply address (e.g. "ticket-...@reply.syllabye.org").
 * @returns {Promise<Object>} The matching ticket document snapshot (has .id and .data()).
 * @throws {Error} If the reply address is invalid or no ticket matches.
 */
async function findTicketByReplyAddress(replyAddress) {
    // 1. Validate the reply address.
    if (typeof replyAddress !== "string" || !replyAddress.trim()) {
        throw new Error("A valid reply address is required.")
    }

    // 2. Normalize the reply address for the Firestore lookup.
    const normalizedReplyAddress = replyAddress.trim().toLowerCase()

    // 3. Query the email-tickets collection by replyAddress.
    const snapshot = await db.collection("email-tickets").where("replyAddress", "==", normalizedReplyAddress).get()

    // 4. Ensure exactly one ticket matches.
    if (snapshot.empty) {
        throw new Error(`No ticket found for reply address "${normalizedReplyAddress}".`)
    }

    if (snapshot.size > 1) {
        throw new Error(`Multiple tickets found for reply address "${normalizedReplyAddress}".`)
    }

    // 5. Return the matching ticket document snapshot.
    return snapshot.docs[0]
}

module.exports = {
    findTicketByReplyAddress
}
