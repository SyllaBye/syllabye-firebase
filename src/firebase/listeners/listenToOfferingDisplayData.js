import {
    collection,
    doc,
    onSnapshot,
    query,
    where,
} from "firebase/firestore";

import { db } from "../firebase";

export function listenToOfferingDisplayData({ offerings, onChange }) {
    let disposed = false;
    let pendingCount = 0;
    let error = null;

    const displayData = {};
    const unsubscribes = [];

    // Registers a listener and tracks its initial snapshot.
    function subscribe(reference, onData) {
        pendingCount++;

        let initialized = false;

        const unsubscribe = onSnapshot(
            reference,
            (snapshot) => {
                if (disposed) return;

                onData(snapshot);

                if (!initialized) {
                    initialized = true;
                    pendingCount--;
                }

                publish();
            },
            (listenerError) => {
                if (disposed) return;

                error ??= listenerError;

                if (!initialized) {
                    initialized = true;
                    pendingCount--;
                }

                publish();
            },
        );

        unsubscribes.push(unsubscribe);
    }

    // Publishes the current display data and loading state.
    function publish() {
        if (disposed) return;

        onChange?.({
            displayData,
            isLoading: pendingCount > 0,
            error,
        });
    }

    // Creates all required listeners for an individual offering.
    function subscribeToOffering(offering) {
        const fields = offering.fields;

        const display = {
            courseName: null,
            professorEmail: null,
            professorNameFirst: null,
            professorNameLast: null,
            semesterName: null,
            offeringStatusName: null,
        };

        displayData[offering.id] = display;

        if (fields.subjectKey != null && fields.courseCode != null) {
            const courseQuery = query(
                collection(db, "courses"),
                where("subjectKey", "==", fields.subjectKey),
                where("courseCode", "==", fields.courseCode),
            );

            subscribe(courseQuery, (snapshot) => {
                if (snapshot.size !== 1) {
                    error ??= new Error(
                        `Data integrity violation: expected exactly one matching course, found ${snapshot.size}.`,
                    );
                    return;
                }

                display.courseName = snapshot.docs[0].data().name ?? null;
            });
        }

        // A professor document is optional.
        if (fields.professorKey) {
            subscribe(
                doc(db, "users", fields.professorKey),
                (snapshot) => {
                    if (!snapshot.exists()) {
                        display.professorEmail = null;
                        display.professorNameFirst = null;
                        display.professorNameLast = null;
                        return;
                    }

                    const data = snapshot.data();

                    display.professorEmail = data.email ?? null;
                    display.professorNameFirst = data.nameFirst ?? null;
                    display.professorNameLast = data.nameLast ?? null;
                },
            );
        }

        if (fields.semesterKey) {
            subscribe(
                doc(db, "semesters", fields.semesterKey),
                (snapshot) => {
                    if (!snapshot.exists()) {
                        error ??= new Error(
                            `Semester document not found: ${fields.semesterKey}`,
                        );
                        return;
                    }

                    display.semesterName = snapshot.data().name ?? null;
                },
            );
        }

        if (fields.statusKey) {
            subscribe(
                doc(db, "offering-statuses", fields.statusKey),
                (snapshot) => {
                    if (!snapshot.exists()) {
                        error ??= new Error(
                            `Offering status document not found: ${fields.statusKey}`,
                        );
                        return;
                    }

                    display.offeringStatusName = snapshot.data().name ?? null;
                },
            );
        }
    }

    // Subscribe to every offering's associated documents.
    for (const offering of offerings) {
        subscribeToOffering(offering);
    }

    publish();

    // Unsubscribes from every listener.
    function dispose() {
        if (disposed) return;

        disposed = true;

        for (const unsubscribe of unsubscribes) {
            unsubscribe();
        }

        unsubscribes.length = 0;
    }

    return { dispose };
}