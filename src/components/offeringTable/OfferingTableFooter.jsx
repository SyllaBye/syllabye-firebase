import { useEffect, useState } from "react"

import { Button } from "@/shadcn/ui/button"
import { Input } from "@/shadcn/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shadcn/ui/select"
import { TableRow, TableCell } from "@/shadcn/ui/table"
import { ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight } from "lucide-react"


const PAGE_SIZE_OPTIONS = [10, 20, 50].sort((a, b) => a - b);


function OfferingTableFooter({ matchCount, currentPageIndex, totalPages, pageSize, onPageChange, onPageSizeChange }) {
    const [pageInput, setPageInput] = useState(String(currentPageIndex + 1))

    const allowPagination = (matchCount > PAGE_SIZE_OPTIONS[0]) // No point in allowing paginations if there is no way to change pages


    useEffect(() => {
        setPageInput(String(currentPageIndex + 1))
    }, [currentPageIndex])


    // Render JSX
    return (
        <TableRow>
            <TableCell colSpan={7}>
                <div className="grid grid-cols-1 items-center gap-3 py-3 md:grid-cols-3 md:gap-0 md:py-0 md:h-12">
                    {/* Match count */}
                    <span className="justify-self-center text-sm text-muted-foreground whitespace-nowrap md:justify-self-start">
                        {matchCount.toLocaleString()} results total
                    </span>

                    <div className={`justify-self-center flex items-center gap-1 ${allowPagination ? "" : "hidden"}`}>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPageChange(0)}
                            disabled={currentPageIndex === 0}
                            aria-label="First page"
                        >
                            <ChevronsLeft />
                        </Button>

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPageChange(currentPageIndex - 1)}
                            disabled={currentPageIndex === 0}
                            aria-label="Previous page"
                        >
                            <ChevronLeft />
                        </Button>

                        <div className="flex items-center gap-2">
                            <span>Page</span>
                            <Input
                                type="number"
                                min={1}
                                max={totalPages}
                                value={matchCount > 0 ? pageInput : "0"}
                                onChange={(e) => {
                                    const value = e.target.value

                                    if (value === "" || /^\d+$/.test(value)) {
                                        setPageInput(value)
                                    }
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        const page = Number(pageInput)

                                        if (
                                            pageInput !== "" &&
                                            Number.isInteger(page) &&
                                            page >= 1 &&
                                            page <= totalPages
                                        ) {
                                            onPageChange(page - 1)
                                        } else {
                                            setPageInput(String(currentPageIndex + 1))
                                        }
                                    }
                                }}
                                onBlur={() => {
                                    setPageInput(String(currentPageIndex + 1))
                                }}
                                className="w-16 text-center"
                            />
                            <span>of</span>
                            <span className="w-4 text-right tabular-nums">{totalPages}</span>
                        </div>

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPageChange(currentPageIndex + 1)}
                            disabled={currentPageIndex >= totalPages - 1}
                            aria-label="Next page"
                        >
                            <ChevronRight />
                        </Button>

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPageChange(totalPages - 1)}
                            disabled={currentPageIndex >= totalPages - 1}
                            aria-label="Last page"
                        >
                            <ChevronsRight />
                        </Button>
                    </div>

                    {/* Page size */}
                    <div className={`justify-self-center flex items-center gap-2 md:justify-self-end ${allowPagination ? "" : "hidden"}`}>
                        <span className="text-sm text-muted-foreground">
                            Rows per page
                        </span>

                        <Select
                            value={String(pageSize)}
                            onValueChange={(value) => onPageSizeChange(Number(value))}
                        >
                            <SelectTrigger className="w-[70px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </TableCell>
        </TableRow>
    )
}


export default OfferingTableFooter