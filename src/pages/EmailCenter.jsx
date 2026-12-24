import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Filter } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";

import EmailCenterFilters, {
    NEVER_REMINDED_SLIDER_VALUE,
    formatSliderLabel,
} from "@/components/emailCenter/EmailCenterFilters";
import { COLLECTION_PERIODS, MOCK_DEVELOPERS, MOCK_PROFESSORS } from "@/components/emailCenter/mockEmailCenterData";


// --------------------------------------------------
// DATE HELPERS
// --------------------------------------------------

const MS_PER_DAY = 86_400_000;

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


// --------------------------------------------------
// PAGE COMPONENT
// --------------------------------------------------

function EmailCenter() {

    // --------------------------------------------------
    // PAGE STATE
    // --------------------------------------------------

    const [displayFilters, setDisplayFilters] = useState(true);
    const [periodId, setPeriodId] = useState(COLLECTION_PERIODS[0].value);
    const [searchQuery, setSearchQuery] = useState("");
    const [sliderDays, setSliderDays] = useState(0);
    const [selectedProfessorIds, setSelectedProfessorIds] = useState([]);
    const [selectedDeveloperIds, setSelectedDeveloperIds] = useState([]);
    const [customNote, setCustomNote] = useState("");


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
        });
    }, [periodId, selectedIdSet, searchQuery, sliderDays]);


    // --------------------------------------------------
    // HANDLERS
    // --------------------------------------------------

    function handlePeriodChange(nextPeriodId) {
        if (!nextPeriodId || nextPeriodId === periodId) {
            return;
        }

        setPeriodId(nextPeriodId);
        setSelectedProfessorIds([]);
    }

    const filterSummary = [
        activePeriod.label,
        searchQuery.trim() ? `"${searchQuery.trim()}"` : null,
        sliderDays > 0 ? formatSliderLabel(sliderDays) : null,
    ].filter(Boolean).join(" · ");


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
                    <CardHeader className="py-3 gap-y-3 bg-muted/100 rounded-none md:rounded-t-xl">
                        <div className="flex items-center justify-between gap-2">
                            <span className="hidden text-sm text-muted-foreground md:inline">
                                {filterSummary}
                            </span>

                            <Button
                                variant="ghost"
                                onClick={() => setDisplayFilters((prev) => !prev)}
                                className="ml-auto"
                            >
                                <Filter className="h-4 w-4" />
                                Filters
                                {displayFilters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </Button>
                        </div>

                        <div className={displayFilters ? "" : "hidden"}>
                            <EmailCenterFilters
                                periods={COLLECTION_PERIODS}
                                periodId={periodId}
                                onPeriodChange={handlePeriodChange}
                                searchQuery={searchQuery}
                                onSearchChange={setSearchQuery}
                                sliderDays={sliderDays}
                                onSliderDaysChange={setSliderDays}
                            />
                        </div>
                    </CardHeader>

                    <CardContent className="space-y-2 py-6 text-sm text-muted-foreground">
                        <p>
                            Available professors matching filters: <span className="font-medium text-foreground">{filteredAvailableProfessors.length}</span>
                        </p>
                        <ul className="list-disc pl-5">
                            {filteredAvailableProfessors.map((professor) => (
                                <li key={professor.id}>
                                    {professor.nameLast}, {professor.nameFirst} ({professor.email})
                                </li>
                            ))}
                        </ul>
                        <p className="pt-2 text-xs">
                            Stage 3 will replace this placeholder list with the dual-listbox transfer selector.
                        </p>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden py-0 rounded-none shadow-none md:rounded-xl lg:sticky lg:top-18">
                    <CardHeader className="py-3 gap-y-1 bg-muted/100 rounded-none md:rounded-t-xl">
                        <CardTitle className="text-base">
                            Batch Reminder Settings
                        </CardTitle>
                        <CardDescription>
                            Expires {activePeriod.expirationLabel} (read-only)
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-2 py-6 text-sm text-muted-foreground">
                        <p>
                            Selected recipients: {selectedProfessorIds.length}
                        </p>
                        <p>
                            Developers available to notify: {MOCK_DEVELOPERS.length} ({selectedDeveloperIds.length} added)
                        </p>
                        <p>
                            Custom note length: {customNote.length}
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

export default EmailCenter;
