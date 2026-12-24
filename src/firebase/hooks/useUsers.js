import { useEffect, useState } from "react";

import { listenToUsers } from "../listeners";

/**
 * Role filter accepted by user queries:
 * - `true`: active in that role
 * - `false`: inactive in that role
 * - `"any"`: either active or inactive in that role
 * - `null`: ignore this role filter
 * @typedef {true | false | "any" | null} UserRoleFilter
 */

/**
 * Subscribes to live Firestore user documents matching any non-null role filter (OR logic).
 *
 * @param {object} [options]
 * @param {UserRoleFilter} [options.activeProfessor=null] Filter by `activeProfessor` status.
 * @param {UserRoleFilter} [options.activeAdmin=null] Filter by `activeAdmin` status.
 * @param {UserRoleFilter} [options.activeDeveloper=null] Filter by `activeDeveloper` status.
 * @returns {{ users: Array<{ id: string, fields: object }>, isLoading: boolean, error: Error | null }}
 */
export function useUsers({
    activeProfessor = null,
    activeAdmin = null,
    activeDeveloper = null,
} = {}) {
    const [users, setUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        setUsers([]);
        setIsLoading(true);
        setError(null);

        const unsubscribe = listenToUsers(
            (updatedUsers, listenerError) => {
                if (listenerError) {
                    setError(listenerError);
                    setIsLoading(false);
                    return;
                }

                setUsers(updatedUsers);
                setIsLoading(false);
            },
            { activeProfessor, activeAdmin, activeDeveloper },
        );

        return unsubscribe;
    }, [activeProfessor, activeAdmin, activeDeveloper]);

    return {
        users,
        isLoading,
        error,
    };
}
