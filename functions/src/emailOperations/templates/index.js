const { syllabusReminder } = require("./syllabusReminder.js")
const { reminderBatchSummary } = require("./reminderBatchSummary.js")
const { unauthorizedSender } = require("./unauthorizedSender.js")
const { ticketExpired } = require("./ticketExpired.js")
const { ticketNotFound } = require("./ticketNotFound.js")
const { processingError } = require("./processingError.js")

const TEMPLATE_MAP = {
    syllabusReminder,
    reminderBatchSummary,
    unauthorizedSender,
    ticketExpired,
    ticketNotFound,
    processingError
}

/**
 * Renders a named email template into subject, plain-text, and HTML content.
 *
 * @param {string} templateName - Name of the template to render.
 * @param {Object} [data={}] - Template input data passed to the renderer.
 * @returns {{ subject: string, text: string, html: string }} Rendered email content.
 */
function renderTemplate(templateName, data = {}) {
    // 1. Validate that templateName is a known template key.
    if (typeof templateName !== "string" || !Object.prototype.hasOwnProperty.call(TEMPLATE_MAP, templateName)) {
        const validNames = Object.keys(TEMPLATE_MAP).join(", ")
        throw new Error(`Unknown email template "${String(templateName)}". Valid templates: ${validNames}.`)
    }

    // 2. Dispatch to the pure template function.
    return TEMPLATE_MAP[templateName](data)
}

module.exports = {
    renderTemplate,
    syllabusReminder,
    reminderBatchSummary,
    unauthorizedSender,
    ticketExpired,
    ticketNotFound,
    processingError
}
