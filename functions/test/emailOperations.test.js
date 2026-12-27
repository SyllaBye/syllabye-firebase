const test = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const { createHash } = require("node:crypto")
const { createRequire } = require("node:module")
const PostalMime = require("postal-mime")

const config = require("../src/emailOperations/config.js")
const templates = require("../src/emailOperations/templates/index.js")
const { escapeHtml, textToHtmlParagraphs } = require("../src/emailOperations/templates/escapeHtml.js")
const { hashEmailBuffer } = require("../src/emailOperations/utils/shared/hashEmailBuffer.js")
const { isAutomatedEmail } = require("../src/emailOperations/utils/inbound/isAutomatedEmail.js")
const { validateTicketEmailSender } = require("../src/emailOperations/utils/inbound/validateTicketEmailSender.js")
const { formatSenderDisplayName, getTicketExpirationStatus } = require("../src/emailOperations/utils/shared/reminderHelpers.js")
const { parseInboundEmail } = require("../src/emailOperations/utils/inbound/parseInboundEmail.js")
const { composeRawEmail } = require("../src/emailOperations/utils/outbound/composeRawEmail.js")

// Made-up data only; never use real user info in tests.
const EMAIL_OPS_DIR = path.resolve(__dirname, "../src/emailOperations")
const FUNCTIONS_PKG_PATH = path.resolve(__dirname, "../package.json")

/**
 * Loads a CommonJS module with temporary require.cache stubs, then restores cache.
 *
 * @param {string} targetPath - Absolute path to the module to load freshly.
 * @param {Object<string, any>} stubMap - Map of resolved module path (or spec) to exports.
 * @returns {any} Loaded module exports.
 */
function loadWithMocks(targetPath, stubMap) {
    const absTarget = require.resolve(targetPath)
    const saved = new Map()
    const installed = []

    const saveEntry = (id) => {
        if (!saved.has(id)) {
            saved.set(id, Object.prototype.hasOwnProperty.call(require.cache, id)
                ? require.cache[id]
                : undefined)
        }
    }

    const reqForTarget = createRequire(absTarget)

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
        installed.push(resolvedId)
    }

    saveEntry(absTarget)
    delete require.cache[absTarget]

    // Temporarily delete any sibling modules under emailOperations that might
    // transitively hold unmocked imports so they pick up the stubs.
    const clearedSiblings = []
    for (const cachedId of Object.keys(require.cache)) {
        if (cachedId.startsWith(EMAIL_OPS_DIR) && !installed.includes(cachedId)) {
            saveEntry(cachedId)
            delete require.cache[cachedId]
            clearedSiblings.push(cachedId)
        }
    }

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
 * Recursively collects all .js files under a directory.
 *
 * @param {string} dir - Directory path.
 * @returns {string[]} Absolute paths to .js files.
 */
function walkJsFiles(dir) {
    const results = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            results.push(...walkJsFiles(fullPath))
        } else if (entry.name.endsWith(".js")) {
            results.push(fullPath)
        }
    }
    return results
}

/**
 * Creates a fake Firestore Timestamp object with toMillis().
 *
 * @param {number} ms - Epoch milliseconds.
 * @returns {{ toMillis: () => number }}
 */
function fakeTimestamp(ms) {
    return {
        ms,
        toMillis: () => ms
    }
}

/**
 * Creates a mock Express-like response object capturing status and body.
 */
function createMockResponse() {
    return {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code
            return this
        },
        send(payload) {
            this.body = payload
            return this
        }
    }
}

// --- Structure & Dependency Checks ---

test("emailOperations layout has no stale flat files in utils/, valid requires, and SESv2 without nodemailer", () => {
    const utilsEntries = fs.readdirSync(path.join(EMAIL_OPS_DIR, "utils"), { withFileTypes: true })
    const flatFiles = utilsEntries.filter(entry => !entry.isDirectory()).map(entry => entry.name)
    assert.deepStrictEqual(flatFiles, [])
    assert.deepStrictEqual(
        utilsEntries.map(entry => entry.name).sort(),
        ["inbound", "outbound", "shared"]
    )

    const pkg = JSON.parse(fs.readFileSync(FUNCTIONS_PKG_PATH, "utf8"))
    assert.ok(!("nodemailer" in (pkg.dependencies || {})), "nodemailer must not be in dependencies")
    assert.ok(!("nodemailer" in (pkg.devDependencies || {})), "nodemailer must not be in devDependencies")
    assert.ok("@aws-sdk/client-sesv2" in (pkg.dependencies || {}), "@aws-sdk/client-sesv2 must be installed")

    const files = walkJsFiles(EMAIL_OPS_DIR)
    const requireRegex = /require\(\s*["']([^"']+)["']\s*\)/g
    for (const file of files) {
        const src = fs.readFileSync(file, "utf8")
        assert.ok(!src.includes("nodemailer"), `Unexpected nodemailer reference in ${file}`)
        const req = createRequire(file)
        let match
        while ((match = requireRegex.exec(src))) {
            assert.doesNotThrow(
                () => req.resolve(match[1]),
                `Unresolved require("${match[1]}") in ${file}`
            )
        }
    }
})

// --- config.js ---

test("config exports expected Syllabye email constants", () => {
    assert.strictEqual(config.SYSTEM_FROM_ADDRESS, "no-reply@syllabye.org")
    assert.strictEqual(config.REMINDER_FROM_ADDRESS, "reminder@syllabye.org")
    assert.strictEqual(config.SUPPORT_EMAIL, "support@syllabye.org")
    assert.strictEqual(config.REPLY_DOMAIN, "@reply.syllabye.org")
    assert.strictEqual(config.APP_URL, "https://syllabye.org")
    assert.strictEqual(config.INBOUND_EMAIL_BUCKET, "syllabye-inbound-email")
    assert.strictEqual(config.AWS_REGION, "us-east-2")
    assert.ok(config.EXPECTED_TOPIC_ARN.startsWith("arn:aws:sns:"))
})

