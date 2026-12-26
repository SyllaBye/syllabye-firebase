// PLACEHOLDER: THIS IS A PLACEHOLDER IMPLEMENTATION!!!!!

import { ArrowLeft } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";

/**
 * Placeholder view for optionally attaching a password to a pre-registered
 * Lewis University email account.
 */
export default function SetUpPasswordView({ onBack }) {
    return (
        <>
            <CardHeader className="space-y-1">
                <CardTitle className="text-xl font-semibold">Set up a password</CardTitle>
                <CardDescription>
                    Optionally attach a password to your Lewis University email.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                    Password setup form will be implemented next.
                </p>
                <Button type="button" variant="link" size="sm" onClick={onBack}>
                    <ArrowLeft className="size-3.5" />
                    Back to sign in
                </Button>
            </CardContent>
        </>
    );
}
