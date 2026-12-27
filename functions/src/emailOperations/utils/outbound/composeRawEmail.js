const { createMimeMessage } = require("mail-mime-builder")

const SAFE_MIME_TYPE_REGEX = /^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/


/**
 * Strips CR and LF characters from a header value to prevent header injection.
 *
 * @param {*} value - The raw header value.
 * @returns {string} The sanitized single-line header string.
 */
function sanitizeHeaderValue(value) {
    if (value === undefined || value === null) {
        return ""
    }

    return String(value).replace(/[\r\n]+/g, "").trim()
}


/**
 * Ensures a Message-ID token is wrapped in angle brackets.
 *
 * @param {*} value - The raw message identifier.
 * @returns {string} The sanitized angle-bracketed message ID, or empty string.
 */
function formatMessageId(value) {
    const clean = sanitizeHeaderValue(value)
    if (!clean) {
        return ""
    }

    return clean.startsWith("<") && clean.endsWith(">")
        ? clean
        : `<${clean.replace(/^<+|>+$/g, "")}>`
}


/**
 * Normalizes a References header from a string or array of strings.
 *
 * @param {string|string[]|undefined} references - One or more message IDs.
 * @returns {string} Space-separated angle-bracketed message IDs.
 */
function formatReferencesHeader(references) {
    const tokens = Array.isArray(references)
        ? references
        : typeof references === "string"
            ? references.split(/\s+/)
            : []

    return [...new Set(tokens.map(formatMessageId).filter(Boolean))].join(" ")
}


/**
 * Encodes a string or binary buffer as RFC-friendly base64 wrapped at 76 chars.
 *
 * @param {string|Buffer|Uint8Array} data - Content to encode.
 * @returns {string} Wrapped base64 string.
 */
function toWrappedBase64(data) {
    const buffer = typeof data === "string"
        ? Buffer.from(data, "utf8")
        : Buffer.isBuffer(data)
            ? data
            : Buffer.from(data.buffer, data.byteOffset, data.byteLength)

    return buffer.toString("base64").replace(/(.{76})/g, "$1\r\n")
}


/**
 * Sanitizes an attachment filename for Content-Type / Content-Disposition headers.
 *
 * @param {*} filename - Raw attachment filename.
 * @returns {string} Header-safe filename.
 */
function sanitizeFilename(filename) {
    const clean = sanitizeHeaderValue(filename)
        .replace(/["\\/;\r\n]/g, "_")
        .trim()

    return clean || "attachment"
}


/**
 * Composes a raw RFC 5322 MIME email Buffer via `mail-mime-builder`.
 *
 * @param {Object} params
 * @param {string} params.from - Sender email address.
 * @param {string} [params.fromName] - Optional sender display name.
 * @param {string|string[]} params.to - Recipient email address(es).
 * @param {string} [params.replyTo] - Optional Reply-To email address.
 * @param {string} [params.subject=""] - Email subject line.
 * @param {string} [params.messageId] - Optional Message-ID header value.
 * @param {string} [params.inReplyTo] - Optional In-Reply-To header value.
 * @param {string|string[]} [params.references] - Optional References header value(s).
 * @param {string} [params.entityRefId] - Optional X-Entity-Ref-ID header value to separate distinct email threads in clients like Gmail.
 * @param {string} [params.text] - Optional plain-text body.
 * @param {string} [params.html] - Optional HTML body.
 * @param {Array<Object>} [params.attachments=[]] - Optional attachments.
 * @returns {Buffer} UTF-8 Buffer containing the raw RFC 5322 MIME message.
 */
function composeRawEmail({
    from,
    fromName,
    to,
    replyTo,
    subject = "",
    messageId,
    inReplyTo,
    references,
    entityRefId,
    text,
    html,
    attachments = []
}) {
    // 1. Validate required inputs.
    const cleanFrom = sanitizeHeaderValue(from)
    if (!cleanFrom) {
        throw new Error("A valid 'from' email address is required.")
    }

    const toList = (Array.isArray(to) ? to : [to])
        .map(sanitizeHeaderValue)
        .filter(Boolean)

    if (toList.length === 0) {
        throw new Error("At least one valid 'to' email address is required.")
    }

    if (!Array.isArray(attachments)) {
        throw new Error("attachments must be an array.")
    }

    const hasText = typeof text === "string"
    const hasHtml = typeof html === "string"
    const hasAttachments = attachments.length > 0

    if (!hasText && !hasHtml && !hasAttachments) {
        throw new Error("Email must contain text, html, or at least one attachment.")
    }

    // 2. Populate sanitized message headers.
    const message = createMimeMessage()
    const cleanFromName = sanitizeHeaderValue(fromName)
    message.setSender(cleanFromName ? { name: cleanFromName, addr: cleanFrom } : cleanFrom)
    message.setTo(toList)
    message.setSubject(sanitizeHeaderValue(subject))

    const cleanReplyTo = sanitizeHeaderValue(replyTo)
    if (cleanReplyTo) {
        message.setReplyTo(cleanReplyTo)
    }

    const formattedMessageId = formatMessageId(messageId)
    if (formattedMessageId) {
        message.setHeader("Message-ID", formattedMessageId)
    }

    const formattedInReplyTo = formatMessageId(inReplyTo)
    if (formattedInReplyTo) {
        message.setHeader("In-Reply-To", formattedInReplyTo)
    }

    const formattedReferences = formatReferencesHeader(references)
    if (formattedReferences) {
        message.setHeader("References", formattedReferences)
    }

    const cleanEntityRefId = sanitizeHeaderValue(entityRefId)
    if (cleanEntityRefId) {
        message.setHeader("X-Entity-Ref-ID", cleanEntityRefId)
    }

    // 3. Add UTF-8 base64 body parts (handles text-only, html-only, and multipart/alternative).
    if (hasText) {
        message.addMessage({
            contentType: "text/plain",
            encoding: "base64",
            data: toWrappedBase64(text)
        })
    }

    if (hasHtml) {
        message.addMessage({
            contentType: "text/html",
            encoding: "base64",
            data: toWrappedBase64(html)
        })
    }

    // 4. Add any attachments (wraps message + attachments in multipart/mixed).
    for (const attachment of attachments) {
        const content = attachment?.content
        if (typeof content !== "string" && !Buffer.isBuffer(content) && !ArrayBuffer.isView(content)) {
            throw new Error("Attachment content must be a Buffer, Uint8Array, or string.")
        }

        const rawMimeType = sanitizeHeaderValue(attachment.mimeType || attachment.contentType)
        const contentType = SAFE_MIME_TYPE_REGEX.test(rawMimeType)
            ? rawMimeType
            : "application/octet-stream"

        const headers = {}
        const cleanContentId = formatMessageId(attachment.contentId)
        if (cleanContentId) {
            headers["Content-ID"] = cleanContentId
        }

        message.addAttachment({
            filename: sanitizeFilename(attachment.filename),
            contentType,
            data: toWrappedBase64(content),
            inline: attachment.disposition === "inline",
            headers
        })
    }

    // 5. Serialize with RFC 5322 CRLF line endings into a Buffer.
    const raw = message.asRaw().replace(/\r?\n/g, "\r\n")
    return Buffer.from(`${raw}\r\n`, "utf8")
}

module.exports = {
    composeRawEmail
}
