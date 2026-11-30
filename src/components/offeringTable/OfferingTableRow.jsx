import { useEffect, useState } from "react";

import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/shadcn/ui/table";

import OfferingActions from "./OfferingActions";



function OfferingTableRow({ offering, selectDialogOption }) {
    const [hovering, setHovering] = useState(false);


    return (
        <TableRow
            className="
                h-15
                border-b border-border/80
                odd:bg-background
                even:bg-muted/20
                transition-colors duration-150
                hover:bg-muted/60
            "
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
        >
            <TableCell>{offering.display.semesterName}</TableCell>
            <TableCell>{offering.fields.subjectKey}</TableCell>
            <TableCell>{offering.fields.courseCode}</TableCell>
            <TableCell>{offering.fields.sectionCodeKey}</TableCell>
            <TableCell>{offering.display.professorNameLast + ", " + offering.display.professorNameFirst}</TableCell>
            <TableCell>{offering.display.offeringStatusName}</TableCell>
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