import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getStorage } from "firebase-admin/storage";
import { scoreSyllabusAgainstOffering } from "./ai/scoreSyllabusAgainstOffering.js";
import { convertDocxToPdf } from "#utils/convertDocxToPdf.js";
import { extractFirstPageFromPdf } from "#utils/extractFirstPageFromPdf.js";
import { GEMINI_API_KEY } from "#config/secrets.js";
import { getServerConfig } from "#config/remoteConfig.js";


const SUPPORTED_TYPES = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/**
 * Validates that a syllabus file's Storage path matches
 * the expected offering information.
 *
 * @param {Object} data
 * @param {string} data.offeringId - Firestore offering document ID.
 * @param {string} data.syllabusId - Syllabus document ID.
 * @param {Object} data.expectedOfferingData - Expected offering information.
 * @param {string} data.expectedOfferingData.academicTerm
 * @param {string} data.expectedOfferingData.subjectCode
 * @param {string} data.expectedOfferingData.courseCode
 * @param {string} data.expectedOfferingData.sectionCode
 * @param {string} data.expectedOfferingData.professorNameFirst
 * @param {string} data.expectedOfferingData.professorNameLast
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
            throw new HttpsError(
                "unauthenticated",
                "Unauthorized: No auth ID found in request."
            );
        }

        // 2. Validate the request data.
        const { offeringId, syllabusId, expectedOfferingData } = request.data ?? {};

        if (
            typeof offeringId !== "string" || !offeringId.trim() ||
            typeof syllabusId !== "string" || !syllabusId.trim() ||
            !expectedOfferingData
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Provide valid offeringId, syllabusId, and expectedOfferingData."
            );
        }

        // 3. Validate expected offering information.
        const requiredOfferingFields = [
            "academicTerm",
            "subjectCode",
            "courseCode",
            "sectionCode",
            "professorNameFirst",
            "professorNameLast",
        ];

        if (
            typeof expectedOfferingData !== "object" ||
            Array.isArray(expectedOfferingData) ||
            requiredOfferingFields.some(
                field =>
                    typeof expectedOfferingData[field] !== "string" ||
                    !expectedOfferingData[field].trim()
            )
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Missing or invalid expected offering data."
            );
        }

        const storagePath = `offerings/${offeringId}/${syllabusId}`;

        // 4. Retrieve the document from Firebase Storage.
        const file = getStorage().bucket().file(storagePath);

        let metadata;

        try {
            [metadata] = await file.getMetadata();
        } catch {
            throw new HttpsError("not-found", "Syllabus document not found.");
        }

        // 5. Validate the document type.
        if (!SUPPORTED_TYPES.has(metadata.contentType)) {
            throw new HttpsError(
                "invalid-argument",
                "Only PDF and DOCX documents are currently supported."
            );
        }

        // 6. Download the document.
        const [buffer] = await file.download();

        // 7. Convert DOCX documents to PDF.
        let pdfBuffer = buffer;

        if (
            metadata.contentType ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
            try {
                pdfBuffer = await convertDocxToPdf(buffer);
            } catch (error) {
                console.error("Failed to convert DOCX to PDF:", error);

                throw new HttpsError(
                    "internal",
                    "Failed to convert the uploaded document to PDF."
                );
            }
        }

        // 8. Extract the first page of the PDF.
        const firstPageBuffer = await extractFirstPageFromPdf(pdfBuffer);

        // 9. Send the first page to the AI processing implementation.
        const { syllabusMatchingModel } = await getServerConfig();

        const results = await scoreSyllabusAgainstOffering(
            firstPageBuffer,
            "application/pdf",
            expectedOfferingData,
            GEMINI_API_KEY.value(),
            syllabusMatchingModel
        );

        // 10. Return the results to the client.
        return {
            success: true,
            results,
        };
    }
);
