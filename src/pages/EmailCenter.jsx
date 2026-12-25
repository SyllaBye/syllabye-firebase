import { useMemo, useState } from "react";

import { Card, CardContent, CardHeader } from "@/shadcn/ui/card";

import BatchSettingsSidebar from "@/components/emailCenter/BatchSettingsSidebar";
import EmailCenterFilters, {
    NEVER_REMINDED_SLIDER_VALUE,
} from "@/components/emailCenter/EmailCenterFilters";
import EmailPreviewDialog from "@/components/emailCenter/EmailPreviewDialog";
import ProfessorTransferList from "@/components/emailCenter/ProfessorTransferList";
import SendConfirmDialog from "@/components/emailCenter/SendConfirmDialog";
import { COLLECTION_PERIODS, MOCK_PROFESSORS } from "@/components/emailCenter/mockEmailCenterData";


// --------------------------------------------------
// DATE HELPERS
// --------------------------------------------------

const MS_PER_DAY = 86_400_000;

/**
 * Calculates whole days elapsed since a Firestore Timestamp, Date, or ISO string.
 *
 * @param {*} dateValue - Timestamp value to measure from.
 * @returns {number|null} Whole days elapsed, or null when missing/invalid.
 */
function getDaysSinceDate(dateValue) {
    if (!dateValue) {
        return null;
    }

    const ms = typeof dateValue?.toMillis === "function"
        ? dateValue.toMillis()
        : new Date(dateValue).getTime();

    if (Number.isNaN(ms)) {
        return null;
    }

    return Math.max(0, Math.floor((Date.now() - ms) / MS_PER_DAY));
}


/**
 * Comparator sorting professors alphabetically by Last, First, then email.
 */
function sortByLastFirst(a, b) {
    const lastCmp = a.nameLast.localeCompare(b.nameLast);
    if (lastCmp !== 0) return lastCmp;

    const firstCmp = a.nameFirst.localeCompare(b.nameFirst);
    if (firstCmp !== 0) return firstCmp;

    return a.email.localeCompare(b.email);
}


// --------------------------------------------------
// PAGE COMPONENT
// --------------------------------------------------

