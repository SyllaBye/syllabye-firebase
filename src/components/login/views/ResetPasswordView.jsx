// PLACEHOLDER: THIS IS A PLACEHOLDER IMPLEMENTATION!!!!!

import { ArrowLeft } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";

/**
 * Placeholder view for requesting a password reset email.
 */
export default function ResetPasswordView({ onBack }) {
    return (
        <>
            <CardHeader className="space-y-1">
                <CardTitle className="text-xl font-semibold">Reset password</CardTitle>
                <CardDescription>
                    Enter your email to receive a password reset link.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                    Password reset form will be implemented next.
                </p>
                <Button type="button" variant="link" size="sm" onClick={onBack}>
                    <ArrowLeft className="size-3.5" />
                    Back to sign in
                </Button>
            </CardContent>
        </>
    );
}
