const fs = require("fs");
const path = require("path");
const {execSync} = require("child_process");


const PROJECT_ID = "syllabye-4a90d";
const REGION = "us-central1";
const FUNCTION_NAME = "syllabus-testScoreSyllabusAgainstOffering";
const ENDPOINT_URL = `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/${FUNCTION_NAME}`;

const DATA_DIRECTORY = path.join(__dirname, "data", "testSyllabi");
const REPORT_PATH = path.join(DATA_DIRECTORY, "report.json");

const REQUEST_TIMEOUT = 120000;
const CONFIDENCE_THRESHOLD = 0.90;

const OFFERING_FIELDS = [
    "subjectCode",
    "courseCode",
    "sectionCode",
    "academicTerm",
    "professorNameFirst",
    "professorNameLast",
];


// Get an identity token for the private Cloud Function.
function getIdentityToken() {
    return execSync("gcloud auth print-identity-token", { encoding: "utf8" }).trim();
}


// Generate incorrect values for an offering field.
function getMutations(field, value) {
    const mutations = [];

    if (field === "subjectCode") {
        mutations.push(`${value}X`);
    }

    if (field === "courseCode" || field === "sectionCode") {
        if (/^\d+$/.test(value)) {
            const number = Number(value);
            const padding = value.length;

            mutations.push(String(number + 1).padStart(padding, "0"));
            mutations.push(String(number - 1).padStart(padding, "0"));
        } else {
            mutations.push(`${value}X`);
        }
    }

    if (field === "academicTerm") {
        const seasons = ["Fall", "Spring", "Summer", "Winter"];
        const currentSeason = seasons.find(season =>
            value.toLowerCase().includes(season.toLowerCase())
        );

        if (currentSeason) {
            for (const season of seasons) {
                if (season !== currentSeason) {
                    mutations.push(
                        value.replace(
                            new RegExp(currentSeason, "i"),
                            season
                        )
                    );
                }
            }
        } else {
            mutations.push(`${value}X`);
        }
    }

    if (field === "professorNameFirst" || field === "professorNameLast") {
        mutations.push(`${value}a`);

        if (value.length > 1) {
            const lastCharacter = value.slice(-1);
            const replacement = lastCharacter.toLowerCase() === "a" ? "e" : "a";

            mutations.push(`${value.slice(0, -1)}${replacement}`);
        }
    }

    return [...new Set(mutations)].filter(mutation => mutation !== value);
}


// Generate individual and combined incorrect offering data.
function generateMutations(expectedOfferingData) {
    const mutations = [];

    for (const field of OFFERING_FIELDS) {
        const value = expectedOfferingData[field];

        if (typeof value !== "string" || !value) {
            continue;
        }

        for (const mutatedValue of getMutations(field, value)) {
            mutations.push({
                name: `${field}: ${mutatedValue}`,
                expectedOfferingData: {
                    ...expectedOfferingData,
                    [field]: mutatedValue,
                },
            });
        }
    }

    const combinations = [
        ["courseCode", "sectionCode"],
        ["subjectCode", "courseCode"],
        ["academicTerm", "sectionCode"],
        ["professorNameFirst", "professorNameLast"],
        ["courseCode", "sectionCode", "academicTerm"],
    ];

    for (const fields of combinations) {
        const mutatedOfferingData = {...expectedOfferingData};

        for (const field of fields) {
            const value = expectedOfferingData[field];

            if (typeof value !== "string" || !value) {
                continue;
            }

            const fieldMutations = getMutations(field, value);

            if (fieldMutations.length > 0) {
                mutatedOfferingData[field] = fieldMutations[0];
            }
        }

        if (
            fields.some(field =>
                mutatedOfferingData[field] !== expectedOfferingData[field]
            )
        ) {
            mutations.push({
                name: `Combination: ${fields.join(", ")}`,
                expectedOfferingData: mutatedOfferingData,
            });
        }
    }

    return mutations;
}


