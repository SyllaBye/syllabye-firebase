const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

// -----------------------------------------------------------------------------
// Configuration
// -----------------------------------------------------------------------------

const PROJECT_ID = "syllabye-4a90d";
const REGION = "us-central1";
const FUNCTION_NAME = "syllabus-testScoreSyllabusAgainstOffering";
const ENDPOINT_URL = `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/${FUNCTION_NAME}`;

const DATA_DIRECTORY = path.join(__dirname, "data", "testSyllabi");
const REPORT_PATH = path.join(DATA_DIRECTORY, "report.json");

const MODEL = "gemini-decision-2";
const REQUEST_TIMEOUT = 120_000;

const ACCEPTANCE_THRESHOLD = 0.95;
const DENIAL_THRESHOLD = 0.05;

const NEGATIVE_VARIATIONS_PER_SYLLABUS = 10;
const RANDOM_SEED = 20261217;

// -----------------------------------------------------------------------------
// Questions and offering fields
// -----------------------------------------------------------------------------

const QUESTIONS = {
    subjectCodeMatches: ["subjectCode"],
    courseCodeMatches: ["courseCode"],
    sectionCodeMatches: ["sectionCode"],
    academicTermMatches: ["academicTerm"],
    professorMatches: ["professorNameFirst", "professorNameLast"],
};

const FIELD_TO_QUESTION = {
    subjectCode: "subjectCodeMatches",
    courseCode: "courseCodeMatches",
    sectionCode: "sectionCodeMatches",
    academicTerm: "academicTermMatches",
    professorNameFirst: "professorMatches",
    professorNameLast: "professorMatches",
};

const OFFERING_QUESTIONS = Object.keys(QUESTIONS);
const OFFERING_FIELDS = Object.keys(FIELD_TO_QUESTION);

const IGNORE_OFFERING_DATA = Object.fromEntries(
    OFFERING_FIELDS.map(field => [field, "IGNORE"])
);

// -----------------------------------------------------------------------------
// Mutation pools
// -----------------------------------------------------------------------------

const LEWIS_SUBJECT_CODES = [
    "ACCT", "AERO", "ARTS", "AVMT", "AVTR", "BIOL", "BSAD", "BSAN",
    "BGEN", "CHEM", "CNST", "COUN", "CPSC", "CSDS", "CSJS", "COMM",
    "CULN", "DATA", "DENT", "ECON", "ECED", "ECEN", "EDLD", "EDUC",
    "ELED", "ENGL", "ENLE", "ESLA", "ENTR", "FINA", "FLAN", "GSEM",
    "HCMT", "HCLD", "HIST", "HLSC", "HOST", "HUPR", "HURM", "HIIM",
    "INSY", "MATH", "MDAS", "MILI", "MKTG", "MMEG", "MUSC", "NURS",
    "OTED", "ORGL", "PHIL", "PHYS", "POLS", "PROF", "PROJ", "PSAD",
    "PSYC", "PRLG", "PHMT", "PTED", "RADT", "RDLT", "READ", "RESP",
    "SCED", "SCWK", "SCMT", "SOCI", "SPAN", "SPED", "SPMT", "SLPA",
    "THEO", "THTR", "TLDE", "UNIV", "WLAN",
];

const LEWIS_COURSE_CODES = [
    "19600", "19603", "19606", "19607", "19608", "20000", "20600",
    "20900", "21000", "21500", "22000", "23000", "23500", "24500",
    "24700", "25000", "28100", "30000", "30500", "31000", "31500",
    "33000", "34000", "34500", "35000", "36500", "40000", "41000",
    "41500", "47000", "47100", "47200", "49000", "50000", "50100",
];

