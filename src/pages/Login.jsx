import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import AuthCardShell from "@/components/AuthCardShell";
import EmailSentView from "@/components/login/views/EmailSentView";
import SignInView from "@/components/login/views/SignInView";

/**
 * Thin page shell for passwordless SyllaBye authentication. Owns cross-view
 * email state, session-expired notifications, and dispatches SignInView or
 * EmailSentView inside AuthCardShell.
 */
function Login() {
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { sessionExpired, clearSessionExpired } = useAuth();

    // Pre-fill and lock the email when arriving from a reminder link (?email=...).
    const initialQueryEmail = (searchParams.get("email") || "").trim().toLowerCase();

    const [email, setEmail] = useState(initialQueryEmail);
    const [lockedEmail, setLockedEmail] = useState(initialQueryEmail);
    const [view, setView] = useState("signin"); // "signin" | "email-sent"
    const [showExpiredBanner, setShowExpiredBanner] = useState(
        () => sessionExpired || location.state?.reason === "session-expired"
    );
    const hasToastedExpiredRef = useRef(false);

    useEffect(() => {
        if (!sessionExpired && location.state?.reason !== "session-expired") return;

        setShowExpiredBanner(true);
        if (!hasToastedExpiredRef.current) {
            hasToastedExpiredRef.current = true;
            toast.warning("Your session expired. Please sign in again.", {
                duration: 10000,
                closeButton: true,
            });
        }
        clearSessionExpired();
    }, [sessionExpired, location.state, clearSessionExpired]);

    const effectiveEmail = lockedEmail || email;

    return (
        <AuthCardShell>
            {view === "email-sent" ? (
                <EmailSentView
                    email={effectiveEmail}
                    onResend={() => {}}
                    onBack={() => setView("signin")}
                />
            ) : (
                <SignInView
                    email={email}
                    lockedEmail={lockedEmail}
                    showExpiredBanner={showExpiredBanner}
                    onEmailChange={setEmail}
                    onUnlockEmail={() => setLockedEmail("")}
                    onEmailLinkSent={() => setView("email-sent")}
                />
            )}
        </AuthCardShell>
    );
}

export default Login;

