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
    if (typeof expectedTopicArn !== "string" || !expectedTopicArn.trim()) {
        throw new Error("An expected SNS topic ARN is required.")
    }

    const validatedMessage = await new Promise((resolve, reject) => {
        validator.validate(message, (error, validatedMessage) => {
            if (error) {return reject(error)}
            resolve(validatedMessage)
        })
    })

    if (validatedMessage.TopicArn !== expectedTopicArn) {
        throw new Error("Unexpected SNS topic ARN.")
    }

    return validatedMessage
}

module.exports = {
    verifySnsMessage
}