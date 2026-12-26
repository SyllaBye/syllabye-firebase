const { onCall, HttpsError } = require("firebase-functions/v2/https")
const { getFirestore } = require("firebase-admin/firestore")
const { getAuth } = require("firebase-admin/auth")
const {
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY
} = require("#config/secrets.js")

const {
    AWS_REGION,
    SYSTEM_FROM_ADDRESS,
    SUPPORT_EMAIL,
    APP_URL
} = require("../emailOperations/config.js")
const { sendNoticeEmail } = require("../emailOperations/utils/outbound/sendNoticeEmail.js")
const { isActiveUser, isActiveDeveloper } = require("#utils/authorization.js")

const db = getFirestore()
const awsConfig = {
    awsRegion: AWS_REGION,
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY
}


/**
 * Generates a Firebase one-time sign-in link and emails it via verified AWS
 * SESv2 (no-reply@syllabye.org).
 *
 * Accepts either `{ email }` (from the public Login page) or `{ userKey }`
 * (from the authenticated UnauthorizedAccess lookup card). Unknown emails
 * return `{ sent: true }` to avoid account enumeration. Signed-in developers
 * are blocked from triggering links to non-developers.
 *
 * @param {Object} request - Firebase callable request object.
 * @param {Object} request.data - Callable payload (provide exactly one of email or userKey).
 * @param {string} [request.data.email] - Email address for public Login page requests.
 * @param {string} [request.data.userKey] - Firestore users doc ID for authenticated lookup requests.
 * @returns {Promise<{ sent: boolean }>} Generic completion indicator.
 */
exports.sendEmailSignInLink = onCall({
    secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY]
}, async (request) => {
    // 1. Validate mutually exclusive boundary inputs.
    const requestData = request.data
    if (!requestData || typeof requestData !== "object" || Array.isArray(requestData)) {
        throw new HttpsError("invalid-argument", "Request payload must be an object.")
    }

    const requestedEmail = typeof requestData.email === "string"
        ? requestData.email.trim().toLowerCase()
        : ""
    const requestedUserKey = typeof requestData.userKey === "string"
        ? requestData.userKey.trim()
        : ""

    if ((!requestedEmail && !requestedUserKey) || (requestedEmail && requestedUserKey)) {
        throw new HttpsError(
            "invalid-argument",
            "Provide exactly one of email or userKey."
        )
    }

    if (requestedUserKey && !request.auth?.uid) {
        throw new HttpsError("unauthenticated", "Authentication required to send by userKey.")
    }

    if (requestedUserKey && requestedUserKey.includes("/")) {
        throw new HttpsError("invalid-argument", "Invalid userKey.")
    }

    // 2. Resolve the target active user document.
    let targetUserData = null
    if (requestedUserKey) {
        const targetUserSnapshot = await db.collection("users").doc(requestedUserKey).get()
        if (!targetUserSnapshot.exists || !isActiveUser(targetUserSnapshot.data())) {
            throw new HttpsError("not-found", "No active SyllaBye user found.")
        }
        targetUserData = targetUserSnapshot.data() || {}
    } else {
        const matchingUsersSnapshot = await db.collection("users")
            .where("email", "==", requestedEmail)
            .get()
        const activeUserDoc = matchingUsersSnapshot.docs.find(doc => isActiveUser(doc.data()))
        if (!activeUserDoc) {
            return { sent: true }
        }
        targetUserData = activeUserDoc.data() || {}
    }

    const targetEmail = typeof targetUserData.email === "string"
        ? targetUserData.email.trim().toLowerCase()
        : ""
    if (!targetEmail) {
        return { sent: true }
    }

    // 3. Hard safeguard: signed-in developer accounts may only email other developers.
    if (await isActiveDeveloper(request.auth?.uid) && targetUserData.activeDeveloper !== true) {
        throw new HttpsError(
            "permission-denied",
            "Developer accounts can only send sign-in links to other developers."
        )
    }

    // 4. Generate the Firebase one-time link pointing to /auth/email-link.
    const continueUrl = `${APP_URL}/auth/email-link?email=${encodeURIComponent(targetEmail)}`
    const signInUrl = await getAuth().generateSignInWithEmailLink(targetEmail, {
        url: continueUrl,
        handleCodeInApp: true
    })

    // 5. Dispatch the branded sign-in email via SESv2.
    const emailDeliveryResult = await sendNoticeEmail({
        templateName: "emailSignInLink",
        templateData: {
            signInUrl,
            supportEmail: SUPPORT_EMAIL
        },
        recipientEmails: [targetEmail],
        fromAddress: SYSTEM_FROM_ADDRESS,
        ...awsConfig
    })

    if (emailDeliveryResult.failedRecipients.length > 0) {
        throw new HttpsError("internal", "Failed to deliver sign-in link email.")
    }

    return { sent: true }
})
