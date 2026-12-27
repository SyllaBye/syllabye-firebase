import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { AlertCircle, AlertTriangle, Lock } from "lucide-react";

import { auth } from "@/firebase/firebase";
import { requestEmailSignInLink, signInWithGoogle } from "@/firebase/auth";
import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";
import { Field, FieldLabel } from "@/shadcn/ui/field";
import { Input } from "@/shadcn/ui/input";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/shadcn/ui/item";
import { Separator } from "@/shadcn/ui/separator";
import { Spinner } from "@/shadcn/ui/spinner";

import { GoogleIcon } from "@/components/BrandMarks";

/**
 * Primary passwordless sign-in view rendered inside AuthCardShell. Displays
 * optional session-expiry feedback, Google OAuth sign-in, locked/editable email
 * controls, and the one-time email sign-in link action.
 *
 * @param {object} props
 * @param {string} props.email - Current free-text email value.
 * @param {string} props.lockedEmail - Pre-filled email locked from `?email=`, or empty when unlocked.
 * @param {boolean} props.showExpiredBanner - Whether to show the inline session-expired alert.
 * @param {(nextEmail: string) => void} props.onEmailChange - Updates the editable email field.
 * @param {() => void} props.onUnlockEmail - Clears the locked email so the user can enter a different address.
 * @param {() => void} props.onEmailLinkSent - Transitions the Login shell to EmailSentView.
 */
export default function SignInView({
    email,
    lockedEmail,
    showExpiredBanner,
    onEmailChange,
    onUnlockEmail,
    onEmailLinkSent,
}) {
    const navigate = useNavigate();
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);
    const [googleAuthError, setGoogleAuthError] = useState(null);
    const [linkStatus, setLinkStatus] = useState("idle"); // "idle" | "sending" | "error"
    const [linkError, setLinkError] = useState(null);

    const effectiveEmail = (lockedEmail || email).trim();

    async function handleGoogleSignIn() {
        setGoogleAuthError(null);
        setIsGoogleLoading(true);
        try {
            const oauthCredential = await signInWithGoogle(effectiveEmail);
            const signedInEmail = oauthCredential.user.email?.trim().toLowerCase() || "";

            // Enforce the reminder link's intended email before entering /app so faculty
            // do not accidentally sign in with a different cached Google account while locked.
            if (lockedEmail && signedInEmail !== lockedEmail) {
                await signOut(auth);
                setGoogleAuthError(
                    `You signed in as ${signedInEmail}, but this link is for ${lockedEmail}. Please choose ${lockedEmail}, or click Change to use a different account.`
                );
                return;
            }

            navigate("/app", { replace: true });
        } catch (error) {
            // Closing the OAuth popup is an intentional cancellation, not an error.
            if (error?.code !== "auth/popup-closed-by-user") {
                setGoogleAuthError(error?.message || "Google sign-in failed. Please try again.");
            }
        } finally {
            setIsGoogleLoading(false);
        }
    }

    async function handleSendEmailLink(event) {
        event.preventDefault();
        if (!effectiveEmail) return;

        setLinkError(null);
        setLinkStatus("sending");
        try {
            await requestEmailSignInLink(effectiveEmail);
            setLinkStatus("idle");
            onEmailLinkSent();
        } catch (error) {
            setLinkError(error?.message || "Could not send a sign-in link. Please try again.");
            setLinkStatus("error");
        }
    }

    return (
        <>
            <CardHeader className="space-y-3">
                {showExpiredBanner && (
                    <Alert className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                        <AlertTriangle />
                        <AlertDescription className="text-xs text-current">
                            Your session expired. Please sign in again.
                        </AlertDescription>
                    </Alert>
                )}
                <div className="space-y-1">
                    <CardTitle className="text-2xl font-semibold tracking-tight">
                        Sign in to SyllaBye
                    </CardTitle>
                    <CardDescription>
                        Use your Lewis University account to manage course syllabi.
                    </CardDescription>
                </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
                {/* Google SSO (recommended primary path) */}
                <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-full"
                    disabled={isGoogleLoading}
                    onClick={handleGoogleSignIn}
                >
                    {isGoogleLoading ? <Spinner /> : <GoogleIcon />}
                    <span>{isGoogleLoading ? "Signing in..." : "Continue with Google"}</span>
                </Button>

                {googleAuthError && (
                    <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                        <AlertCircle />
                        <AlertTitle className="text-destructive">Sign-in error</AlertTitle>
                        <AlertDescription className="text-sm text-muted-foreground">{googleAuthError}</AlertDescription>
                    </Alert>
                )}

                <div className="flex items-center gap-3">
                    <Separator className="flex-1" />
                    <span className="shrink-0 text-xs leading-none text-muted-foreground">
                        or continue with email
                    </span>
                    <Separator className="flex-1" />
                </div>

                {/* Locked email chip from ?email= or direct editable input */}
                <form className="flex flex-col gap-4" onSubmit={handleSendEmailLink}>
                    {lockedEmail ? (
                        <Item variant="outline" size="xs" className="flex-nowrap bg-muted/40">
                            <ItemMedia variant="icon">
                                <Lock className="text-muted-foreground" />
                            </ItemMedia>
                            <ItemContent className="min-w-0">
                                <ItemTitle className="w-full truncate font-normal">
                                    <span className="truncate">
                                        <span className="text-muted-foreground">Signing in as </span>
                                        <span className="font-medium">{lockedEmail}</span>
                                    </span>
                                </ItemTitle>
                            </ItemContent>
                            <ItemActions>
                                <Button
                                    type="button"
                                    variant="link"
                                    size="xs"
                                    onClick={() => {
                                        onUnlockEmail();
                                        setGoogleAuthError(null);
                                        setLinkError(null);
                                    }}
                                >
                                    Change
                                </Button>
                            </ItemActions>
                        </Item>
                    ) : (
                        <Field className="gap-1">
                            <FieldLabel htmlFor="login-email" className="leading-none">Email</FieldLabel>
                            <Input
                                id="login-email"
                                type="email"
                                value={email}
                                onChange={(event) => onEmailChange(event.target.value)}
                                placeholder="name@lewisu.edu"
                                autoComplete="email"
                            />
                        </Field>
                    )}

                    {linkError && (
                        <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                            <AlertCircle />
                            <AlertTitle className="text-destructive">Unable to send link</AlertTitle>
                            <AlertDescription className="text-sm text-muted-foreground">{linkError}</AlertDescription>
                        </Alert>
                    )}

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={!effectiveEmail || linkStatus === "sending"}
                    >
                        {linkStatus === "sending" ? (
                            <>
                                <Spinner />
                                Sending link...
                            </>
                        ) : (
                            "Send sign-in link"
                        )}
                    </Button>
                </form>
            </CardContent>
        </>
    );
}
