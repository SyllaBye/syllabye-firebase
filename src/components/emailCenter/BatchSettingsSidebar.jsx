import { Eye, Info, Send } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/shadcn/ui/card";
import { Label } from "@/shadcn/ui/label";
import { Textarea } from "@/shadcn/ui/textarea";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/shadcn/ui/tooltip";

import ReplyRecipientsPicker from "@/components/emailCenter/ReplyRecipientsPicker";


// Generous plain-text limit so the auto-sizing textarea stays bounded inside the sidebar.
const MAX_EXTRA_NOTE_LENGTH = 1000;


/**
 * Sticky right-hand sidebar for configuring and sending a batch of syllabus reminders.
 *
 * @param {object} props
 * @param {Array<object>} props.selectedProfessors - Professors currently queued in the Selected panel.
 * @param {string[]} props.selectedDeveloperIds - Developer UIDs added as reply recipients.
 * @param {(id: string) => void} props.onAddDeveloper - Adds a developer UID to reply recipients.
 * @param {(id: string) => void} props.onRemoveDeveloper - Removes a developer UID from reply recipients.
 * @param {string} props.extraNote - Optional plain-text note appended to each reminder email.
 * @param {(value: string) => void} props.onExtraNoteChange - Updates the extra note value.
 * @param {() => void} props.onOpenPreview - Opens the email preview dialog.
 * @param {() => void} props.onOpenConfirm - Opens the send confirmation dialog.
 */
export default function BatchSettingsSidebar({
    selectedProfessors,
    selectedDeveloperIds,
    onAddDeveloper,
    onRemoveDeveloper,
    extraNote,
    onExtraNoteChange,
    onOpenPreview,
    onOpenConfirm,
}) {
    // Split selected professors into first-time vs follow-up based on lastRemindedAt.
    const firstTimeCount = selectedProfessors.filter((prof) => !prof.lastRemindedAt).length;
    const followUpCount = selectedProfessors.length - firstTimeCount;

    return (
        <Card className="overflow-hidden py-0 rounded-none shadow-none md:rounded-xl lg:sticky lg:top-18">
            <CardHeader className="py-3 bg-muted/100 rounded-none md:rounded-t-xl">
                <CardTitle className="text-base">
                    Batch Reminder Settings
                </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 py-4">
                {/* Recipient Breakdown + Email Preview Trigger */}
                <Card size="sm" className="bg-muted/30 shadow-none">
                    <CardContent className="space-y-2">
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
                                Preview Email
                            </Button>
                        </div>

                        <Card size="sm" className="bg-background py-2 shadow-none">
                            <CardContent className="grid grid-cols-2 gap-2 px-3 text-xs">
                                <span>
                                    <span className="text-muted-foreground">First-time: </span>
                                    <span className="font-medium text-foreground">{firstTimeCount}</span>
                                </span>
                                <span>
                                    <span className="text-muted-foreground">Follow-up: </span>
                                    <span className="font-medium text-foreground">{followUpCount}</span>
                                </span>
                            </CardContent>
                        </Card>
                    </CardContent>
                </Card>

                {/* Reply Recipients */}
                <Card size="sm" className="bg-muted/30 shadow-none">
                    <CardContent>
                        <ReplyRecipientsPicker
                            selectedDeveloperIds={selectedDeveloperIds}
                            onAddDeveloper={onAddDeveloper}
                            onRemoveDeveloper={onRemoveDeveloper}
                        />
                    </CardContent>
                </Card>

                {/* Optional Plain-Text Note */}
                <Card size="sm" className="bg-muted/30 shadow-none">
                    <CardContent className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                                <Label htmlFor="batch-extra-note" className="text-sm font-medium">
                                    Extra Note
                                    <span className="font-normal text-muted-foreground">(optional)</span>
                                </Label>

                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger
                                            render={
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-xs"
                                                    className="size-4"
                                                    aria-label="About extra note"
                                                />
                                            }
                                        >
                                            <Info className="h-3.5 w-3.5 text-muted-foreground" />
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            This note is included in every email sent in this batch.
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <span
                                className={`text-xs tabular-nums ${
                                    extraNote.length >= MAX_EXTRA_NOTE_LENGTH
                                        ? "font-medium text-destructive"
                                        : "text-muted-foreground"
                                }`}
                            >
                                {extraNote.length} / {MAX_EXTRA_NOTE_LENGTH}
                            </span>
                        </div>
                        <Textarea
                            id="batch-extra-note"
                            value={extraNote}
                            maxLength={MAX_EXTRA_NOTE_LENGTH}
                            onChange={(event) => (
                                onExtraNoteChange(event.target.value.slice(0, MAX_EXTRA_NOTE_LENGTH))
                            )}
                            placeholder="Add an optional plain-text note included in every reminder..."
                            className="max-h-56 resize-none bg-background"
                        />
                    </CardContent>
                </Card>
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
