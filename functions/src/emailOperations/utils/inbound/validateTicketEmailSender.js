const { formatDisplayName } = require("../shared/reminderHelpers.js")


/**
 * Checks whether the given sender email belongs to one of the ticket's
 * pre-loaded participants (professorKey or assignedRespondentKeys).
 *
 * Pure in-memory check so callers only fetch participant docs from Firestore once.
 *
 * @param {string} senderEmail - The email address of the inbound sender.
 * @param {Object} participants - Result object returned by loadTicketParticipants.
 * @param {Array<{ key: string, email: string, nameFirst: string, nameLast: string }>} participants.allParticipants - Deduplicated participant records.
 * @returns {{ allowed: boolean, senderKey: string | null, senderName: string }} Authorization result.
 * @throws {Error} If the sender email or participants object is invalid.
 */
function validateTicketEmailSender(senderEmail, participants) {
    // 1. Ensure pre-loaded participant records were provided.
    const allParticipants = participants?.allParticipants
    if (!Array.isArray(allParticipants)) {
        throw new Error("A valid participants object with allParticipants is required.")
    }

    // 2. Find a matching participant by normalized email.
    const normalizedSender = senderEmail.trim().toLowerCase()

    for (const participant of allParticipants) {
        const participantEmail = typeof participant?.email === "string"
            ? participant.email.trim().toLowerCase()
            : ""

        if (participantEmail && participantEmail === normalizedSender) {
            return {
                allowed: true,
                senderKey: participant.key,
                senderName: formatDisplayName(participant.nameFirst, participant.nameLast)
            }
        }
    }

    // 3. No authorized participant matched the sender email.
    return {
        allowed: false,
        senderKey: null,
        senderName: ""
    }
}

module.exports = {
    validateTicketEmailSender
}
