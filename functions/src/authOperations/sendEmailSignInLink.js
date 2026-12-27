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
 * Throws `not-found` when no active SyllaBye user matches the email address.
 * Signed-in developers are blocked from triggering links to non-developers.
 *
 * @param {Object} request - Firebase callable request object.
 * @param {Object} request.data - Callable payload.
 * @param {string} request.data.email - Target email address from the Login page.
 * @returns {Promise<{ sent: boolean }>} Generic completion indicator.
 */
exports.sendEmailSignInLink = onCall({
    secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY]
}, async (request) => {
    // 1. Validate boundary input.
    const requestData = request.data
    if (!requestData || typeof requestData !== "object" || Array.isArray(requestData)) {
        throw new HttpsError("invalid-argument", "Request payload must be an object.")
    }

    const requestedEmail = typeof requestData.email === "string"
        ? requestData.email.trim().toLowerCase()
        : ""

    if (!requestedEmail) {
        throw new HttpsError("invalid-argument", "A valid email address is required.")
    }

    // 2. Resolve the target active user document.
    const matchingUsersSnapshot = await db.collection("users")
        .where("email", "==", requestedEmail)
        .get()
    const activeUserDoc = matchingUsersSnapshot.docs.find(doc => isActiveUser(doc.data()))
    if (!activeUserDoc) {
        throw new HttpsError(
            "not-found",
            "No active SyllaBye account was found for that email address. Please use the email where you received your SyllaBye reminder email."
        )
    }

    const targetUserData = activeUserDoc.data() || {}
    const targetEmail = typeof targetUserData.email === "string"
        ? targetUserData.email.trim().toLowerCase()
        : ""
    if (!targetEmail) {
        throw new HttpsError(
            "not-found",
            "No active SyllaBye account was found for that email address. Please use the email where you received your SyllaBye reminder email."
        )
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
