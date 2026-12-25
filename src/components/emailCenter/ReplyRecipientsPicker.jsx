import { useMemo, useState } from "react";
import { Info, Plus, X } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { useUsers } from "@/firebase/hooks";
import SelectUser from "@/components/selectors/SelectUser";
import { Badge } from "@/shadcn/ui/badge";
import { Button } from "@/shadcn/ui/button";
import { Label } from "@/shadcn/ui/label";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/shadcn/ui/tooltip";


// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

/**
 * Displays who will receive professor replies and the batch summary:
 * the signed-in admin as "First Last (myself)" plus any added developers.
 */
function ReplyRecipientsPicker({
    selectedDeveloperIds,
    onAddDeveloper,
    onRemoveDeveloper,
}) {
    const { userDoc } = useAuth();
    const { users: developers, isLoading } = useUsers({ activeDeveloper: true });
    const [isPickerOpen, setIsPickerOpen] = useState(false); // Controls visibility of the developer SelectUser picker.

    const selfName = [userDoc?.data?.nameFirst, userDoc?.data?.nameLast]
        .filter((part) => typeof part === "string" && part.trim())
        .map((part) => part.trim())
        .join(" ");
    const selfLabel = selfName ? `${selfName} (myself)` : "You (myself)";

    const selectedSet = useMemo(
        () => new Set(selectedDeveloperIds),
        [selectedDeveloperIds]
    );

    const selectedDevelopers = useMemo(
        () => developers.filter((dev) => selectedSet.has(dev.id)),
        [developers, selectedSet]
    );

    const excludedIds = useMemo(
        () => [userDoc?.id, ...selectedDeveloperIds].filter(Boolean),
        [userDoc?.id, selectedDeveloperIds]
    );

    const hasRemainingDevelopers = !isLoading && developers.some(
        (dev) => dev.id !== userDoc?.id && !selectedSet.has(dev.id)
    );

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                    <Label>Reply Recipients</Label>

                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger
                                render={
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        aria-label="About reply recipients"
                                    />
                                }
                            >
                                <Info className="h-3.5 w-3.5 text-muted-foreground" />
                            </TooltipTrigger>
                            <TooltipContent>
                                Everyone listed here will receive the same response emails from professors.
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>

                <Button
                    type="button"
                    variant={isPickerOpen ? "ghost" : "outline"}
                    size="xs"
                    className="w-20"
                    disabled={!isPickerOpen && !hasRemainingDevelopers}
                    onClick={() => setIsPickerOpen((prev) => !prev)}
                >
                    {isPickerOpen ? (
                        <>
                            <X className="h-3.5 w-3.5" />
                            Cancel
                        </>
                    ) : (
                        <>
                            <Plus className="h-3.5 w-3.5" />
                            Add
                        </>
                    )}
                </Button>
            </div>

            <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="h-6 px-2.5">
                    {selfLabel}
                </Badge>

                {selectedDevelopers.map((dev) => (
                    <Badge key={dev.id} variant="outline" className="h-6 gap-1 pr-1 pl-2.5">
                        <span>{dev.fields.nameLast}, {dev.fields.nameFirst}</span>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="size-4 rounded-full"
                            onClick={() => onRemoveDeveloper(dev.id)}
                            aria-label={`Remove ${dev.fields.nameFirst} ${dev.fields.nameLast}`}
                        >
                            <X className="h-3 w-3" />
                        </Button>
                    </Badge>
                ))}
            </div>

            {isPickerOpen && (
                <div
                    onKeyDown={(event) => {
                        if (event.key === "Escape") {
                            setIsPickerOpen(false);
                        }
                    }}
                >
                    <SelectUser
                        activeDeveloper={true}
                        excludeIds={excludedIds}
                        value={null}
                        onValueChange={(result) => {
                            if (!result?.value) return;
                            onAddDeveloper(result.value);
                            setIsPickerOpen(false);
                        }}
                        selectionMode="optional"
                        placeholder="Search developer by name or email..."
                        showClear={false}
                        autoFocus
                        className="w-full"
                    />
                </div>
            )}
        </div>
    );
}

export default ReplyRecipientsPicker;
