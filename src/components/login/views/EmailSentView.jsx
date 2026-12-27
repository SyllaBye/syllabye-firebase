import { useEffect, useState } from "react";
import { AlertCircle, MailCheck } from "lucide-react";
import { toast } from "sonner";

import { requestEmailSignInLink } from "@/firebase/auth";
import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent } from "@/shadcn/ui/card";
import { Spinner } from "@/shadcn/ui/spinner";

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Confirmation view shown inside the Login card after a one-time email
 * sign-in link has been dispatched. Enforces a 60-second client resend cooldown.
 *
 * @param {object} props
 * @param {string} props.email - Target email address that received the sign-in link.
 * @param {() => void} props.onBack - Returns to SignInView.
 */
export default function EmailSentView({ email, onBack }) {
    const [cooldownSeconds, setCooldownSeconds] = useState(RESEND_COOLDOWN_SECONDS);
    const [resendStatus, setResendStatus] = useState("idle"); // "idle" | "sending" | "error"
    const [resendError, setResendError] = useState(null);

    useEffect(() => {
        if (cooldownSeconds <= 0) return undefined;

        const timerId = window.setTimeout(() => {
            setCooldownSeconds((prevSeconds) => Math.max(prevSeconds - 1, 0));
        }, 1000);

        return () => window.clearTimeout(timerId);
    }, [cooldownSeconds]);

    async function handleResend() {
        if (cooldownSeconds > 0 || resendStatus === "sending") return;

        setResendError(null);
        setResendStatus("sending");
        try {
            await requestEmailSignInLink(email);
            setResendStatus("idle");
            setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
            toast.success("A new login link has been sent.");
        } catch (error) {
            setResendError(error?.message || "Could not resend the sign-in link. Please try again.");
            setResendStatus("error");
        }
    }

    const resendLabel = resendStatus === "sending"
        ? "Sending link..."
        : cooldownSeconds > 0
            ? `Resend link (${cooldownSeconds}s)`
            : "Resend link";

    return (
        <CardContent className="flex min-h-[300px] flex-col items-center justify-between gap-6 py-4 text-center">
            <div className="flex flex-col items-center gap-2">
                <div className="flex size-10 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300">
                    <MailCheck className="size-5" />
                </div>
                <h2 className="text-lg font-semibold tracking-tight">Check your email</h2>
            </div>

            <div className="flex w-full flex-col items-center gap-3">
                <p className="text-sm text-muted-foreground">
                    We&apos;ve sent you a temporary login link at
                    <br />
                    <span className="font-semibold text-foreground">{email}</span>
                </p>

                {resendError && (
                    <Alert variant="destructive" className="border-destructive/50 bg-destructive/10 text-left">
                        <AlertCircle />
                        <AlertTitle className="text-destructive">Unable to resend link</AlertTitle>
                        <AlertDescription className="text-sm text-muted-foreground">{resendError}</AlertDescription>
                    </Alert>
                )}
            </div>

            <div className="flex flex-col items-center gap-1">
                <Button
                    type="button"
                    variant="link"
                    size="sm"
                    disabled={cooldownSeconds > 0 || resendStatus === "sending"}
                    onClick={handleResend}
                >
                    {resendStatus === "sending" && <Spinner />}
                    <span>{resendLabel}</span>
                </Button>
                <Button type="button" variant="link" size="sm" onClick={onBack}>
                    Back to login
                </Button>
            </div>
        </CardContent>
    );
}
