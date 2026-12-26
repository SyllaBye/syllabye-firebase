import { Checkbox } from "@/shadcn/ui/checkbox";
import { TableCell, TableRow } from "@/shadcn/ui/table";
import { cn } from "cn";


// --------------------------------------------------
// HELPERS
// --------------------------------------------------

/**
 * Formats a Firestore Timestamp, Date, or ISO string for display in a professor row.
 *
 * @param {*} dateValue - Professor's lastRemindedAt field, or null/undefined.
 * @returns {string} Formatted "Reminded MMM D, YYYY" text or "Never reminded".
 */
function formatLastRemindedDate(dateValue) {
    if (!dateValue) {
        return "Never reminded";
    }

    const date = typeof dateValue?.toDate === "function"
        ? dateValue.toDate()
        : new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Never reminded";
    }

    return `Reminded ${new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    }).format(date)}`;
}


// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

/**
 * Clickable professor table row used inside the Available and Selected panels.
 * Clicking anywhere on the row toggles its checkbox highlight.
 */
function ProfessorTransferRow({ professor, checked, onToggle }) {
    // Combine non-zero status counts using OfferingStatuses display labels.
    const statusSummary = [
        professor.notUploadedCount > 0 ? `${professor.notUploadedCount} not uploaded` : null,
        professor.rejectedCount > 0 ? `${professor.rejectedCount} rejected` : null,
    ].filter(Boolean).join(" · ");

    return (
        <TableRow
            tabIndex={0}
            aria-selected={checked}
            data-state={checked ? "selected" : undefined}
            onClick={() => onToggle(professor.id)}
            onKeyDown={(event) => {
                if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    onToggle(professor.id);
                }
            }}
            className={cn(
                "cursor-pointer border-b border-border/80 select-none",
                "odd:bg-background even:bg-muted/20 hover:bg-muted/60",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                checked && "bg-accent/70 hover:bg-accent/80"
            )}
        >
            <TableCell className="w-9 align-top pt-3 pl-3 pr-0">
                <Checkbox
                    checked={checked}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                />
            </TableCell>

            <TableCell className="py-2.5 pr-3 whitespace-normal">
                <div className="truncate text-sm font-medium text-foreground">
                    {professor.nameLast}, {professor.nameFirst}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                    {professor.email}
                </div>
                <div className="pt-0.5 text-xs text-muted-foreground">
                    {statusSummary} &middot; {formatLastRemindedDate(professor.lastRemindedAt)}
                </div>
            </TableCell>
        </TableRow>
    );
}

export default ProfessorTransferRow;
