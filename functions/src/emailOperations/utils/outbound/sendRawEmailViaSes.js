const { SESv2Client, SendEmailCommand } = require("@aws-sdk/client-sesv2")


/**
 * Resolves a Firebase SecretParam or plain string credential to a non-empty string.
 *
 * @param {Object|string} credential - SecretParam object or plain string value.
 * @param {string} label - Credential label used in validation errors.
 * @returns {string} The resolved credential string.
 * @throws {Error} If the credential cannot be resolved to a non-empty string.
 */
function resolveCredential(credential, label) {
    const resolved = credential && typeof credential.value === "function"
        ? credential.value()
        : credential

    if (typeof resolved !== "string" || !resolved.trim()) {
        throw new Error(`A valid ${label} is required.`)
    }

    return resolved.trim()
}


/**
 * Sends a pre-composed RFC 5322 raw email through Amazon SESv2.
 *
 * @param {Object} params
 * @param {Buffer|Uint8Array} params.rawEmailBuffer - Complete RFC 5322 message bytes.
 * @param {string} params.fromAddress - Verified SES sender email address.
 * @param {string} params.recipientEmail - Envelope recipient email address.
 * @param {string} params.awsRegion - AWS region hosting the SES identity.
 * @param {Object|string} params.accessKeyId - Firebase secret or string containing AWS access key ID.
 * @param {Object|string} params.secretAccessKey - Firebase secret or string containing AWS secret access key.
 * @returns {Promise<{ messageId: string|null }>} The SES message ID, or null if absent.
 * @throws {Error} If any required input is invalid or the SES API call fails.
 */
async function sendRawEmailViaSes({
    rawEmailBuffer,
    fromAddress,
    recipientEmail,
    awsRegion,
    accessKeyId,
    secretAccessKey
}) {
    // 1. Validate raw email bytes and addressing fields.
    if ((!Buffer.isBuffer(rawEmailBuffer) && !(rawEmailBuffer instanceof Uint8Array)) || rawEmailBuffer.byteLength === 0) {
        throw new Error("A non-empty rawEmailBuffer is required.")
    }

    if (typeof fromAddress !== "string" || !fromAddress.trim()) {
        throw new Error("A valid fromAddress is required.")
    }

    if (typeof recipientEmail !== "string" || !recipientEmail.trim()) {
        throw new Error("A valid recipientEmail is required.")
    }

    // 2. Resolve AWS credentials from Firebase SecretParam objects or strings.
    const resolvedAccessKeyId = resolveCredential(accessKeyId, "accessKeyId")
    const resolvedSecretAccessKey = resolveCredential(secretAccessKey, "secretAccessKey")

    const cleanFromAddress = fromAddress.trim()
    const cleanRecipientEmail = recipientEmail.trim().toLowerCase()

    // 3. Initialize the SESv2 client with the resolved credentials.
    const sesClient = new SESv2Client({
        region: awsRegion.trim(),
        credentials: {
            accessKeyId: resolvedAccessKeyId,
            secretAccessKey: resolvedSecretAccessKey
        }
    })

    // 4. Build the raw SendEmail command for the single envelope recipient.
    const command = new SendEmailCommand({
        FromEmailAddress: cleanFromAddress,
        Destination: {
            ToAddresses: [cleanRecipientEmail]
        },
        Content: {
            Raw: {
                Data: rawEmailBuffer
            }
        }
    })

    // 5. Execute the send request and return the SES message ID.
    const response = await sesClient.send(command)

    return {
        messageId: response?.MessageId || null
    }
}

module.exports = {
    sendRawEmailViaSes
}
