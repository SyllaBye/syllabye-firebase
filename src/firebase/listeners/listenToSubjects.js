import { collection, onSnapshot } from "firebase/firestore";

import { db } from "../firebase";

export function listenToSubjects(onData, onError) {
    return onSnapshot(
        collection(db, "subjects"),
        (snapshot) => {
            onData(snapshot.docs.map((doc) => ({
                id: doc.id,
                fields: doc.data()
            })));
        },
        onError
    );
}