import { onRequest } from "firebase-functions/v2/https";
import { fileTypeFromBuffer } from "file-type";

import { scoreSyllabusAgainstOffering } from "./ai/scoreSyllabusAgainstOffering.js";
import { convertDocxToPdf } from "#utils/convertDocxToPdf.js";
import { extractFirstPageFromPdf } from "#utils/extractFirstPageFromPdf.js";
import { GEMINI_API_KEY } from "#config/secrets.js";


/**
 * DEVELOPER TESTING ONLY — NOT FOR USE BY THE CLIENT OR END USERS.
 *
 * Tests syllabus matching against a specified Gemini model.
 * Accepts PDF and DOCX documents, converting DOCX files to PDF before evaluation.
 * Intended for developers to evaluate model behavior and compare models.
 *
 * @param {Object} data
 * @param {string} data.fileBase64 - Base64-encoded PDF or DOCX file.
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

        // 1. Validate the requested Gemini model and uploaded document.
        if (typeof model !== "string" || !model.trim()) {
            return response.status(400).json({
                success: false,
                error: "A valid model ID is required.",
            });
        }

        if (typeof fileBase64 !== "string" || !fileBase64.trim()) {
            return response.status(400).json({
                success: false,
                error: "A valid base64-encoded document is required.",
            });
        }

        // 2. Decode the document and identify its file type.
        const buffer = Buffer.from(fileBase64, "base64");
        const fileType = await fileTypeFromBuffer(buffer);

        let pdfBuffer;

        if (fileType?.mime === "application/pdf") {
            pdfBuffer = buffer;
        } else if (fileType?.mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
            try {
                pdfBuffer = await convertDocxToPdf(buffer);
            } catch (error) {
                console.error("Failed to convert DOCX to PDF:", error);

                return response.status(500).json({
                    success: false,
                    error: "The uploaded DOCX document could not be converted to PDF.",
                });
            }
        } else {
            return response.status(400).json({
                success: false,
                error: "Only PDF and DOCX documents are supported.",
            });
        }

        // 3. Extract the first page so both formats follow the same evaluation pipeline.
        const firstPageBuffer = await extractFirstPageFromPdf(pdfBuffer);

        // 4. Evaluate the syllabus against the expected offering using the selected model.
        const results = await scoreSyllabusAgainstOffering(
            firstPageBuffer,
            "application/pdf",
            expectedOfferingData,
            GEMINI_API_KEY.value(),
            model.trim()
        );

        // 5. Return the evaluation results.
        return response.json({
            success: true,
            model: model.trim(),
            results,
        });
    }
);
