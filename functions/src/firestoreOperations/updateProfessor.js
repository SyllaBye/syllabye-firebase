
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore");
const { requireAdmin } = require("../utils/authorization");

const db = getFirestore();

exports.updateProfessor = onCall(async (request) => {

    await requireAdmin(request);

    const {
        professorId,
        nameFirst,
        nameLast,
        email,
        activeProfessor,
    } = request.data ?? {};

    const firstName = String(nameFirst ?? "").trim();
    const lastName = String(nameLast ?? "").trim();
    const normalizedEmail = String(email ?? "").trim().toLowerCase();

    if (!professorId || !firstName || !lastName || !normalizedEmail) {
        throw new HttpsError(
            "invalid-argument",
            "Professor ID, first name, last name, and email are required."
        );
    }

    if (typeof activeProfessor !== "boolean") {
        throw new HttpsError(
            "invalid-argument",
            "Professor status must be true or false."
        );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
        throw new HttpsError(
            "invalid-argument",
            "Please enter a valid email address."
        );
    }

    const professorRef = db.collection("users").doc(professorId);

    const professorSnapshot = await professorRef.get();

    if (!professorSnapshot.exists) {
        throw new HttpsError(
            "not-found",
            "Professor could not be found."
        );
    }

    // Check that another professor isn't already using this email
    const existingProfessor = await db
        .collection("users")
        .where("email", "==", normalizedEmail)
        .get();

    const duplicate = existingProfessor.docs.find(
        (doc) => doc.id !== professorId
    );

    if (duplicate) {
        throw new HttpsError(
            "already-exists",
            "Another professor already uses this email."
        );
    }

    // Update the existing professor without changing their document ID
    const professorData = {
        nameFirst: firstName,
        nameLast: lastName,
        email: normalizedEmail,
        activeProfessor,
    };

    await professorRef.update(professorData);

    return {
        id: professorId,
        fields: professorData,
    };
});
