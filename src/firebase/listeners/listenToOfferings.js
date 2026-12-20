import {
    collection,
    documentId,
    limit,
    onSnapshot,
    orderBy,
    query,
    where,
} from "firebase/firestore";

import { db } from "../firebase";

export function listenToOfferings({
    filters = {},
    initialLimit = 10,
    onChange,
}) {
    if (!Number.isInteger(initialLimit) || initialLimit < 1) {
        throw new Error("initialLimit must be a positive integer.");
    }

    const {
        statusKeys = null,
        semesterKey = null,
        subjectKey = null,
        professorKey = null,
    } = filters;

    if (statusKeys != null && statusKeys.length > 30) {
        throw new Error("statusKeys cannot contain more than 30 values.");
    }

    let offerings = [];
    let loadedLimit = initialLimit;
    let requestedCount = 0; // Largest outstanding ensureLoadedThrough() request.

    let hasMore = null;
    let isLoading = true;
    let error = null;
    let disposed = false;
    let hasServerSnapshot = false; // Whether the current query has received server data.
    let membershipVersion = 0;

    let unsubscribe = null;
    let generation = 0; // Invalidates callbacks from replaced subscriptions.

    const pendingRequests = []; // Promises waiting for additional offerings to load.

    // Publishes the current listener state to the React hook.
    function publish() {
        if (disposed) return;

        onChange?.({
            offerings,
            loadedLimit,
            hasMore,
            isLoading,
            error,
            membershipVersion,
        });
    }

    // Builds the filtered and ordered query, including one extra document to detect hasMore.
    function buildQuery(limitCount) {
        const constraints = [];

        if (statusKeys?.length > 0) {
            constraints.push(where("statusKey", "in", statusKeys));
        }

        if (semesterKey != null) {
            constraints.push(where("semesterKey", "==", semesterKey));
        }

        if (subjectKey != null) {
            constraints.push(where("subjectKey", "==", subjectKey));
        }

        if (professorKey != null) {
            constraints.push(where("professorKey", "==", professorKey));
        }

        constraints.push(
            orderBy("semesterKey"),
            orderBy("subjectKey"),
            orderBy("courseCode"),
            orderBy("sectionCodeKey"),
            orderBy(documentId()),
            limit(limitCount + 1),
        );

        return query(collection(db, "offerings"), ...constraints);
    }

    // Resolves requests that have enough offerings available or cannot be fulfilled.
    function settleRequests() {
        for (let i = pendingRequests.length - 1; i >= 0; i--) {
            const request = pendingRequests[i];

            if (offerings.length >= request.count) {
                pendingRequests.splice(i, 1);
                request.resolve(true);
            } else if (hasMore === false) {
                pendingRequests.splice(i, 1);
                request.resolve(false);
            }
        }

        requestedCount = pendingRequests.reduce(
            (largest, request) => Math.max(largest, request.count),
            0,
        );
    }

    // Expands the query when outstanding requests exceed the current limit.
    function expandIfNeeded() {
        if (disposed || !hasServerSnapshot || !hasMore) return;
        if (requestedCount <= loadedLimit) return;

        const nextLimit = Math.max(
            loadedLimit * 2,
            requestedCount,
        );

        startListener(nextLimit);
    }

    // Replaces the current Firestore subscription with one using a larger limit.
    function startListener(nextLimit) {
        if (disposed) return;

        unsubscribe?.();

        const currentGeneration = ++generation;

        loadedLimit = nextLimit;
        hasMore = null;
        isLoading = true;
        hasServerSnapshot = false;
        error = null;

        publish();

        unsubscribe = onSnapshot(
            buildQuery(nextLimit),
            { includeMetadataChanges: true },
            (snapshot) => {
                if (disposed || currentGeneration !== generation) return;

                const docs = snapshot.docs;

                if (snapshot.metadata.fromCache) {
                    if (offerings.length === 0) {
                        offerings = docs.slice(0, nextLimit).map((doc) => ({
                            id: doc.id,
                            fields: doc.data(),
                        }));
                    }

                    publish();
                    return;
                }

                if (
                    hasServerSnapshot &&
                    snapshot.docChanges().some(
                        (change) => change.type === "added" || change.type === "removed",
                    )
                ) {
                    membershipVersion++;
                }

                offerings = docs.slice(0, nextLimit).map((doc) => ({
                    id: doc.id,
                    fields: doc.data(),
                }));

                hasServerSnapshot = true;
                hasMore = docs.length > nextLimit;
                isLoading = false;
                error = null;

                publish();

                settleRequests();
                expandIfNeeded();
            },
            (listenerError) => {
                if (disposed || currentGeneration !== generation) return;

                isLoading = false;
                error = listenerError;

                publish();

                while (pendingRequests.length > 0) {
                    pendingRequests.shift().reject(listenerError);
                }

                requestedCount = 0;
            },
        );
    }

    // Requests enough offerings to reach a specified position in the ordered collection.
    function ensureLoadedThrough(count) {
        if (!Number.isInteger(count) || count < 0) {
            return Promise.reject(
                new Error("count must be a non-negative integer."),
            );
        }

        if (disposed) return Promise.resolve(false);

        if (offerings.length >= count) {
            return Promise.resolve(true);
        }

        if (error) return Promise.reject(error);

        if (hasServerSnapshot && hasMore === false) {
            return Promise.resolve(false);
        }

        return new Promise((resolve, reject) => {
            pendingRequests.push({ count, resolve, reject });

            requestedCount = Math.max(requestedCount, count);

            expandIfNeeded();
        });
    }

    // Returns a positional slice of the currently loaded offerings.
    function getWindow(start, size) {
        return offerings.slice(start, start + size);
    }

    // Returns all currently loaded offerings.
    function getOfferings() {
        return offerings;
    }

    // Unsubscribes from Firestore and resolves any outstanding requests as unsuccessful.
    function dispose() {
        if (disposed) return;

        disposed = true;
        generation++;

        unsubscribe?.();
        unsubscribe = null;

        while (pendingRequests.length > 0) {
            pendingRequests.shift().resolve(false);
        }

        requestedCount = 0;
    }

    startListener(initialLimit);

    return {
        ensureLoadedThrough,
        getWindow,
        getOfferings,
        dispose,
    };
}