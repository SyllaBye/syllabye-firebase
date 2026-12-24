const { HttpsError } = require("firebase-functions/v2/https")

const ALLOWED_STATUSES = new Set(["PENDING", "SUCCESS", "DENIED", "ERROR"])

/**
 * Builds a trimmed display name from first and last name fields.
 *
 * @param {*} nameFirst - User's first name field.
 * @param {*} nameLast - User's last name field.
 * @returns {string} Combined display name, or empty string when absent.
 */
function formatDisplayName(nameFirst, nameLast) {
    const first = typeof nameFirst === "string" ? nameFirst.trim() : ""
    const last = typeof nameLast === "string" ? nameLast.trim() : ""
    return [first, last].filter(Boolean).join(" ")
}

/**
 * Normalizes a string array of course offerings.
 *
 * @param {*} offerings - Candidate offerings array.
 * @param {string} fieldLabel - Label used in validation error messages.
 * @param {Object} [options]
 * @param {boolean} [options.optional=false] - When true, null/undefined returns [].
 * @returns {string[]} Trimmed, non-empty offering labels.
 */
function normalizeOfferings(offerings, fieldLabel, { optional = false } = {}) {
    if (optional && (offerings === undefined || offerings === null)) {
        return []
    }

    if (!Array.isArray(offerings)) {
        throw new HttpsError("invalid-argument", `${fieldLabel} must be an array of strings.`)
    }

    const normalized = []
    for (const offering of offerings) {
        if (typeof offering !== "string") {
            throw new HttpsError("invalid-argument", `${fieldLabel} must contain only strings.`)
        }

        const trimmed = offering.trim()
        if (trimmed) {
            normalized.push(trimmed)
        }
    }

    return normalized
}

/**
 * Evaluates a ticket snapshot's expiresAt timestamp against the current time.
 *
 * @param {Object} ticket - Firestore ticket document snapshot (has .data()).
 * @returns {"OPEN"|"EXPIRED"|"INVALID"} Expiration status of the ticket.
 */
function getTicketExpirationStatus(ticket) {
    const expiresAt = ticket?.data?.()?.expiresAt
    if (!expiresAt || typeof expiresAt.toMillis !== "function") {
        return "INVALID"
    }

    return Date.now() > expiresAt.toMillis() ? "EXPIRED" : "OPEN"
}

module.exports = {
    ALLOWED_STATUSES,
    formatDisplayName,
    normalizeOfferings,
    getTicketExpirationStatus
}
