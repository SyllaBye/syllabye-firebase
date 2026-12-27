const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore")
const { requireAdmin } = require("#utils/authorization.js")

const db = getFirestore()

exports.deleteOffering = onCall(async (request) => {
    await requireAdmin(request)

    const { offeringId } = request.data;
    const offeringRef = db.collection("offerings").doc(offeringId);

    const offeringSnapshot = await offeringRef.get();
    if (!offeringSnapshot.exists) {
        throw new HttpsError("not-found", "Offering not found");
    }

    await offeringRef.delete();

    return { success: true };
})