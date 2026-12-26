import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { fetchAndActivate, getValue } from "firebase/remote-config";

import { db, remoteConfig } from "../firebase";
import { useUsers } from "./useUsers";

const PENDING_STATUS_KEYS = ["NOT_UPLOADED", "DENIED"];

/**
 * Maps each individual term document ID (e.g. "sixteen-weeks") to its shared
 * UI collectionGroup string.
 *
 * @param {import("firebase/firestore").QuerySnapshot} snapshot - Firestore `periods` snapshot.
 * @returns {Record<string, string>} Map of term doc ID to trimmed collectionGroup.
 */
function buildPeriodGroupMap(snapshot) {
    const groupMap = {};
    for (const periodDoc of snapshot.docs) {
        const group = periodDoc.data()?.collectionGroup;
        if (typeof group === "string" && group.trim()) {
            groupMap[periodDoc.id] = group.trim();
        }
    }
    return groupMap;
}

/**
 * Indexes course names by `"subjectKey|courseCode"` for offering label formatting.
 *
 * @param {import("firebase/firestore").QuerySnapshot} snapshot - Firestore `courses` snapshot.
 * @returns {Record<string, string>} Map of `"subjectKey|courseCode"` to course name.
 */
function buildCourseNameMap(snapshot) {
    const nameMap = {};
    for (const courseDoc of snapshot.docs) {
        const course = courseDoc.data() || {};
        nameMap[`${course.subjectKey}|${course.courseCode}`] = course.name || "";
    }
    return nameMap;
}

/**
 * Extracts the most recent ticket `createdAt` per `"collectionGroup|professorKey"`
 * from a snapshot already ordered by `createdAt desc`.
 *
 * @param {import("firebase/firestore").QuerySnapshot} snapshot - Firestore `email-tickets` snapshot.
 * @returns {Record<string, *>} Map of `"collectionGroup|professorKey"` to latest `createdAt`.
 */
function buildLatestReminderMap(snapshot) {
    const latestByKey = {};
    for (const ticketDoc of snapshot.docs) {
        const ticket = ticketDoc.data();
        const bucketKey = `${ticket.collectionGroup}|${ticket.professorKey}`;
        if (!(bucketKey in latestByKey)) {
            latestByKey[bucketKey] = ticket.createdAt;
        }
    }
    return latestByKey;
}

/**
 * Groups pending offerings by `(collectionGroup, professorKey)` and joins
 * professor details, formatted course offering labels, and last-reminded timestamps.
 *
 * @param {object} params
 * @param {Array<{ id: string, fields: object }>} params.activeProfessors - Live active professor user docs.
 * @param {Array<object>} params.pendingOfferings - Current semester offerings with `NOT_UPLOADED` or `DENIED`.
 * @param {Record<string, string>} params.periodGroupByTermKey - Term ID to collectionGroup map.
 * @param {Record<string, string>} params.courseNamesByKey - `"subjectKey|courseCode"` to course name map.
 * @param {Record<string, *>} params.lastRemindedByKey - `"collectionGroup|professorKey"` to latest ticket timestamp.
 * @returns {Array<object>} Aggregated professor rows for the Email Center transfer list.
 */
function buildProfessorRows({
    activeProfessors,
    pendingOfferings,
    periodGroupByTermKey,
    courseNamesByKey,
    lastRemindedByKey,
}) {
    const userById = new Map(activeProfessors.map((user) => [user.id, user.fields]));
    const groupedCounts = new Map();

    for (const offering of pendingOfferings) {
        const professorKey = offering.professorKey;
        const periodId = periodGroupByTermKey[offering.termKey];
        // Skip unassigned offerings, unmapped periods, or inactive/missing professor accounts.
        if (!professorKey || !periodId || !userById.has(professorKey)) continue;

        const bucketKey = `${periodId}|${professorKey}`;
        if (!groupedCounts.has(bucketKey)) {
            groupedCounts.set(bucketKey, {
                professorKey,
                periodId,
                notUploadedCount: 0,
                rejectedCount: 0,
                offerings: [],
            });
        }

        const counts = groupedCounts.get(bucketKey);
        const codeLabel = `${offering.subjectKey} ${offering.courseCode}-${offering.sectionCodeKey}`;
        const courseName = courseNamesByKey[`${offering.subjectKey}|${offering.courseCode}`];
        counts.offerings.push(courseName ? `${codeLabel}: ${courseName}` : codeLabel);
        if (offering.statusKey === "NOT_UPLOADED") {
            counts.notUploadedCount++;
        } else if (offering.statusKey === "DENIED") {
            counts.rejectedCount++;
        }
    }

    return [...groupedCounts.values()].map(({ professorKey, periodId, notUploadedCount, rejectedCount, offerings }) => {
        const fields = userById.get(professorKey);
        return {
            id: professorKey,
            periodId,
            nameFirst: fields.nameFirst ?? "",
            nameLast: fields.nameLast ?? "",
            email: fields.email ?? "",
            notUploadedCount,
            rejectedCount,
            offerings: [...offerings].sort((a, b) => a.localeCompare(b)),
            lastRemindedAt: lastRemindedByKey[`${periodId}|${professorKey}`] ?? null,
        };
    });
}