// --- Templates ---

test("escapeHtml and textToHtmlParagraphs escape HTML safely", () => {
    assert.strictEqual(escapeHtml(`<script>alert("x" & 'y')</script>`), "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;")
    assert.strictEqual(escapeHtml(null), "")
    assert.strictEqual(escapeHtml(undefined), "")

    const paragraphs = textToHtmlParagraphs("Line 1\nLine 2 <b>bold</b>\n\nParagraph 2")
    assert.ok(paragraphs.includes("Line 1<br>Line 2 &lt;b&gt;bold&lt;/b&gt;"))
    assert.ok(paragraphs.includes("<p style=\"margin:0 0 12px 0;\">Paragraph 2</p>"))
    assert.strictEqual(textToHtmlParagraphs("   "), "")
})

test("syllabusReminder renders unified minimal HTML and plain-text fallback with SyllaBye branding, aligned offerings, and escaped extraNote", () => {
    const payload = {
        professorName: "Jane <Doe>",
        professorEmail: "  Jane.Doe@Example.EDU ",
        senderName: "Alex Admin",
        offerings: [
            "CS 101-01: Intro to CS",
            "CPSC 24500-001: Object-Oriented Programming"
        ],
        appUrl: "https://syllabye.org",
        extraNote: "Please include the grading scale.\n<script>alert('xss')</script>"
    }

    const rendered = templates.renderTemplate("syllabusReminder", payload)

    assert.strictEqual(rendered.subject, "Action Required: Submit Your Syllabi")
    assert.ok(rendered.text.includes("Hello Jane <Doe>,"))
    assert.ok(rendered.text.includes("SyllaBye"))
    assert.ok(!rendered.text.includes("Submission deadline:"))
    assert.ok(rendered.text.includes("• CS 101-01:     Intro to CS"))
    assert.ok(rendered.text.includes("• CPSC 24500-001: Object-Oriented Programming"))
    assert.ok(rendered.text.includes("Please include the grading scale."))
    assert.ok(!rendered.text.includes("Note from sender"))
    assert.ok(rendered.text.includes("https://syllabye.org/?email=jane.doe%40example.edu"))
    assert.ok(rendered.text.includes("Lewis University students"))
    assert.ok(rendered.text.includes("Alex Admin\nand the SyllaBye team"))

    assert.ok(!rendered.html.includes("Submission deadline:"))
    assert.ok(rendered.html.includes("<strong>Course offerings still needed:</strong>"))
    assert.ok(rendered.html.includes("<td>•</td>") || rendered.html.includes(">•</td>"))
    assert.ok(rendered.html.includes("href=\"https://syllabye.org/?email=jane.doe%40example.edu\""))
    assert.ok(rendered.html.includes("Jane &lt;Doe&gt;"))
    assert.ok(!rendered.html.includes("<script>"))
    assert.ok(rendered.html.includes("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;"))

    const noteIndex = rendered.text.indexOf("Please include the grading scale.")
    const offeringsIndex = rendered.text.indexOf("Object-Oriented Programming")
    const uploadIndex = rendered.text.indexOf("You can upload your syllabi at")
    assert.ok(offeringsIndex < noteIndex && noteIndex < uploadIndex)

    assert.throws(() => templates.syllabusReminder({ ...payload, professorEmail: "" }), /professorEmail is required/)

    const unsafe = templates.syllabusReminder({ ...payload, appUrl: "javascript:alert(1)" })
    assert.ok(!unsafe.html.includes("href=\"javascript:"))

    const tagged = templates.syllabusReminder({ ...payload, ticketKey: "a3f9c2z999" })
    assert.strictEqual(tagged.subject, "Action Required: Submit Your Syllabi [a3f9c2]")
})

test("reminderBatchSummary renders sender, respondents, mixed types, and succeeded/failed professors", () => {
    const rendered = templates.renderTemplate("reminderBatchSummary", {
        sender: { name: "Alex Admin", email: "admin@example.edu" },
        assignedRespondents: [
            { name: "Sam Staff", email: "staff@example.edu" },
            { name: "Lee Coord", email: "coord@example.edu" }
        ],
        results: [
            { professorName: "Prof One", professorEmail: "p1@example.edu", ticketKey: "t-1", status: "SUCCESS", error: null },
            { professorName: "Prof Two", professorEmail: "p2@example.edu", ticketKey: "t-2", status: "ERROR", error: "SES rejected <bad>" }
        ]
    })

    assert.ok(rendered.subject.includes("Reminder Batch Summary"))
    assert.ok(rendered.subject.includes("1 Succeeded"))
    assert.ok(rendered.subject.includes("1 Failed"))
    assert.ok(rendered.text.includes("Alex Admin <admin@example.edu>"))
    assert.ok(rendered.text.includes("Sam Staff <staff@example.edu>"))
    assert.ok(rendered.text.includes("Lee Coord <coord@example.edu>"))
    assert.ok(rendered.text.includes("[SUCCEEDED] Prof One"))
    assert.ok(rendered.text.includes("[FAILED] Prof Two"))
    assert.ok(!rendered.text.includes("[INITIAL]"))
    assert.ok(!rendered.text.includes("[FOLLOW-UP]"))
    assert.ok(rendered.text.includes("SES rejected <bad>"))

    assert.ok(rendered.html.includes("Alex Admin &lt;admin@example.edu&gt;"))
    assert.ok(rendered.html.includes("Sam Staff &lt;staff@example.edu&gt;"))
    assert.ok(rendered.html.includes("SUCCEEDED"))
    assert.ok(rendered.html.includes("FAILED"))
    assert.ok(!rendered.html.includes(">Type<"))
    assert.ok(rendered.html.includes("SES rejected &lt;bad&gt;"))
    assert.ok(!rendered.html.includes("<bad>"))
})

