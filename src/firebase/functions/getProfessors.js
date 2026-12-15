import { collection, getDocs, query, where } from "firebase/firestore";

import { db } from "../firebase";

export async function getProfessors({ isActive = null } = {}) {
    let professorsQuery = collection(db, "users");

    if (isActive === null) {
        professorsQuery = query(
            professorsQuery,
            where("activeProfessor", "in", [true, false])
        );
    } else if (isActive === true || isActive === false) {
        professorsQuery = query(
            professorsQuery,
            where("activeProfessor", "==", isActive)
        );
    } else {
        throw new Error("isActive must be true, false, or null.");
    }

    const snapshot = await getDocs(professorsQuery);

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        fields: doc.data()
    }));
}