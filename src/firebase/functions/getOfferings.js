import { collection, getDocs, query, where } from "firebase/firestore";

import { db } from "../firebase";

export async function getOfferings({
    filters: {
        statusKeys = null,
        semesterKey = null,
        subjectKey = null,
        professorKey = null
    } = {}
} = {}) {
    let offeringsQuery = collection(db, "offerings");

    if (statusKeys != null && statusKeys.length > 0) {
        offeringsQuery = query(
            offeringsQuery,
            where("statusKey", "in", statusKeys)
        );
    }
    if (semesterKey != null) {
        offeringsQuery = query(
            offeringsQuery,
            where("semesterKey", "==", semesterKey)
        );
    }
    if (subjectKey != null) {
        offeringsQuery = query(
            offeringsQuery,
            where("subjectKey", "==", subjectKey)
        );
    }
    if (professorKey != null) {
        offeringsQuery = query(
            offeringsQuery,
            where("professorKey", "==", professorKey)
        );
    }

    const snapshot = await getDocs(offeringsQuery);

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}