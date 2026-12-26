import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import { sendSyllabusReminders } from "@/firebase/functions";
import { useUsers } from "@/firebase/hooks";

import { Alert, AlertDescription, AlertTitle } from "@/shadcn/ui/alert";
import { Badge } from "@/shadcn/ui/badge";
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


const MS_PER_DAY = 86_400_000;
const RECENT_REMINDER_WARNING_DAYS = 2;
const SUCCESS_TOAST_DURATION_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Computes whole days elapsed since a timestamp, or null when missing/invalid.
 */
function getDaysSince(dateValue) {
    if (!dateValue) return null;

    const ms = typeof dateValue?.toMillis === "function"
        ? dateValue.toMillis()
        : new Date(dateValue).getTime();

    if (Number.isNaN(ms)) return null;

    return Math.max(0, Math.floor((Date.now() - ms) / MS_PER_DAY));
}

/**
 * Formats a timestamp as a short readable date (e.g. "Dec 23, 2026").
 */
function formatShortDate(dateValue) {
    const ms = typeof dateValue?.toMillis === "function"
        ? dateValue.toMillis()
        : new Date(dateValue).getTime();

    if (Number.isNaN(ms)) return "recently";

    return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    }).format(new Date(ms));
}


/**
 * Dialog for reviewing and sending a syllabus reminder batch. Owns send
 * execution, async status (idle, sending, success, error), and error state.
 *
 * @param {object} props
 * @param {boolean} props.open - Whether the dialog is open.
 * @param {(open: boolean) => void} props.onOpenChange - Dialog open state handler.
 * @param {object} props.activePeriod - Active collection period metadata.
 * @param {Array<object>} props.selectedProfessors - Professors queued in the batch.
 * @param {string[]} props.selectedDeveloperIds - Developer UIDs added as reply recipients.
 * @param {string} props.extraNote - Optional plain-text note appended to each email.
 * @param {() => void} props.onSendSuccess - Called after sending succeeds to reset page selections.
 */
