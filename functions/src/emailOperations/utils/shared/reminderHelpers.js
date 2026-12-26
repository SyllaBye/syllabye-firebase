const { getRemoteConfig } = require("firebase-admin/remote-config")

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
 * Sanitizes a sender name and formats it as a DMARC-safe display name for
 * reflected replies and reminders (e.g. "Alex Admin via SyllaBye").
 *
 * @param {*} rawName - Raw sender display name.
 * @returns {string} Formatted display name, falling back to "SyllaBye" when blank.
 */
function formatSenderDisplayName(rawName) {
    const safeName = typeof rawName === "string"
        ? rawName.replace(/[\x00-\x1F\x7F<>"]/g, " ").replace(/\s+/g, " ").trim()
        : ""
    return safeName ? `${safeName} via SyllaBye` : "SyllaBye"
}

/**
 * Reads the active semester document key from Firebase Remote Config.
 *
 * @returns {Promise<string>} Trimmed currentSemesterKey value, or empty string when unset.
 */
async function getCurrentSemesterKey() {
    const template = await getRemoteConfig().getTemplate()
    const rawValue = template.parameters?.currentSemesterKey?.defaultValue?.value
    return typeof rawValue === "string" ? rawValue.trim() : ""
}

/**
 * Checks whether a ticket belongs to the currently active semester.
 *
 * @param {Object} ticket - Firestore ticket document snapshot (has .data()).
 * @param {string} currentSemesterKey - Active semester key from Remote Config.
 * @returns {"OPEN"|"EXPIRED"|"INVALID"} Expiration status of the ticket.
 */
function getTicketExpirationStatus(ticket, currentSemesterKey) {
    const ticketSemesterKey = ticket?.data?.()?.semesterKey
    if (typeof ticketSemesterKey !== "string" || !ticketSemesterKey.trim()) {
        return "INVALID"
    }
    if (typeof currentSemesterKey !== "string" || !currentSemesterKey.trim()) {
        return "INVALID"
    }

    return ticketSemesterKey.trim() === currentSemesterKey.trim() ? "OPEN" : "EXPIRED"
}

module.exports = {
    ALLOWED_STATUSES,
    formatDisplayName,
    formatSenderDisplayName,
    getCurrentSemesterKey,
    getTicketExpirationStatus
}
