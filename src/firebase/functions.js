import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

/*
 * Organized by CRUD operation type
*/

// CREATE
export const createSyllabusMetadata = httpsCallable(functions, "firestoreOperations-createSyllabusMetadata");
export const sendSyllabusReminders = httpsCallable(functions, "emailOperations-sendSyllabusReminders");
export const sendEmailSignInLink = httpsCallable(functions, "authOperations-sendEmailSignInLink");

// READ
export { getOfferingsCount } from "./functions/getOfferingsCount";
export { getCourses } from "./functions/getCourses";
export { getOfferingStatuses } from "./functions/getOfferingStatuses";
export { getSectionCodes } from "./functions/getSectionCodes";
export { getSemesters } from "./functions/getSemesters";
export { getSubjects } from "./functions/getSubjects";
export { getSyllabusMetadata } from "./functions/getSyllabusMetadata";
export { getProfessors } from "./functions/getProfessors";
export { getOfferings } from "./functions/getOfferings";
export const resolveCurrentUser = httpsCallable(functions, "firestoreOperations-resolveCurrentUser");
export const previewSyllabusReminder = httpsCallable(functions, "emailOperations-previewSyllabusReminder");
export const findUserEmailHint = httpsCallable(functions, "authOperations-findUserEmailHint");

export const completeSyllabusMetadataReview = httpsCallable(functions, "firestoreOperations-completeSyllabusMetadataReview")
export const scoreSyllabusOfferingMatch = httpsCallable(functions, "syllabus-scoreSyllabusOfferingMatch");

// UPDATE
export const updateOffering = httpsCallable(functions, "firestoreOperations-updateOffering");

// DELETE
export const deleteOffering = httpsCallable(functions, "firestoreOperations-deleteOffering");
