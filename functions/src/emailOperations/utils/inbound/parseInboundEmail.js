const PostalMime = require("postal-mime")

const UNSAFE_HEADER_KEYS = new Set(["__proto__", "constructor", "prototype"])


/**
 * Normalizes attachment content to a Buffer when PostalMime returns binary data.
 *
 * @param {ArrayBuffer | ArrayBufferView | string} content - Raw attachment content.
 * @returns {Buffer | string} Normalized attachment content.
 */
function normalizeAttachmentContent(content) {
    if (Buffer.isBuffer(content)) {
        return content
    }

    if (content instanceof ArrayBuffer) {
        return Buffer.from(content)
    }

    if (ArrayBuffer.isView(content)) {
        return Buffer.from(content.buffer, content.byteOffset, content.byteLength)
    }

    return content
}


/**
 * Extracts metadata, bodies, attachments, and headers from a raw MIME email.
 *
 * @param {Buffer} emailBuffer - The original raw email contents.
 * @returns {Promise<Object>} Parsed inbound email object.
 * @throws {Error} If the email buffer is invalid or the sender is missing.
 */
async function parseInboundEmail(emailBuffer) {
    // 1. Validate the input.
    if (!Buffer.isBuffer(emailBuffer)) {
        throw new Error("A valid email Buffer is required.")
    }

    // 2. Parse the raw email using PostalMime.
    const email = await PostalMime.parse(emailBuffer)

    // 3. Extract and validate the sender address and optional display name.
    const sender = email.from?.address?.trim().toLowerCase()
    const senderName = typeof email.from?.name === "string" ? email.from.name.trim() : ""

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

    // 7. Build a lowercase-keyed plain object of headers (joining duplicate values).
    const headers = {}
    if (Array.isArray(email.headers)) {
        for (const header of email.headers) {
            if (!header || typeof header.key !== "string") {
                continue
            }

            const key = header.key.trim().toLowerCase()
            if (!key || UNSAFE_HEADER_KEYS.has(key)) {
                continue
            }

            const value = typeof header.value === "string"
                ? header.value
                : String(header.value ?? "")

            if (Object.prototype.hasOwnProperty.call(headers, key)) {
                headers[key] = headers[key] ? `${headers[key]}, ${value}` : value
            } else {
                headers[key] = value
            }
        }
    }

    // 8. Normalize attachments while preserving metadata and binary Buffer content.
    const attachments = Array.isArray(email.attachments)
        ? email.attachments.map(attachment => ({
            filename: attachment.filename || null,
            mimeType: attachment.mimeType || "application/octet-stream",
            content: normalizeAttachmentContent(attachment.content),
            contentId: attachment.contentId ?? null,
            disposition: attachment.disposition || null
        }))
        : []

    // 9. Return the parsed email payload.
    return {
        sender,
        senderName,
        recipients,
        subject: email.subject || "",
        messageId: email.messageId || null,
        inReplyTo: email.inReplyTo || null,
        references,
        sentAt: sentAt && !isNaN(sentAt.getTime()) ? sentAt : null,
        text: typeof email.text === "string" ? email.text : "",
        html: typeof email.html === "string" ? email.html : "",
        attachments,
        headers
    }
}

module.exports = {
    parseInboundEmail
}