test("notice templates render escaped supportEmail and replyAddress", () => {
    for (const name of ["unauthorizedSender", "ticketExpired", "ticketNotFound"]) {
        const rendered = templates.renderTemplate(name, {
            supportEmail: "help+test@syllabye.org",
            replyAddress: "abc<1>@reply.syllabye.org"
        })
        assert.ok(rendered.subject.length > 0)
        assert.ok(rendered.text.includes("help+test@syllabye.org"))
        assert.ok(rendered.text.includes("abc<1>@reply.syllabye.org"))
        assert.ok(rendered.html.includes("abc&lt;1&gt;@reply.syllabye.org"))
        assert.ok(!rendered.html.includes("abc<1>"))
    }
})

test("renderTemplate throws on unknown and prototype template names", () => {
    assert.throws(() => templates.renderTemplate("doesNotExist", {}), /Unknown email template/)
    assert.throws(() => templates.renderTemplate("toString", {}), /Unknown email template/)
    assert.throws(() => templates.renderTemplate("__proto__", {}), /Unknown email template/)
})

// --- hashEmailBuffer ---

test("hashEmailBuffer returns deterministic SHA-256 hex and rejects invalid inputs", () => {
    const buf = Buffer.from("From: user@example.edu\r\n\r\nHello", "utf8")
    const expected = createHash("sha256").update(buf).digest("hex")
    assert.strictEqual(hashEmailBuffer(buf), expected)
    assert.strictEqual(hashEmailBuffer(buf), hashEmailBuffer(Buffer.from(buf)))
    assert.match(expected, /^[0-9a-f]{64}$/)

    assert.throws(() => hashEmailBuffer(Buffer.alloc(0)), /non-empty/)
    assert.throws(() => hashEmailBuffer("not a buffer"), /non-empty/)
    assert.throws(() => hashEmailBuffer(null), /non-empty/)
})

// --- isAutomatedEmail ---

test("isAutomatedEmail flags automated senders and headers while allowing normal emails", () => {
    assert.strictEqual(isAutomatedEmail({ sender: "", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "mailer-daemon@example.edu", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "Postmaster@example.edu", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "no-reply@example.edu", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "noreply@example.edu", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "bounce-123@example.edu", headers: {} }), true)
    assert.strictEqual(isAutomatedEmail({ sender: "auto-reply@example.edu", headers: {} }), true)

    assert.strictEqual(
        isAutomatedEmail({ sender: "jane@example.edu", headers: { "Auto-Submitted": "auto-replied" } }),
        true
    )
    assert.strictEqual(
        isAutomatedEmail({ sender: "jane@example.edu", headers: { "Auto-Submitted": "no" } }),
        false
    )
    assert.strictEqual(
        isAutomatedEmail({ sender: "jane@example.edu", headers: { Precedence: "bulk" } }),
        true
    )
    assert.strictEqual(
        isAutomatedEmail({ sender: "jane@example.edu", headers: { "X-Autoreply": "yes" } }),
        true
    )
    assert.strictEqual(
        isAutomatedEmail({ sender: "jane@example.edu", headers: { "X-Auto-Response-Suppress": "All" } }),
        true
    )

    assert.strictEqual(
        isAutomatedEmail({
            sender: "jane.doe@example.edu",
            headers: {
                "Auto-Submitted": "no",
                "Subject": "Re: Syllabus"
            }
        }),
        false
    )
})

// --- composeRawEmail + parseInboundEmail round-trip ---

test("composeRawEmail strips header injection and round-trips UTF-8, multipart/alternative, threading, and attachments via parseInboundEmail", async () => {
    const attachmentBytes = Buffer.from("%PDF-1.4 fake syllabus bytes", "utf8")
    const rawBuffer = composeRawEmail({
        from: "ticket123@reply.syllabye.org",
        fromName: "Dr. José Núñez via Syllabye",
        to: "staff@example.edu",
        replyTo: "ticket123@reply.syllabye.org",
        subject: "Re: Syllabi — Fall 2027\r\nBcc: evil@example.org",
        messageId: "<msg-out@reply.syllabye.org>",
        inReplyTo: "<msg-in@example.edu>",
        references: ["<msg-root@example.edu>", "<msg-in@example.edu>"],
        text: "Hello — plain text body",
        html: "<p>Hello — <strong>HTML</strong> body</p>",
        attachments: [
            {
                filename: "syllabus.pdf",
                mimeType: "application/pdf",
                content: attachmentBytes,
                contentId: "<cid-syllabus-1>",
                disposition: "attachment"
            }
        ]
    })

    const rawString = rawBuffer.toString("utf8")
    // Must not contain injected Bcc header line.
    assert.ok(!/^Bcc:/im.test(rawString))
    // Must use CRLF line endings throughout.
    assert.ok(!rawString.replace(/\r\n/g, "").includes("\n"))
    assert.ok(rawString.includes("Content-Type: multipart/mixed"))
    assert.ok(rawString.includes("Content-Type: multipart/alternative"))

    const parsed = await parseInboundEmail(rawBuffer)
    assert.strictEqual(parsed.sender, "ticket123@reply.syllabye.org")
    assert.strictEqual(parsed.senderName, "Dr. José Núñez via Syllabye")
    assert.deepStrictEqual(parsed.recipients, ["staff@example.edu"])
    assert.ok(parsed.subject.includes("Syllabi — Fall 2027"))
    assert.strictEqual(parsed.messageId, "<msg-out@reply.syllabye.org>")
    assert.strictEqual(parsed.inReplyTo, "<msg-in@example.edu>")
    assert.deepStrictEqual(parsed.references, ["<msg-root@example.edu>", "<msg-in@example.edu>"])
    assert.strictEqual(parsed.text, "Hello — plain text body")
    assert.strictEqual(parsed.html, "<p>Hello — <strong>HTML</strong> body</p>")
    assert.strictEqual(parsed.attachments.length, 1)
    assert.strictEqual(parsed.attachments[0].filename, "syllabus.pdf")
    assert.strictEqual(parsed.attachments[0].mimeType, "application/pdf")
    assert.strictEqual(parsed.attachments[0].contentId, "<cid-syllabus-1>")
    assert.ok(Buffer.isBuffer(parsed.attachments[0].content))
    assert.deepStrictEqual(parsed.attachments[0].content, attachmentBytes)
    assert.ok(Object.prototype.hasOwnProperty.call(parsed.headers, "reply-to"))
})