export default function SendConfirmDialog({
    open,
    onOpenChange,
    activePeriod,
    selectedProfessors,
    selectedDeveloperIds,
    extraNote,
    onSendSuccess,
}) {
    const { userDoc } = useAuth();
    const { users: developers } = useUsers({ activeDeveloper: true });

    const [sendStatus, setSendStatus] = useState("idle"); // "idle" | "sending" | "success" | "error"
    const [sendError, setSendError] = useState(null);
    const [sentSummary, setSentSummary] = useState(null); // Preserved after parent resets selection.
    const [sendingSnapshot, setSendingSnapshot] = useState(null); // Freezes review counts against live Firestore updates while sending.

    useEffect(() => {
        if (open) {
            setSendStatus("idle");
            setSendError(null);
            setSentSummary(null);
            setSendingSnapshot(null);
        }
    }, [open]);

    const selfName = `${userDoc?.data?.nameFirst ?? ""} ${userDoc?.data?.nameLast ?? ""}`.trim();
    const selfLabel = selfName ? `${selfName} (myself)` : "Myself";
    const selectedDeveloperSet = new Set(selectedDeveloperIds);
    const addedDevelopers = developers.filter((dev) => selectedDeveloperSet.has(dev.id));

    const firstTimeCount = selectedProfessors.filter((prof) => !prof.lastRemindedAt).length;
    const followUpCount = selectedProfessors.length - firstTimeCount;
    const trimmedNote = extraNote.trim();

    // Flag professors reminded within the last 2 days to help prevent double-emailing.
    const recentProfessors = selectedProfessors.filter((prof) => {
        const days = getDaysSince(prof.lastRemindedAt);
        return days !== null && days <= RECENT_REMINDER_WARNING_DAYS;
    });

    const displayBatch = (sendStatus === "sending" && sendingSnapshot)
        ? sendingSnapshot
        : {
            periodLabel: activePeriod.label,
            recipientCount: selectedProfessors.length,
            firstTimeCount,
            followUpCount,
            recentProfessors,
            addedDevelopers,
            trimmedNote,
        };

    const allowOutsideClose = () => sendStatus !== "sending";

    async function handleConfirmSend() {
        if (selectedProfessors.length === 0) return;

        const periodLabel = activePeriod.label;
        const professorKeys = selectedProfessors.map((prof) => prof.id);

        setSendingSnapshot({
            periodLabel: activePeriod.label,
            recipientCount: selectedProfessors.length,
            firstTimeCount,
            followUpCount,
            recentProfessors,
            addedDevelopers,
            trimmedNote,
        });
        setSendStatus("sending");
        setSendError(null);

        try {
            const response = await sendSyllabusReminders({
                professorKeys,
                collectionGroup: activePeriod.value,
                assignedRespondentKeys: selectedDeveloperIds,
                extraNote: trimmedNote || undefined,
            });

            const results = Array.isArray(response?.data?.results) ? response.data.results : [];
            const succeededCount = results.filter((entry) => entry.status === "SUCCESS").length;
            const failedResults = results.filter((entry) => entry.status !== "SUCCESS");
            const failedCount = failedResults.length;

            setSentSummary({
                succeededCount,
                failedCount,
                failedResults,
                periodLabel,
            });
            setSendingSnapshot(null);
            setSendStatus("success");

            if (succeededCount > 0) {
                onSendSuccess();
            }

            const toastOptions = {
                duration: SUCCESS_TOAST_DURATION_MS,
                closeButton: true,
            };
            if (failedCount === 0) {
                toast.success(
                    `Sent ${succeededCount} reminder ${succeededCount === 1 ? "email" : "emails"}.`,
                    toastOptions
                );
            } else if (succeededCount > 0) {
                toast.warning(
                    `Sent ${succeededCount} reminder(s); ${failedCount} failed.`,
                    {
                        ...toastOptions,
                        description: "Check your summary email or dialog details for errors.",
                    }
                );
            } else {
                toast.error(
                    `All ${failedCount} reminder(s) failed to send.`,
                    {
                        ...toastOptions,
                        description: failedResults[0]?.error || "Check dialog details for errors.",
                    }
                );
            }
        } catch (error) {
            setSendingSnapshot(null);
            setSendError(error?.message || "An unknown error occurred while sending reminders.");
            setSendStatus("error");
        }
    }

    function renderFooterContent() {
        if (sendStatus === "success") {
            return (
                <span className="text-sm">
                    You&apos;re all set! You may now close this window.
                </span>
            );
        }

        if (sendStatus === "sending") {
            return (
                <Button type="button" disabled className="w-44">
                    <Spinner />
                    Sending...
                </Button>
            );
        }

        return (
            <>
                <Button type="button" variant="outline" className="w-24" onClick={() => onOpenChange(false)}>
                    Cancel
                </Button>
                <Button
                    type="button"
                    className="w-44"
                    disabled={selectedProfessors.length === 0}
                    onClick={handleConfirmSend}
                >
                    <Send className="h-4 w-4" />
                    {sendStatus === "error"
                        ? "Try Again"
                        : selectedProfessors.length === 1
                            ? "Send Reminder (1)"
                            : `Send Reminders (${selectedProfessors.length})`}
                </Button>
            </>
        );
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (allowOutsideClose()) onOpenChange(nextOpen);
            }}
        >
            <DialogContent className="sm:max-w-lg" showCloseButton={allowOutsideClose()}>
                <DialogHeader>
                    <DialogTitle>Send Syllabus Reminders</DialogTitle>
                    <DialogDescription>
                        {sendStatus === "success"
                            ? "Your reminder batch has been processed."
                            : "Review the batch details below before sending syllabus reminders."}
                    </DialogDescription>
                </DialogHeader>

                {sendStatus === "success" && sentSummary ? (
                    <Alert
                        className={
                            sentSummary.failedCount === 0
                                ? "border-green-200 bg-green-50 text-green-900 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-200"
                                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                        }
                    >
                        {sentSummary.failedCount === 0 ? <CheckCircle2 /> : <AlertTriangle />}
                        <AlertTitle>
                            Sent {sentSummary.succeededCount} reminder {sentSummary.succeededCount === 1 ? "email" : "emails"}
                            {sentSummary.failedCount > 0 ? `, ${sentSummary.failedCount} failed` : ""}
                        </AlertTitle>
                        <AlertDescription className="text-xs text-current/90">
                            {sentSummary.failedCount === 0 ? (
                                <span>A summary email has been sent to all reply recipients.</span>
                            ) : (
                                <ul className="max-h-28 list-disc space-y-0.5 overflow-y-auto pl-5">
                                    {sentSummary.failedResults.map((entry, index) => (
                                        <li key={`${entry.professorName}-${index}`}>
                                            {entry.professorName}: {entry.error || "Failed to deliver"}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <div className="space-y-3 text-sm">
                        {/* Batch Summary */}
                        <Card size="sm" className="bg-muted/30 shadow-none">
                            <CardContent className="space-y-1.5 text-xs">
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">Collection Period</span>
                                    <span className="font-medium text-foreground">{displayBatch.periodLabel}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">Recipients</span>
                                    <span className="font-medium text-foreground">
                                        {displayBatch.recipientCount} total ({displayBatch.firstTimeCount} first-time, {displayBatch.followUpCount} follow-up)
                                    </span>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Recent Reminder Warning */}
                        {displayBatch.recentProfessors.length > 0 && (
                            <Alert className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                                <AlertTriangle />
                                <AlertTitle>
                                    Recently reminded ({displayBatch.recentProfessors.length})
                                </AlertTitle>
                                <AlertDescription className="text-xs text-amber-800 dark:text-amber-300">
                                    <span className="block mb-1">
                                        The following professor(s) were reminded within the last {RECENT_REMINDER_WARNING_DAYS} days:
                                    </span>
                                    <ul className="max-h-28 list-disc space-y-0.5 overflow-y-auto pl-5">
                                        {displayBatch.recentProfessors.map((prof) => (
                                            <li key={prof.id}>
                                                {prof.nameLast}, {prof.nameFirst} ({formatShortDate(prof.lastRemindedAt)})
                                            </li>
                                        ))}
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        )}

                        {/* Reply Recipients */}
                        <Card size="sm" className="bg-muted/30 shadow-none">
                            <CardContent className="space-y-2">
                                <p className="text-xs font-medium text-muted-foreground">Reply Recipients</p>
                                <div className="flex flex-wrap gap-1.5">
                                    <Badge variant="secondary" className="h-6 px-2.5">
                                        {selfLabel}
                                    </Badge>
                                    {displayBatch.addedDevelopers.map((dev) => (
                                        <Badge key={dev.id} variant="outline" className="h-6 px-2.5">
                                            {dev.fields.nameLast}, {dev.fields.nameFirst}
                                        </Badge>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Extra Note */}
                        <Card size="sm" className="bg-muted/30 shadow-none">
                            <CardContent className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-medium text-muted-foreground">Extra Note</span>
                                    {displayBatch.trimmedNote && displayBatch.recipientCount > 1 && (
                                        <span className="font-medium text-amber-700 dark:text-amber-400">
                                            Included in all {displayBatch.recipientCount} emails
                                        </span>
                                    )}
                                </div>
                                {displayBatch.trimmedNote ? (
                                    <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-xs text-foreground">
                                        {displayBatch.trimmedNote}
                                    </p>
                                ) : (
                                    <p className="text-xs text-muted-foreground">None</p>
                                )}
                            </CardContent>
                        </Card>

                        {/* Inline Error State */}
                        {sendStatus === "error" && sendError && (
                            <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
                                <AlertCircle />
                                <AlertTitle className="text-destructive">Failed to send reminders</AlertTitle>
                                <AlertDescription className="text-sm text-muted-foreground">{sendError}</AlertDescription>
                            </Alert>
                        )}
                    </div>
                )}

                <DialogFooter
                    className={`flex-row items-center gap-2 h-14 p-3 ${
                        sendStatus === "success" ? "justify-center" : "justify-end"
                    }`}
                >
                    {renderFooterContent()}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
