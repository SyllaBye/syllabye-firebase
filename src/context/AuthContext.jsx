import { createContext, useContext, useEffect, useState } from "react";
import { getAuth } from "firebase/auth";

import { resolveCurrentUser } from "@/firebase/functions";

const INITIAL_USER_DOC = {
    id: null,
    data: {},
};

const AuthContext = createContext({
    userDoc: INITIAL_USER_DOC,
    loading: true,
});

export function AuthProvider({ children }) {
    const [userDoc, setUserDoc] = useState(INITIAL_USER_DOC);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const auth = getAuth();
        let requestId = 0;

        const unsubscribe = auth.onAuthStateChanged(async (user) => {
            const currentRequestId = ++requestId;

            setLoading(true);
            setUserDoc(INITIAL_USER_DOC);

            if (!user || !user.emailVerified) {
                setLoading(false);
                return;
            }

            try {
                const results = await resolveCurrentUser();

                if (requestId === currentRequestId) {
                    setUserDoc(results.data ?? INITIAL_USER_DOC);
                }
            } catch (error) {
                if (requestId === currentRequestId) {
                    console.error("Error resolving the current user:", error);
                    setUserDoc(INITIAL_USER_DOC);
                }
            } finally {
                if (requestId === currentRequestId) {
                    setLoading(false);
                }
            }
        });

        return () => {
            requestId++;
            unsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider value={{ userDoc, loading }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);