// Send one test to the Cloud Function.
async function runTest({
    caseName,
    testName,
    fileBuffer,
    expectedOfferingData,
    expectedMatch,
}) {
    const identityToken = getIdentityToken();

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
                "Authorization": `Bearer ${identityToken}`,
            },
            body: JSON.stringify({
                fileBase64: fileBuffer.toString("base64"),
                expectedOfferingData,
            }),
            signal: controller.signal,
        });

        const responseText = await response.text();

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}: ${responseText}`
            );
        }

        const responseData = JSON.parse(responseText);

        if (!responseData.success) {
            throw new Error(
                responseData.error || "Cloud Function returned success: false"
            );
        }

        const results = responseData.results;

        const actualMatch = Object.values(results).every(
            value => value >= CONFIDENCE_THRESHOLD
        );

        const passed = actualMatch === expectedMatch;

        console.log(
            `${passed ? "PASS" : "FAIL"} | ${caseName} | ${testName}`
        );

        return {
            caseName,
            testName,
            expectedMatch,
            actualMatch,
            confidenceThreshold: CONFIDENCE_THRESHOLD,
            passed,
            results,
        };
    } finally {
        clearTimeout(timeout);
    }
}


// Calculate a rate safely, returning null when its denominator is zero.
function calculateRate(numerator, denominator) {
    return denominator === 0 ? null : numerator / denominator;
}


// Run all tests for one syllabus case.
async function runSyllabusTests(caseDirectory) {
    const caseName = path.basename(caseDirectory);

    const caseFile = path.join(caseDirectory, "case.json");
    const caseData = JSON.parse(fs.readFileSync(caseFile, "utf8"));

    const documentFiles = fs.readdirSync(caseDirectory).filter(file =>
        file.toLowerCase().endsWith(".pdf")
    );

    if (documentFiles.length !== 1) {
        throw new Error(
            `${caseName} must contain exactly one PDF document.`
        );
    }

    const fileBuffer = fs.readFileSync(
        path.join(caseDirectory, documentFiles[0])
    );

    // Non-syllabus documents are tested once without offering information.
    if (caseData.isSyllabus === false) {
        return [
            await runTest({
                caseName,
                testName: "Non-syllabus document",
                fileBuffer,
                expectedOfferingData: {},
                expectedMatch: false,
            }),
        ];
    }

    if (!caseData.expectedOfferingData) {
        throw new Error(
            `${caseName} is missing expectedOfferingData.`
        );
    }

    const expectedMatch = caseData.expectedMatch ?? true;

    const results = [];

    // Test the original document against its correct offering information.
    results.push(
        await runTest({
            caseName,
            testName: "Original offering data",
            fileBuffer,
            expectedOfferingData: caseData.expectedOfferingData,
            expectedMatch,
        })
    );

    // Only generate negative tests when the original document is expected
    // to match. A known-invalid syllabus should be tested on its own.
    if (expectedMatch) {
        const mutations = generateMutations(
            caseData.expectedOfferingData
        );

        for (const mutation of mutations) {
            results.push(
                await runTest({
                    caseName,
                    testName: mutation.name,
                    fileBuffer,
                    expectedOfferingData: mutation.expectedOfferingData,
                    expectedMatch: false,
                })
            );
        }
    }

    return results;
}


// Run every test case.
async function main() {
    if (ENDPOINT_URL === "REPLACE_WITH_TEST_FUNCTION_URL") {
        throw new Error("Set ENDPOINT_URL before running the script.");
    }

    console.log(`Confidence threshold: ${(CONFIDENCE_THRESHOLD * 100).toFixed(0)}%`);

    const caseDirectories = fs.readdirSync(DATA_DIRECTORY)
        .map(name => path.join(DATA_DIRECTORY, name))
        .filter(directory => fs.statSync(directory).isDirectory());

    const allResults = [];
    const errors = [];

    for (const caseDirectory of caseDirectories) {
        try {
            const results = await runSyllabusTests(caseDirectory);
            allResults.push(...results);
        } catch (error) {
            const caseName = path.basename(caseDirectory);

            console.error(`ERROR | ${caseName} | ${error.message}`);

            errors.push({
                caseName,
                error: error.message,
            });
        }
    }

    const truePositive = allResults.filter(
        result => result.expectedMatch && result.actualMatch
    ).length;

    const trueNegative = allResults.filter(
        result => !result.expectedMatch && !result.actualMatch
    ).length;

    const falsePositive = allResults.filter(
        result => !result.expectedMatch && result.actualMatch
    ).length;

    const falseNegative = allResults.filter(
        result => result.expectedMatch && !result.actualMatch
    ).length;

    const total = allResults.length;

    const precision = calculateRate(
        truePositive,
        truePositive + falsePositive
    );

    const recall = calculateRate(
        truePositive,
        truePositive + falseNegative
    );

    const summary = {
        total,
        passed: allResults.filter(result => result.passed).length,
        failed: allResults.filter(result => !result.passed).length,
        errors: errors.length,

        truePositive,
        trueNegative,
        falsePositive,
        falseNegative,

        accuracy: calculateRate(
            truePositive + trueNegative,
            total
        ),

        precision,
        recall,

        specificity: calculateRate(
            trueNegative,
            trueNegative + falsePositive
        ),

        f1Score: precision === null || recall === null ||
            precision + recall === 0
            ? null
            : 2 * precision * recall / (precision + recall),

        falsePositiveRate: calculateRate(
            falsePositive,
            falsePositive + trueNegative
        ),

        falseNegativeRate: calculateRate(
            falseNegative,
            falseNegative + truePositive
        ),
    };

    const report = {
        timestamp: new Date().toISOString(),
        confidenceThreshold: CONFIDENCE_THRESHOLD,
        summary,
        results: allResults,
        errors,
    };

    fs.writeFileSync(
        REPORT_PATH,
        JSON.stringify(report, null, 4)
    );

    console.log("\nTest Summary");
    console.log("------------");
    console.log(`Total:  ${summary.total}`);
    console.log(`Passed: ${summary.passed}`);
    console.log(`Failed: ${summary.failed}`);
    console.log(`Errors: ${summary.errors}`);

    console.log("\nConfusion Matrix");
    console.log("----------------");
    console.log(`True Positive:  ${summary.truePositive}`);
    console.log(`True Negative:  ${summary.trueNegative}`);
    console.log(`False Positive: ${summary.falsePositive}`);
    console.log(`False Negative: ${summary.falseNegative}`);

    console.log("\nRates");
    console.log("-----");
    console.log(`Accuracy:            ${formatRate(summary.accuracy)}`);
    console.log(`Precision:           ${formatRate(summary.precision)}`);
    console.log(`Recall (Sensitivity): ${formatRate(summary.recall)}`);
    console.log(`Specificity:         ${formatRate(summary.specificity)}`);
    console.log(`F1 Score:            ${formatRate(summary.f1Score)}`);
    console.log(`False Positive Rate: ${formatRate(summary.falsePositiveRate)}`);
    console.log(`False Negative Rate: ${formatRate(summary.falseNegativeRate)}`);

    console.log(`\nReport saved to: ${REPORT_PATH}`);

    if (summary.failed > 0 || summary.errors > 0) {
        process.exitCode = 1;
    }
}


// Format a rate as a percentage, or N/A when it cannot be calculated.
function formatRate(rate) {
    return rate === null ? "N/A" : `${(rate * 100).toFixed(2)}%`;
}


main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});