test("parseInboundEmail lowercases headers and skips unsafe prototype keys", async () => {
    const raw = Buffer.from(
        [
            "From: Jane Doe <jane@example.edu>",
            "To: ticket1@reply.syllabye.org",
            "Subject: Test",
            "X-Custom-Header: value-1",
            "x-custom-header: value-2",
            "__proto__: bad",
            "constructor: bad",
            "prototype: bad",
            "Content-Type: text/plain; charset=utf-8",
            "",
            "Hello world"
        ].join("\r\n"),
        "utf8"
    )

    const parsed = await parseInboundEmail(raw)
    assert.strictEqual(parsed.sender, "jane@example.edu")
    assert.strictEqual(parsed.senderName, "Jane Doe")
    assert.strictEqual(parsed.headers["x-custom-header"], "value-1, value-2")
    assert.ok(!Object.prototype.hasOwnProperty.call(parsed.headers, "__proto__"))
    assert.ok(!Object.prototype.hasOwnProperty.call(parsed.headers, "constructor"))
    assert.ok(!Object.prototype.hasOwnProperty.call(parsed.headers, "prototype"))
})

// --- broadcastTicketEmail ---

test("broadcastTicketEmail deduplicates, calls buildRawEmail per recipient, and sets SUCCESS/ERROR correctly", async () => {
    const runBroadcast = async ({ failEmails, recipients }) => {
        const sesCalls = []
        const deliveryUpdates = []

        const { broadcastTicketEmail } = loadWithMocks(
            path.join(EMAIL_OPS_DIR, "utils/outbound/broadcastTicketEmail.js"),
            {
                "@aws-sdk/client-sesv2": {
                    SESv2Client: class {
                        async send(cmd) {
                            sesCalls.push(cmd.input)
                            const to = cmd.input.Destination.ToAddresses[0]
                            if (failEmails.has(to)) {
                                throw new Error(`SES bounced ${to}`)
                            }
                            return { MessageId: `id-${to}` }
                        }
                    },
                    SendEmailCommand: class {
                        constructor(input) {
                            this.input = input
                        }
                    }
                },
                "../shared/updateEmailMessageDelivery.js": {
                    updateEmailMessageDelivery: async (payload) => {
                        deliveryUpdates.push(payload)
                    }
                }
            }
        )

        const builtFor = []
        const result = await broadcastTicketEmail({
            ticketKey: "ticket-1",
            messageKey: "msg-1",
            recipientEmails: recipients,
            buildRawEmail: (recipientEmail) => {
                builtFor.push(recipientEmail)
                return Buffer.from(`To: ${recipientEmail}\r\n\r\nHi`, "utf8")
            },
            awsRegion: "us-east-2",
            accessKeyId: "fake-key",
            secretAccessKey: "fake-secret"
        })

        return { result, sesCalls, deliveryUpdates, builtFor }
    }

    // All succeed -> SUCCESS, deduplicated
    const allOk = await runBroadcast({
        failEmails: new Set(),
        recipients: ["A@example.edu", "a@example.edu", " b@example.edu ", ""]
    })
    assert.strictEqual(allOk.result.status, "SUCCESS")
    assert.deepStrictEqual(allOk.result.successfulRecipients, ["a@example.edu", "b@example.edu"])
    assert.deepStrictEqual(allOk.result.failedRecipients, [])
    assert.deepStrictEqual(allOk.builtFor, ["a@example.edu", "b@example.edu"])
    assert.strictEqual(allOk.sesCalls.length, 2)
    assert.strictEqual(allOk.deliveryUpdates.length, 1)
    assert.strictEqual(allOk.deliveryUpdates[0].status, "SUCCESS")

    // Partial failure -> ERROR
    const partial = await runBroadcast({
        failEmails: new Set(["b@example.edu"]),
        recipients: ["a@example.edu", "b@example.edu"]
    })
    assert.strictEqual(partial.result.status, "ERROR")
    assert.deepStrictEqual(partial.result.successfulRecipients, ["a@example.edu"])
    assert.deepStrictEqual(partial.result.failedRecipients, ["b@example.edu"])
    assert.strictEqual(partial.deliveryUpdates[0].status, "ERROR")

    // All fail -> ERROR
    const allFail = await runBroadcast({
        failEmails: new Set(["a@example.edu", "b@example.edu"]),
        recipients: ["a@example.edu", "b@example.edu"]
    })
    assert.strictEqual(allFail.result.status, "ERROR")
    assert.deepStrictEqual(allFail.result.successfulRecipients, [])
    assert.deepStrictEqual(allFail.result.failedRecipients, ["a@example.edu", "b@example.edu"])
    assert.strictEqual(allFail.deliveryUpdates[0].status, "ERROR")
})

// --- sendNoticeEmail ---

