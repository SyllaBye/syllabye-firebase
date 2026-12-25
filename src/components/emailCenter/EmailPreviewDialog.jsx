import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

import { previewSyllabusReminder } from "@/firebase/functions";

import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Card, CardContent } from "@/shadcn/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/shadcn/ui/dialog";
import { Spinner } from "@/shadcn/ui/spinner";


// Hardcoded sample recipient so previews stay predictable regardless of current selection.
const SAMPLE_PROFESSOR = {
    nameFirst: "John",
    nameLast: "Doe",
    offerings: [
        "CPSC 44000-001: Software Engineering",
        "DATA 20000-003: Introduction to Data Science",
    ],
};


/**
 * Preview modal displaying the syllabusReminder email produced by the backend
 * using a sample recipient, the active period deadline, and optional custom note.
 *
 * @param {object} props
 * @param {boolean} props.open - Whether the preview dialog is open.
 * @param {(open: boolean) => void} props.onOpenChange - Dialog open state handler.
 * @param {string} props.expirationLabel - Active collection period deadline label.
 * @param {string} props.customNote - Current optional plain-text sender note.
 */
export default function EmailPreviewDialog({
    open,
    onOpenChange,
    expirationLabel,
    customNote,
}) {
    const [preview, setPreview] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null);

    useEffect(() => {
        if (!open) return;

        let cancelled = false;

        async function loadPreview() {
            setIsLoading(true);
            setErrorMessage(null);

            try {
                const response = await previewSyllabusReminder({
                    professorName: `${SAMPLE_PROFESSOR.nameFirst} ${SAMPLE_PROFESSOR.nameLast}`,
                    offerings: SAMPLE_PROFESSOR.offerings,
                    deadline: expirationLabel,
                    customNote: customNote.trim(),
                });

                if (!cancelled) {
                    setPreview(response.data ?? null);
                }
            } catch (error) {
                if (!cancelled) {
                    console.error("Failed to load email preview:", error);
                    setPreview(null);
                    setErrorMessage(
                        error?.message || "Unable to load email template preview."
                    );
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }

        loadPreview();

        return () => {
            cancelled = true;
        };
    }, [open, expirationLabel, customNote]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Email Preview</DialogTitle>
                    <DialogDescription>
                        Live preview of the email using your current deadline and custom note.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                        Sample recipient: {SAMPLE_PROFESSOR.nameFirst} {SAMPLE_PROFESSOR.nameLast}
                    </p>

                    {/* Keep subject bar mounted in all states so the dialog height never jumps. */}
                    <Card size="sm" className="bg-muted/40 py-2 shadow-none">
                        <CardContent className="px-3 text-xs">
                            <span className="font-medium text-muted-foreground">Subject: </span>
                            <span className="font-medium text-foreground">
                                {isLoading ? "Loading..." : preview?.subject || "—"}
                            </span>
                        </CardContent>
                    </Card>

                    {/* Shared snug height prevents both loading shift and excessive bottom whitespace. */}
                    {isLoading && (
                        <Card size="sm" className="h-100 max-h-[80vh] items-center justify-center bg-muted/20 shadow-none">
                            <CardContent className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner />
                                <span>Loading email preview...</span>
                            </CardContent>
                        </Card>
                    )}

                    {!isLoading && errorMessage && (
                        <Card size="sm" className="h-100 max-h-[80vh] items-center justify-center bg-muted/20 shadow-none">
                            <CardContent className="w-full max-w-md">
                                <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
                                    <AlertCircle />
                                    <AlertTitle>Preview unavailable</AlertTitle>
                                    <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
                                </Alert>
                            </CardContent>
                        </Card>
                    )}

                    {!isLoading && !errorMessage && preview && (
                        <iframe
                            title="Email preview"
                            srcDoc={preview.html}
                            sandbox="allow-popups allow-popups-to-escape-sandbox"
                            className="h-100 max-h-[80vh] w-full rounded-lg border bg-white"
                        />
                    )}
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
