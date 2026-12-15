import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function CheckAccess({ children, allowedRoles }) {
    const { userDoc, loading } = useAuth();

    if (loading) return <div>Loading...</div>;

    const { id, data } = userDoc;

    if (!id) return <Navigate to="/" replace />;

    const hasAccess =
        (allowedRoles.includes("admin") && data.activeAdmin) ||
        (allowedRoles.includes("professor") && data.activeProfessor);

    if (!hasAccess) {
        return <Navigate to="/unauthorizedaccess" replace />;
    }

    return children;
}