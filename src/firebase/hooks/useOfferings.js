
import { useCallback, useEffect, useRef, useState } from "react";

import { listenToOfferings } from "../listeners";

const INITIAL_STATE = {
    offerings: [],
    loadedLimit: 0,
    hasMore: null,
    isLoading: true,
    error: null,
    membershipVersion: 0,
};

export function useOfferings({
    filters = {},
    initialLimit = 10,
}) {
    const offeringsListenerRef = useRef(null); // Holds the active Firestore listener.
    const [offeringsState, setOfferingsState] = useState(INITIAL_STATE); // Stores the offerings and their loading status.

    // Creates a consistent string representation of the filters.
    // Sorting statusKeys prevents equivalent filters in different orders from recreating the listener.
    const serializedFilters = JSON.stringify({
        statusKeys: filters.statusKeys?.length > 0
            ? [...filters.statusKeys].sort()
            : null,
        semesterKey: filters.semesterKey ?? null,
        subjectKey: filters.subjectKey ?? null,
        professorKey: filters.professorKey ?? null,
    });

    // Creates a new listener whenever the filters change.
    // Disposes of the previous listener to prevent unnecessary subscriptions.
    useEffect(() => {
        const listenerFilters = JSON.parse(serializedFilters);

        setOfferingsState({
            ...INITIAL_STATE,
            isLoading: true,
        });

        const offeringsListener = listenToOfferings({
            filters: listenerFilters,
            initialLimit,
            onChange: setOfferingsState,
        });

        offeringsListenerRef.current = offeringsListener;

        return () => {
            offeringsListener.dispose();

            if (offeringsListenerRef.current === offeringsListener) {
                offeringsListenerRef.current = null;
            }
        };
    }, [serializedFilters, initialLimit]);

    // Ensures that at least the requested number of offerings have been loaded.
    // Returns a Promise resolving to whether that requirement was satisfied.
    const ensureOfferingsLoadedThrough = useCallback((requiredOfferingCount) => {
        return offeringsListenerRef.current?.ensureLoadedThrough(requiredOfferingCount)
            ?? Promise.resolve(false);
    }, []);

    // Returns a positional slice of the offerings currently loaded.
    const getLoadedOfferingWindow = useCallback((startIndex, windowSize) => {
        return offeringsListenerRef.current?.getWindow(startIndex, windowSize) ?? [];
    }, []);

    return {
        ...offeringsState,
        ensureOfferingsLoadedThrough,
        getLoadedOfferingWindow,
    };
}