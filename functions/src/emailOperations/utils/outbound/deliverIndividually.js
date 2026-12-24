const { sendRawEmailViaSes } = require("./sendRawEmailViaSes.js")


/**
 * Normalizes and deduplicates an array of email addresses while preserving order.
 *
 * @param {string[]} recipientEmails - Raw recipient email addresses.
 * @returns {string[]} Deduplicated lowercase trimmed email addresses.
 */
function normalizeRecipientEmails(recipientEmails) {
    const seen = new Set()
    const normalized = []

    for (const email of recipientEmails) {
        if (typeof email !== "string") {
            continue
        }

        const clean = email.trim().toLowerCase()
        if (!clean || seen.has(clean)) {
            continue
        }

        seen.add(clean)
        normalized.push(clean)
    }

    return normalized
}


/**
 * Sends one SESv2 request per recipient using Promise.allSettled so a single
 * failed or bounced address never blocks the remaining recipients.
 *
 * @param {Object} params
 * @param {string[]} params.recipientEmails - Recipient email addresses.
 * @param {string} params.fromAddress - Verified SES sender email address.
 * @param {function(string): (Buffer|Uint8Array|Promise<Buffer|Uint8Array>)} params.buildRawEmail - Per-recipient raw MIME builder.
 * @param {string} params.awsRegion - AWS region hosting the SES identity.
 * @param {Object|string} params.accessKeyId - Firebase secret or string containing AWS access key ID.
 * @param {Object|string} params.secretAccessKey - Firebase secret or string containing AWS secret access key.
 * @param {function(string, *): void} [params.onFailure] - Optional callback invoked on per-recipient failure.
 * @param {string} [params.emptyWarning] - Optional warning message logged when no valid recipients remain.
 * @returns {Promise<{ successfulRecipients: string[], failedRecipients: string[] }>} Partitioned results.
 */
async function deliverIndividually({
    recipientEmails,
    fromAddress,
    buildRawEmail,
    awsRegion,
    accessKeyId,
    secretAccessKey,
    onFailure,
    emptyWarning
}) {
    // 1. Deduplicate and normalize recipient addresses once.
    const uniqueRecipients = normalizeRecipientEmails(recipientEmails)

    if (uniqueRecipients.length === 0) {
        if (emptyWarning) {
            console.warn(emptyWarning)
        }
        return {
            successfulRecipients: [],
            failedRecipients: []
        }
    }

    // 2. Send individually so failures stay isolated per recipient.
    const results = await Promise.allSettled(
        uniqueRecipients.map(async recipientEmail => {
            const rawEmailBuffer = await buildRawEmail(recipientEmail)
            return sendRawEmailViaSes({
                rawEmailBuffer,
                fromAddress,
                recipientEmail,
                awsRegion,
                accessKeyId,
                secretAccessKey
            })
        })
    )

    // 3. Partition outcomes into succeeded and failed lists.
    const successfulRecipients = []
    const failedRecipients = []

    results.forEach((result, index) => {
        const recipientEmail = uniqueRecipients[index]
        if (result.status === "fulfilled") {
            successfulRecipients.push(recipientEmail)
        } else {
            failedRecipients.push(recipientEmail)
            if (typeof onFailure === "function") {
                onFailure(recipientEmail, result.reason)
            }
        }
    })

    return {
        successfulRecipients,
        failedRecipients
    }
}

module.exports = {
    normalizeRecipientEmails,
    deliverIndividually
}
