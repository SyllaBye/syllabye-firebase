const PostalMime = require("postal-mime")


/**
 * Extracts email metadata from a raw MIME email.
 *
 * @param {Buffer} emailBuffer - The original raw email contents.
 * @returns {Promise<Object>} Parsed email metadata.
 * @throws {Error} If the email buffer is invalid or the sender is missing.
 */
async function parseEmailMetadata(emailBuffer) {
    // 1. Validate the input.
    if (!Buffer.isBuffer(emailBuffer)) {
        throw new Error("A valid email Buffer is required.")
    }

    // 2. Parse the raw email using PostalMime.
    const email = await PostalMime.parse(emailBuffer)

    // 3. Extract and validate the sender address.
    const sender = email.from?.address?.trim().toLowerCase()

    if (!sender) {
        throw new Error("The email does not contain a valid sender address.")
    }

    // 4. Extract recipient addresses from To, Cc, and Bcc headers.
    const extractAddresses = (addresses = []) => {
        return addresses.flatMap(address => {
            if (address.address) {
                return [address.address.trim().toLowerCase()]
            }

            if (Array.isArray(address.group)) {
                return extractAddresses(address.group)
            }

            return []
        })
    }

    const recipients = [
        ...extractAddresses(email.to),
        ...extractAddresses(email.cc),
        ...extractAddresses(email.bcc)
    ]

    // 5. Parse the sent date.
    const sentAt = email.date ? new Date(email.date) : null

    // 6. Normalize the References header into an array.
    const references = email.references
        ? email.references.split(/\s+/).filter(Boolean)
        : []

    // 7. Return only the metadata needed by the email reflector.
    return {
        sender,
        recipients,
        subject: email.subject || "",
        messageId: email.messageId || null,
        inReplyTo: email.inReplyTo || null,
        references,
        sentAt: sentAt && !isNaN(sentAt.getTime()) ? sentAt : null
    }
}

module.exports = {
    parseEmailMetadata
}