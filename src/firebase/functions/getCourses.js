import { collection, getDocs } from "firebase/firestore";

import { db } from "../firebase";

export async function getCourses() {
    const snapshot = await getDocs(collection(db, "courses"));

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}
