import { useState } from "react";

import { TableRow, TableCell } from "@/shadcn/ui/table";
import { Badge } from "@/shadcn/ui/badge";

import OfferingActions from "./OfferingActions";
import OfferingStatusBadge from "@/components/OfferingStatusBadge";


const MAX_CHARACTERS_IN_NAME = 15 // anyone with more than 20 characters in their first or last name is getting cut

function OfferingTableRow({ offering, selectDialogOption }) {
    const [hovering, setHovering] = useState(false);


    return (
        <TableRow
            className="
                h-20 lg:h-15
                border-b border-border/80
                odd:bg-background
                even:bg-muted/20
                transition-colors duration-150
                hover:bg-muted/60
            "
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
        >
            {/* Semester */}
            <TableCell className="hidden lg:table-cell whitespace-nowrap">
                {offering.display.semesterName}
            </TableCell>

            {/* Desktop: Separate course columns */}
            <TableCell className="hidden lg:table-cell">
                {offering.fields.subjectKey}
            </TableCell>
            <TableCell className="hidden lg:table-cell">
                {offering.fields.courseCode}
            </TableCell>
            <TableCell className="hidden lg:table-cell">
                {offering.fields.sectionCodeKey}
            </TableCell>

            {/* Mobile: Combined course information */}
            <TableCell className="lg:hidden">
                <div className="flex flex-col">
                    <span className="font-medium">
                        {offering.fields.subjectKey} {offering.fields.courseCode}
                    </span>
                    <span className="text-sm text-muted-foreground">
                        Section {offering.fields.sectionCodeKey}
                    </span>
                </div>
            </TableCell>

            {/* Professor */}
            <TableCell>
                {offering.fields.professorKey ? (
                    <div className="flex flex-col xs:block">
                        <span>
                            {offering.display.professorNameLast.slice(0, MAX_CHARACTERS_IN_NAME)}
                            {offering.display.professorNameLast.length > MAX_CHARACTERS_IN_NAME && "..."}
                            {", "}
                        </span>
                        <span>
                            {offering.display.professorNameFirst.slice(0, MAX_CHARACTERS_IN_NAME)}
                            {offering.display.professorNameFirst.length > MAX_CHARACTERS_IN_NAME && "..."}
                        </span>
                    </div>
                ) : (
                    <Badge className="bg-muted text-muted-foreground">
                        Unassigned
                    </Badge>
                )}
            </TableCell>

            {/* Status */}
            <TableCell className="hidden sm:table-cell">
                <OfferingStatusBadge status={offering.fields.statusKey} />
            </TableCell>

            {/* Actions */}
            <TableCell className="text-right">
                <OfferingActions
                    professorKey={offering.fields.professorKey}
                    hasSyllabus={offering.fields.statusKey !== "NOT_UPLOADED"}
                    selectDialogOption={selectDialogOption}
                    hovering={hovering}
                />
            </TableCell>
        </TableRow>
    )
}

export default OfferingTableRow;