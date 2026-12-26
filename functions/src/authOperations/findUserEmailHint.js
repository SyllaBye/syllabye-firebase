const { onCall, HttpsError } = require("firebase-functions/v2/https")
const { getFirestore } = require("firebase-admin/firestore")
const { isActiveUser } = require("#utils/authorization.js")

const db = getFirestore()


/**
 * Masks the local portion of an email address while preserving enough characters
 * for a professor to recognize their own account (e.g. m***v@lewisu.edu).
 *
 * @param {string} email - Valid email address.
 * @returns {string} Masked email hint.
 */
function maskEmail(email) {
    const normalizedEmail = email.trim().toLowerCase()
    const atIndex = normalizedEmail.indexOf("@")
    if (atIndex <= 0) {
        return "***"
    }

    const localPart = normalizedEmail.slice(0, atIndex)
    const domainPart = normalizedEmail.slice(atIndex)

    if (localPart.length <= 2) {
        return `${localPart[0]}***${domainPart}`
    }

    return `${localPart[0]}***${localPart[localPart.length - 1]}${domainPart}`
}


/**
 * Looks up active SyllaBye users matching an exact first and last name
 * (case-insensitive) and returns masked email hints plus userKeys so users
 * can request a sign-in link without exposing raw addresses.
 *
 * @param {Object} request - Firebase callable request object.
 * @param {Object} request.data - Callable payload.
 * @param {string} request.data.nameFirst - First name to match (case-insensitive).
 * @param {string} request.data.nameLast - Last name to match (case-insensitive).
 * @returns {Promise<{ matches: Array<{ userKey: string, maskedEmail: string }> }>}
 */
exports.findUserEmailHint = onCall(async (request) => {
    // 1. Require Firebase Authentication so unauthenticated callers cannot query names.
    if (!request.auth?.uid) {
        throw new HttpsError("unauthenticated", "Authentication required.")
    }

    // 2. Validate and normalize name inputs at the boundary.
    const requestData = request.data
    if (!requestData || typeof requestData !== "object" || Array.isArray(requestData)) {
        throw new HttpsError("invalid-argument", "Request payload must be an object.")
    }

    const requestedFirstName = typeof requestData.nameFirst === "string"
        ? requestData.nameFirst.trim().toLowerCase()
        : ""
    const requestedLastName = typeof requestData.nameLast === "string"
        ? requestData.nameLast.trim().toLowerCase()
        : ""

    if (!requestedFirstName || !requestedLastName) {
        throw new HttpsError(
            "invalid-argument",
            "Both nameFirst and nameLast are required."
        )
    }

    // 3. Scan active users for exact case-insensitive name matches.
    const usersSnapshot = await db.collection("users").get()
    const matches = []

    for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data() || {}
        if (!isActiveUser(userData)) {
            continue
        }

        const userFirstName = typeof userData.nameFirst === "string"
            ? userData.nameFirst.trim().toLowerCase()
            : ""
        const userLastName = typeof userData.nameLast === "string"
            ? userData.nameLast.trim().toLowerCase()
            : ""
        const userEmail = typeof userData.email === "string"
            ? userData.email.trim().toLowerCase()
            : ""

        if (userFirstName === requestedFirstName && userLastName === requestedLastName && userEmail) {
            matches.push({
                userKey: userDoc.id,
                maskedEmail: maskEmail(userEmail)
            })
        }
    }

    return { matches }
})
