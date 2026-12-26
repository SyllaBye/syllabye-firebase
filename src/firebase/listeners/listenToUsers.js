import { collection, onSnapshot, query, where } from "firebase/firestore";

import { db } from "../firebase";

const ROLE_FIELDS = ["activeProfessor", "activeAdmin", "activeDeveloper"];
const VALID_FILTER_VALUES = new Set([true, false, "any", null]);


/**
 * Checks whether a single user document satisfies one role filter value.
 */
function matchesSingleRole(fieldValue, filterValue) {
    if (filterValue === "any") {
        return fieldValue === true || fieldValue === false;
    }

    return fieldValue === filterValue;
}


/**
 * Role filter accepted by user queries: `true`, `false`, `"any"` (active or inactive), or `null` (omit).
 * @typedef {true | false | "any" | null} UserRoleFilter
 */

/**
 * Evaluates OR role filters against a user document's fields.
 * When no role filters are specified (all `null`), every user matches.
 *
 * @param {object} [userFields={}] Firestore user document data.
 * @param {{ activeProfessor?: UserRoleFilter, activeAdmin?: UserRoleFilter, activeDeveloper?: UserRoleFilter }} [roleFilters={}]
 * @returns {boolean}
 */
export function matchesUserRoleFilters(userFields = {}, roleFilters = {}) {
    const activeFilters = ROLE_FIELDS
        .map((field) => [field, roleFilters[field] ?? null])
        .filter(([, filterValue]) => filterValue !== null);

    if (activeFilters.length === 0) {
        return true;
    }

    return activeFilters.some(([field, filterValue]) => (
        matchesSingleRole(userFields[field], filterValue)
    ));
}


/**
 * Subscribes to users matching any of the specified role filters (OR logic).
 *
 * @param {(users: Array<{ id: string, fields: object }> | null, error: Error | null) => void} callback
 * @param {object} [options]
 * @param {UserRoleFilter} [options.activeProfessor=null] Filter by `activeProfessor` status.
 * @param {UserRoleFilter} [options.activeAdmin=null] Filter by `activeAdmin` status.
 * @param {UserRoleFilter} [options.activeDeveloper=null] Filter by `activeDeveloper` status.
 * @returns {() => void} Unsubscribe function for the Firestore listener.
 */
export function listenToUsers(
    callback,
    {
        activeProfessor = null,
        activeAdmin = null,
        activeDeveloper = null,
    } = {},
) {
    const roleFilters = { activeProfessor, activeAdmin, activeDeveloper };

    for (const [field, value] of Object.entries(roleFilters)) {
        if (!VALID_FILTER_VALUES.has(value)) {
            throw new Error(`${field} must be true, false, "any", or null.`);
        }
    }

    const activeEntries = Object.entries(roleFilters).filter(([, value]) => value !== null);
    let usersQuery = collection(db, "users");

    // Push single-role filters straight into Firestore; multi-role OR filters run in JS to avoid index limits.
    if (activeEntries.length === 1) {
        const [field, value] = activeEntries[0];
        usersQuery = value === "any"
            ? query(usersQuery, where(field, "in", [true, false]))
            : query(usersQuery, where(field, "==", value));
    }

    return onSnapshot(
        usersQuery,
        (snapshot) => {
            const users = snapshot.docs
                .map((doc) => ({
                    id: doc.id,
                    fields: doc.data(),
                }))
                .filter((user) => (
                    activeEntries.length <= 1 || matchesUserRoleFilters(user.fields, roleFilters)
                ));

            callback(users, null);
        },
        (error) => {
            callback(null, error);
        },
    );
}
