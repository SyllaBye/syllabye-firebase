/**
 * Generates a standardized syllabus filename from an offering.
 *
 * Format: SUBJECT-COURSE-SECTION-COURSE NAME-Syllabus-PROFESSOR LAST, PROFESSOR FIRST
 * Example: MATH-22000-001-Discrete Mathematics-Syllabus-Smith, Michael
 *
 * @param {Object} offering
 * @returns {string}
 */
export function generateSyllabusFilename(offering) {
    const { subjectKey, courseCode, sectionCodeKey } = offering.fields;
    const {
        courseName,
        professorNameFirst,
        professorNameLast,
    } = offering.display;

    const filename = `${subjectKey}-${courseCode}-${sectionCodeKey}-${courseName}-Syllabus-${professorNameLast}, ${professorNameFirst}`;

    return filename.replace(/[\\/:*?"<>|]/g, "");
}