const { getFirestore } = require("firebase-admin/firestore")
const { ALLOWED_STATUSES } = require("./reminderHelpers.js")

const db = getFirestore()


/**
 * Updates delivery tracking fields on an existing email message record at
 * email-tickets/{ticketKey}/messages/{messageKey}.
 *
 * @param {Object} params
 * @param {string} params.ticketKey - The parent ticket document ID.
 * @param {string} params.messageKey - The message document ID.
 * @param {string[]} params.successfulRecipients - Recipient email addresses that succeeded.
 * @param {string[]} params.failedRecipients - Recipient email addresses that failed.
 * @param {string} params.status - One of "PENDING", "SUCCESS", "DENIED", or "ERROR".
 * @returns {Promise<void>}
 * @throws {Error} If any input is invalid or the Firestore update fails.
 */
async function updateEmailMessageDelivery({
    ticketKey,
    messageKey,
    successfulRecipients,
    failedRecipients,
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

    // 3. Update delivery outcome fields on the message record.
    await messageRef.update({
        failedRecipients,
        status,
        successfulRecipients
    })
}

module.exports = {
    updateEmailMessageDelivery
}
