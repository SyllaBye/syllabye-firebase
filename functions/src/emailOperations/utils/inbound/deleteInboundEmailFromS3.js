const { DeleteObjectCommand, S3Client } = require("@aws-sdk/client-s3")


/**
 * Deletes a processed inbound email from the configured S3 bucket.
 *
 * Because this runs after the email is archived in Firebase Storage and
 * recorded in Firestore, S3 delete errors are logged instead of thrown.
 *
 * @param {string} s3Key - The S3 object key identifying the email.
 * @param {string} bucketName - The S3 bucket name containing the email.
 * @param {string} awsRegion - The AWS region of the S3 bucket.
 * @param {SecretParam} accessKeyId - Firebase secret containing the AWS access key ID.
 * @param {SecretParam} secretAccessKey - Firebase secret containing the AWS secret access key.
 * @returns {Promise<boolean>} True if the delete succeeded, false if it failed and was logged.
 */
async function deleteInboundEmailFromS3(s3Key, bucketName, awsRegion, accessKeyId, secretAccessKey) {
    // 1. Validate the S3 object key.
    if (typeof s3Key !== "string" || !s3Key.trim()) {
        console.warn("Skipping S3 deletion: a valid S3 object key is required.")
        return false
    }

    try {
        // 2. Initialize the S3 client using the provided AWS credentials.
        const s3Client = new S3Client({
            region: awsRegion,
            credentials: {
                accessKeyId: accessKeyId.value(),
                secretAccessKey: secretAccessKey.value()
            }
        })

        // 3. Create a command to delete the email from S3.
        const command = new DeleteObjectCommand({
            Bucket: bucketName,
            Key: s3Key
        })

        // 4. Execute the command (DeleteObject is idempotent in S3).
        await s3Client.send(command)
        return true
    } catch (error) {
        console.error(`Failed to delete inbound email "${s3Key}" from S3:`, error)
        return false
    }
}

module.exports = {
    deleteInboundEmailFromS3
}
