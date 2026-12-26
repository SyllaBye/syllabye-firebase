const test = require("node:test")
const assert = require("node:assert")
const path = require("node:path")
const { createRequire } = require("node:module")

const templates = require("../src/emailOperations/templates/index.js")

const AUTH_OPS_DIR = path.resolve(__dirname, "../src/authOperations")
const SEND_LINK_PATH = path.join(AUTH_OPS_DIR, "sendEmailSignInLink.js")
const FIND_HINT_PATH = path.join(AUTH_OPS_DIR, "findUserEmailHint.js")

class MockHttpsError extends Error {
    constructor(code, message) {
        super(message)
        this.code = code
    }
}

/**
 * Loads a CommonJS module with temporary require.cache stubs, then restores cache.
 *
 * @param {string} targetPath - Absolute path to the module to load freshly.
 * @param {Object<string, any>} stubMap - Map of module specifier to mock exports.
 * @returns {any} Loaded module exports.
 */
function loadWithMocks(targetPath, stubMap) {
    const absTarget = require.resolve(targetPath)
    const saved = new Map()
    const reqForTarget = createRequire(absTarget)

    const saveEntry = (id) => {
        if (!saved.has(id)) {
            saved.set(id, Object.prototype.hasOwnProperty.call(require.cache, id)
                ? require.cache[id]
                : undefined)
        }
    }

    for (const [spec, exportsValue] of Object.entries(stubMap)) {
        let resolvedId
        try {
            resolvedId = path.isAbsolute(spec) ? spec : reqForTarget.resolve(spec)
        } catch {
            resolvedId = spec
        }
        saveEntry(resolvedId)
        require.cache[resolvedId] = {
            id: resolvedId,
            filename: resolvedId,
            loaded: true,
            exports: exportsValue
        }
    }

    saveEntry(absTarget)
    delete require.cache[absTarget]

    try {
        return require(absTarget)
    } finally {
        for (const [id, entry] of saved.entries()) {
            if (entry === undefined) {
                delete require.cache[id]
            } else {
                require.cache[id] = entry
            }
        }
    }
}

/**
 * Builds a minimal in-memory Firestore mock for users and user-auth collections.
 *
 * @param {Object} [collections={}] - Map of collection name to array of { id, data }.
 * @returns {Object} Mock Firestore instance with collection().doc().get() and where().get().
 */
