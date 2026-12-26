const { onCall, HttpsError } = require("firebase-functions/v2/https")
const { requireAdmin } = require("#utils/authorization.js")

const { APP_URL } = require("./config.js")
const { renderTemplate } = require("./templates/index.js")
const { formatDisplayName } = require("./utils/shared/reminderHelpers.js")


/**
 * Validates preview payload fields from the Email Center preview modal.
 *
 * @param {*} data - Incoming callable request.data payload.
 * @returns {{
 *     professorName: string,
 *     offerings: string[],
 *     extraNote: string
 * }} Normalized preview template inputs.
 */
function validatePreviewPayload(data) {
    if (data !== undefined && data !== null && (typeof data !== "object" || Array.isArray(data))) {
        throw new HttpsError("invalid-argument", "Preview payload must be an object.")
    }

    const payload = data || {}

    if (payload.professorName !== undefined && typeof payload.professorName !== "string") {
        throw new HttpsError("invalid-argument", "professorName must be a string.")
    }

    if (payload.offerings !== undefined && !Array.isArray(payload.offerings)) {
        throw new HttpsError("invalid-argument", "offerings must be an array of strings.")
    }

    if (payload.extraNote !== undefined && typeof payload.extraNote !== "string") {
        throw new HttpsError("invalid-argument", "extraNote must be a string.")
    }

    return {
        professorName: payload.professorName ?? "",
        offerings: Array.isArray(payload.offerings)
            ? payload.offerings.map(item => String(item ?? ""))
            : [],
        extraNote: payload.extraNote ?? ""
    }
}


/**
 * Renders the syllabusReminder email template on demand for the Email Center
 * preview modal so admins see the exact subject and body produced by the backend.
 *
 * @param {Object} request - Firebase callable request object.
 * @returns {Promise<{ subject: string, text: string, html: string }>} Rendered email content.
 */
exports.previewSyllabusReminder = onCall(async (request) => {
    // 1. Restrict template previewing to active admins and capture sender display name.
    const adminDoc = await requireAdmin(request)
    const adminData = adminDoc.data() || {}
    const senderName = formatDisplayName(adminData.nameFirst, adminData.nameLast)

    // 2. Validate incoming preview parameters at the callable boundary.
    const {
        professorName,
        offerings,
        extraNote
    } = validatePreviewPayload(request.data)

    // 3. Render the unified syllabusReminder template (minimal HTML + plain-text fallback).
    return renderTemplate("syllabusReminder", {
        professorName,
        senderName,
        offerings,
        appUrl: APP_URL,
        extraNote
    })
})
