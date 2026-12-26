const { getFirestore, FieldValue } = require("firebase-admin/firestore")
const { ALLOWED_STATUSES } = require("./reminderHelpers.js")

const db = getFirestore()


/**
 * Creates a message metadata record under email-tickets/{ticketKey}/messages/{messageKey}.
 *
 * Uses Firestore create() so concurrent or retried SNS notifications cannot
 * overwrite an existing record. Leaves the parent ticket document untouched.
 *
 * @param {Object} params
 * @param {string} params.ticketKey - The parent ticket document ID.
 * @param {string} params.messageKey - The deterministic SHA-256 hex digest of the raw email bytes.
 * @param {string|null} params.messageId - The raw RFC Message-ID header, if present.
 * @param {string} params.senderEmail - The sender's email address.
 * @param {string|null} params.senderKey - The matching users document ID, or null if unrecognized.
 * @param {string} params.status - One of "PENDING", "SUCCESS", "DENIED", or "ERROR".
 * @returns {Promise<{ created: boolean }>} Whether a new message record was created.
 * @throws {Error} If any required input is invalid or Firestore fails for a non-duplicate reason.
 */
async function createEmailMessageRecord({
    ticketKey,
    messageKey,
    messageId = null,
    senderEmail,
    senderKey = null,
    status
}) {
    // 1. Validate status against the canonical set.
    if (!ALLOWED_STATUSES.has(status)) {
        throw new Error(`Invalid message status "${status}".`)
    }

    // 2. Build the message document reference.
    const messageRef = db
        .collection("email-tickets")
        .doc(ticketKey.trim())
        .collection("messages")
        .doc(messageKey.trim())

    // 3. Atomically create the message record (fails with ALREADY_EXISTS on duplicates).
    try {
        await messageRef.create({
            createdAt: FieldValue.serverTimestamp(),
            failedRecipients: [],
            messageId: typeof messageId === "string" && messageId.trim() ? messageId.trim() : null,
            senderEmail: senderEmail.trim().toLowerCase(),
            senderKey: senderKey ? senderKey.trim() : null,
            status,
            successfulRecipients: []
        })

        return { created: true }
    } catch (error) {
        if (error?.code === 6 || error?.code === "already-exists") {
            console.log(
                `Message record already exists at "email-tickets/${ticketKey.trim()}/messages/${messageKey.trim()}". Skipping creation.`
            )
            return { created: false }
        }

        throw error
    }
}

module.exports = {
    createEmailMessageRecord
}
