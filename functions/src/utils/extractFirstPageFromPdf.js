const { PDFDocument } = require("pdf-lib");

/**
 * Extracts the first page of a PDF document.
 *
 * @param {Buffer} buffer - The contents of the source PDF.
 * @returns {Promise<Buffer>} A PDF buffer containing only the first page.
 * @throws {Error} If the PDF is invalid or contains no pages.
 */
async function extractFirstPageFromPdf(buffer) {
    const sourcePdf = await PDFDocument.load(buffer);
    const firstPagePdf = await PDFDocument.create();

    const [firstPage] = await firstPagePdf.copyPages(sourcePdf, [0]);

    firstPagePdf.addPage(firstPage);

    return Buffer.from(await firstPagePdf.save());
}

module.exports = { extractFirstPageFromPdf };