
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getStorage } from "firebase-admin/storage";
import { getFirestore } from "firebase-admin/firestore";

import { scoreSyllabusAgainstOffering } from "./ai/scoreSyllabusAgainstOffering.js";
import { convertDocxToPdf } from "#utils/convertDocxToPdf.js";
import { extractFirstPageFromPdf } from "#utils/extractFirstPageFromPdf.js";
import { requireAdminOrAssignedProfessor } from "#utils/authorization.js";
import { GEMINI_API_KEY } from "#config/secrets.js";
import { getServerConfig } from "#config/remoteConfig.js";


const SUPPORTED_TYPES = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/**
 * Validates that a syllabus file matches the offering associated with
 * its syllabi-metadata Firestore document.
 *
 * @param {Object} data
 * @param {string} data.syllabusMetadataKey - ID of the syllabi-metadata Firestore document.
 *
 * @returns {Object} Response
 * @returns {boolean} returns.success - Whether the request succeeded.
 * @returns {Object} returns.results - Syllabus matching confidence scores.
 * @returns {number} returns.results.subjectCodeMatches
 * @returns {number} returns.results.courseCodeMatches
 * @returns {number} returns.results.sectionCodeMatches
 * @returns {number} returns.results.academicTermMatches
 * @returns {number} returns.results.professorMatches
 * @returns {number} returns.results.isSyllabus - Confidence that the document is a university course syllabus.
 */
export const scoreSyllabusOfferingMatch = onCall(
    {
        timeoutSeconds: 120,
        memory: "1GiB",
        secrets: [GEMINI_API_KEY],
    },
    async (request) => {
        // 1. Require authentication.
        const authId = request.auth?.uid;

        if (!authId) {
            throw new HttpsError("unauthenticated", "Unauthorized: No auth ID found in request.");
        }

        // 2. Validate the request data.
        const { syllabusMetadataKey } = request.data ?? {};

        if (
            typeof syllabusMetadataKey !== "string" || !syllabusMetadataKey.trim()
        ) {
            throw new HttpsError("invalid-argument", "A valid syllabusMetadataKey is required.");
        }

        const db = getFirestore();

        // 3. Retrieve the syllabus metadata document.
        const metadataRef = db
            .collection("syllabi-metadata")
            .doc(syllabusMetadataKey);

        const metadataSnapshot = await metadataRef.get();

        if (!metadataSnapshot.exists) {
            throw new HttpsError("not-found", "Syllabus metadata document not found.");
        }

        const { offeringKey } = metadataSnapshot.data();

        if (typeof offeringKey !== "string" || !offeringKey.trim()) {
            throw new HttpsError("failed-precondition", "Syllabus metadata is missing a valid offeringKey.");
        }

        // 4. Retrieve the associated offering document.
        const offeringSnapshot = await db
            .collection("offerings")
            .doc(offeringKey)
            .get();

        if (!offeringSnapshot.exists) {
            throw new HttpsError("not-found", "Associated offering document not found.");
        }

        const {
            courseCode,
            sectionCodeKey,
            subjectKey,
            professorKey,
            semesterKey,
        } = offeringSnapshot.data();

        // Authorize before fetching Storage files or calling Gemini.
        await requireAdminOrAssignedProfessor(request, professorKey);

        // 5. Retrieve the associated professor and semester documents.
        const [professorSnapshot, semesterSnapshot] = await Promise.all([
            db.collection("users").doc(professorKey).get(),
            db.collection("semesters").doc(semesterKey).get(),
        ]);

        if (!professorSnapshot.exists || !semesterSnapshot.exists) {
            throw new HttpsError("not-found", "Associated professor or semester document not found.");
        }

        const { nameFirst, nameLast } = professorSnapshot.data();
        const { name: academicTerm } = semesterSnapshot.data();

        // 6. Construct the expected offering information.
        const expectedOfferingData = {
            academicTerm,
            subjectCode: subjectKey,
            courseCode,
            sectionCode: sectionCodeKey,
            professorNameFirst: nameFirst,
            professorNameLast: nameLast,
        };

        // 7. Retrieve the syllabus document from Firebase Storage.
        const storagePath = `offerings/${offeringKey}/${syllabusMetadataKey}`;
        const file = getStorage().bucket().file(storagePath);

        let metadata;

        try {
            [metadata] = await file.getMetadata();
        } catch {
            throw new HttpsError("not-found", "Syllabus document not found.");
        }

        // 8. Validate the document type.
        if (!SUPPORTED_TYPES.has(metadata.contentType)) {
            throw new HttpsError("invalid-argument", "Only PDF and DOCX documents are currently supported.");
        }

        // 9. Download the document.
        const [buffer] = await file.download();

        // 10. Convert DOCX documents to PDF.
        let pdfBuffer = buffer;

        if (metadata.contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
            try {
                pdfBuffer = await convertDocxToPdf(buffer);
            } catch (error) {
                console.error("Failed to convert DOCX to PDF:", error);
                throw new HttpsError("internal", "Failed to convert the uploaded document to PDF.");
            }
        }

        // 11. Extract the first page of the PDF.
        const firstPageBuffer = await extractFirstPageFromPdf(pdfBuffer);

        // 12. Send the first page to the AI processing implementation.
        const { syllabusMatchingModel } = await getServerConfig();

        const results = await scoreSyllabusAgainstOffering(
            firstPageBuffer,
            "application/pdf",
            expectedOfferingData,
            GEMINI_API_KEY.value(),
            syllabusMatchingModel
        );

        // 13. Return the results to the client.
        return { results };
    }
);
