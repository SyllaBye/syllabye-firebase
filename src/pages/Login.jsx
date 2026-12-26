import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import { Card } from "@/shadcn/ui/card";

import { SyllaByeMark } from "@/components/BrandMarks";
import EmailSentView from "@/components/login/views/EmailSentView";
import ResetPasswordView from "@/components/login/views/ResetPasswordView";
import SetUpPasswordView from "@/components/login/views/SetUpPasswordView";
import SignInView from "@/components/login/views/SignInView";

/**
 * Thin page shell for SyllaBye authentication. Owns cross-view email state,
 * session-expired notifications, and dispatches the active card view.
 */
function Login() {
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { sessionExpired, clearSessionExpired } = useAuth();

    // Pre-fill and lock the email when arriving from a reminder link (?email=...).
    const initialQueryEmail = (searchParams.get("email") || "").trim().toLowerCase();

    const [email, setEmail] = useState(initialQueryEmail);
    const [lockedEmail, setLockedEmail] = useState(initialQueryEmail);
    const [view, setView] = useState("signin"); // "signin" | "email-sent" | "setup-password" | "reset"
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

    function renderCardView() {
        switch (view) {
            case "email-sent":
                return (
                    <EmailSentView
                        email={effectiveEmail}
                        onResend={() => {}}
                        onBack={() => setView("signin")}
                    />
                );
            case "setup-password":
                return (
                    <SetUpPasswordView
                        email={effectiveEmail}
                        onBack={() => setView("signin")}
                        onSuccess={() => setView("signin")}
                    />
                );
            case "reset":
                return (
                    <ResetPasswordView
                        email={effectiveEmail}
                        onBack={() => setView("signin")}
                    />
                );
            default:
                return (
                    <SignInView
                        email={email}
                        lockedEmail={lockedEmail}
                        showExpiredBanner={showExpiredBanner}
                        onEmailChange={setEmail}
                        onUnlockEmail={() => setLockedEmail("")}
                        onEmailLinkSent={() => setView("email-sent")}
                        onForgotPassword={() => setView("reset")}
                        onSetUpPassword={() => setView("setup-password")}
                    />
                );
        }
    }

    return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center gap-6 bg-background px-4 py-10 bg-[radial-gradient(#e5e5e5_1px,transparent_1px)] [background-size:24px_24px] dark:bg-[radial-gradient(#262626_1px,transparent_1px)]">
            <SyllaByeMark />

            <Card className="w-full max-w-md shadow-none">
                {renderCardView()}
            </Card>

            <p className="text-xs text-muted-foreground">
                SyllaBye · Lewis University Computer Science Capstone
            </p>
        </div>
    );
}

export default Login;

