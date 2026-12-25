import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { fetchAndActivate, getValue } from "firebase/remote-config";

import { db, remoteConfig } from "../firebase";
import { useUsers } from "./useUsers";

const PENDING_STATUS_KEYS = ["NOT_UPLOADED", "DENIED"];

/**
 * Loads live Email Center data for the active semester specified by Remote Config
 * parameter `currentSemesterKey`, joining pending offerings, periods, semester
 * metadata, and active professor records in real time.
 *
 * @returns {{
 *     currentSemesterKey: string,
 *     semesterName: string,
 *     professors: Array<{
 *         id: string,
 *         periodId: string,
 *         nameFirst: string,
 *         nameLast: string,
 *         email: string,
 *         notUploadedCount: number,
 *         rejectedCount: number,
 *         lastRemindedAt: *
 *     }>,
 *     isLoading: boolean,
 *     error: Error|null
 * }} Live Email Center dataset and status.
 */
export function useEmailCenterData() {
    // Reuse live professor records so name/email fields and lastRemindedAt stay in sync after sends.
    const {
        users: activeProfessors,
        isLoading: usersLoading,
        error: usersError,
    } = useUsers({ activeProfessor: true });

    const [currentSemesterKey, setCurrentSemesterKey] = useState("");
    const [semesterName, setSemesterName] = useState("");
    const [periodGroupByTermKey, setPeriodGroupByTermKey] = useState({});
    const [pendingOfferings, setPendingOfferings] = useState([]);
    const [configLoading, setConfigLoading] = useState(true);
    const [firestoreLoading, setFirestoreLoading] = useState(true);
    const [error, setError] = useState(null);

    // 1. Fetch active semester key from Remote Config before subscribing to Firestore queries.
    useEffect(() => {
        let cancelled = false;

        async function loadSemesterKey() {
            try {
                await fetchAndActivate(remoteConfig);
                if (cancelled) return;

                const semesterKey = getValue(remoteConfig, "currentSemesterKey").asString().trim();
                if (!semesterKey) {
                    setError(new Error("Remote Config parameter currentSemesterKey is not set."));
                    setFirestoreLoading(false);
                } else {
                    setCurrentSemesterKey(semesterKey);
                }
            } catch (configError) {
                if (!cancelled) {
                    setError(configError);
                    setFirestoreLoading(false);
                }
            } finally {
                if (!cancelled) {
                    setConfigLoading(false);
                }
            }
        }

        loadSemesterKey();

        return () => {
            cancelled = true;
        };
    }, []);

    // 2. Subscribe to the active semester, periods mapping, and pending offerings in parallel.
    useEffect(() => {
        if (!currentSemesterKey) return;

        // Track initial snapshot arrival across all 3 listeners before clearing firestoreLoading.
        let pendingSnapshots = 3;
        const markReady = () => {
            pendingSnapshots = Math.max(0, pendingSnapshots - 1);
            if (pendingSnapshots === 0) {
                setFirestoreLoading(false);
            }
        };

        const handleListenerError = (listenerError) => {
            setError((prev) => prev ?? listenerError);
            setFirestoreLoading(false);
        };

        setFirestoreLoading(true);
        setError(null);

        // Guard per listener so subsequent live updates do not decrement pendingSnapshots twice.
        const initialized = { semester: false, periods: false, offerings: false };
        const settle = (key) => {
            if (!initialized[key]) {
                initialized[key] = true;
                markReady();
            }
        };

        const unsubSemester = onSnapshot(
            doc(db, "semesters", currentSemesterKey),
            (snap) => {
                setSemesterName(snap.data()?.name ?? currentSemesterKey);
                settle("semester");
            },
            handleListenerError
        );

        // Map individual term IDs (e.g. "sixteen-weeks") to their shared UI collectionGroup.
        const unsubPeriods = onSnapshot(
            collection(db, "periods"),
            (snap) => {
                const groupMap = {};
                for (const periodDoc of snap.docs) {
                    const group = periodDoc.data()?.collectionGroup;
                    if (typeof group === "string" && group.trim()) {
                        groupMap[periodDoc.id] = group.trim();
                    }
                }
                setPeriodGroupByTermKey(groupMap);
                settle("periods");
            },
            handleListenerError
        );

        // Only fetch offerings needing action (NOT_UPLOADED or DENIED) for the current semester.
        const offeringsQuery = query(
            collection(db, "offerings"),
            where("semesterKey", "==", currentSemesterKey),
            where("statusKey", "in", PENDING_STATUS_KEYS)
        );
        const unsubOfferings = onSnapshot(
            offeringsQuery,
            (snap) => {
                setPendingOfferings(snap.docs.map((offeringDoc) => offeringDoc.data() || {}));
                settle("offerings");
            },
            handleListenerError
        );

        return () => {
            unsubSemester();
            unsubPeriods();
            unsubOfferings();
        };
    }, [currentSemesterKey]);

    // 3. Aggregate pending offering counts per (collectionGroup, professorKey).
    const professors = useMemo(() => {
        const userById = new Map(activeProfessors.map((user) => [user.id, user.fields]));
        const groupedCounts = new Map();

        for (const offering of pendingOfferings) {
            const professorKey = offering.professorKey;
            const periodId = periodGroupByTermKey[offering.termKey];
            // Skip unassigned offerings, unmapped periods, or inactive/missing professor accounts.
            if (!professorKey || !periodId || !userById.has(professorKey)) continue;

            // Key by periodId|professorKey so professors teaching in both groups get one entry per group.
            const bucketKey = `${periodId}|${professorKey}`;
            if (!groupedCounts.has(bucketKey)) {
                groupedCounts.set(bucketKey, {
                    professorKey,
                    periodId,
                    notUploadedCount: 0,
                    rejectedCount: 0,
                });
            }

            const counts = groupedCounts.get(bucketKey);
            if (offering.statusKey === "NOT_UPLOADED") {
                counts.notUploadedCount++;
            } else if (offering.statusKey === "DENIED") {
                counts.rejectedCount++;
            }
        }

        return [...groupedCounts.values()].map(({ professorKey, periodId, notUploadedCount, rejectedCount }) => {
            const fields = userById.get(professorKey);
            return {
                id: professorKey,
                periodId,
                nameFirst: fields.nameFirst ?? "",
                nameLast: fields.nameLast ?? "",
                email: fields.email ?? "",
                notUploadedCount,
                rejectedCount,
                lastRemindedAt: fields.lastRemindedAt ?? null,
            };
        });
    }, [activeProfessors, pendingOfferings, periodGroupByTermKey]);

    return {
        currentSemesterKey,
        semesterName,
        professors,
        isLoading: configLoading || firestoreLoading || usersLoading,
        error: error ?? usersError,
    };
}
