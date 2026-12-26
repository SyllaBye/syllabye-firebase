import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import { ButtonGroup } from "@/shadcn/ui/button-group";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/shadcn/ui/card";
import { Checkbox } from "@/shadcn/ui/checkbox";
import { Label } from "@/shadcn/ui/label";
import { Table, TableBody, TableCell, TableRow } from "@/shadcn/ui/table";

import ProfessorTransferRow from "./ProfessorTransferRow";


// --------------------------------------------------
// PANEL SUBCOMPONENT
// --------------------------------------------------

/**
 * Scrollable transfer panel built with shadcn Card + Table and a "Select All" header checkbox.
 */
function TransferPanel({
    title,
    professors,
    highlightedIds,
    onToggleRow,
    onToggleSelectAll,
    emptyTitle,
    emptyHint,
}) {
    const highlightedSet = new Set(highlightedIds);
    const totalCount = professors.length;
    const selectedCount = professors.filter((prof) => highlightedSet.has(prof.id)).length; // Count only currently visible checked rows.
    const allSelected = totalCount > 0 && selectedCount === totalCount;
    const someSelected = selectedCount > 0 && selectedCount < totalCount; // Drives the header checkbox indeterminate state.

    return (
        <Card size="sm" className="min-w-0 gap-0 py-0 shadow-none">
            <CardHeader className="items-center border-b bg-muted/40 py-2">
                <CardTitle>
                    <Label className="flex cursor-pointer items-center gap-2 text-sm font-medium select-none">
                        <Checkbox
                            checked={allSelected}
                            indeterminate={someSelected}
                            disabled={totalCount === 0}
                            onCheckedChange={(nextChecked) => onToggleSelectAll(Boolean(nextChecked))}
                        />
                        <span>{title}</span>
                    </Label>
                </CardTitle>

                <CardAction className="self-center text-xs text-muted-foreground tabular-nums">
                    {selectedCount > 0 ? `${selectedCount} / ${totalCount}` : totalCount}
                </CardAction>
            </CardHeader>

            <CardContent className="h-80 overflow-y-auto px-0 md:h-96">
                <Table>
                    <TableBody>
                        {professors.length === 0 ? (
                            <TableRow className="hover:bg-transparent">
                                <TableCell colSpan={2} className="h-72 text-center md:h-88">
                                    <div className="flex flex-col items-center gap-1 px-4 whitespace-normal">
                                        <span className="font-medium">{emptyTitle}</span>
                                        <span className="text-xs text-muted-foreground">{emptyHint}</span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            professors.map((professor) => (
                                <ProfessorTransferRow
                                    key={professor.id}
                                    professor={professor}
                                    checked={highlightedSet.has(professor.id)}
                                    onToggle={onToggleRow}
                                />
                            ))
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}


// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

/**
 * Dual-listbox transfer selector moving professors between Available and Selected panels.
 * Shows horizontal arrows on md+ and vertical arrows on smaller screens.
 */
function ProfessorTransferList({
    availableProfessors,
    selectedProfessors,
    highlightedAvailableIds,
    highlightedSelectedIds,
    onToggleAvailable,
    onToggleSelected,
    onToggleSelectAllAvailable,
    onToggleSelectAllSelected,
    onMoveRight,
    onMoveLeft,
}) {
    const canMoveRight = highlightedAvailableIds.length > 0;
    const canMoveLeft = highlightedSelectedIds.length > 0;

    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch">
            <TransferPanel
                title="Available Professors"
                professors={availableProfessors}
                highlightedIds={highlightedAvailableIds}
                onToggleRow={onToggleAvailable}
                onToggleSelectAll={onToggleSelectAllAvailable}
                emptyTitle="No matching professors"
                emptyHint="Try adjusting or clearing your filters."
            />

            <div className="flex items-center justify-center">
                <ButtonGroup className="md:hidden">
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!canMoveRight}
                        onClick={onMoveRight}
                        title="Add selected professors"
                        aria-label="Move highlighted available professors to selected"
                    >
                        <ChevronDown className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!canMoveLeft}
                        onClick={onMoveLeft}
                        title="Remove selected professors"
                        aria-label="Move highlighted selected professors back to available"
                    >
                        <ChevronUp className="h-4 w-4" />
                    </Button>
                </ButtonGroup>

                <ButtonGroup orientation="vertical" className="hidden md:flex">
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!canMoveRight}
                        onClick={onMoveRight}
                        title="Add selected professors"
                        aria-label="Move highlighted available professors to selected"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!canMoveLeft}
                        onClick={onMoveLeft}
                        title="Remove selected professors"
                        aria-label="Move highlighted selected professors back to available"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                </ButtonGroup>
            </div>

            <TransferPanel
                title="Selected Professors"
                professors={selectedProfessors}
                highlightedIds={highlightedSelectedIds}
                onToggleRow={onToggleSelected}
                onToggleSelectAll={onToggleSelectAllSelected}
                emptyTitle="No professors selected"
                emptyHint="Check professors on the left and click the arrow to add them."
            />
        </div>
    );
}

export default ProfessorTransferList;
