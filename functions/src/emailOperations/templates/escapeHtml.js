/**
 * Escapes special HTML characters in a dynamic value so it can be safely
 * interpolated into HTML text nodes and double- or single-quoted attributes.
 *
 * @param {*} value - The value to escape. Null and undefined become an empty string.
 * @returns {string} The HTML-escaped string.
 */
function escapeHtml(value) {
    // 1. Normalize nullish inputs and coerce non-strings safely.
    if (value === null || value === undefined) {
        return ""
    }

    const str = String(value)

    // 2. Escape the five HTML-significant characters.
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

/**
 * Converts plain text into HTML paragraphs, escaping all HTML characters and
 * turning single line breaks into <br> elements and blank lines into separate <p> elements.
 *
 * @param {*} text - Plain-text content to render safely as HTML paragraphs.
 * @returns {string} Safe HTML string of <p> elements, or an empty string if blank.
 */
function textToHtmlParagraphs(text) {
    // 1. Return empty string for nullish or blank input.
    if (text === null || text === undefined) {
        return ""
    }

    const normalized = String(text)
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .trim()

    if (!normalized) {
        return ""
    }

    // 2. Split on blank lines to form paragraphs.
    const paragraphs = normalized
        .split(/\n{2,}/)
        .map(paragraph => paragraph.trim())
        .filter(paragraph => paragraph.length > 0)

    // 3. Escape HTML and convert single line breaks inside each paragraph to <br>.
    return paragraphs
        .map(paragraph => {
            const escaped = escapeHtml(paragraph).replace(/\n/g, "<br>")
            return `<p style="margin:0 0 12px 0;">${escaped}</p>`
        })
        .join("\n")
}

module.exports = {
    escapeHtml,
    textToHtmlParagraphs
}
