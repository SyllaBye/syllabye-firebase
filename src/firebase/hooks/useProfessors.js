import { useEffect, useState } from "react";

import { listenToProfessors } from "../listeners";

export function useProfessors({ isActive = null } = {}) {
    const [professors, setProfessors] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        setProfessors([]);
        setIsLoading(true);
        setError(null);

        const unsubscribe = listenToProfessors(
            (updatedProfessors, listenerError) => {
                if (listenerError) {
                    setError(listenerError);
                    setIsLoading(false);
                    return;
                }

                setProfessors(updatedProfessors);
                setIsLoading(false);
            },
            { isActive },
        );

        return unsubscribe;
    }, [isActive]);

    return {
        professors,
        isLoading,
        error,
    };
}