function EmailCenter() {

    // --------------------------------------------------
    // PAGE STATE
    // --------------------------------------------------

    const [periodId, setPeriodId] = useState(COLLECTION_PERIODS[0].value);
    const [searchQuery, setSearchQuery] = useState("");
    const [sliderDays, setSliderDays] = useState(0);                  // 0 = all, 1..30 = min days since reminded, 31 = never reminded.
    const [selectedProfessorIds, setSelectedProfessorIds] = useState([]);       // Professors staged in the right (Selected) panel.
    const [highlightedAvailableIds, setHighlightedAvailableIds] = useState([]); // Checked rows in the left (Available) panel.
    const [highlightedSelectedIds, setHighlightedSelectedIds] = useState([]);   // Checked rows in the right (Selected) panel.
    const [selectedDeveloperIds, setSelectedDeveloperIds] = useState([]);       // Developer user IDs added to Reply Recipients.
    const [customNote, setCustomNote] = useState("");                           // Optional plain-text note appended to reminder emails.
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);                  // Controls email preview modal visibility.
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);                  // Controls send dialog visibility.


    // --------------------------------------------------
    // DERIVED DATA (SAMPLE MODE)
    // --------------------------------------------------

    const activePeriod = useMemo(
        () => COLLECTION_PERIODS.find((period) => period.value === periodId) ?? COLLECTION_PERIODS[0],
        [periodId]
    );

    const selectedIdSet = useMemo(
        () => new Set(selectedProfessorIds),
        [selectedProfessorIds]
    );

    const filteredAvailableProfessors = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();

        return MOCK_PROFESSORS.filter((professor) => {
            if (professor.periodId !== periodId) {
                return false;
            }

            if ((professor.notUploadedCount + professor.rejectedCount) <= 0) {
                return false;
            }

            if (selectedIdSet.has(professor.id)) {
                return false;
            }

            if (normalizedQuery) {
                const lastFirst = `${professor.nameLast}, ${professor.nameFirst}`.toLowerCase();
                const firstLast = `${professor.nameFirst} ${professor.nameLast}`.toLowerCase();
                const email = professor.email.toLowerCase();

                if (
                    !lastFirst.includes(normalizedQuery) &&
                    !firstLast.includes(normalizedQuery) &&
                    !email.includes(normalizedQuery)
                ) {
                    return false;
                }
            }

            if (sliderDays >= NEVER_REMINDED_SLIDER_VALUE) {
                return !professor.lastRemindedAt;
            }

            if (sliderDays > 0 && professor.lastRemindedAt) {
                const daysSince = getDaysSinceDate(professor.lastRemindedAt);
                if (daysSince !== null && daysSince < sliderDays) {
                    return false;
                }
            }

            return true;
        }).sort(sortByLastFirst);
    }, [periodId, selectedIdSet, searchQuery, sliderDays]);

    const selectedProfessors = useMemo(
        () => MOCK_PROFESSORS
            .filter((professor) => professor.periodId === periodId && selectedIdSet.has(professor.id))
            .sort(sortByLastFirst),
        [periodId, selectedIdSet]
    );

    // Keep only highlighted IDs that still match the current filter criteria.
    const visibleAvailableHighlights = useMemo(() => {
        const visibleIds = new Set(filteredAvailableProfessors.map((professor) => professor.id));
        return highlightedAvailableIds.filter((id) => visibleIds.has(id));
    }, [filteredAvailableProfessors, highlightedAvailableIds]);


    // --------------------------------------------------
    // HANDLERS
    // --------------------------------------------------

    function handlePeriodChange(nextPeriodId) {
        if (!nextPeriodId || nextPeriodId === periodId) {
            return;
        }

        setPeriodId(nextPeriodId);
        setSelectedProfessorIds([]);
        setHighlightedAvailableIds([]);
        setHighlightedSelectedIds([]);
    }

    function toggleIdInList(setter, id) {
        setter((prev) => (
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        ));
    }

    function handleMoveRight() {
        if (visibleAvailableHighlights.length === 0) return;
        const movingSet = new Set(visibleAvailableHighlights);
        setSelectedProfessorIds((prev) => [...new Set([...prev, ...movingSet])]);
        setHighlightedAvailableIds((prev) => prev.filter((id) => !movingSet.has(id)));
    }

    function handleMoveLeft() {
        if (highlightedSelectedIds.length === 0) return;
        const movingSet = new Set(highlightedSelectedIds);
        setSelectedProfessorIds((prev) => prev.filter((id) => !movingSet.has(id)));
        setHighlightedSelectedIds([]);
    }

    function handleSendSuccess() {
        setSelectedProfessorIds([]);
        setHighlightedSelectedIds([]);
        setCustomNote("");
    }


    // --------------------------------------------------
    // RENDER
    // --------------------------------------------------

    return (
        <div className="mx-auto max-w-7xl space-y-6 px-0 py-6 md:px-4">
            <h1 className="px-4 text-3xl font-bold tracking-tight md:px-0">
                Email Center
            </h1>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <Card className="overflow-hidden py-0 rounded-none shadow-none md:rounded-xl md:pb-4">
                    <CardHeader className="py-3 bg-muted/100 rounded-none md:rounded-t-xl">
                        <EmailCenterFilters
                            periods={COLLECTION_PERIODS}
                            periodId={periodId}
                            onPeriodChange={handlePeriodChange}
                            searchQuery={searchQuery}
                            onSearchChange={setSearchQuery}
                            sliderDays={sliderDays}
                            onSliderDaysChange={setSliderDays}
                        />
                    </CardHeader>

                    <CardContent className="pt-4 px-3 md:px-4 md:pt-6">
                        <ProfessorTransferList
                            availableProfessors={filteredAvailableProfessors}
                            selectedProfessors={selectedProfessors}
                            highlightedAvailableIds={visibleAvailableHighlights}
                            highlightedSelectedIds={highlightedSelectedIds}
                            onToggleAvailable={(id) => toggleIdInList(setHighlightedAvailableIds, id)}
                            onToggleSelected={(id) => toggleIdInList(setHighlightedSelectedIds, id)}
                            onToggleSelectAllAvailable={(checked) => (
                                setHighlightedAvailableIds(
                                    checked ? filteredAvailableProfessors.map((professor) => professor.id) : []
                                )
                            )}
                            onToggleSelectAllSelected={(checked) => (
                                setHighlightedSelectedIds(
                                    checked ? selectedProfessors.map((professor) => professor.id) : []
                                )
                            )}
                            onMoveRight={handleMoveRight}
                            onMoveLeft={handleMoveLeft}
                        />
                    </CardContent>
                </Card>

                <BatchSettingsSidebar
                    expirationLabel={activePeriod.expirationLabel}
                    selectedProfessors={selectedProfessors}
                    selectedDeveloperIds={selectedDeveloperIds}
                    onAddDeveloper={(id) => (
                        setSelectedDeveloperIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
                    )}
                    onRemoveDeveloper={(id) => (
                        setSelectedDeveloperIds((prev) => prev.filter((item) => item !== id))
                    )}
                    customNote={customNote}
                    onCustomNoteChange={setCustomNote}
                    onOpenPreview={() => setIsPreviewOpen(true)}
                    onOpenConfirm={() => setIsConfirmOpen(true)}
                />
            </div>

            <EmailPreviewDialog
                open={isPreviewOpen}
                onOpenChange={setIsPreviewOpen}
                expirationLabel={activePeriod.expirationLabel}
                customNote={customNote}
            />

            <SendConfirmDialog
                open={isConfirmOpen}
                onOpenChange={setIsConfirmOpen}
                activePeriod={activePeriod}
                selectedProfessors={selectedProfessors}
                selectedDeveloperIds={selectedDeveloperIds}
                customNote={customNote}
                onSendSuccess={handleSendSuccess}
            />
        </div>
    );
}

export default EmailCenter;
