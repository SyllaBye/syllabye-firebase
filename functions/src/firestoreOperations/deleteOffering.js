const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore")

const db = getFirestore()

exports.deleteOffering = onCall(async (request) => {
    const authId = request.auth?.uid
    if (!authId) {
        throw new HttpsError("unauthenticated", "Unauthorized: No auth ID found in request")
    }
    // TODO: Add authorization check (if applicable)
    // Recommended Authorization:
    // All admins

    const { offeringId } = request.data;
    const offeringRef = db.collection("offerings").doc(offeringId);

    const offeringSnapshot = await offeringRef.get();
    if (!offeringSnapshot.exists) {
        throw new HttpsError("not-found", "Offering not found");
    }

    await offeringRef.delete();

    return { success: true };
})