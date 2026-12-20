import { collection, onSnapshot, query, where } from "firebase/firestore";

import { db } from "../firebase";

export function listenToProfessors(callback, { isActive = null } = {}) {
    let professorsQuery = collection(db, "users");

    if (isActive === null) {
        professorsQuery = query(
            professorsQuery,
            where("activeProfessor", "in", [true, false]),
        );
    } else if (isActive === true || isActive === false) {
        professorsQuery = query(
            professorsQuery,
            where("activeProfessor", "==", isActive),
        );
    } else {
        throw new Error("isActive must be true, false, or null.");
    }

    return onSnapshot(
        professorsQuery,
        (snapshot) => {
            const professors = snapshot.docs.map((doc) => ({
                id: doc.id,
                fields: doc.data(),
            }));

            callback(professors, null);
        },
        (error) => {
            callback(null, error);
        },
    );
}