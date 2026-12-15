import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { getOfferingsCount } from "@/firebase/functions";
import { useOfferings, useOfferingDisplayData } from "@/firebase/hooks";
import { useOfferingStatuses } from "@/hooks/useOfferingStatuses";

import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
    TableFooter,
} from "@/shadcn/ui/table";
import { Skeleton } from "@/shadcn/ui/skeleton";

import OfferingTableRow from "./OfferingTableRow";
import OfferingTableFooter from "./OfferingTableFooter";
import OfferingDialog from "./dialogs/OfferingDialog";


function OfferingTable({ filters = {} }) {

    // --------------------------------------------------
    // FILTERS
    // --------------------------------------------------

    const {
        statusKey: selectedStatusKey = null,
        semesterKey = null,
        subjectKey = null,
        professorKey = null,
    } = filters;

    const offeringStatuses = useOfferingStatuses();

    const selectedStatus = offeringStatuses.find(
        (status) => status.value === selectedStatusKey,
    );

    // Actual Firestore statuses represented by the selected UI status filter.
    // A single UI filter can correspond to multiple underlying statuses.
    const firestoreStatusKeys = selectedStatus?.statusKeys ?? null;

    // Filters passed to the offering data hook.
    const offeringFilters = {
        statusKeys: firestoreStatusKeys,
        semesterKey,
        subjectKey,
        professorKey,
    };


    // --------------------------------------------------
    // COMPONENT STATE
    // --------------------------------------------------

    const [currentPageIndex, setCurrentPageIndex] = useState(0); // Zero-based index of the currently displayed page.
    const [pageSize, setPageSize] = useState(10);                // Maximum number of offerings displayed per page.
    const [offeringCount, setOfferingCount] = useState(null);    // Total number of offerings matching the current filters; null means not yet retrieved.
    const [activeDialog, setActiveDialog] = useState(null);      // Currently open dialog and its associated offering; null means no dialog is open.


    // --------------------------------------------------
    // OFFERING DATA
    // --------------------------------------------------

    const {
        offerings,
        isLoading: isOfferingsLoading,
        error: offeringsError,
        membershipVersion,
        ensureOfferingsLoadedThrough,
        getLoadedOfferingWindow,
    } = useOfferings({
        filters: offeringFilters,
        initialLimit: pageSize,
    });

    // membershipVersion changes when the offering listener detects
    // a change in the membership of the loaded offering collection.

    
    // --------------------------------------------------
    // COUNT REQUEST TRACKING
    // --------------------------------------------------

    // Tracks the most recently started count request.
    // Prevents older asynchronous requests from overwriting newer results.
    const latestCountRequestId = useRef(0);

    // Serialized filter values used to identify changes to the count query
    // and provide a stable dependency for refreshOfferingCount.
    const serializedCountFilters = JSON.stringify({
        statusKeys: firestoreStatusKeys?.length > 0
            ? [...firestoreStatusKeys].sort()
            : null,
        semesterKey,
        subjectKey,
        professorKey,
    });

    const totalPages = Math.ceil((offeringCount ?? 0) / pageSize); // Number of pages based on the total matching offering count.


    // --------------------------------------------------
    // OFFERING COUNT
    // --------------------------------------------------

    // Retrieves the total number of offerings matching the current filters.
    // Only the most recently started request is allowed to update component state.
    const refreshOfferingCount = useCallback(async () => {
        const thisRequestId = ++latestCountRequestId.current;
        const countFilters = JSON.parse(serializedCountFilters);

        const count = await getOfferingsCount(countFilters);

        if (thisRequestId === latestCountRequestId.current) {
            setOfferingCount(count);
        }

        return count;
    }, [serializedCountFilters]);


    // Resets pagination, clears the previous count, and retrieves a new count
    // whenever the selected filters change.
    useEffect(() => {
        setCurrentPageIndex(0);
        setOfferingCount(null);
        setActiveDialog(null);

        refreshOfferingCount().catch((error) => {
            console.error("Failed to fetch offering count:", error);
        });
    }, [serializedCountFilters, refreshOfferingCount]);


    // Refreshes the total count when the offering listener detects
    // a change in the membership of the loaded offering collection.
    useEffect(() => {
        if (membershipVersion === 0) return;

        refreshOfferingCount().catch((error) => {
            console.error("Failed to refresh offering count:", error);
        });
    }, [membershipVersion, refreshOfferingCount]);


    // Invalidates outstanding count requests when the component unmounts.
    // Prevents requests started by this component from updating its state afterward.
    useEffect(() => {
        return () => {
            latestCountRequestId.current++;
        };
    }, []);


    // Ensures enough offerings are loaded to display the selected page size.
    // This is particularly important when the user increases the page size.
    useEffect(() => {
        ensureOfferingsLoadedThrough(pageSize).catch((error) => {
            console.error("Failed to load offerings:", error);
        });
    }, [pageSize, ensureOfferingsLoadedThrough]);


    // --------------------------------------------------
    // PAGINATION
    // --------------------------------------------------

    // Navigates to the requested page, loading additional offerings when needed.
    async function goToPage(targetPageIndex) {
        if (targetPageIndex < 0 || targetPageIndex === currentPageIndex) {
            return;
        }

        setCurrentPageIndex(targetPageIndex);

        // Refresh the total count in case the number of matching offerings changed.
        refreshOfferingCount().catch((error) => {
            console.error("Failed to refresh offering count:", error);
        });

        try {
            // Number of offerings required to reach the end of the requested page.
            const requiredOfferingCount = (targetPageIndex + 1) * pageSize;

            // Loads additional offerings if the requested page extends beyond
            // the offerings already loaded by the data hook.
            const offeringsLoaded = await ensureOfferingsLoadedThrough(
                requiredOfferingCount,
            );

            // If the requested page cannot be fully loaded, move to the last
            // available page instead of displaying an empty or incomplete page.
            if (!offeringsLoaded) {
                const loadedOfferingCount = getLoadedOfferingWindow(
                    0,
                    Number.MAX_SAFE_INTEGER,
                ).length;

                const lastAvailablePageIndex = Math.max(
                    0,
                    Math.ceil(loadedOfferingCount / pageSize) - 1,
                );

                setCurrentPageIndex(lastAvailablePageIndex);
            }
        } catch (error) {
            console.error("Failed to navigate to offering page:", error);
        }
    }


    // --------------------------------------------------
    // DIALOG MANAGEMENT
    // --------------------------------------------------

    // Opens a dialog for the selected offering and records which action was selected.
    function openDialog(dialogOption, offering) {
        setActiveDialog({
            option: dialogOption,
            offering,
        });
    }

    // Closes the active dialog.
    // Saved changes are reflected through the offering data listeners.
    function closeDialog() {
        setActiveDialog(null);
    }


    // --------------------------------------------------
    // CURRENT PAGE DATA
    // --------------------------------------------------

    // Extracts only the offerings belonging to the currently selected page.
    const currentPageOfferings = useMemo(() => {
        const startIndex = currentPageIndex * pageSize;

        return offerings.slice(startIndex, startIndex + pageSize);
    }, [offerings, currentPageIndex, pageSize]);


    // Retrieves additional display information for the current page's offerings,
    // such as professor names that are not stored directly in the offering documents.
    const {
        displayData,
        isLoading: isDisplayDataLoading,
        error: displayDataError,
    } = useOfferingDisplayData(currentPageOfferings);


    // True while either the offering documents or their additional display data are loading.
    const isTableLoading = isOfferingsLoading || isDisplayDataLoading;

    // Combined error state for the offering data and additional display data.
    const tableLoadingError = offeringsError || displayDataError;

    // Number of skeleton rows to display while loading.
    // Uses the actual remaining offering count when available, otherwise the selected page size.
    const skeletonRowCount = offeringCount == null
        ? pageSize
        : Math.min(
            pageSize,
            Math.max(0, offeringCount - currentPageIndex * pageSize),
        );


    // --------------------------------------------------
    // ERROR LOGGING
    // --------------------------------------------------

    // Logs errors reported by the offering data listener.
    useEffect(() => {
        if (offeringsError) {
            console.error("Offering listener error:", offeringsError);
        }
    }, [offeringsError]);


    // Logs errors reported by the additional display-data listener.
    useEffect(() => {
        if (displayDataError) {
            console.error(
                "Offering display-data listener error:",
                displayDataError,
            );
        }
    }, [displayDataError]);


    // --------------------------------------------------
    // RENDER
    // --------------------------------------------------

    return (
        <>
            <div className="overflow-x-auto">
                <Table className="w-full border-collapse">
                    <colgroup>
                        <col className="hidden lg:table-column lg:w-[12%]" />
                        <col className="hidden lg:table-column lg:w-[12%]" />
                        <col className="hidden lg:table-column lg:w-[12%]" />
                        <col className="hidden lg:table-column lg:w-[12%]" />

                        <col className="w-full lg:w-[calc(40%-180px)]" />

                        <col className="hidden sm:table-column sm:w-[12%]" />

                        <col className="w-[180px]" />
                    </colgroup>

                    <TableHeader className="bg-muted/75">
                        <TableRow>
                            <TableHead className="hidden lg:table-cell">
                                Semester
                            </TableHead>
                            <TableHead className="hidden lg:table-cell">
                                Subject
                            </TableHead>
                            <TableHead className="hidden lg:table-cell">
                                Course Number
                            </TableHead>
                            <TableHead className="hidden lg:table-cell">
                                Section
                            </TableHead>

                            <TableHead className="lg:hidden">
                                Course / Section
                            </TableHead>

                            <TableHead>Professor</TableHead>

                            <TableHead className="hidden sm:table-cell">
                                Status
                            </TableHead>

                            <TableHead className="text-right">
                                Actions
                            </TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {isTableLoading ? (
                            // Render placeholder rows while offering and display data load.
                            Array.from({
                                length: skeletonRowCount || pageSize,
                            }).map((_, rowIndex) => (
                                <TableRow key={rowIndex} className="h-15">
                                    {Array.from({ length: 7 }).map((_, cellIndex) => (
                                        <TableCell key={cellIndex}>
                                            <Skeleton className="h-6 w-full" />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : tableLoadingError ? (
                            <TableRow>
                                <TableCell colSpan={7} className="h-32 text-center">
                                    <div className="flex flex-col items-center gap-2">
                                        <span className="font-medium">
                                            Failed to load offerings
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                            An error occurred while loading offering data.
                                            Please try again.
                                        </span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : currentPageOfferings.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} className="h-32 text-center">
                                    <div className="flex flex-col items-center gap-2">
                                        <span className="font-medium">
                                            No offerings found
                                        </span>

                                        <div className="flex flex-col lg:block">
                                            <span className="text-sm text-muted-foreground">
                                                No offerings match the selected filters.
                                            </span>
                                            <span className="text-sm text-muted-foreground">
                                                Try adjusting or clearing your filters.
                                            </span>
                                        </div>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            currentPageOfferings.map((offering) => (
                                <OfferingTableRow
                                    key={offering.id}
                                    offering={{
                                        ...offering,
                                        display: displayData[offering.id] ?? {
                                            professorNameFirst: null,
                                            professorNameLast: null,
                                        },
                                    }}
                                    selectDialogOption={(dialogOption) => (
                                        openDialog(dialogOption, {
                                            ...offering,
                                            display: displayData[offering.id] ?? {},
                                        })
                                    )}
                                />
                            ))
                        )}
                    </TableBody>

                    <TableFooter>
                        <OfferingTableFooter
                            matchCount={offeringCount ?? 0}
                            currentPageIndex={currentPageIndex}
                            totalPages={totalPages}
                            pageSize={pageSize}
                            onPageChange={goToPage}
                            onPageSizeChange={(newPageSize) => {
                                setPageSize(newPageSize);
                                setCurrentPageIndex(0);
                            }}
                        />
                    </TableFooter>
                </Table>
            </div>

            {/* Render the selected offering dialog when one is active. */}
            {activeDialog && (
                <OfferingDialog
                    option={activeDialog.option}
                    offering={activeDialog.offering}
                    onClose={closeDialog}
                />
            )}
        </>
    );
}

export default OfferingTable;