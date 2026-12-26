// PLACEHOLDER: THIS IS A PLACEHOLDER IMPLEMENTATION!!!!!

import { Button } from "@/shadcn/ui/button";
import { FieldDescription } from "@/shadcn/ui/field";

/**
 * Placeholder password sign-in tab rendered inside SignInView.
 *
 * @param {object} props
 * @param {() => void} props.onForgotPassword - Transitions the Login shell to ResetPasswordView.
 */
export default function PasswordTab({ onForgotPassword }) {
    return (
        <div className="space-y-2">
            <FieldDescription className="text-xs">
                Password sign-in form will be implemented next.
            </FieldDescription>
            <Button
                type="button"
                variant="link"
                size="sm"
                className="w-full"
                onClick={onForgotPassword}
            >
                Forgot password?
            </Button>
        </div>
    );
}
