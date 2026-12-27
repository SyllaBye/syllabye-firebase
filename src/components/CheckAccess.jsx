import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/shadcn/ui/spinner";

function FullPageLoading() {
    return (
        <div className="flex min-h-screen w-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            <span>Loading...</span>
        </div>
    );
}

/**
 * Protects a route by requiring an authenticated user whose active role
 * matches at least one entry in `allowedRoles`.
 */
export function CheckAccess({ children, allowedRoles }) {
    const { userDoc, loading, authError, sessionExpired } = useAuth();
    const location = useLocation();

    if (loading) return <FullPageLoading />;

    const { id, data } = userDoc;
    const from = `${location.pathname}${location.search}`;

    if (!id) {
        if (sessionExpired) {
            return <Navigate to="/" replace state={{ reason: "session-expired", from }} />;
        }

        if (authError) {
            return <Navigate to="/unauthorizedaccess" replace state={{ message: authError }} />;
        }

        return <Navigate to="/" replace state={{ from }} />;
    }

    const hasAccess =
        (allowedRoles.includes("admin") && data.activeAdmin) ||
        (allowedRoles.includes("professor") && data.activeProfessor);

    if (!hasAccess) {
        return <Navigate to="/unauthorizedaccess" replace state={{ reason: "missing-role", from }} />;
    }

    return children;
}

/**
 * Redirects already-authenticated users away from the login screen to `/app`
 * (or back to the `/app` route stored in `location.state.from`), unless an
 * explicit `?email=` parameter targets a different account than the active user.
 */
export function RedirectIfAuthenticated({ children }) {
    const { userDoc, loading } = useAuth();
    const location = useLocation();

    if (loading) return <FullPageLoading />;

    if (userDoc.id) {
        const requestedEmail = (new URLSearchParams(location.search).get("email") || "").trim().toLowerCase();
        const activeEmail = (userDoc.data?.email || "").trim().toLowerCase();

        // Allow a signed-in user opening someone else's ?email= reminder link to switch accounts.
        if (requestedEmail && activeEmail && requestedEmail !== activeEmail) {
            return children;
        }

        const target = location.state?.from;
        const safeTarget = typeof target === "string" && target.startsWith("/app")
            ? target
            : "/app";
        return <Navigate to={safeTarget} replace />;
    }

    return children;
}