function createMockDb(collections = {}) {
    const makeDocSnap = (id, data) => ({
        id,
        exists: data !== undefined,
        data: () => data
    })

    return {
        collection(name) {
            const rows = collections[name] || []
            return {
                doc(id) {
                    return {
                        async get() {
                            const found = rows.find(row => row.id === id)
                            return makeDocSnap(id, found?.data)
                        }
                    }
                },
                async get() {
                    return { docs: rows.map(row => makeDocSnap(row.id, row.data)) }
                },
                where(field, op, value) {
                    return {
                        async get() {
                            assert.strictEqual(op, "==")
                            const matched = rows.filter(row => row.data?.[field] === value)
                            return { docs: matched.map(row => makeDocSnap(row.id, row.data)) }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Builds common stubs for loading sendEmailSignInLink with controllable collaborators.
 *
 * @param {Object} options - Mock configuration.
 * @returns {Object} Stub map plus recorded call arrays.
 */
function createSendLinkHarness({ users = [], userAuth = [], failedRecipients = [] } = {}) {
    const generatedCalls = []
    const sentEmails = []
    const db = createMockDb({ users, "user-auth": userAuth })

    const stubMap = {
        "firebase-functions/v2/https": {
            onCall: (_opts, handler) => handler,
            HttpsError: MockHttpsError
        },
        "firebase-admin/firestore": {
            getFirestore: () => db
        },
        "firebase-admin/auth": {
            getAuth: () => ({
                async generateSignInWithEmailLink(email, actionCodeSettings) {
                    generatedCalls.push({ email, actionCodeSettings })
                    return `https://example.org/finish?email=${encodeURIComponent(email)}`
                }
            })
        },
        "#config/secrets.js": {
            AWS_ACCESS_KEY_ID: "test-key-id",
            AWS_SECRET_ACCESS_KEY: "test-secret"
        },
        "../emailOperations/utils/outbound/sendNoticeEmail.js": {
            async sendNoticeEmail(params) {
                sentEmails.push(params)
                return { failedRecipients }
            }
        },
        "#utils/authorization.js": {
            isActiveUser: (userData) => userData?.activeProfessor === true || userData?.activeAdmin === true,
            isActiveDeveloper: async (authUid) => {
                if (!authUid) return false
                const userAuthSnap = await db.collection("user-auth").doc(authUid).get()
                if (!userAuthSnap.exists) return false
                const userSnap = await db.collection("users").doc(userAuthSnap.data().user).get()
                return userSnap.exists && userSnap.data()?.activeDeveloper === true
            }
        }
    }

    const { sendEmailSignInLink } = loadWithMocks(SEND_LINK_PATH, stubMap)
    return { sendEmailSignInLink, generatedCalls, sentEmails }
}

/**
 * Builds common stubs for loading findUserEmailHint against an in-memory users list.
 *
 * @param {Array<{ id: string, data: Object }>} users - Seeded users.
 * @returns {Function} Callable handler.
 */
function createFindHintHandler(users = []) {
    const db = createMockDb({ users })
    const { findUserEmailHint } = loadWithMocks(FIND_HINT_PATH, {
        "firebase-functions/v2/https": {
            onCall: (handler) => handler,
            HttpsError: MockHttpsError
        },
        "firebase-admin/firestore": {
            getFirestore: () => db
        },
        "#utils/authorization.js": {
            isActiveUser: (userData) => userData?.activeProfessor === true || userData?.activeAdmin === true
        }
    })
    return findUserEmailHint
}

test("emailSignInLink template renders SyllaBye branding and escapes HTML", () => {
    const rendered = templates.renderTemplate("emailSignInLink", {
        signInUrl: "https://syllabye.org/auth/email-link?oobCode=abc&email=test@example.edu",
        supportEmail: "support@syllabye.org"
    })

    assert.strictEqual(rendered.subject, "Your SyllaBye Sign-In Link")
    assert.match(rendered.text, /SyllaBye/)
    assert.match(rendered.text, /https:\/\/syllabye\.org\/auth\/email-link\?oobCode=abc&email=test@example\.edu/)
    assert.match(rendered.html, /Sign in to SyllaBye/)
    assert.match(rendered.html, /oobCode=abc&amp;email=test@example\.edu/)

    const unsafe = templates.emailSignInLink({
        signInUrl: "javascript:alert(1)",
        supportEmail: "support@syllabye.org"
    })
    assert.doesNotMatch(unsafe.html, /href="javascript:/)
})

test("sendEmailSignInLink rejects invalid or ambiguous payloads", async () => {
    const { sendEmailSignInLink } = createSendLinkHarness()

    await assert.rejects(() => sendEmailSignInLink({ data: null }), { code: "invalid-argument" })
    await assert.rejects(() => sendEmailSignInLink({ data: {} }), { code: "invalid-argument" })
    await assert.rejects(
        () => sendEmailSignInLink({ data: { email: "a@example.edu", userKey: "u1" } }),
        { code: "invalid-argument" }
    )
    await assert.rejects(
        () => sendEmailSignInLink({ data: { userKey: "u1" } }),
        { code: "unauthenticated" }
    )
    await assert.rejects(
        () => sendEmailSignInLink({ auth: { uid: "auth1" }, data: { userKey: "bad/key" } }),
        { code: "invalid-argument" }
    )
})

test("sendEmailSignInLink returns { sent: true } without emailing unknown users", async () => {
    const { sendEmailSignInLink, generatedCalls, sentEmails } = createSendLinkHarness({
        users: [
            { id: "inactive1", data: { email: "old@example.edu", activeProfessor: false, activeAdmin: false } }
        ]
    })

    const unknownRes = await sendEmailSignInLink({ data: { email: "missing@example.edu" } })
    const inactiveRes = await sendEmailSignInLink({ data: { email: "old@example.edu" } })

    assert.deepStrictEqual(unknownRes, { sent: true })
    assert.deepStrictEqual(inactiveRes, { sent: true })
    assert.strictEqual(generatedCalls.length, 0)
    assert.strictEqual(sentEmails.length, 0)
})

test("sendEmailSignInLink generates link and dispatches via SESv2 for active email", async () => {
    const { sendEmailSignInLink, generatedCalls, sentEmails } = createSendLinkHarness({
        users: [
            { id: "prof1", data: { email: "prof@example.edu", activeProfessor: true } }
        ]
    })

    const res = await sendEmailSignInLink({ data: { email: "  PROF@EXAMPLE.EDU  " } })

    assert.deepStrictEqual(res, { sent: true })
    assert.strictEqual(generatedCalls.length, 1)
    assert.strictEqual(generatedCalls[0].email, "prof@example.edu")
    assert.strictEqual(generatedCalls[0].actionCodeSettings.handleCodeInApp, true)
    assert.strictEqual(
        generatedCalls[0].actionCodeSettings.url,
        "https://syllabye.org/auth/email-link?email=prof%40example.edu"
    )
    assert.strictEqual(sentEmails.length, 1)
    assert.strictEqual(sentEmails[0].templateName, "emailSignInLink")
    assert.deepStrictEqual(sentEmails[0].recipientEmails, ["prof@example.edu"])
})

test("sendEmailSignInLink blocks signed-in developer from emailing non-developer", async () => {
    const { sendEmailSignInLink, generatedCalls, sentEmails } = createSendLinkHarness({
        users: [
            { id: "dev1", data: { email: "dev@example.edu", activeAdmin: true, activeDeveloper: true } },
            { id: "dev2", data: { email: "dev2@example.edu", activeAdmin: true, activeDeveloper: true } },
            { id: "prof1", data: { email: "prof@example.edu", activeProfessor: true, activeDeveloper: false } }
        ],
        userAuth: [
            { id: "auth-dev", data: { user: "dev1" } }
        ]
    })

    await assert.rejects(
        () => sendEmailSignInLink({ auth: { uid: "auth-dev" }, data: { userKey: "prof1" } }),
        { code: "permission-denied" }
    )
    assert.strictEqual(generatedCalls.length, 0)
    assert.strictEqual(sentEmails.length, 0)

    const allowedRes = await sendEmailSignInLink({
        auth: { uid: "auth-dev" },
        data: { userKey: "dev2" }
    })
    assert.deepStrictEqual(allowedRes, { sent: true })
    assert.strictEqual(sentEmails.length, 1)
})

test("findUserEmailHint requires authentication and validates names", async () => {
    const findUserEmailHint = createFindHintHandler()

    await assert.rejects(
        () => findUserEmailHint({ data: { nameFirst: "Alex", nameLast: "Doe" } }),
        { code: "unauthenticated" }
    )
    await assert.rejects(
        () => findUserEmailHint({ auth: { uid: "auth1" }, data: { nameFirst: "Alex" } }),
        { code: "invalid-argument" }
    )
})

test("findUserEmailHint matches case-insensitively and returns all duplicate masked hints", async () => {
    const findUserEmailHint = createFindHintHandler([
        { id: "u1", data: { nameFirst: "Alex", nameLast: "Smith", email: "asmith@example.edu", activeProfessor: true } },
        { id: "u2", data: { nameFirst: "alex", nameLast: "SMITH", email: "al@example.edu", activeAdmin: true } },
        { id: "u3", data: { nameFirst: "Alex", nameLast: "Smith", email: "inactive@example.edu", activeProfessor: false } },
        { id: "u4", data: { nameFirst: "Sam", nameLast: "Lee", email: "slee@example.edu", activeProfessor: true } }
    ])

    const res = await findUserEmailHint({
        auth: { uid: "auth1" },
        data: { nameFirst: "  ALEX ", nameLast: "smith " }
    })

    assert.deepStrictEqual(res, {
        matches: [
            { userKey: "u1", maskedEmail: "a***h@example.edu" },
            { userKey: "u2", maskedEmail: "a***@example.edu" }
        ]
    })
})
