import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { signOut } from "firebase/auth";

import { auth } from "@/firebase/firebase";
import { resolveCurrentUser } from "@/firebase/functions";

const INITIAL_USER_DOC = {
    id: null,
    data: {},
};

// Default shape used only if a component calls useAuth() outside <AuthProvider>.
const AuthContext = createContext({
    userDoc: INITIAL_USER_DOC,
    loading: true,
    authError: null,
    sessionExpired: false,
    clearSessionExpired: () => {},
    signOutUser: async () => {},
});

/**
 * Provides the resolved SyllaBye user document, loading state, auth error,
 * sign-out helper, and unexpected session-loss flag to the entire app tree.
 */
export function AuthProvider({ children }) {
    const [userDoc, setUserDoc] = useState(INITIAL_USER_DOC);
    const [loading, setLoading] = useState(true);
    const [authError, setAuthError] = useState(null);
    const [sessionExpired, setSessionExpired] = useState(false);

    // Track whether this tab had a verified session and whether sign-out was intentional
    // so clicking "Sign Out" does not trigger the session-expired warning.
    const hadSessionRef = useRef(false);
    const intentionalSignOutRef = useRef(false);

    const clearSessionExpired = useCallback(() => {
        setSessionExpired(false);
    }, []);

    const signOutUser = useCallback(async () => {
        intentionalSignOutRef.current = true;
        hadSessionRef.current = false;
        setSessionExpired(false);
        setAuthError(null);
        await signOut(auth);
        setUserDoc(INITIAL_USER_DOC);
    }, []);

    useEffect(() => {
        // Guards against stale resolveCurrentUser() responses if auth state changes mid-flight.
        let latestRequestId = 0;

        const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
            const currentRequestId = ++latestRequestId;

            setLoading(true);
            setUserDoc(INITIAL_USER_DOC);
            setAuthError(null);

            // Treat missing or unverified Firebase Auth users as signed out.
            if (!firebaseUser || !firebaseUser.emailVerified) {
                if (hadSessionRef.current && !intentionalSignOutRef.current) {
                    setSessionExpired(true);
                }
                hadSessionRef.current = false;
                intentionalSignOutRef.current = false;
                setLoading(false);
                return;
            }

            intentionalSignOutRef.current = false;
            setSessionExpired(false);

            try {
                const response = await resolveCurrentUser();

                if (latestRequestId === currentRequestId) {
                    const resolvedUserDoc = response.data ?? INITIAL_USER_DOC;
                    setUserDoc(resolvedUserDoc);
                    hadSessionRef.current = Boolean(resolvedUserDoc.id);
                }
            } catch (error) {
                if (latestRequestId === currentRequestId) {
                    console.error("Error resolving the current user:", error);
                    hadSessionRef.current = false;
                    setUserDoc(INITIAL_USER_DOC);
                    setAuthError(error?.message || "Unable to verify your account.");
                }
            } finally {
                if (latestRequestId === currentRequestId) {
                    setLoading(false);
                }
            }
        });

        return () => {
            latestRequestId++;
            unsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider
            value={{
                userDoc,
                loading,
                authError,
                sessionExpired,
                clearSessionExpired,
                signOutUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);