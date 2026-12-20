import { collection, getDocs } from "firebase/firestore";

import { db } from "../firebase";

export async function getSectionCodes() {
    const snapshot = await getDocs(collection(db, "section-codes"));

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}
