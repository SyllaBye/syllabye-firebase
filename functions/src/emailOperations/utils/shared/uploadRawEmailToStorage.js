const { getStorage } = require("firebase-admin/storage")

const storage = getStorage()


/**
 * Uploads a raw email Buffer to Firebase Storage at
 * "email-tickets/{ticketKey}/{messageKey}.eml".
 *
 * If the file already exists (e.g., from an SNS retry), the upload is skipped
 * and the existing storage path is returned.
 *
 * @param {Buffer} emailBuffer - The original raw email contents.
 * @param {string} ticketKey - The ticket document ID.
 * @param {string} messageKey - The deterministic message document ID.
 * @returns {Promise<string>} The Firebase Storage path of the archived email.
 * @throws {Error} If any input is invalid.
 */
async function uploadRawEmailToStorage(emailBuffer, ticketKey, messageKey) {
    // 1. Build the deterministic Storage path.
    const storagePath = `email-tickets/${ticketKey.trim()}/${messageKey.trim()}.eml`
    const file = storage.bucket().file(storagePath)

    // 2. Skip uploading if the file already exists (idempotent on SNS retry).
    const [exists] = await file.exists()
    if (exists) {
        console.log(`Raw email already exists at "${storagePath}". Skipping upload.`)
        return storagePath
    }

    // 3. Upload the raw MIME email to Firebase Storage.
    await file.save(emailBuffer, {
        contentType: "message/rfc822",
        resumable: false
    })

    // 4. Return the Storage path.
    return storagePath
}

module.exports = {
    uploadRawEmailToStorage
}
