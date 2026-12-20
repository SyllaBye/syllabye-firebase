import {
    collection,
    documentId,
    getCountFromServer,
    orderBy,
    query,
    where,
} from "firebase/firestore";

import { db } from "../firebase";

export async function getOfferingsCount(filters = {}) {
    const {
        statusKeys = null,
        semesterKey = null,
        subjectKey = null,
        professorKey = null,
    } = filters;

    const constraints = [];

    if (statusKeys?.length > 0) {
        constraints.push(where("statusKey", "in", statusKeys));
    }

    if (semesterKey != null) {
        constraints.push(where("semesterKey", "==", semesterKey));
    }

    if (subjectKey != null) {
        constraints.push(where("subjectKey", "==", subjectKey));
    }

    if (professorKey != null) {
        constraints.push(where("professorKey", "==", professorKey));
    }

    constraints.push(
        orderBy("semesterKey"),
        orderBy("subjectKey"),
        orderBy("courseCode"),
        orderBy("sectionCodeKey"),
        orderBy(documentId()),
    );

    const countQuery = query(
        collection(db, "offerings"),
        ...constraints,
    );

    const snapshot = await getCountFromServer(countQuery);

    return snapshot.data().count;
}