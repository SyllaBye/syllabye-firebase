import { collection, getDocs, query, where } from "firebase/firestore";

import { db } from "../firebase";

export async function getSyllabusMetadata({ offeringKey, version }) {
    const metadataQuery = query(
        collection(db, "syllabus-metadata"),
        where("offeringKey", "==", offeringKey),
        where("version", "==", version)
    );

    const snapshot = await getDocs(metadataQuery);

    if (snapshot.empty) {
        throw new Error(
            "No syllabus metadata found for the given offeringKey and version"
        );
    } else if (snapshot.docs.length > 1) {
        throw new Error(
            "Multiple syllabus metadata documents found for the given offeringKey and version"
        );
    }

    const document = snapshot.docs[0];

    return {
        id: document.id,
        fields: document.data()
    };
}