test("sendNoticeEmail suppresses automated senders, sends from system address, and swallows per-recipient errors", async () => {
    const sesCalls = []
    const { sendNoticeEmail } = loadWithMocks(
        path.join(EMAIL_OPS_DIR, "utils/outbound/sendNoticeEmail.js"),
        {
            "./sendRawEmailViaSes.js": {
                sendRawEmailViaSes: async (payload) => {
                    sesCalls.push(payload)
                    if (payload.recipientEmail === "fail@example.edu") {
                        throw new Error("boom")
                    }
                    return { messageId: "ok-1" }
                }
            }
        }
    )

    // Automated sender is suppressed.
    const skippedRes = await sendNoticeEmail({
        templateName: "unauthorizedSender",
        templateData: { supportEmail: "support@syllabye.org", replyAddress: "t1@reply.syllabye.org" },
        recipientEmails: ["mailer-daemon@example.edu"],
        fromAddress: "no-reply@syllabye.org",
        awsRegion: "us-east-2",
        accessKeyId: "k",
        secretAccessKey: "s",
        inboundEmail: { sender: "mailer-daemon@example.edu", headers: {} }
    })
    assert.deepStrictEqual(skippedRes, {
        skipped: true,
        successfulRecipients: [],
        failedRecipients: []
    })
    assert.strictEqual(sesCalls.length, 0)

    // Normal recipients: sends from no-reply@syllabye.org and isolates failure without throwing.
    const sentRes = await sendNoticeEmail({
        templateName: "unauthorizedSender",
        templateData: { supportEmail: "support@syllabye.org", replyAddress: "t1@reply.syllabye.org" },
        recipientEmails: ["ok@example.edu", "OK@example.edu", "fail@example.edu"],
        fromAddress: "no-reply@syllabye.org",
        awsRegion: "us-east-2",
        accessKeyId: "k",
        secretAccessKey: "s",
        inboundEmail: { sender: "ok@example.edu", headers: { "auto-submitted": "no" } }
    })
    assert.deepStrictEqual(sentRes, {
        skipped: false,
        successfulRecipients: ["ok@example.edu"],
        failedRecipients: ["fail@example.edu"]
    })
    assert.strictEqual(sesCalls.length, 2)
    assert.ok(sesCalls.every(call => call.rawEmailBuffer.toString("utf8").includes("no-reply@syllabye.org")))
})

// --- receiveInboundEmail branching ---

