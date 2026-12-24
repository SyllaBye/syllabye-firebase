const AUTOMATED_SENDER_SUBSTRINGS = [
    "mailer-daemon@",
    "postmaster@",
    "no-reply@",
    "noreply@"
]

const AUTOMATED_LOCAL_PART_SUBSTRINGS = [
    "bounce",
    "auto-reply"
]

const AUTOMATED_PRECEDENCE_VALUES = new Set([
    "bulk",
    "junk",
    "list",
    "auto_reply"
])


/**
 * Reads a header value case-insensitively from a plain headers object.
 *
 * @param {Object} headers - Email headers object.
 * @param {string} targetName - Lowercase header name to look up.
 * @returns {*} Matching header value, or undefined if absent.
 */
function getHeader(headers, targetName) {
    if (!headers || typeof headers !== "object") {
        return undefined
    }

    for (const [key, value] of Object.entries(headers)) {
        if (key.trim().toLowerCase() === targetName && value !== undefined && value !== null) {
            return value
        }
    }

    return undefined
}


/**
 * Determines whether an inbound email is automated (bounce, daemon,
 * mailing list, out-of-office, or auto-reply) to avoid reply loops.
 *
 * @param {Object} params - Inbound email sender and headers.
 * @param {string} params.sender - Sender email address.
 * @param {Object<string, string>} [params.headers] - Email headers object.
 * @returns {boolean} True if the email appears to be automated.
 */
function isAutomatedEmail({ sender, headers } = {}) {
    // 1. Treat an empty or missing sender as automated.
    const normalizedSender = typeof sender === "string" ? sender.trim().toLowerCase() : ""
    if (!normalizedSender) {
        return true
    }

    // 2. Check known automated sender addresses and local-part markers.
    const localPart = normalizedSender.split("@")[0]
    if (
        AUTOMATED_SENDER_SUBSTRINGS.some(pattern => normalizedSender.includes(pattern)) ||
        AUTOMATED_LOCAL_PART_SUBSTRINGS.some(pattern => localPart.includes(pattern))
    ) {
        return true
    }

    // 3. Check Auto-Submitted header (any non-empty value other than "no").
    const autoSubmitted = String(getHeader(headers, "auto-submitted") ?? "").trim().toLowerCase()
    if (autoSubmitted && autoSubmitted !== "no") {
        return true
    }

    // 4. Check Precedence header against bulk/auto-reply values.
    const precedence = String(getHeader(headers, "precedence") ?? "").trim().toLowerCase()
    if (precedence && AUTOMATED_PRECEDENCE_VALUES.has(precedence)) {
        return true
    }

    // 5. Check X-Autoreply (truthy) and X-Auto-Response-Suppress (present).
    const xAutoreply = getHeader(headers, "x-autoreply")
    if (typeof xAutoreply === "string" ? xAutoreply.trim() : Boolean(xAutoreply)) {
        return true
    }

    return getHeader(headers, "x-auto-response-suppress") !== undefined
}

module.exports = {
    isAutomatedEmail
}
