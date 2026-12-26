import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { AlertCircle, AlertTriangle, Lock, Mail } from "lucide-react";

import { auth } from "@/firebase/firebase";
import { signInWithGoogle } from "@/firebase/auth";
import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/shadcn/ui/card";
import { Field, FieldDescription, FieldLabel, FieldSeparator } from "@/shadcn/ui/field";
import { Input } from "@/shadcn/ui/input";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/shadcn/ui/item";
import { Spinner } from "@/shadcn/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/shadcn/ui/toggle-group";

import { GoogleIcon } from "@/components/BrandMarks";
import EmailLinkTab from "./tabs/EmailLinkTab";
import PasswordTab from "./tabs/PasswordTab";

/**
 * Primary sign-in view rendered inside the Login card shell. Displays optional
 * session-expiry feedback, Google OAuth sign-in, locked/editable university
 * email controls, and segmented tabs for email sign-in links or passwords.
 *
 * @param {object} props
 * @param {string} props.email - Current free-text university email value.
 * @param {string} props.lockedEmail - Pre-filled email locked from `?email=`, or empty when unlocked.
 * @param {boolean} props.showExpiredBanner - Whether to show the inline session-expired alert.
 * @param {(nextEmail: string) => void} props.onEmailChange - Updates the editable email field.
 * @param {() => void} props.onUnlockEmail - Clears the locked email so the user can enter a different address.
 * @param {() => void} props.onEmailLinkSent - Transitions the Login shell to EmailSentView.
 * @param {() => void} props.onForgotPassword - Transitions the Login shell to ResetPasswordView.
 * @param {() => void} props.onSetUpPassword - Transitions the Login shell to SetUpPasswordView.
 */
export default function SignInView({
    email,
    lockedEmail,
    showExpiredBanner,
    onEmailChange,
    onUnlockEmail,
    onEmailLinkSent,
    onForgotPassword,
    onSetUpPassword,
}) {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState("email-link"); // "email-link" | "password"
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);
    const [googleAuthError, setGoogleAuthError] = useState(null);
    const [linkStatus, setLinkStatus] = useState("idle");
    const [linkError, setLinkError] = useState(null);

    async function handleGoogleSignIn() {
        setGoogleAuthError(null);
        setIsGoogleLoading(true);
        try {
            const oauthCredential = await signInWithGoogle(lockedEmail || email);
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

    function handleSendEmailLink() {
        setLinkError("Email sign-in links will be enabled once wired.");
        setLinkStatus("error");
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

            <CardContent className="space-y-4">
                {/* Google SSO (recommended primary path) */}
                <div className="space-y-1.5">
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
                    {lockedEmail && (
                        <p className="text-center text-xs text-muted-foreground">
                            Recommended · Use {lockedEmail} when choosing your Google account.
                        </p>
                    )}
                </div>

                {googleAuthError && (
                    <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                        <AlertCircle />
                        <AlertTitle className="text-destructive">Sign-in error</AlertTitle>
                        <AlertDescription className="text-xs">{googleAuthError}</AlertDescription>
                    </Alert>
                )}

                <FieldSeparator className="my-0 *:data-[slot=field-separator-content]:bg-card">
                    or continue with email
                </FieldSeparator>

                {/* Locked email chip from ?email= or direct editable input */}
                {lockedEmail ? (
                    <Field className="gap-1">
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
                                    }}
                                >
                                    Change
                                </Button>
                            </ItemActions>
                        </Item>
                        <FieldDescription className="text-xs">
                            Use this email to match the courses from your reminder email.
                        </FieldDescription>
                    </Field>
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

                {/* Ignore empty selection arrays so one auth tab always remains active */}
                <ToggleGroup
                    value={[activeTab]}
                    onValueChange={(values) => {
                        if (values.length > 0) setActiveTab(values[0]);
                    }}
                    spacing={1}
                    className="grid w-full grid-cols-2 rounded-lg border bg-muted/50 p-1"
                >
                    <ToggleGroupItem
                        value="email-link"
                        className="h-8 gap-1.5 text-xs data-[pressed]:bg-background data-[pressed]:text-foreground data-[pressed]:shadow-xs"
                    >
                        <Mail className="size-3.5" />
                        Email link
                    </ToggleGroupItem>
                    <ToggleGroupItem
                        value="password"
                        className="h-8 gap-1.5 text-xs data-[pressed]:bg-background data-[pressed]:text-foreground data-[pressed]:shadow-xs"
                    >
                        <Lock className="size-3.5" />
                        Password
                    </ToggleGroupItem>
                </ToggleGroup>

                {activeTab === "email-link" ? (
                    <EmailLinkTab
                        email={lockedEmail || email}
                        status={linkStatus}
                        error={linkError}
                        onSend={handleSendEmailLink}
                    />
                ) : (
                    <PasswordTab
                        email={lockedEmail || email}
                        onSuccess={() => navigate("/app", { replace: true })}
                        onForgotPassword={onForgotPassword}
                    />
                )}
            </CardContent>

            <CardFooter className="justify-center border-t bg-muted/20 py-3 text-xs text-muted-foreground">
                <span>Prefer a password?&nbsp;</span>
                <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto p-0 text-xs"
                    onClick={onSetUpPassword}
                >
                    Set up a password
                </Button>
            </CardFooter>
        </>
    );
}