const LEWIS_FACULTY = [
    ["Fuad", "Abu Zahra"],
    ["Sam", "Abuomar"],
    ["Mahmood", "Al-Khassaweneh"],
    ["Khaled", "Alrfou"],
    ["Manoj", "Bhat"],
    ["Vadim", "Biryukov"],
    ["Jake", "Cho"],
    ["Dana", "Dominiak"],
    ["Thomas", "Dupre"],
    ["Amanda", "Harsy"],
    ["Cindy", "Howard"],
    ["Victoria", "Kim"],
    ["Rami", "Khasawneh"],
    ["Marie", "Meyer"],
    ["David", "Nowak"],
    ["Safwan", "Omari"],
    ["Jason", "Perry"],
    ["Matt", "Plass"],
    ["Eric", "Pogue"],
    ["Adam", "Schultze"],
    ["Michael", "Smith"],
    ["Eric", "Spangler"],
    ["Jayme", "Speva"],
    ["Brittany", "Stephenson"],
    ["Cara", "Sulyok"],
    ["Piotr", "Szczurek"],
    ["Indika", "Udagedara"],
    ["Fadi", "Wedyan"],
    ["Bo", "Xu"],
    ["Wanyu", "Zang"],
    ["Oguzhan", "Batmaz"],
    ["Emmanuel", "Aidoo"],
    ["Henry", "Bui"],
    ["Wei", "Chen"],
    ["Ting", "He"],
    ["Lawrence", "Hill"],
    ["Mark", "Napier"],
    ["Yinan", "Ni"],
    ["John", "Nyhoff"],
    ["Iyad", "Rock"],
    ["David", "Townsend"],
    ["Apostolos", "Xanthopoulos"],
    ["Elizabeth", "Belgio"],
    ["Brie", "Brubaker"],
    ["James", "DeMory"],
    ["Ian", "Gladding"],
    ["Tanqueray", "Hart"],
    ["Shan", "Lin"],
    ["James", "Oakley"],
    ["Michele", "Ryan"],
    ["Dawn", "Schneider"],
    ["Chandra", "Sekhar"],
    ["Ibrahim", "Mescioglu"],
    ["Reza", "Gharoie Ahangar"],
    ["Anugna", "Reddy Gondi"],
    ["Taeyong", "Kim"],
    ["Eunjung", "Lee"],
    ["Bushra", "Malik"],
    ["Zheng", "Zhou"],
    ["Lesley", "Page"],
    ["Yasmin", "Babalou"],
    ["Sheila", "Boysen"],
    ["Michael", "Cherry"],
    ["Matthew", "Gier"],
    ["Robert", "Harris"],
    ["Scott", "Kerth"],
    ["Tim", "McBride"],
    ["Shibu", "Philip"],
];

// -----------------------------------------------------------------------------
// General helpers
// -----------------------------------------------------------------------------

