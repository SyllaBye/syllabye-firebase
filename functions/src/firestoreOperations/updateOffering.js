const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore");
const { requireAdmin } = require("#utils/authorization.js");

const db = getFirestore();

exports.updateOffering = onCall(async (request) => {
    await requireAdmin(request);

    const { offeringId, professorKey, statusKey } = request.data;
    const offeringRef = db.collection("offerings").doc(offeringId);

    const offeringSnapshot = await offeringRef.get();
    if (!offeringSnapshot.exists) {
        throw new HttpsError("not-found", "Offering not found");
    }

    const updates = {};

    if (professorKey !== undefined) {
        updates.professorKey = professorKey;
    }
    if (statusKey !== undefined) {
        updates.statusKey = statusKey;
    }

    await offeringRef.update(updates);

    return { success: true };
});