test("receiveInboundEmail handles missing ticket, expired ticket, SNS retry, denied sender, pending broadcast, and 0 remaining recipients", async () => {
    const makeHarness = ({
        ticketResult,
        senderResult,
        participants = [],
        created = true,
        inboundSender = "prof@example.edu"
    }) => {
        const events = []
        const rawEmail = Buffer.from(
            [
                `From: Sender Name <${inboundSender}>`,
                "To: CaseTicket@reply.syllabye.org",
                "Subject: Re: Syllabus",
                "Message-ID: <in-1@example.edu>",
                "Content-Type: text/plain; charset=utf-8",
                "",
                "Attached is my syllabus."
            ].join("\r\n"),
            "utf8"
        )

        class MockTicketNotFoundError extends Error {
            constructor(ticketKey) {
                super(`No ticket found for "${ticketKey}"`)
                this.ticketKey = ticketKey
            }
        }

        const mod = loadWithMocks(path.join(EMAIL_OPS_DIR, "receiveInboundEmail.js"), {
            "firebase-functions/v2/https": {
                onRequest: (_opts, handler) => handler
            },
            "#config/secrets.js": {
                AWS_ACCESS_KEY_ID: { value: () => "fake-ak" },
                AWS_SECRET_ACCESS_KEY: { value: () => "fake-sk" }
            },
            "./utils/inbound/verifySnsMessage.js": {
                verifySnsMessage: async (body) => body
            },
            "./utils/inbound/downloadRawEmailFromS3.js": {
                downloadRawEmailFromS3: async () => rawEmail
            },
            "./utils/inbound/deleteInboundEmailFromS3.js": {
                deleteInboundEmailFromS3: async (s3Key) => {
                    events.push({ type: "deleteS3", s3Key })
                    return true
                }
            },
            "./utils/inbound/findTicketByReplyAddress.js": {
                TicketNotFoundError: MockTicketNotFoundError,
                findTicketByReplyAddress: async (recipient) => {
                    events.push({ type: "findTicket", recipient })
                    if (ticketResult === "NOT_FOUND") {
                        throw new MockTicketNotFoundError("CaseTicket")
                    }
                    return ticketResult
                }
            },
            "./utils/inbound/validateTicketEmailSender.js": {
                validateTicketEmailSender: () => senderResult
            },
            "./utils/shared/reminderHelpers.js": {
                formatSenderDisplayName,
                getCurrentSemesterKey: async () => "2027_1",
                getTicketExpirationStatus
            },
            "./utils/shared/loadTicketParticipants.js": {
                loadTicketParticipants: async () => ({ allParticipants: participants })
            },
            "./utils/shared/uploadRawEmailToStorage.js": {
                uploadRawEmailToStorage: async () => {
                    events.push({ type: "upload" })
                }
            },
            "./utils/shared/createEmailMessageRecord.js": {
                createEmailMessageRecord: async (payload) => {
                    events.push({ type: "createRecord", status: payload.status })
                    return { created }
                }
            },
            "./utils/shared/updateEmailMessageDelivery.js": {
                updateEmailMessageDelivery: async (payload) => {
                    events.push({ type: "updateDelivery", payload })
                }
            },
            "./utils/outbound/broadcastTicketEmail.js": {
                broadcastTicketEmail: async (payload) => {
                    const sampleRaw = payload.buildRawEmail(payload.recipientEmails[0]).toString("utf8")
                    events.push({
                        type: "broadcast",
                        recipientEmails: payload.recipientEmails,
                        rawFrom: sampleRaw
                    })
                    return { status: "SUCCESS", successfulRecipients: payload.recipientEmails, failedRecipients: [] }
                }
            },
            "./utils/outbound/sendNoticeEmail.js": {
                sendNoticeEmail: async (payload) => {
                    events.push({
                        type: "notice",
                        templateName: payload.templateName,
                        fromAddress: payload.fromAddress,
                        recipientEmails: payload.recipientEmails
                    })
                    return { skipped: false, successfulRecipients: payload.recipientEmails, failedRecipients: [] }
                }
            }
        })

        const request = {
            body: {
                Type: "Notification",
                Message: JSON.stringify({
                    receipt: {
                        action: { objectKey: "inbound/test-key" },
                        recipients: ["CaseTicket@reply.syllabye.org"]
                    }
                })
            },
            get: (header) => (header.toLowerCase() === "x-amz-sns-message-type" ? "Notification" : "")
        }

        return { handler: mod.receiveInboundEmail, request, events }
    }

    const futureTicket = { id: "CaseTicket", data: () => ({ semesterKey: "2027_1" }) }
    const expiredTicket = { id: "CaseTicket", data: () => ({ semesterKey: "2026_3" }) }

    // 1. TicketNotFoundError -> 200 + ticketNotFound notice + S3 delete
    {
        const { handler, request, events } = makeHarness({ ticketResult: "NOT_FOUND" })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        assert.ok(events.some(e => e.type === "findTicket" && e.recipient === "CaseTicket@reply.syllabye.org"))
        assert.ok(events.some(e => e.type === "notice" && e.templateName === "ticketNotFound" && e.fromAddress === "no-reply@syllabye.org"))
        assert.ok(events.some(e => e.type === "deleteS3"))
        assert.ok(!events.some(e => e.type === "createRecord"))
    }

    // 2. Expired ticket -> 200 + ticketExpired notice + S3 delete
    {
        const { handler, request, events } = makeHarness({ ticketResult: expiredTicket })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        assert.ok(events.some(e => e.type === "notice" && e.templateName === "ticketExpired" && e.fromAddress === "no-reply@syllabye.org"))
        assert.ok(events.some(e => e.type === "deleteS3"))
        assert.ok(!events.some(e => e.type === "createRecord"))
    }

    // 3. SNS retry (!created) -> 200 + no broadcast/no denial + S3 delete
    {
        const { handler, request, events } = makeHarness({
            ticketResult: futureTicket,
            senderResult: { allowed: false, senderKey: null, senderName: "" },
            created: false
        })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        assert.ok(!events.some(e => e.type === "notice"))
        assert.ok(!events.some(e => e.type === "broadcast"))
        assert.ok(events.some(e => e.type === "deleteS3"))
    }

    // 4. DENIED -> 200 + unauthorizedSender notice + S3 delete
    {
        const { handler, request, events } = makeHarness({
            ticketResult: futureTicket,
            senderResult: { allowed: false, senderKey: null, senderName: "" },
            created: true
        })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        assert.ok(events.some(e => e.type === "createRecord" && e.status === "DENIED"))
        assert.ok(events.some(e => e.type === "notice" && e.templateName === "unauthorizedSender" && e.fromAddress === "no-reply@syllabye.org"))
        assert.ok(!events.some(e => e.type === "broadcast"))
        assert.ok(events.some(e => e.type === "deleteS3"))
    }

    // 5. PENDING with other participants -> excludes sender, broadcasts to remaining, deletes S3
    {
        const { handler, request, events } = makeHarness({
            ticketResult: futureTicket,
            senderResult: { allowed: true, senderKey: "prof-1", senderName: "Dr. Jane" },
            participants: [
                { key: "prof-1", email: "prof@example.edu", nameFirst: "Jane", nameLast: "Doe" },
                { key: "resp-1", email: "staff@example.edu", nameFirst: "Sam", nameLast: "Staff" }
            ],
            created: true,
            inboundSender: "prof@example.edu"
        })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        const broadcast = events.find(e => e.type === "broadcast")
        assert.ok(broadcast)
        assert.deepStrictEqual(broadcast.recipientEmails, ["staff@example.edu"])
        assert.ok(broadcast.rawFrom.includes("reminder@syllabye.org"))
        assert.ok(events.some(e => e.type === "deleteS3"))
    }

    // 6. PENDING with 0 remaining participants -> updates delivery to SUCCESS (does not stay PENDING)
    {
        const { handler, request, events } = makeHarness({
            ticketResult: futureTicket,
            senderResult: { allowed: true, senderKey: "prof-1", senderName: "Dr. Jane" },
            participants: [
                { key: "prof-1", email: "prof@example.edu", nameFirst: "Jane", nameLast: "Doe" }
            ],
            created: true,
            inboundSender: "prof@example.edu"
        })
        const res = createMockResponse()
        await handler(request, res)
        assert.strictEqual(res.statusCode, 200)
        assert.ok(!events.some(e => e.type === "broadcast"))
        const delivery = events.find(e => e.type === "updateDelivery")
        assert.ok(delivery)
        assert.strictEqual(delivery.payload.status, "SUCCESS")
        assert.ok(events.some(e => e.type === "deleteS3"))
    }
})

test("validateTicketEmailSender is a pure in-memory check over pre-loaded participants", () => {
    const participants = {
        allParticipants: [
            { key: "prof-1", email: "prof@example.edu", nameFirst: "Jane", nameLast: "Doe" },
            { key: "resp-1", email: "staff@example.edu", nameFirst: "Sam", nameLast: "" }
        ]
    }

    assert.deepStrictEqual(
        validateTicketEmailSender("  PROF@example.edu ", participants),
        { allowed: true, senderKey: "prof-1", senderName: "Jane Doe" }
    )
    assert.deepStrictEqual(
        validateTicketEmailSender("staff@example.edu", participants),
        { allowed: true, senderKey: "resp-1", senderName: "Sam" }
    )
    assert.deepStrictEqual(
        validateTicketEmailSender("stranger@example.edu", participants),
        { allowed: false, senderKey: null, senderName: "" }
    )
})

test("getTicketExpirationStatus distinguishes OPEN, EXPIRED, and INVALID tickets", () => {
    assert.strictEqual(
        getTicketExpirationStatus({ data: () => ({ semesterKey: "2027_1" }) }, "2027_1"),
        "OPEN"
    )
    assert.strictEqual(
        getTicketExpirationStatus({ data: () => ({ semesterKey: "2026_3" }) }, "2027_1"),
        "EXPIRED"
    )
    assert.strictEqual(getTicketExpirationStatus({ data: () => ({}) }, "2027_1"), "INVALID")
    assert.strictEqual(getTicketExpirationStatus({ data: () => ({ semesterKey: "2027_1" }) }, ""), "INVALID")
    assert.strictEqual(getTicketExpirationStatus(null, "2027_1"), "INVALID")
})

