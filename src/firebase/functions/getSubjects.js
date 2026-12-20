import { collection, getDocs } from "firebase/firestore";

import { db } from "../firebase";

export async function getSubjects() {
    const snapshot = await getDocs(collection(db, "subjects"));

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}