/**
 * Loads live Email Center data for the active semester specified by Remote Config
 * parameter `currentSemesterKey`, joining pending offerings, periods, semester
 * metadata, email tickets, and active professor records in real time.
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
 *         offerings: string[],
 *         lastRemindedAt: *
 *     }>,
 *     isLoading: boolean,
 *     error: Error|null
 * }} Live Email Center dataset and status.
 */
export function useEmailCenterData() {
    // Reuse live professor records so name/email fields stay in sync.
    const {
        users: activeProfessors,
        isLoading: usersLoading,
        error: usersError,
    } = useUsers({ activeProfessor: true });

    const [currentSemesterKey, setCurrentSemesterKey] = useState("");
    const [semesterName, setSemesterName] = useState("");
    const [periodGroupByTermKey, setPeriodGroupByTermKey] = useState({});
    const [courseNamesByKey, setCourseNamesByKey] = useState({});
    const [pendingOfferings, setPendingOfferings] = useState([]);
    const [lastRemindedByKey, setLastRemindedByKey] = useState({});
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

    // 2. Subscribe to semester, periods, courses, pending offerings, and semester tickets in parallel.
    useEffect(() => {
        if (!currentSemesterKey) return;

        setFirestoreLoading(true);
        setError(null);

        // Clear firestoreLoading only once every listener has delivered its initial snapshot.
        const ready = { semester: false, periods: false, courses: false, offerings: false, tickets: false };
        const markLoaded = (key) => {
            ready[key] = true;
            if (Object.values(ready).every(Boolean)) {
                setFirestoreLoading(false);
            }
        };

        const handleListenerError = (listenerError) => {
            setError((prev) => prev ?? listenerError);
            setFirestoreLoading(false);
        };

        const unsubSemester = onSnapshot(
            doc(db, "semesters", currentSemesterKey),
            (snap) => {
                setSemesterName(snap.data()?.name ?? currentSemesterKey);
                markLoaded("semester");
            },
            handleListenerError
        );

        const unsubPeriods = onSnapshot(
            collection(db, "periods"),
            (snap) => {
                setPeriodGroupByTermKey(buildPeriodGroupMap(snap));
                markLoaded("periods");
            },
            handleListenerError
        );

        const unsubCourses = onSnapshot(
            collection(db, "courses"),
            (snap) => {
                setCourseNamesByKey(buildCourseNameMap(snap));
                markLoaded("courses");
            },
            handleListenerError
        );

        const offeringsQuery = query(
            collection(db, "offerings"),
            where("semesterKey", "==", currentSemesterKey),
            where("statusKey", "in", PENDING_STATUS_KEYS)
        );
        const unsubOfferings = onSnapshot(
            offeringsQuery,
            (snap) => {
                setPendingOfferings(snap.docs.map((offeringDoc) => offeringDoc.data() || {}));
                markLoaded("offerings");
            },
            handleListenerError
        );

        const ticketsQuery = query(
            collection(db, "email-tickets"),
            where("semesterKey", "==", currentSemesterKey),
            orderBy("createdAt", "desc")
        );
        const unsubTickets = onSnapshot(
            ticketsQuery,
            (snap) => {
                setLastRemindedByKey(buildLatestReminderMap(snap));
                markLoaded("tickets");
            },
            handleListenerError
        );

        return () => {
            unsubSemester();
            unsubPeriods();
            unsubCourses();
            unsubOfferings();
            unsubTickets();
        };
    }, [currentSemesterKey]);

    // 3. Join live snapshots into per-(collectionGroup, professorKey) rows for the UI.
    const professors = useMemo(
        () => buildProfessorRows({
            activeProfessors,
            pendingOfferings,
            periodGroupByTermKey,
            courseNamesByKey,
            lastRemindedByKey,
        }),
        [activeProfessors, pendingOfferings, periodGroupByTermKey, courseNamesByKey, lastRemindedByKey]
    );

    return {
        currentSemesterKey,
        semesterName,
        professors,
        isLoading: configLoading || firestoreLoading || usersLoading,
        error: error ?? usersError,
    };
}
