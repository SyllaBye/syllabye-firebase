import { onRequest } from "firebase-functions/v2/https";
import { PDFDocument } from "pdf-lib";
import { scoreSyllabusAgainstOffering } from "./ai/scoreSyllabusAgainstOffering.js";
import { GEMINI_API_KEY } from "#config/secrets.js";


/**
 * DEVELOPER TESTING ONLY — NOT FOR USE BY THE CLIENT OR END USERS.
 *
 * Tests syllabus matching against a specified Gemini model.
 * Intended for developers to evaluate model behavior and compare models.
 *
 * @param {Object} data
 * @param {string} data.fileBase64 - Base64-encoded PDF file.
 * @param {Object} data.expectedOfferingData - Expected offering information.
 * @param {string} data.expectedOfferingData.academicTerm
 * @param {string} data.expectedOfferingData.subjectCode
 * @param {string} data.expectedOfferingData.courseCode
 * @param {string} data.expectedOfferingData.sectionCode
 * @param {string} data.expectedOfferingData.professorNameFirst
 * @param {string} data.expectedOfferingData.professorNameLast
 * @param {string} data.model - Gemini model ID to use for evaluation.
 *
 * @returns {Object} Response
 * @returns {boolean} returns.success - Whether the request succeeded.
 * @returns {string} returns.model - Gemini model ID used for evaluation.
 * @returns {Object} returns.results - Syllabus matching confidence scores.
 * @returns {number} returns.results.subjectCodeMatches
 * @returns {number} returns.results.courseCodeMatches
 * @returns {number} returns.results.sectionCodeMatches
 * @returns {number} returns.results.academicTermMatches
 * @returns {number} returns.results.professorMatches
 * @returns {number} returns.results.isSyllabus - Confidence that the document is a university course syllabus.
 */
export const testScoreSyllabusAgainstOffering = onRequest(
    {
        invoker: "private",
        timeoutSeconds: 120,
        memory: "1GiB",
        secrets: [GEMINI_API_KEY],
    },
    async (request, response) => {
        const { fileBase64, expectedOfferingData, model } = request.body;

        if (typeof model !== "string" || !model.trim()) {
            return response.status(400).json({
                success: false,
                error: "A valid model ID is required.",
            });
        }

        const buffer = Buffer.from(fileBase64, "base64");
        const firstPageBuffer = await extractFirstPage(buffer);

        const results = await scoreSyllabusAgainstOffering(
            firstPageBuffer,
            "application/pdf",
            expectedOfferingData,
            GEMINI_API_KEY.value(),
            model.trim()
        );

        response.json({
            success: true,
            model: model.trim(),
            results,
        });
    }
);

async function extractFirstPage(buffer) {
    const sourcePdf = await PDFDocument.load(buffer);
    const firstPagePdf = await PDFDocument.create();

    const [firstPage] = await firstPagePdf.copyPages(sourcePdf, [0]);

    firstPagePdf.addPage(firstPage);

    return Buffer.from(await firstPagePdf.save());
}