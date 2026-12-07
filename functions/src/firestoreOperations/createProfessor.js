
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore");
const { requireAdmin } = require("../utils/authorization");

const db = getFirestore();

exports.createProfessor = onCall(async (request) => {

    await requireAdmin(request);

    const { nameFirst, nameLast, email } = request.data ?? {};

    const firstName = String(nameFirst ?? "").trim();
    const lastName = String(nameLast ?? "").trim();
    const normalizedEmail = String(email ?? "").trim().toLowerCase();

    if (!firstName || !lastName || !normalizedEmail) {
        throw new HttpsError(
            "invalid-argument",
            "First name, last name, and email are required."
        );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
        throw new HttpsError(
            "invalid-argument",
            "Please enter a valid email address."
        );
    }

    // Check whether this professor already exists
    const existingProfessor = await db
        .collection("users")
        .where("email", "==", normalizedEmail)
        .get();

    if (!existingProfessor.empty) {
        throw new HttpsError(
            "already-exists",
            "A professor with this email already exists."
        );
    }

    // Create the professor in the existing users collection
    const professorRef = db.collection("users").doc();

    const professorData = {
        nameFirst: firstName,
        nameLast: lastName,
        email: normalizedEmail,
        activeProfessor: true,
    };

    await professorRef.create(professorData);

    return {
        id: professorRef.id,
        fields: professorData,
    };
});
