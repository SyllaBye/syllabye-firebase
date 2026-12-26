import { AlertCircle } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { FieldDescription } from "@/shadcn/ui/field";
import { Spinner } from "@/shadcn/ui/spinner";

/**
 * Renders the passwordless email sign-in link action panel inside SignInView.
 *
 * @param {object} props
 * @param {string} props.email - Target email address entered or locked in SignInView.
 * @param {"idle"|"sending"|"error"} props.status - Current async send state controlling disabled/spinner UI.
 * @param {string|null} props.error - Error message shown when sending fails, or null when clear.
 * @param {() => void} props.onSend - Invoked when the user requests a sign-in link.
 */
export default function EmailLinkTab({ email, status, error, onSend }) {
    // Trim whitespace so blank spaces cannot enable the send button.
    const trimmedEmail = email.trim();

    return (
        <div className="space-y-3">
            <FieldDescription className="text-xs">
                We&apos;ll email you a one-time link to sign in—no password required.
            </FieldDescription>

            {error && (
                <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                    <AlertCircle />
                    <AlertTitle className="text-destructive">Unable to send link</AlertTitle>
                    <AlertDescription className="text-sm text-muted-foreground">{error}</AlertDescription>
                </Alert>
            )}

            {/* Button keeps fixed full width so toggling between idle and loading never shifts layout. */}
            <Button
                type="button"
                className="w-full"
                disabled={!trimmedEmail || status === "sending"}
                onClick={onSend}
            >
                {status === "sending" ? (
                    <>
                        <Spinner />
                        Sending link...
                    </>
                ) : (
                    "Send sign-in link"
                )}
            </Button>

            <FieldDescription className="text-center text-xs">
                Works once and expires automatically after 6 hours.
            </FieldDescription>
        </div>
    );
}
