import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export const createSyllabusMetadata = httpsCallable(functions, "firestoreOperations-createSyllabusMetadata");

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

export const createSyllabusMetadata = httpsCallable(functions, "firestoreOperations-createSyllabusMetadata");
export const completeSyllabusMetadataReview = httpsCallable(functions, "firestoreOperations-completeSyllabusMetadataReview")
export const scoreSyllabusOfferingMatch = httpsCallable(functions, "syllabus-scoreSyllabusOfferingMatch");
export const updateOffering = httpsCallable(functions, "firestoreOperations-updateOffering");

export const deleteOffering = httpsCallable(functions, "firestoreOperations-deleteOffering");
