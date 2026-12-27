import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isSignInWithEmailLink } from "firebase/auth";
import { AlertCircle, MailCheck } from "lucide-react";

import { auth } from "@/firebase/firebase";
import { completeEmailSignInLink, getStoredEmailForSignIn } from "@/firebase/auth";
import AuthCardShell from "@/components/AuthCardShell";
import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";
import { Field, FieldLabel } from "@/shadcn/ui/field";
import { Input } from "@/shadcn/ui/input";
import { Spinner } from "@/shadcn/ui/spinner";

/**
 * Maps Firebase email-link errors into concise user-facing guidance.
 *
 * @param {unknown} error - Error thrown by completeEmailSignInLink.
 * @returns {string} Message safe to display in the error alert.
 */
function getSignInLinkErrorMessage(error) {
    switch (error?.code) {
        case "auth/expired-action-code":
        case "auth/invalid-action-code":
            return "This sign-in link has expired or has already been used. Please request a new link.";
        case "auth/invalid-email":
            return "Please enter the email address that received this sign-in link.";
        default:
            return error?.message || "Unable to complete sign-in. Please request a new link.";
    }
}

/**
 * Scanner-safe callback page for one-time email sign-in links (`/auth/email-link`).
 * Requires an explicit button click before consuming the link so automated email
 * security scanners cannot invalidate it before the user opens the page.
 */
export default function EmailLinkCallback() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const actionUrl = window.location.href;
    const [isValidLink] = useState(() => isSignInWithEmailLink(auth, actionUrl));
    const [initialEmail] = useState(
        () => (searchParams.get("email") || "").trim().toLowerCase() || getStoredEmailForSignIn()
    );

    const [emailInput, setEmailInput] = useState(initialEmail);
    const [submitStatus, setSubmitStatus] = useState("idle"); // "idle" | "submitting" | "error"
    const [submitErrorCode, setSubmitErrorCode] = useState(null);
    const [submitError, setSubmitError] = useState(null);

    const normalizedEmail = emailInput.trim().toLowerCase();
    const isRetryableEmailError = !initialEmail && submitErrorCode === "auth/invalid-email";
    const hasLinkFailure = !isValidLink || (submitStatus === "error" && !isRetryableEmailError);

    async function handleConfirmSignIn(event) {
        event.preventDefault();
        if (!normalizedEmail || submitStatus === "submitting") return;

        setSubmitErrorCode(null);
        setSubmitError(null);
        setSubmitStatus("submitting");
        try {
            await completeEmailSignInLink(actionUrl, normalizedEmail);
            navigate("/app", { replace: true });
        } catch (error) {
            setSubmitErrorCode(error?.code || null);
            setSubmitError(getSignInLinkErrorMessage(error));
            setSubmitStatus("error");
        }
    }

    if (hasLinkFailure) {
        const description = !isValidLink
            ? "This sign-in link is invalid, incomplete, or no longer active. Request a fresh link to sign in."
            : submitError;

        return (
            <AuthCardShell>
                <CardHeader className="space-y-1 text-center">
                    <CardTitle className="text-xl font-semibold tracking-tight">
                        Unable to sign in
                    </CardTitle>
                    <CardDescription>
                        Please return to the sign-in page to request a new email link.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                        <AlertCircle />
                        <AlertTitle className="text-destructive">Sign-in link error</AlertTitle>
                        <AlertDescription className="text-sm text-muted-foreground">
                            {description}
                        </AlertDescription>
                    </Alert>
                    <Button type="button" className="w-full" onClick={() => navigate("/", { replace: true })}>
                        Back to sign in
                    </Button>
                </CardContent>
            </AuthCardShell>
        );
    }

    return (
        <AuthCardShell>
            <CardHeader className="space-y-3 text-center">
                <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted text-foreground">
                    <MailCheck className="size-5" />
                </div>
                <div className="space-y-1">
                    <CardTitle className="text-xl font-semibold tracking-tight">
                        Confirm sign in
                    </CardTitle>
                    <CardDescription>
                        {initialEmail
                            ? "Click below to finish signing in to SyllaBye."
                            : "Enter the email address that received this link to finish signing in."}
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent>
                <form className="flex flex-col gap-4" onSubmit={handleConfirmSignIn}>
                    {!initialEmail && (
                        <Field className="gap-1">
                            <FieldLabel htmlFor="callback-email" className="leading-none">
                                Email
                            </FieldLabel>
                            <Input
                                id="callback-email"
                                type="email"
                                value={emailInput}
                                onChange={(event) => setEmailInput(event.target.value)}
                                placeholder="name@lewisu.edu"
                                autoComplete="email"
                            />
                        </Field>
                    )}

                    {isRetryableEmailError && submitError && (
                        <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                            <AlertCircle />
                            <AlertTitle className="text-destructive">Invalid email</AlertTitle>
                            <AlertDescription className="text-sm text-muted-foreground">
                                {submitError}
                            </AlertDescription>
                        </Alert>
                    )}

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={!normalizedEmail || submitStatus === "submitting"}
                    >
                        {submitStatus === "submitting" ? (
                            <>
                                <Spinner />
                                Signing in...
                            </>
                        ) : initialEmail ? (
                            `Confirm sign in as ${initialEmail}`
                        ) : (
                            "Confirm sign in"
                        )}
                    </Button>

                    <Button
                        type="button"
                        variant="link"
                        size="sm"
                        disabled={submitStatus === "submitting"}
                        onClick={() => navigate("/", { replace: true })}
                    >
                        Back to sign in
                    </Button>
                </form>
            </CardContent>
        </AuthCardShell>
    );
}
