const { createHash } = require("crypto")


/**
 * Computes the deterministic SHA-256 lowercase hex digest of a raw email Buffer.
 *
 * @param {Buffer} emailBuffer - The original raw email contents.
 * @returns {string} The 64-character lowercase SHA-256 hex digest.
 * @throws {Error} If emailBuffer is not a non-empty Buffer.
 */
function hashEmailBuffer(emailBuffer) {
    // 1. Validate that a non-empty Buffer was provided.
    if (!Buffer.isBuffer(emailBuffer) || emailBuffer.length === 0) {
        throw new Error("A non-empty email Buffer is required.")
    }

    // 2. Compute and return the lowercase SHA-256 hex digest.
    return createHash("sha256").update(emailBuffer).digest("hex")
}

module.exports = {
    hashEmailBuffer
}