function createRandom(seed) {
    let state = seed >>> 0;

    return () => {
        state += 0x6D2B79F5;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function randomChoice(values, random) {
    if (!values.length) {
        throw new Error("Cannot choose from an empty collection.");
    }

    return values[Math.floor(random() * values.length)];
}

function unique(values) {
    return [...new Set(
        values
            .filter(value => typeof value === "string" && value.trim())
            .map(value => value.trim())
    )];
}

function chooseDifferent(values, currentValue, random, description) {
    const alternatives = values.filter(value => value !== currentValue);

    if (!alternatives.length) {
        throw new Error(
            `No alternative ${description} available for "${currentValue}".`
        );
    }

    return randomChoice(alternatives, random);
}

function hasOfferingField(data, field) {
    return (
        typeof data[field] === "string" &&
        data[field].trim().length > 0
    );
}

function getCaseDirectories() {
    return fs.readdirSync(DATA_DIRECTORY)
        .map(name => path.join(DATA_DIRECTORY, name))
        .filter(directory => fs.statSync(directory).isDirectory())
        .sort();
}

function getIdentityToken() {
    return execSync("gcloud auth print-identity-token", {
        encoding: "utf8",
    }).trim();
}

// -----------------------------------------------------------------------------
// Case loading and validation
// -----------------------------------------------------------------------------

function loadCases() {
    return getCaseDirectories().map(directory => {
        const caseName = path.basename(directory);
        const casePath = path.join(directory, "case.json");

        if (!fs.existsSync(casePath)) {
            throw new Error(`${caseName}: missing case.json.`);
        }

        const caseData = JSON.parse(
            fs.readFileSync(casePath, "utf8")
        );

        // Find the one supported document (PDF or DOCX), regardless of its filename.
        const documentFiles = fs.readdirSync(directory).filter(file =>
            /\.(pdf|docx)$/i.test(file)
        );

        if (documentFiles.length !== 1) {
            throw new Error(
                `${caseName}: expected exactly one PDF or DOCX file, found ${documentFiles.length}.`
            );
        }

        const documentPath = path.join(directory, documentFiles[0]);
        const fileBuffer = fs.readFileSync(documentPath);

        if (!fileBuffer.length) {
            throw new Error(`${caseName}: document is empty.`);
        }

        const isSyllabus = caseData.isSyllabus !== false;

        if (!isSyllabus) {
            return {
                caseName,
                isSyllabus: false,
                fileBuffer,
            };
        }

        const offeringData = caseData.expectedOfferingData;

        if (
            !offeringData ||
            typeof offeringData !== "object" ||
            Array.isArray(offeringData)
        ) {
            throw new Error(
                `${caseName}: expectedOfferingData must be an object.`
            );
        }

        for (const field of Object.keys(offeringData)) {
            if (!OFFERING_FIELDS.includes(field)) {
                throw new Error(
                    `${caseName}: unsupported offering field "${field}".`
                );
            }

            if (!hasOfferingField(offeringData, field)) {
                throw new Error(
                    `${caseName}: invalid or empty offering field "${field}".`
                );
            }
        }

        const availableQuestions = getAvailableQuestions(offeringData);

        if (!availableQuestions.length) {
            throw new Error(
                `${caseName}: not enough offering data to evaluate any questions.`
            );
        }

        const falsifyFields = caseData.falsifyFields ?? [];

        if (!Array.isArray(falsifyFields)) {
            throw new Error(
                `${caseName}: falsifyFields must be an array.`
            );
        }

        const uniqueFalsifyFields = [...new Set(falsifyFields)];

        for (const field of uniqueFalsifyFields) {
            if (!OFFERING_FIELDS.includes(field)) {
                throw new Error(
                    `${caseName}: unknown falsification field "${field}".`
                );
            }

            if (!hasOfferingField(offeringData, field)) {
                throw new Error(
                    `${caseName}: cannot falsify missing field "${field}".`
                );
            }

            if (!availableQuestions.includes(FIELD_TO_QUESTION[field])) {
                throw new Error(
                    `${caseName}: cannot falsify "${field}" because its question is unavailable.`
                );
            }
        }

        if (
            caseData.expectedMatch !== undefined &&
            typeof caseData.expectedMatch !== "boolean"
        ) {
            throw new Error(
                `${caseName}: expectedMatch must be a boolean.`
            );
        }

        return {
            caseName,
            isSyllabus: true,
            fileBuffer,
            offeringData,
            availableQuestions,
            falsifyFields: uniqueFalsifyFields,
            expectedMatch: caseData.expectedMatch ?? true,
        };
    });
}

function getAvailableQuestions(offeringData) {
    return OFFERING_QUESTIONS.filter(question =>
        QUESTIONS[question].every(field =>
            hasOfferingField(offeringData, field)
        )
    );
}

// -----------------------------------------------------------------------------
// Mutation pools
// -----------------------------------------------------------------------------

function buildValuePools(cases) {
    const offerings = cases
        .filter(testCase => testCase.isSyllabus)
        .map(testCase => testCase.offeringData);

    const faculty = new Map(
        LEWIS_FACULTY.map(person => [
            `${person[0].toLowerCase()}|${person[1].toLowerCase()}`,
            person,
        ])
    );

    for (const offering of offerings) {
        const first = offering.professorNameFirst;
        const last = offering.professorNameLast;

        if (
            typeof first === "string" && first.trim() &&
            typeof last === "string" && last.trim()
        ) {
            const person = [first.trim(), last.trim()];

            faculty.set(
                `${person[0].toLowerCase()}|${person[1].toLowerCase()}`,
                person
            );
        }
    }

    return {
        subjectCodes: unique([
            ...LEWIS_SUBJECT_CODES,
            ...offerings.map(item => item.subjectCode),
        ]),

        courseCodes: unique([
            ...LEWIS_COURSE_CODES,
            ...offerings.map(item => item.courseCode),
        ]),

        sectionCodes: unique(
            offerings.map(item => item.sectionCode)
        ),

        academicTerms: unique([
            ...offerings.map(item => item.academicTerm),
            ...[2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034]
                .flatMap(year => [
                    `Fall ${year}`,
                    `Spring ${year}`,
                    `Summer ${year}`,
                ]),
        ]),

        faculty: [...faculty.values()],
    };
}

// -----------------------------------------------------------------------------
// Field mutations
// -----------------------------------------------------------------------------

function mutateNumericDigit(value, random, excludeLastDigit = false) {
    if (!/^\d+$/.test(value) || value.length < 2) {
        return null;
    }

    const positions = value
        .split("")
        .map((_, index) => index)
        .filter(index =>
            !excludeLastDigit || index !== value.length - 1
        );

    if (!positions.length) return null;

    const position = randomChoice(positions, random);
    const digits = value.split("");
    const original = Number(digits[position]);

    const directions = [
        ...(original < 9 ? [1] : []),
        ...(original > 0 ? [-1] : []),
    ];

    digits[position] = String(
        original + randomChoice(directions, random)
    );

    return digits.join("");
}

function mutateCourseCode(value, index, pools, random) {
    if (index % 2 === 0) {
        return chooseDifferent(
            pools.courseCodes,
            value,
            random,
            "course code"
        );
    }

    return (
        mutateNumericDigit(value, random, index % 4 === 1) ??
        chooseDifferent(
            pools.courseCodes,
            value,
            random,
            "course code"
        )
    );
}

function mutateSectionCode(value, pools, random) {
    const alternatives = pools.sectionCodes.filter(
        candidate => candidate !== value
    );

    if (alternatives.length && random() < 0.5) {
        return randomChoice(alternatives, random);
    }

    return mutateNumericDigit(value, random) ?? `${value}X`;
}

function mutateFacultyName(value, nameIndex, pools, random) {
    const alternatives = unique(
        pools.faculty.map(person => person[nameIndex])
    ).filter(name =>
        name.toLowerCase() !== value.toLowerCase()
    );

    return chooseDifferent(
        alternatives,
        value,
        random,
        "faculty name"
    );
}

function mutateField(field, value, index, pools, random) {
    switch (field) {
        case "subjectCode":
            return chooseDifferent(
                pools.subjectCodes,
                value,
                random,
                "subject code"
            );

        case "courseCode":
            return mutateCourseCode(value, index, pools, random);

        case "sectionCode":
            return mutateSectionCode(value, pools, random);

        case "academicTerm":
            return chooseDifferent(
                pools.academicTerms,
                value,
                random,
                "academic term"
            );

        case "professorNameFirst":
            return mutateFacultyName(value, 0, pools, random);

        case "professorNameLast":
            return mutateFacultyName(value, 1, pools, random);

        default:
            throw new Error(`Unsupported mutation field "${field}".`);
    }
}

function generateMutations(offeringData, pools, random) {
    const fieldsToMutate = OFFERING_FIELDS.filter(field =>
        hasOfferingField(offeringData, field)
    );

    if (!fieldsToMutate.length) {
        return [];
    }

    return Array.from(
        { length: NEGATIVE_VARIATIONS_PER_SYLLABUS },
        (_, index) => {
            const mutated = { ...offeringData };

            // Every available offering field is changed in every variation.
            for (const field of fieldsToMutate) {
                mutated[field] = mutateField(
                    field,
                    offeringData[field],
                    index,
                    pools,
                    random
                );

                if (mutated[field] === offeringData[field]) {
                    throw new Error(
                        `Mutation failed to change "${field}".`
                    );
                }
            }

            return mutated;
        }
    );
}

// -----------------------------------------------------------------------------
// Baseline expectations
// -----------------------------------------------------------------------------

function getBaselineExpectedMatches(testCase) {
    const expectedMatches = {
        isSyllabus: true,
    };

    const falsifyFields = new Set(testCase.falsifyFields);

    // An explicitly negative case with no falsifyFields means every
    // available offering question is expected to be negative.
    if (!testCase.expectedMatch && !falsifyFields.size) {
        for (const question of testCase.availableQuestions) {
            expectedMatches[question] = false;
        }

        return expectedMatches;
    }

    // Otherwise, only explicitly falsified fields are expected to mismatch.
    for (const question of testCase.availableQuestions) {
        const fields = QUESTIONS[question];

        expectedMatches[question] = !fields.some(field =>
            falsifyFields.has(field)
        );
    }

    return expectedMatches;
}

function getMutationExpectedMatches(testCase) {
    return {
        ...Object.fromEntries(
            testCase.availableQuestions.map(question => [
                question,
                false,
            ])
        ),
        isSyllabus: true,
    };
}

// -----------------------------------------------------------------------------
// API and score evaluation
// -----------------------------------------------------------------------------

function classifyScore(score) {
    if (
        typeof score !== "number" ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 1
    ) {
        throw new Error("Cloud Function returned an invalid confidence score.");
    }

    if (score >= ACCEPTANCE_THRESHOLD) return "pass";
    if (score <= DENIAL_THRESHOLD) return "fail";

    return "ambiguous";
}

function evaluateScores(scores, expectedMatches, questionsToEvaluate) {
    const questions = {};

    for (const question of questionsToEvaluate) {
        const confidence = scores?.[question];
        const classification = classifyScore(confidence);
        const expectedMatch = expectedMatches[question];

        if (typeof expectedMatch !== "boolean") {
            throw new Error(
                `Missing expected answer for "${question}".`
            );
        }

        const outcome = classification === "ambiguous"
            ? "ambiguous"
            : classification === (expectedMatch ? "pass" : "fail")
                ? "correct"
                : "incorrect";

        questions[question] = {
            confidence,
            classification,
            expectedMatch,
            outcome,
        };
    }

    return questions;
}

async function scoreSyllabus({
    token,
    fileBuffer,
    expectedOfferingData,
}) {
    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        REQUEST_TIMEOUT
    );

    try {
        const response = await fetch(ENDPOINT_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                fileBase64: fileBuffer.toString("base64"),
                expectedOfferingData,
                model: MODEL,
            }),
            signal: controller.signal,
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}: ${JSON.stringify(data)}`
            );
        }

        if (!data?.success) {
            throw new Error(
                data?.error || "Cloud Function request failed."
            );
        }

        if (data.model !== MODEL) {
            throw new Error(
                `Unexpected model returned: ${data.model}`
            );
        }

        return data.results;
    } finally {
        clearTimeout(timeout);
    }
}

// -----------------------------------------------------------------------------
// Progress
// -----------------------------------------------------------------------------

function createProgressBar(total) {
    let completed = 0;

    return function updateProgress() {
        completed++;

        const width = 30;
        const percentage = total ? completed / total : 1;
        const filled = Math.round(width * percentage);

        const bar =
            "█".repeat(filled) +
            "░".repeat(width - filled);

        process.stdout.write(
            `\rTesting [${bar}] ${Math.round(percentage * 100)}% ` +
            `(${completed}/${total})`
        );

        if (completed === total) {
            process.stdout.write("\n");
        }
    };
}

// -----------------------------------------------------------------------------
// Test execution
// -----------------------------------------------------------------------------

async function runTest({
    token,
    testCase,
    testType,
    expectedOfferingData,
    expectedMatches,
    questionsToEvaluate,
    updateProgress,
}) {
    const isOfferingTest = questionsToEvaluate.some(question =>
        OFFERING_QUESTIONS.includes(question)
    );

    const result = {
        caseName: testCase.caseName,
        testType,
        ...(isOfferingTest && {
            originalOfferingData: testCase.offeringData,
            testedOfferingData: expectedOfferingData,
            changedFields: OFFERING_FIELDS.filter(field =>
                testCase.offeringData[field] !== expectedOfferingData[field]
            ),
        }),
    };

    try {
        const scores = await scoreSyllabus({
            token,
            fileBuffer: testCase.fileBuffer,
            expectedOfferingData,
        });

        result.questions = evaluateScores(
            scores,
            expectedMatches,
            questionsToEvaluate
        );
    } catch (error) {
        result.error = error.message;
    } finally {
        updateProgress();
    }

    return result;
}

async function runSyllabusCase({
    token,
    testCase,
    pools,
    random,
    updateProgress,
}) {
    const questionsToEvaluate = [
        ...testCase.availableQuestions,
        "isSyllabus",
    ];

    const results = [];

    // Baseline test.
    results.push(await runTest({
        token,
        testCase,
        testType: "baseline",
        expectedOfferingData: testCase.offeringData,
        expectedMatches: getBaselineExpectedMatches(testCase),
        questionsToEvaluate,
        updateProgress,
    }));

    // Ten negative tests. Every available offering field is changed.
    const mutations = generateMutations(
        testCase.offeringData,
        pools,
        random
    );

    const mutationExpectedMatches = getMutationExpectedMatches(testCase);

    for (const mutatedOffering of mutations) {
        results.push(await runTest({
            token,
            testCase,
            testType: "negative",
            expectedOfferingData: mutatedOffering,
            expectedMatches: mutationExpectedMatches,
            questionsToEvaluate,
            updateProgress,
        }));
    }

    return results;
}

async function runNonSyllabusCase({
    token,
    testCase,
    updateProgress,
}) {
    return runTest({
        token,
        testCase,
        testType: "non-syllabus",
        expectedOfferingData: IGNORE_OFFERING_DATA,
        expectedMatches: {
            isSyllabus: false,
        },
        questionsToEvaluate: ["isSyllabus"],
        updateProgress,
    });
}

// -----------------------------------------------------------------------------
// Statistics and reporting
// -----------------------------------------------------------------------------

function calculateStatistics(results, question) {
    const values = results
        .map(result => result.questions?.[question])
        .filter(Boolean);

    const total = values.length;
    const expectedPositive = values.filter(
        item => item.expectedMatch
    ).length;

    const expectedNegative = total - expectedPositive;

    const errors = values.filter(
        item => item.outcome === "incorrect"
    ).length;

    const ambiguous = values.filter(
        item => item.outcome === "ambiguous"
    ).length;

    return {
        total,
        expectedPositive,
        expectedNegative,
        errors,
        errorRate: total ? errors / total : 0,
        ambiguous,
        ambiguityRate: total ? ambiguous / total : 0,
    };
}

function formatRate(count, total, rate) {
    return `${count}/${total} (${(rate * 100).toFixed(1)}%)`;
}

function writeReport(results, errors, totalPlannedTests) {
    const questions = Object.fromEntries(
        [...OFFERING_QUESTIONS, "isSyllabus"].map(question => [
            question,
            calculateStatistics(results, question),
        ])
    );

    // API failures are stored on individual results by runTest().
    // Include them in the report's top-level errors as well.
    const requestErrors = results
        .filter(result => result.error)
        .map(result => ({
            caseName: result.caseName,
            testType: result.testType,
            error: result.error,
        }));

    const allErrors = [...errors, ...requestErrors];
    const failedCases = new Set(
        allErrors.map(error => error.caseName)
    ).size;

    const summary = {
        completedTests: results.length,
        successfulTests: results.length - requestErrors.length,
        failedTests: requestErrors.length,
        plannedTests: totalPlannedTests,
        failedCases,
        questions,
    };

    const report = {
        timestamp: new Date().toISOString(),
        endpoint: ENDPOINT_URL,
        model: MODEL,
        thresholds: {
            acceptance: ACCEPTANCE_THRESHOLD,
            denial: DENIAL_THRESHOLD,
        },
        testConfiguration: {
            randomSeed: RANDOM_SEED,
            negativeVariationsPerSyllabus: NEGATIVE_VARIATIONS_PER_SYLLABUS,
        },
        summary,
        results,
        errors: allErrors,
    };

    fs.writeFileSync(
        REPORT_PATH,
        JSON.stringify(report, null, 4)
    );

    return report;
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

async function main() {
    const cases = loadCases();

    const syllabusCases = cases.filter(testCase =>
        testCase.isSyllabus
    );

    const nonSyllabusCases = cases.filter(testCase =>
        !testCase.isSyllabus
    );

    const totalPlannedTests =
        syllabusCases.length * (1 + NEGATIVE_VARIATIONS_PER_SYLLABUS) +
        nonSyllabusCases.length;

    const pools = buildValuePools(cases);
    const random = createRandom(RANDOM_SEED);

    console.log(`Loaded ${cases.length} cases.`);
    console.log(`Syllabus cases: ${syllabusCases.length}`);
    console.log(`Non-syllabus cases: ${nonSyllabusCases.length}`);
    console.log(`Planned API requests: ${totalPlannedTests}`);
    console.log(`Endpoint: ${ENDPOINT_URL}`);
    console.log(`Model: ${MODEL}\n`);

    const token = getIdentityToken();
    const updateProgress = createProgressBar(totalPlannedTests);

    const results = [];
    const errors = [];

    for (const testCase of syllabusCases) {
        try {
            results.push(...await runSyllabusCase({
                token,
                testCase,
                pools,
                random,
                updateProgress,
            }));
        } catch (error) {
            errors.push({
                caseName: testCase.caseName,
                error: error.message,
            });
        }
    }

    for (const testCase of nonSyllabusCases) {
        try {
            results.push(await runNonSyllabusCase({
                token,
                testCase,
                updateProgress,
            }));
        } catch (error) {
            errors.push({
                caseName: testCase.caseName,
                error: error.message,
            });
        }
    }

    process.stdout.write("\n");

    const report = writeReport(
        results,
        errors,
        totalPlannedTests
    );

    console.log("\nSummary");
    console.log("-------");
    console.log(`Completed tests: ${report.summary.completedTests}`);
    console.log(`Successful tests: ${report.summary.successfulTests}`);
    console.log(`Failed tests:     ${report.summary.failedTests}`);
    console.log(`Planned tests:    ${report.summary.plannedTests}`);
    console.log(`Failed cases:     ${report.summary.failedCases}`);

    console.log(
        "\nQuestion                    Expected +   Expected -   Error rate       Ambiguity rate"
    );
    console.log(
        "-----------------------------------------------------------------------------------"
    );

    for (const [question, stats] of Object.entries(
        report.summary.questions
    )) {
        if (!stats.total) continue;

        console.log(
            `${question.padEnd(27)} ` +
            `${String(stats.expectedPositive).padEnd(12)} ` +
            `${String(stats.expectedNegative).padEnd(12)} ` +
            `${formatRate(stats.errors, stats.total, stats.errorRate).padEnd(16)} ` +
            formatRate(stats.ambiguous, stats.total, stats.ambiguityRate)
        );
    }

    console.log(`\nReport: ${REPORT_PATH}`);

    if (
        report.summary.failedTests > 0 ||
        errors.length ||
        Object.values(report.summary.questions).some(
            stats => stats.errors > 0 || stats.ambiguous > 0
        )
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error("\nTest script failed:", error);
    process.exitCode = 1;
});
