const { HttpsError } = require("firebase-functions/v2/https")
const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()

/**
 * Checks whether a Firestore users document represents an active SyllaBye user.
 *
 * @param {Object} userData - Firestore users document data.
 * @returns {boolean} True when the user holds an active professor or admin role.
 */
function isActiveUser(userData) {
    return userData?.activeProfessor === true || userData?.activeAdmin === true
}

/**
 * Checks whether a Firebase Auth UID is linked to an active developer account.
 *
 * @param {string|undefined} authUid - Firebase Auth UID from request.auth.
 * @returns {Promise<boolean>} True if linked to a user with activeDeveloper === true.
 */
async function isActiveDeveloper(authUid) {
    if (!authUid) {
        return false
    }

    const userAuthSnap = await db.collection("user-auth").doc(authUid).get()
    if (!userAuthSnap.exists) {
        return false
    }

    const userSnap = await db.collection("users").doc(userAuthSnap.data().user).get()
    return userSnap.exists && userSnap.data()?.activeDeveloper === true
}

/**
 * Retrieves the users document associated with a Firebase Auth UID.
 */
async function getUserDocument(authId) {
    const userAuthDoc = await db.collection("user-auth").doc(authId).get()

    if (!userAuthDoc.exists) {
        throw new HttpsError(
            "failed-precondition",
            "User account has not been associated with a Syllabye account."
        )
    }

    const userId = userAuthDoc.data().user
    const userDoc = await db.collection("users").doc(userId).get()

    if (!userDoc.exists) { // Invariant Check: this should never run
        throw new HttpsError("internal", "Data integrity violation: user-auth references a nonexistent users document.")
    }

    return userDoc
}

/**
 * Ensures the caller is an active professor.
 */
async function requireProfessor(request) {
    const authId = request.auth?.uid
    if (!authId) {throw new HttpsError("unauthenticated", "Authentication required.")}

    const userDoc = await getUserDocument(authId)
    if (userDoc.data().activeProfessor !== true) {throw new HttpsError("permission-denied", "Professor access required.")}

    return userDoc
}

/**
 * Ensures the caller is an active admin.
 */
async function requireAdmin(request) {
    const authId = request.auth?.uid
    if (!authId) {throw new HttpsError("unauthenticated", "Authentication required.")}

    const userDoc = await getUserDocument(authId);
    if (userDoc.data().activeAdmin !== true) {throw new HttpsError("permission-denied", "Admin access required.");}

    return userDoc
}

/**
 * Ensures the caller is either an active admin or the active professor
 * assigned to the target offering.
 *
 * @param {Object} request - Firebase callable request object.
 * @param {string|null|undefined} assignedProfessorKey - Offering's professorKey field.
 * @returns {Promise<FirebaseFirestore.DocumentSnapshot>} The caller's users document snapshot.
 */
async function requireAdminOrAssignedProfessor(request, assignedProfessorKey) {
    const authId = request.auth?.uid
    if (!authId) {
        throw new HttpsError("unauthenticated", "Authentication required.")
    }

    const userDoc = await getUserDocument(authId)
    const userData = userDoc.data() || {}
    const isAdmin = userData.activeAdmin === true
    const isAssignedProfessor = (
        userData.activeProfessor === true &&
        Boolean(assignedProfessorKey) &&
        userDoc.id === assignedProfessorKey
    )

    if (!isAdmin && !isAssignedProfessor) {
        throw new HttpsError(
            "permission-denied",
            "Admin access or assigned professor access is required."
        )
    }

    return userDoc
}


module.exports = {
    isActiveUser,
    isActiveDeveloper,
    getUserDocument,
    requireProfessor,
    requireAdmin,
    requireAdminOrAssignedProfessor
}