test("loadTicketParticipants automatically includes createdBy in respondents and allParticipants", async () => {
    const users = {
        admin1: { email: "admin@example.edu", nameFirst: "Alex", nameLast: "Admin" },
        dev1: { email: "dev@example.edu", nameFirst: "Sam", nameLast: "Dev" },
        prof1: { email: "prof@example.edu", nameFirst: "Pat", nameLast: "Prof" }
    }
    const { loadTicketParticipants } = loadWithMocks(
        path.join(EMAIL_OPS_DIR, "utils", "shared", "loadTicketParticipants.js"),
        {
            "firebase-admin/firestore": {
                getFirestore: () => ({
                    collection: () => ({ doc: (id) => ({ id }) }),
                    getAll: async (...refs) => refs.map(ref => ({
                        id: ref.id,
                        exists: Boolean(users[ref.id]),
                        data: () => users[ref.id]
                    }))
                })
            }
        }
    )

    const result = await loadTicketParticipants({
        id: "ticket-1",
        data: () => ({
            professorKey: "prof1",
            createdBy: "admin1",
            assignedRespondentKeys: ["dev1", "admin1"]
        })
    })

    assert.deepStrictEqual(result.respondents.map(u => u.key), ["admin1", "dev1"])
    assert.deepStrictEqual(result.allParticipants.map(u => u.key), ["prof1", "admin1", "dev1"])
})

// --- sendSyllabusReminders ---

