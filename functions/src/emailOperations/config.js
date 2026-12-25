const INBOUND_EMAIL_BUCKET = "syllabye-inbound-email"
const AWS_REGION = "us-east-2"
const EXPECTED_TOPIC_ARN = "arn:aws:sns:us-east-2:610641316716:syllabye-inbound-email"
const REPLY_DOMAIN = "@reply.syllabye.org"
const SYSTEM_FROM_ADDRESS = "no-reply@syllabye.org"
const REMINDER_FROM_ADDRESS = "reminder@syllabye.org"
const SUPPORT_EMAIL = "support@syllabye.org"
const APP_URL = "https://syllabye.org"

module.exports = {
    INBOUND_EMAIL_BUCKET,
    AWS_REGION,
    EXPECTED_TOPIC_ARN,
    REPLY_DOMAIN,
    SYSTEM_FROM_ADDRESS,
    REMINDER_FROM_ADDRESS,
    SUPPORT_EMAIL,
    APP_URL
}
