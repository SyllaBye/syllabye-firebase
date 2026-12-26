import { MailCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { CardContent } from "@/shadcn/ui/card";

/**
 * Confirmation view shown inside the Login card after a one-time email
 * sign-in link has been dispatched.
 */
export default function EmailSentView({ email, onResend, onBack }) {
    return (
        <CardContent className="space-y-4 py-6 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300">
                <MailCheck className="size-5" />
            </div>

            <div className="space-y-1">
                <h2 className="text-base font-semibold">Check your inbox</h2>
                <p className="text-sm text-muted-foreground">
                    We sent a one-time sign-in link to{" "}
                    <span className="font-medium text-foreground">{email}</span>.
                </p>
            </div>

            <Alert className="text-left">
                <AlertDescription className="text-xs">
                    Click the link in that email to open SyllaBye—no password required.
                    For your security, it works only once and expires after 6 hours.
                </AlertDescription>
            </Alert>

            <div className="flex flex-col gap-2">
                <Button type="button" variant="outline" className="w-full" onClick={onResend}>
                    Resend sign-in link
                </Button>
                <Button type="button" variant="link" size="sm" onClick={onBack}>
                    Use a different sign-in method
                </Button>
            </div>
        </CardContent>
    );
}
