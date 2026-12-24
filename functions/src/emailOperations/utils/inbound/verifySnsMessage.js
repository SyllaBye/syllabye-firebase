const MessageValidator = require("sns-validator")

const validator = new MessageValidator()

/**
 * Verifies the authenticity of an incoming SNS message.
 *
 * Checks the SNS signature and ensures the message originated
 * from the expected SNS topic.
 *
 * @param {Object} message - The incoming SNS message payload.
 * @param {string} expectedTopicArn - The expected SNS topic ARN.
 * @returns {Promise<Object>} The validated SNS message.
 */
async function verifySnsMessage(message, expectedTopicArn) {
    // 1. Verify the SNS cryptographic signature.
    const validatedMessage = await new Promise((resolve, reject) => {
        validator.validate(message, (error, validated) => {
            if (error) {
                return reject(error)
            }
            resolve(validated)
        })
    })

    // 2. Ensure the message originated from the expected topic.
    if (validatedMessage.TopicArn !== expectedTopicArn) {
        throw new Error("Unexpected SNS topic ARN.")
    }

    return validatedMessage
}

module.exports = {
    verifySnsMessage
}
