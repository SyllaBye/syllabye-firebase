const MessageValidator = require("sns-validator")

const validator = new MessageValidator()

const EXPECTED_TOPIC_ARN = "arn:aws:sns:us-east-2:610641316716:syllabye-inbound-email"

/**
 * Verifies the authenticity of an incoming SNS message.
 *
 * Checks the SNS signature and ensures the message originated
 * from Syllabye's expected SNS topic.
 */
async function verifySnsMessage(message) {
    const validatedMessage = await new Promise((resolve, reject) => {
        validator.validate(message, (error, validatedMessage) => {
            if (error) {return reject(error)}
            resolve(validatedMessage)
        })
    })

    if (validatedMessage.TopicArn !== EXPECTED_TOPIC_ARN) {
        throw new Error("Unexpected SNS topic ARN.")
    }

    return validatedMessage
}

module.exports = {
    verifySnsMessage
}