import { Eye, Send } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/shadcn/ui/card";
import { Label } from "@/shadcn/ui/label";
import { Separator } from "@/shadcn/ui/separator";
import { Textarea } from "@/shadcn/ui/textarea";

import ReplyRecipientsPicker from "@/components/emailCenter/ReplyRecipientsPicker";


// Generous plain-text limit so the auto-sizing textarea stays bounded inside the sidebar.
const MAX_CUSTOM_NOTE_LENGTH = 1000;


/**
 * Sticky right-hand sidebar for configuring and sending a batch of syllabus reminders.
 *
 * @param {object} props
 * @param {string} props.expirationLabel - Read-only expiration date label for the active period.
 * @param {Array<object>} props.selectedProfessors - Professors currently queued in the Selected panel.
 * @param {string[]} props.selectedDeveloperIds - Developer UIDs added as reply recipients.
 * @param {(id: string) => void} props.onAddDeveloper - Adds a developer UID to reply recipients.
 * @param {(id: string) => void} props.onRemoveDeveloper - Removes a developer UID from reply recipients.
 * @param {string} props.customNote - Optional plain-text note appended to each reminder email.
 * @param {(value: string) => void} props.onCustomNoteChange - Updates the custom note value.
 * @param {() => void} props.onOpenPreview - Opens the email template preview dialog (Stage 5A).
 * @param {() => void} props.onOpenConfirm - Opens the send confirmation dialog (Stage 5B).
 */
export default function BatchSettingsSidebar({
    expirationLabel,
    selectedProfessors,
    selectedDeveloperIds,
    onAddDeveloper,
    onRemoveDeveloper,
    customNote,
    onCustomNoteChange,
    onOpenPreview,
    onOpenConfirm,
}) {
    // Split selected professors into first-time vs follow-up based on lastRemindedAt
    const firstTimeCount = selectedProfessors.filter((prof) => !prof.lastRemindedAt).length;
    const followUpCount = selectedProfessors.length - firstTimeCount;

    return (
        <Card className="overflow-hidden py-0 rounded-none shadow-none md:rounded-xl lg:sticky lg:top-18">
            <CardHeader className="py-3 gap-y-1 bg-muted/100 rounded-none md:rounded-t-xl">
                <CardTitle className="text-base">
                    Batch Reminder Settings
                </CardTitle>
                <CardDescription>
                    Expires {expirationLabel} (read-only)
                </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 py-4">
                {/* Recipient Breakdown + Template Preview Trigger */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                            Recipients ({selectedProfessors.length})
                        </span>

                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="text-muted-foreground"
                            onClick={onOpenPreview}
                        >
                            <Eye className="h-3.5 w-3.5" />
                            Preview Templates
                        </Button>
                    </div>

                    {selectedProfessors.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                            Move professors to Selected to prepare a batch.
                        </p>
                    ) : (
                        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                            <div>
                                <span className="text-muted-foreground">First-time: </span>
                                <span className="font-medium text-foreground">{firstTimeCount}</span>
                            </div>
                            <div>
                                <span className="text-muted-foreground">Follow-up: </span>
                                <span className="font-medium text-foreground">{followUpCount}</span>
                            </div>
                        </div>
                    )}
                </div>

                <Separator />

                {/* Reply Recipients */}
                <div className="rounded-lg border bg-muted/30 p-3">
                    <ReplyRecipientsPicker
                        selectedDeveloperIds={selectedDeveloperIds}
                        onAddDeveloper={onAddDeveloper}
                        onRemoveDeveloper={onRemoveDeveloper}
                    />
                </div>

                <Separator />

                {/* Optional Plain-Text Note */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="batch-custom-note" className="text-sm font-medium">
                            Custom Note
                            <span className="font-normal text-muted-foreground">(optional)</span>
                        </Label>
                        <span
                            className={`text-xs tabular-nums ${
                                customNote.length >= MAX_CUSTOM_NOTE_LENGTH
                                    ? "font-medium text-destructive"
                                    : "text-muted-foreground"
                            }`}
                        >
                            {customNote.length} / {MAX_CUSTOM_NOTE_LENGTH}
                        </span>
                    </div>
                    <Textarea
                        id="batch-custom-note"
                        value={customNote}
                        maxLength={MAX_CUSTOM_NOTE_LENGTH}
                        onChange={(event) => (
                            onCustomNoteChange(event.target.value.slice(0, MAX_CUSTOM_NOTE_LENGTH))
                        )}
                        placeholder="Add an optional plain-text note included in every reminder..."
                        className="max-h-56 resize-none"
                    />
                </div>
            </CardContent>

            <CardFooter className="border-t bg-muted/20 py-3">
                <Button
                    type="button"
                    className="w-full"
                    disabled={selectedProfessors.length === 0}
                    onClick={onOpenConfirm}
                >
                    <Send className="h-4 w-4" />
                    {selectedProfessors.length === 1
                        ? "Send Reminder (1)"
                        : `Send Reminders (${selectedProfessors.length})`}
                </Button>
            </CardFooter>
        </Card>
    );
}
