import { Card } from "@/shadcn/ui/card";

import { SyllaByeMark } from "@/components/BrandMarks";

/**
 * Shared centered card layout for SyllaBye auth screens (login, email-link
 * callback, and unauthorized access).
 *
 * @param {object} props
 * @param {import("react").ReactNode} props.children - Card contents to render.
 */
export default function AuthCardShell({ children }) {
    return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center gap-6 bg-background px-4 py-10 bg-[radial-gradient(#e5e5e5_1px,transparent_1px)] [background-size:24px_24px] dark:bg-[radial-gradient(#262626_1px,transparent_1px)]">
            <SyllaByeMark />

            <Card className="w-full max-w-md shadow-none">
                {children}
            </Card>

            <p className="text-xs text-muted-foreground">
                SyllaBye · A Lewis University Computer Science Capstone Project
            </p>
        </div>
    );
}
