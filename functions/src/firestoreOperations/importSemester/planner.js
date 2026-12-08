const { semesterId, semesterName, periodId, courseIdentity, offeringIdentity, userIdentity } = require("./importLogic");

// Status for newly created offerings; existing offerings keep theirs.
const INITIAL_STATUS = "NOT_UPLOADED";

const create = (id, data) => ({ action: "create", id, data });
const update = (id, data) => ({ action: "update", id, data });

/**
 * Plans every write for one semester's CSV. Writes nothing.
 * Per row: period, subject, section code, course, professor, offering.
 */
function buildPlan(rows, existing, newId) {
    const semester = rows[0].semester;
    const semesterKey = semesterId(semester);

    const state = {
        newId,
        writes: {
            semesters: [], periods: [], subjects: [], sectionCodes: [],
            courses: [], users: [], offerings: [],
        },
        known: {
            periods: new Set(existing.periodIds),
            subjects: new Set(existing.subjectIds),
            sectionCodes: new Set(existing.sectionCodeIds),
            users: new Map(existing.userIdsByIdentity),
            courses: new Map(existing.coursesByIdentity),
            offerings: new Map(existing.offeringIdsByIdentity),
        },
    };

    if (!existing.semesterIds.has(semesterKey)) {
        state.writes.semesters.push(create(semesterKey, { name: semesterName(semester) }));
    }

    for (const row of rows) {
        const termKey = periodId(row.period);
        planReference(state, "periods", termKey, { name: row.period });
        planReference(state, "subjects", row.subject, { name: row.subject });   // placeholder name
        planReference(state, "sectionCodes", row.section, {});
        planCourse(state, row);
        const professorKey = planUser(state, row);
        planOffering(state, row, { semesterKey, termKey, professorKey });
    }

    return { writes: state.writes, summary: summarize(state.writes) };
}

/** Creates a period, subject, or section code if missing. */
function planReference({ known, writes }, group, id, data) {
    if (!known[group].has(id)) {
        known[group].add(id);
        writes[group].push(create(id, data));
    }
}

/** Matched by subject + course number. Creates it, or updates the name. */
function planCourse({ known, writes, newId }, row) {
    const course = { subjectKey: row.subject, courseCode: row.courseCode, name: row.courseName };
    const identity = courseIdentity(course);
    const existing = known.courses.get(identity);

    if (!existing) {
        const id = newId("courses");
        known.courses.set(identity, { id, name: course.name });
        writes.courses.push(create(id, course));
    } else if (existing.name !== course.name) {
        known.courses.set(identity, { ...existing, name: course.name });
        writes.courses.push(update(existing.id, { name: course.name }));
    }
}

/** Matched by email. Creates new users; never changes existing ones. Returns the ID or null. */
function planUser({ known, writes, newId }, row) {
    if (!row.email) {
        return null;
    }
    const user = {
        activeProfessor: true,
        email: row.email,
        nameFirst: row.firstName,
        nameLast: row.lastName,
    };
    const identity = userIdentity(user);
    const existingId = known.users.get(identity);

    if (existingId) {
        return existingId;   // existing users are never changed
    }
    const id = newId("users");
    known.users.set(identity, id);
    writes.users.push(create(id, user));
    return id;
}

/** Matched by subject + course number + section. Updates keys, or creates with INITIAL_STATUS. */
function planOffering({ known, writes, newId }, row, { semesterKey, termKey, professorKey }) {
    const offering = {
        semesterKey,
        subjectKey: row.subject,
        courseCode: row.courseCode,
        sectionCodeKey: row.section,
        termKey,
        ...(professorKey && { professorKey }),
    };
    const identity = offeringIdentity(offering);
    const existingId = known.offerings.get(identity);

    if (existingId) {
        writes.offerings.push(update(existingId, offering));
    } else {
        const id = newId("offerings");
        known.offerings.set(identity, id);
        writes.offerings.push(create(id, { ...offering, statusKey: INITIAL_STATUS }));
    }
}

/** Counts creates and updates; lists new subjects needing names. */
function summarize(writes) {
    const count = (list, action) => list.filter((w) => w.action === action).length;
    return {
        ...Object.fromEntries(Object.entries(writes).map(([group, list]) =>
            [group, { create: count(list, "create"), update: count(list, "update") }])),
        newSubjects: writes.subjects.map((w) => w.id),   // need names added by hand
    };
}

module.exports = { buildPlan };