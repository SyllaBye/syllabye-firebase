import { collection, getDocs } from "firebase/firestore";

import { db } from "../firebase";

export async function getOfferingStatuses() {
    const snapshot = await getDocs(collection(db, "offering-statuses"));

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}
