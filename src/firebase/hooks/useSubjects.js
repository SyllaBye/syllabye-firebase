import { useEffect, useState } from "react";
import { listenToSubjects } from "../listeners";

export function useSubjects() {
    const [subjects, setSubjects] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        setSubjects([]);
        setIsLoading(true);
        setError(null);

        const unsubscribe = listenToSubjects(
            (updatedSubjects, listenerError) => {
                if (listenerError) {
                    setError(listenerError);
                    setIsLoading(false);
                    return;
                }

                setSubjects(updatedSubjects);
                setIsLoading(false);
            }
        );

        return unsubscribe;
    }, []);

    return {
        subjects,
        isLoading,
        error,
    };
}