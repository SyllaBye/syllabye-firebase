const test = require("node:test");
const assert = require("node:assert");
const logic = require("../src/firestoreOperations/importSemester/importLogic");
const { buildPlan } = require("../src/firestoreOperations/importSemester/planner");

// Made-up data only; never copy real people from the registrar's CSV into tests.
const goodRow = {
    "TERM": "SPRING 2027", "SUBJECT": "MATH", "COURSE NO.": "11500", "SECTION NO.": "1",
    "PERIOD DESC": "Sixteen Weeks", "COURSE NAME": "Intro to Math", "STATUS": "Active",
    "LAST NAME": "Doe", "FIRST NAME": "Jane", "EMAIL ADDRESS": "jdoe@example.edu",
};

const GROUPS = ["semesters", "periods", "subjects", "sectionCodes", "courses", "users", "offerings"];

// --- Normalizers ---

test("normalizeSection pads numbers and leaves codes alone", () => {
    assert.strictEqual(logic.normalizeSection("1"), "001");
    assert.strictEqual(logic.normalizeSection(" 12 "), "012");
    assert.strictEqual(logic.normalizeSection("W01"), "W01");
});

test("semesters convert to IDs and names", () => {
    const semester = logic.parseSemester("SPRING 2027");
    assert.strictEqual(logic.semesterId(semester), "2027_1");
    assert.strictEqual(logic.semesterName(semester), "Spring 2027");
    assert.strictEqual(logic.semesterId(logic.parseSemester("FALL 2026")), "2026_3");
    assert.strictEqual(logic.parseSemester("SPRNG 2027"), null);
    assert.strictEqual(logic.parseSemester("2027-SPRING"), null);
});

test("periodId makes a clean document ID", () => {
    assert.strictEqual(logic.periodId("Sixteen Weeks"), "sixteen-weeks");
    assert.strictEqual(logic.periodId(" First 8 Weeks "), "first-8-weeks");
});

// --- Identities ---

test("identities ignore non-identifying fields and normalize emails", () => {
    assert.strictEqual(logic.userIdentity({ email: " JDoe@Example.edu " }), "jdoe@example.edu");
    assert.strictEqual(
        logic.courseIdentity({ subjectKey: "MATH", courseCode: "11500", name: "Anything" }),
        "MATH|11500",
    );
    assert.strictEqual(
        logic.offeringIdentity({ subjectKey: "MATH", courseCode: "11500", sectionCodeKey: "001", termKey: "x" }),
        "MATH|11500|001",
    );
});

// --- Validation ---

test("a valid row passes", () => {
    const { errors, rows } = logic.validateRows([goodRow]);
    assert.deepStrictEqual(errors, []);
    assert.strictEqual(rows[0].section, "001");
});

test("bad semester and duplicates are reported with row numbers", () => {
    const { errors } = logic.validateRows([
        goodRow,
        { ...goodRow },
        { ...goodRow, "SECTION NO.": "2", "TERM": "SPRNG 2027" },
    ]);
    assert.ok(errors.some((e) => e.startsWith("Row 3: duplicate of row 2")));
    assert.ok(errors.some((e) => e.startsWith("Row 4: TERM")));
});

test("a file with more than one semester is rejected", () => {
    const { errors } = logic.validateRows([
        goodRow,
        { ...goodRow, "SECTION NO.": "2", "TERM": "FALL 2027" },
    ]);
    assert.ok(errors.some((e) => e.startsWith("File contains more than one semester")));
});

test("missing columns are reported before anything else", () => {
    const { "EMAIL ADDRESS": _removed, ...withoutEmail } = goodRow;
    const { errors } = logic.validateRows([withoutEmail]);
    assert.deepStrictEqual(errors, ["Missing columns: EMAIL ADDRESS"]);
});

test("no instructor is allowed; a partial instructor is an error", () => {
    const noInstructor = { ...goodRow, "LAST NAME": "", "FIRST NAME": "", "EMAIL ADDRESS": "" };
    const partial = { ...goodRow, "SECTION NO.": "2", "EMAIL ADDRESS": "" };

    const { errors } = logic.validateRows([noInstructor, partial]);
    assert.ok(!errors.some((e) => e.startsWith("Row 2:")));
    assert.ok(errors.some((e) => e.startsWith("Row 3: instructor is incomplete")));
});

