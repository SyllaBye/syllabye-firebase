const { GetObjectCommand, S3Client } = require("@aws-sdk/client-s3")


const BUCKET_NAME = "syllabye-inbound-email" // S3 bucket where SES stores inbound emails.
const AWS_REGION = "us-east-2"               // AWS region containing the S3 bucket.

/**
 * Downloads a raw inbound email from the configured S3 bucket.
 *
 * @param {string} s3Key - The S3 object key identifying the email.
 * @param {SecretParam} accessKeyId - Firebase secret containing the AWS access key ID.
 * @param {SecretParam} secretAccessKey - Firebase secret containing the AWS secret access key.
 * @returns {Promise<Buffer>} The original email contents as a Buffer.
 * @throws {Error} If the S3 key is invalid or the S3 response contains no email data.
 */
async function downloadRawEmailFromS3(s3Key, accessKeyId, secretAccessKey) {
    // 1. Validate the S3 object key.
    if (typeof s3Key !== "string" || !s3Key.trim()) {
        throw new Error("An S3 object key is required.")
    }

    // 2. Initialize the S3 client using the provided AWS credentials.
    const s3Client = new S3Client({
        region: AWS_REGION,
        credentials: {
            accessKeyId: accessKeyId.value(),
            secretAccessKey: secretAccessKey.value()
        }
    })

    // 3. Create a command to retrieve the email from S3.
    const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: s3Key
    })

    // 4. Execute the command and retrieve the S3 response.
    const response = await s3Client.send(command)

    // 5. Ensure the response contains an email.
    if (!response.Body) {
        throw new Error(`S3 returned an empty response body for object "${s3Key}".`)
    }

    // 6. Convert the response stream into a Buffer.
    const emailBytes = await response.Body.transformToByteArray()

    return Buffer.from(emailBytes)
}

module.exports = {
    downloadRawEmailFromS3
}