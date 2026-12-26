const { GoogleAuth } = require("google-auth-library");
const FormData = require("form-data");

const GOTENBERG_URL = "https://syllabus-document-converter-556619147073.us-central1.run.app/";
const REQUEST_TIMEOUT = 60_000;

const auth = new GoogleAuth();

let gotenbergClientPromise = null;

async function getGotenbergClient() {
    if (!gotenbergClientPromise) {
        gotenbergClientPromise = auth.getIdTokenClient(
            GOTENBERG_URL,
        );
    }

    return gotenbergClientPromise;
}

/**
 * Converts an entire DOCX document into a PDF.
 *
 * Sends the DOCX document to the private Gotenberg Cloud Run service,
 * which uses LibreOffice to perform the conversion. Authentication is
 * handled automatically using Google Cloud Application Default Credentials.
 *
 * @param {Buffer} docxBuffer - The contents of the DOCX file.
 * @returns {Promise<Buffer>} A PDF buffer containing the entire document.
 * @throws {TypeError} If docxBuffer is not a Buffer.
 * @throws {Error} If the buffer is empty or the conversion fails.
 */
async function convertDocxToPdf(docxBuffer) {
    if (!Buffer.isBuffer(docxBuffer)) {
        throw new TypeError("docxBuffer must be a Buffer.");
    }

    if (docxBuffer.length === 0) {
        throw new Error("Cannot convert an empty DOCX buffer.");
    }

    const client = await getGotenbergClient();

    const form = new FormData();

    form.append("files", docxBuffer, {
        filename: "syllabus.docx",
        contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    const url = `${GOTENBERG_URL.replace(/\/+$/, "")}/forms/libreoffice/convert`;

    try {
        const response = await client.request({
            url,
            method: "POST",
            data: form,
            headers: form.getHeaders(),
            responseType: "arraybuffer",
            timeout: REQUEST_TIMEOUT,
        });

        const pdfBuffer = Buffer.from(response.data);

        if (pdfBuffer.subarray(0, 5).toString() !== "%PDF-") {
            throw new Error(
                "Gotenberg returned an invalid PDF response.",
            );
        }

        return pdfBuffer;
    } catch (error) {
        const status = error.response?.status;

        let details = error.message;

        if (error.response?.data) {
            details = Buffer.from(
                error.response.data,
            ).toString("utf8").slice(0, 500);
        }

        throw new Error(
            `DOCX conversion failed${status ? ` (${status})` : ""}: ${details}`,
        );
    }
}

module.exports = { convertDocxToPdf };