test("sendSyllabusReminders creates semesterKey tickets, filters respondents to developers, blocks developer->non-developer sends, and looks up offerings server-side", async () => {
    const tickets = new Map()
    const userUpdates = []
    const broadcasts = []
    const notices = []
    let nextId = 0

    const users = {
        admin1: { email: "admin@example.edu", nameFirst: "Alex", nameLast: "Admin", activeAdmin: true },
        devAdmin: { email: "dev@example.edu", nameFirst: "Dev", nameLast: "Admin", activeAdmin: true, activeDeveloper: true },
        dev1: { email: "dev1@example.edu", nameFirst: "Sam", nameLast: "Dev", activeDeveloper: true },
        nonDev: { email: "staff@example.edu", nameFirst: "Pat", nameLast: "Staff", activeAdmin: true },
        profNew: { email: "prof1@example.edu", nameFirst: "Pat", nameLast: "New" },
        profPrev: { email: "prof2@example.edu", nameFirst: "Pat", nameLast: "Prev" },
        profFail: { email: "prof3@example.edu", nameFirst: "Pat", nameLast: "Fail" },
        profDev: { email: "profdev@example.edu", nameFirst: "Dev", nameLast: "Prof", activeDeveloper: true }
    }

    const periods = [
        { id: "sixteen-weeks", data: () => ({ collectionGroup: "first-eight-and-sixteen" }) },
        { id: "second-eight-weeks", data: () => ({ collectionGroup: "second-eight" }) }
    ]
    const offerings = [
        { id: "o1", data: () => ({ semesterKey: "2027_1", termKey: "sixteen-weeks", statusKey: "NOT_UPLOADED", subjectKey: "CPSC", courseCode: "44000", sectionCodeKey: "001", professorKey: "profNew" }) },
        { id: "o2", data: () => ({ semesterKey: "2027_1", termKey: "sixteen-weeks", statusKey: "DENIED", subjectKey: "MATH", courseCode: "101", sectionCodeKey: "002", professorKey: "profPrev" }) },
        { id: "o3", data: () => ({ semesterKey: "2027_1", termKey: "sixteen-weeks", statusKey: "NOT_UPLOADED", subjectKey: "MATH", courseCode: "102", sectionCodeKey: "001", professorKey: "profFail" }) },
        { id: "o4", data: () => ({ semesterKey: "2027_1", termKey: "sixteen-weeks", statusKey: "NOT_UPLOADED", subjectKey: "DATA", courseCode: "20000", sectionCodeKey: "003", professorKey: "profDev" }) }
    ]
    const courses = [
        { id: "c1", data: () => ({ subjectKey: "CPSC", courseCode: "44000", name: "Software Engineering" }) },
        { id: "c2", data: () => ({ subjectKey: "DATA", courseCode: "20000", name: "Intro to Data Science" }) }
    ]

    const makeQuery = (docs, filters = []) => ({
        where(field, op, value) {
            return makeQuery(docs, [...filters, { field, op, value }])
        },
        async get() {
            const matched = docs.filter(doc => {
                const data = doc.data()
                return filters.every(({ field, op, value }) =>
                    op === "==" ? data[field] === value : op === "in" ? value.includes(data[field]) : true
                )
            })
            return { docs: matched }
        }
    })

    let activeCaller = "admin1"
    const fakeDb = {
        collection(name) {
            if (name === "periods") return makeQuery(periods)
            if (name === "offerings") return makeQuery(offerings)
            if (name === "courses") return makeQuery(courses)
            return {
                doc(id) {
                    const docId = id || `ticket-${++nextId}`
                    return {
                        id: docId,
                        async set(data) {
                            tickets.set(docId, data)
                        },
                        async update(patch) {
                            userUpdates.push({ collection: name, id: docId, patch })
                        },
                        async get() {
                            if (name === "email-tickets") {
                                return {
                                    id: docId,
                                    exists: tickets.has(docId),
                                    data: () => tickets.get(docId)
                                }
                            }
                            return {
                                id: docId,
                                exists: Boolean(users[docId]),
                                data: () => users[docId]
                            }
                        }
                    }
                }
            }
        },
        async getAll(...refs) {
            return refs.map(ref => ({
                id: ref.id,
                exists: Boolean(users[ref.id]),
                data: () => users[ref.id]
            }))
        }
    }

    const { sendSyllabusReminders } = loadWithMocks(
        path.join(EMAIL_OPS_DIR, "sendSyllabusReminders.js"),
        {
            "firebase-functions/v2/https": {
                onCall: (_opts, handler) => handler,
                HttpsError: class HttpsError extends Error {
                    constructor(code, message) {
                        super(message)
                        this.code = code
                    }
                }
            },
            "firebase-admin/firestore": {
                getFirestore: () => fakeDb,
                FieldValue: { serverTimestamp: () => "SERVER_TS" },
                Timestamp: { now: () => fakeTimestamp(1_700_000_000_000) }
            },
            "./utils/shared/reminderHelpers.js": {
                formatDisplayName: (f, l) => [f, l].filter(Boolean).join(" "),
                formatSenderDisplayName,
                getCurrentSemesterKey: async () => "2027_1"
            },
            "#utils/authorization.js": {
                requireAdmin: async () => ({
                    id: activeCaller,
                    data: () => users[activeCaller]
                })
            },
            "#config/secrets.js": {
                AWS_ACCESS_KEY_ID: { value: () => "ak" },
                AWS_SECRET_ACCESS_KEY: { value: () => "sk" }
            },
            "./utils/shared/uploadRawEmailToStorage.js": {
                uploadRawEmailToStorage: async () => "path"
            },
            "./utils/shared/createEmailMessageRecord.js": {
                createEmailMessageRecord: async () => ({ created: true })
            },
            "./utils/outbound/broadcastTicketEmail.js": {
                broadcastTicketEmail: async (payload) => {
                    broadcasts.push(payload)
                    if (payload.recipientEmails[0] === "prof3@example.edu") {
                        return { status: "ERROR", successfulRecipients: [], failedRecipients: payload.recipientEmails }
                    }
                    return { status: "SUCCESS", successfulRecipients: payload.recipientEmails, failedRecipients: [] }
                }
            },
            "./utils/outbound/sendNoticeEmail.js": {
                sendNoticeEmail: async (payload) => {
                    notices.push(payload)
                    return { skipped: false, successfulRecipients: payload.recipientEmails, failedRecipients: [] }
                }
            }
        }
    )

    // Duplicate professorKey in the same batch must be rejected.
    await assert.rejects(
        () => sendSyllabusReminders({
            data: {
                professorKeys: ["profNew", "profNew"],
                collectionGroup: "first-eight-and-sixteen"
            }
        }),
        /Duplicate professorKey/
    )

    // Normal admin batch: filters non-developer respondents, skips missing profs, uses semesterKey.
    const result = await sendSyllabusReminders({
        data: {
            professorKeys: ["profNew", "profPrev", "profFail", "missingProf"],
            collectionGroup: "first-eight-and-sixteen",
            assignedRespondentKeys: ["dev1", "nonDev", "dev1", "missing-user"],
            extraNote: "Thanks!"
        }
    })

    assert.strictEqual(tickets.size, 3)
    assert.strictEqual(result.results.length, 4)
    assert.strictEqual(result.results.find(r => r.professorEmail === "prof1@example.edu").status, "SUCCESS")
    assert.strictEqual(result.results.find(r => r.professorEmail === "prof2@example.edu").status, "SUCCESS")
    assert.strictEqual(result.results.find(r => r.professorEmail === "prof3@example.edu").status, "ERROR")
    assert.strictEqual(result.results.find(r => r.professorName === "missingProf").ticketKey, null)

    const storedTicket = tickets.get("ticket-1")
    assert.deepStrictEqual(
        Object.keys(storedTicket).sort(),
        ["assignedRespondentKeys", "collectionGroup", "createdAt", "createdBy", "professorKey", "semesterKey"]
    )
    assert.strictEqual(storedTicket.collectionGroup, "first-eight-and-sixteen")
    assert.strictEqual(storedTicket.semesterKey, "2027_1")
    assert.deepStrictEqual(storedTicket.assignedRespondentKeys, ["dev1"])
    const rawFrom = broadcasts[0].rawEmailBuffer.toString("utf8")
    assert.ok(rawFrom.includes("reminder@syllabye.org"))
    assert.ok(
        rawFrom.includes("Alex Admin via SyllaBye") ||
        rawFrom.includes(Buffer.from("Alex Admin via SyllaBye", "utf8").toString("base64"))
    )
    const parsedReminder = await parseInboundEmail(broadcasts[0].rawEmailBuffer)
    assert.strictEqual(parsedReminder.subject, "Action Required: Submit Your Syllabi [ticket]")
    assert.strictEqual(parsedReminder.headers["x-entity-ref-id"], "ticket-1")
    assert.ok(parsedReminder.text.includes("https://syllabye.org/?email=prof1%40example.edu"))
    assert.ok(parsedReminder.html.includes("href=\"https://syllabye.org/?email=prof1%40example.edu\""))

    assert.deepStrictEqual(userUpdates, [])
    assert.strictEqual(notices.length, 1)
    assert.deepStrictEqual(notices[0].recipientEmails, ["admin@example.edu", "dev1@example.edu"])

    // Developer caller safeguard: blocks non-developer professor, allows developer professor.
    activeCaller = "devAdmin"
    const devResult = await sendSyllabusReminders({
        data: {
            professorKeys: ["profNew", "profDev"],
            collectionGroup: "first-eight-and-sixteen"
        }
    })
    assert.strictEqual(devResult.results.find(r => r.professorEmail === "prof1@example.edu").status, "ERROR")
    assert.ok(devResult.results.find(r => r.professorEmail === "prof1@example.edu").error.includes("only send reminders to other developers"))
    assert.strictEqual(devResult.results.find(r => r.professorEmail === "profdev@example.edu").status, "SUCCESS")
})
