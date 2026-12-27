const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { requireAdminOrAssignedProfessor } = require("#utils/authorization.js");

const db = getFirestore();

exports.completeSyllabusMetadataReview = onCall(async (request) => {
    const authId = request.auth?.uid;
    if (!authId) {
        throw new HttpsError("unauthenticated", "Unauthorized: No auth ID found in request");
    }

    const { syllabusMetadataKey } = request.data;
    if (!syllabusMetadataKey) {
        throw new HttpsError("invalid-argument", `A "syllabusMetadataKey" must be given`);
    }


    // Retrieve syllabus metadata
    const metadataRef = db.collection("syllabi-metadata").doc(syllabusMetadataKey);
    const metadataSnapshot = await metadataRef.get();

    if (!metadataSnapshot.exists) {
        throw new HttpsError("not-found", "Syllabus metadata not found");
    }

    const { offeringKey } = metadataSnapshot.data();

    if (!offeringKey) {
        throw new HttpsError("failed-precondition", "Syllabus metadata is missing an offeringKey");
    }


    // Verify offering exists and caller is an admin or its assigned professor.
    const offeringRef = db.collection("offerings").doc(offeringKey);
    const offeringSnapshot = await offeringRef.get();
    if (!offeringSnapshot.exists) {
        throw new HttpsError("not-found", "Associated offering not found");
    }

    await requireAdminOrAssignedProfessor(request, offeringSnapshot.data()?.professorKey);

    // Update metadata and offering status
    const batch = db.batch();

    batch.update(metadataRef, {
        matchingReviewCompleted: true,
        matchingReviewCompletedAt: FieldValue.serverTimestamp()
    });

    batch.update(offeringRef, {
        statusKey: "PENDING_APPROVAL"
    });

    await batch.commit();

    return { success: true };
});