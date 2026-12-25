import { useEffect, useState } from "react";
import { AlertCircle, LoaderCircle } from "lucide-react";

import { previewSyllabusReminder } from "@/firebase/functions";

import { Button } from "@/shadcn/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/shadcn/ui/dialog";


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
                    <div className="text-xs text-muted-foreground">
                        Sample recipient: {SAMPLE_PROFESSOR.nameFirst} {SAMPLE_PROFESSOR.nameLast}
                    </div>

                    {/* Keep subject bar mounted in all states so the dialog height never jumps. */}
                    <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                        <span className="font-medium text-muted-foreground">Subject: </span>
                        <span className="font-medium text-foreground">
                            {isLoading ? "Loading..." : preview?.subject || "—"}
                        </span>
                    </div>

                    {/* Shared snug height prevents both loading shift and excessive bottom whitespace. */}
                    {isLoading && (
                        <div className="flex h-100 max-h-[80vh] items-center justify-center gap-2 rounded-lg border bg-muted/20 text-sm text-muted-foreground">
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            <span>Loading email preview...</span>
                        </div>
                    )}

                    {!isLoading && errorMessage && (
                        <div className="flex h-100 max-h-[80vh] flex-col items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-6 text-center text-sm text-destructive">
                            <AlertCircle className="h-5 w-5" />
                            <p className="font-medium">Preview unavailable</p>
                            <p className="text-xs">{errorMessage}</p>
                        </div>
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
