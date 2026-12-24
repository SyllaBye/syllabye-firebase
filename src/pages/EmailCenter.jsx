import { useMemo, useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shadcn/ui/card";

import { COLLECTION_PERIODS, MOCK_DEVELOPERS, MOCK_PROFESSORS } from "@/components/emailCenter/mockEmailCenterData";


function EmailCenter() {

    // --------------------------------------------------
    // PAGE STATE
    // --------------------------------------------------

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

    const periodProfessors = useMemo(
        () => MOCK_PROFESSORS.filter(
            (professor) =>
                professor.periodId === periodId &&
                (professor.notUploadedCount + professor.rejectedCount) > 0
        ),
        [periodId]
    );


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
                    <CardHeader className="py-3 gap-y-1 bg-muted/100 rounded-none md:rounded-t-xl">
                        <CardTitle className="text-base">
                            Recipient Workspace
                        </CardTitle>
                        <CardDescription>
                            Stage 1 shell — filters and dual-listbox transfer selector arrive in Stages 2–3.
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-2 py-6 text-sm text-muted-foreground">
                        <p>
                            Active period: <span className="font-medium text-foreground">{activePeriod.label}</span>
                        </p>
                        <p>
                            Professors needing syllabi in this period: {periodProfessors.length}
                        </p>
                        <p>
                            Selected recipients: {selectedProfessorIds.length} · Search: &quot;{searchQuery || "none"}&quot; · Slider: {sliderDays}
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