test("non-Active status is a warning, not an error", () => {
    const { errors, warnings } = logic.validateRows([{ ...goodRow, "STATUS": "Cancelled" }]);
    assert.deepStrictEqual(errors, []);
    assert.strictEqual(warnings.length, 1);
});

// --- Planner ---

// Builds the "existing" shape loadExisting returns from a plan's creates,
// as if that plan had been written to Firestore.
function existingFrom(writes) {
    const created = (group) => (writes[group] ?? []).filter((w) => w.action === "create");
    return {
        semesterIds: new Set(created("semesters").map((w) => w.id)),
        periodIds: new Set(created("periods").map((w) => w.id)),
        subjectIds: new Set(created("subjects").map((w) => w.id)),
        sectionCodeIds: new Set(created("sectionCodes").map((w) => w.id)),
        userIdsByIdentity: new Map(created("users").map((w) => [logic.userIdentity(w.data), w.id])),
        coursesByIdentity: new Map(created("courses").map((w) =>
            [logic.courseIdentity(w.data), { id: w.id, name: w.data.name }])),
        offeringIdsByIdentity: new Map(created("offerings").map((w) =>
            [logic.offeringIdentity(w.data), w.id])),
    };
}

function counterIds() {
    let n = 0;
    return (group) => `${group}-${++n}`;
}

const sampleRows = () => logic.validateRows([
    goodRow,
    { ...goodRow, "SECTION NO.": "2" },
    { ...goodRow, "COURSE NO.": "20000", "LAST NAME": "", "FIRST NAME": "", "EMAIL ADDRESS": "" },
]).rows;

test("first import creates each course and professor once", () => {
    const plan = buildPlan(sampleRows(), existingFrom({}), counterIds());

    assert.strictEqual(plan.summary.semesters.create, 1);
    assert.strictEqual(plan.summary.courses.create, 2);
    assert.strictEqual(plan.summary.users.create, 1);
    assert.strictEqual(plan.summary.offerings.create, 3);
    assert.deepStrictEqual(plan.summary.newSubjects, ["MATH"]);
});

test("new offerings get the initial status; no-professor offerings have no professorKey", () => {
    const { writes } = buildPlan(sampleRows(), existingFrom({}), counterIds());
    const offerings = writes.offerings.map((w) => w.data);

    assert.ok(offerings.every((o) => o.statusKey === "NOT_UPLOADED"));
    assert.strictEqual(offerings.filter((o) => "professorKey" in o).length, 2);
});

test("new users are created as active professors", () => {
    const { writes } = buildPlan(sampleRows(), existingFrom({}), counterIds());
    assert.strictEqual(writes.users[0].data.activeProfessor, true);
});

test("rerunning the same rows creates nothing new", () => {
    const newId = counterIds();
    const first = buildPlan(sampleRows(), existingFrom({}), newId);
    const second = buildPlan(sampleRows(), existingFrom(first.writes), newId);

    for (const group of GROUPS) {
        assert.strictEqual(second.summary[group].create, 0, `${group} should create nothing`);
    }
    assert.strictEqual(second.summary.offerings.update, 3);
});

test("updates never overwrite an offering's status", () => {
    const newId = counterIds();
    const first = buildPlan(sampleRows(), existingFrom({}), newId);
    const second = buildPlan(sampleRows(), existingFrom(first.writes), newId);

    assert.ok(second.writes.offerings.every((w) => !("statusKey" in w.data)));
});

test("a renamed course is updated, not duplicated", () => {
    const newId = counterIds();
    const first = buildPlan(sampleRows(), existingFrom({}), newId);
    const renamed = logic.validateRows([{ ...goodRow, "COURSE NAME": "Introduction to Mathematics" }]).rows;
    const second = buildPlan(renamed, existingFrom(first.writes), newId);

    assert.strictEqual(second.summary.courses.create, 0);
    assert.strictEqual(second.summary.courses.update, 1);
    assert.deepStrictEqual(second.writes.courses[0].data, { name: "Introduction to Mathematics" });
});