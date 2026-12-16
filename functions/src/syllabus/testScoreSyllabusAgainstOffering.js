import { onRequest } from "firebase-functions/v2/https";
import { PDFDocument } from "pdf-lib";
import { scoreSyllabusAgainstOffering } from "./ai/scoreSyllabusAgainstOffering.js";
import { GEMINI_API_KEY } from "#config/secrets.js";


export const testScoreSyllabusAgainstOffering = onRequest(
    {
        invoker: "private",
        timeoutSeconds: 120,
        memory: "1GiB",
        secrets: [GEMINI_API_KEY],
    },
    async (request, response) => {
        const { fileBase64, expectedOfferingData } = request.body;

        const buffer = Buffer.from(fileBase64, "base64");
        const firstPageBuffer = await extractFirstPage(buffer);

        const results = await scoreSyllabusAgainstOffering(
            firstPageBuffer,
            "application/pdf",
            expectedOfferingData,
            GEMINI_API_KEY.value()
        );

        response.json({
            success: true,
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