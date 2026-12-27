import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, ShieldAlert } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { auth } from "@/firebase/firebase";
import AuthCardShell from "@/components/AuthCardShell";
import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";
import { Spinner } from "@/shadcn/ui/spinner";

const SUPPORT_EMAIL = "support@syllabye.org";

/**
 * Access-denied page rendered inside AuthCardShell for unlinked accounts,
 * signed-in users lacking a route's required role, and signed-out visitors.
 */
function UnauthorizedAccess() {
    const navigate = useNavigate();
    const location = useLocation();
    const { loading, authError, signOutUser } = useAuth();
    const [isSigningOut, setIsSigningOut] = useState(false);

    const signedInEmail = auth.currentUser?.email?.trim().toLowerCase() || "";
    const isSignedIn = Boolean(auth.currentUser);
    const isMissingRole = isSignedIn && location.state?.reason === "missing-role";
    const reasonMessage = location.state?.message || authError || "";

    async function handleSwitchAccount() {
        setIsSigningOut(true);
        try {
            await signOutUser();
            navigate("/", { replace: true });
        } finally {
            setIsSigningOut(false);
        }
    }

    if (loading) {
        return (
            <AuthCardShell>
                <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                    <Spinner />
                    <span>Loading...</span>
                </CardContent>
            </AuthCardShell>
        );
    }

    return (
        <AuthCardShell>
            <CardHeader className="space-y-3 text-center">
                <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <ShieldAlert className="size-5" />
                </div>
                <div className="space-y-1">
                    <CardTitle className="text-xl font-semibold tracking-tight">
                        {isMissingRole ? "Access restricted" : "Unauthorized access"}
                    </CardTitle>
                    <CardDescription>
                        {signedInEmail ? (
                            <>
                                You signed in as{" "}
                                <span className="font-medium text-foreground">{signedInEmail}</span>.
                            </>
                        ) : (
                            "You are not authorized to access this page."
                        )}
                    </CardDescription>
                </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
                {isMissingRole ? (
                    <Alert>
                        <AlertCircle />
                        <AlertTitle>Permission required</AlertTitle>
                        <AlertDescription className="text-sm text-muted-foreground">
                            Your account does not have permission to view this page. If you believe
                            this is an error, contact{" "}
                            <a
                                href={`mailto:${SUPPORT_EMAIL}`}
                                className="font-medium text-foreground underline underline-offset-2"
                            >
                                {SUPPORT_EMAIL}
                            </a>
                            .
                        </AlertDescription>
                    </Alert>
                ) : (
                    <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                        <AlertCircle />
                        <AlertTitle className="text-destructive">
                            {isSignedIn ? "Account not recognized" : "Sign-in required"}
                        </AlertTitle>
                        <AlertDescription className="space-y-2 text-sm text-muted-foreground">
                            {isSignedIn && reasonMessage && <p>{reasonMessage}</p>}
                            <p>
                                {isSignedIn
                                    ? "Please make sure you sign in with the same email address where you received your SyllaBye reminder email."
                                    : "Please sign in with the email address where you received your SyllaBye reminder email."}
                            </p>
                            <p>
                                Need help? Contact{" "}
                                <a
                                    href={`mailto:${SUPPORT_EMAIL}`}
                                    className="font-medium text-foreground underline underline-offset-2"
                                >
                                    {SUPPORT_EMAIL}
                                </a>
                                .
                            </p>
                        </AlertDescription>
                    </Alert>
                )}

                <div className="flex flex-col gap-2">
                    {isMissingRole && (
                        <Button
                            type="button"
                            className="w-full"
                            onClick={() => navigate("/app", { replace: true })}
                        >
                            Back to SyllaBye
                        </Button>
                    )}

                    {isSignedIn ? (
                        <Button
                            type="button"
                            variant={isMissingRole ? "outline" : "default"}
                            className="w-full"
                            disabled={isSigningOut}
                            onClick={handleSwitchAccount}
                        >
                            {isSigningOut && <Spinner />}
                            <span>{isSigningOut ? "Signing out..." : "Sign out & switch account"}</span>
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            className="w-full"
                            onClick={() => navigate("/", { replace: true })}
                        >
                            Back to login
                        </Button>
                    )}
                </div>
            </CardContent>
        </AuthCardShell>
    );
}

export default UnauthorizedAccess;