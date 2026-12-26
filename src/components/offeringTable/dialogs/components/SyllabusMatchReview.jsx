import { Button } from "@/shadcn/ui/button";
import { DialogFooter } from "@/shadcn/ui/dialog";
import {
    Card,
    CardHeader,
    CardTitle,
    CardContent,
} from "@/shadcn/ui/card";

import ProgressRing from "@/shadcn/ui/progress-ring";

import SyllabusViewer from "./SyllabusViewer";


const FIELD_LABELS = {
    academicTermMatches: "Academic Term",
    subjectCodeMatches: "Subject Code",
    courseCodeMatches: "Course Code",
    sectionCodeMatches: "Section Code",
    professorMatches: "Professor",
};


function SyllabusMatchReview({
    offering,
    url,
    contentType,
    issues,
    errorMessage,
    isCompleting,
    onCancel,
    onConfirm,
}) {
    const isNotSyllabus = issues[0]?.field === "isSyllabus";


    const targetValues = {
        subjectCodeMatches: offering.fields.subjectKey,
        courseCodeMatches: offering.fields.courseCode,
        sectionCodeMatches: offering.fields.sectionCodeKey,
        academicTermMatches: offering.display.semesterName,
        professorMatches: offering.fields.professorKey == null
            ? "Unassigned"
            : offering.display.professorNameFirst
                + " "
                + offering.display.professorNameLast,
    };


    function renderNotSyllabus() {
        const issue = issues[0];
        const confidence = (1 - issue.score) * 100;

        return (
            <Card className="w-full p-4">
                <CardContent className="flex items-center gap-5 p-0">
                    <ProgressRing
                        value={confidence}
                        size={96}
                        stroke={7}
                        color="text-red-600 dark:text-red-500"
                        label={`${confidence.toFixed(1)}% confidence that this is not a syllabus`}
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-lg font-semibold text-destructive">
                            Not a Syllabus
                        </h3>

                        <p className="text-sm text-muted-foreground">
                            This document does not appear to be a university course syllabus.
                        </p>
                    </div>
                </CardContent>
            </Card>
        );
    }


    function renderMatchResults() {
        return (
            <div className="w-full grid grid-cols-6 lg:grid-cols-5 gap-2">
                {issues.map((issue) => {
                    const confidence = issue.score * 100;

                    const color = issue.isMismatch
                        ? "text-red-600 dark:text-red-500"
                        : issue.isUncertain
                            ? "text-yellow-600 dark:text-yellow-500"
                            : "text-green-600 dark:text-green-500";

                    return (
                        <Card
                            key={issue.field}
                            className={`
                                col-span-2 min-w-0
                                ${issue.field === issues[3]?.field ? "col-start-2 lg:col-start-auto" : ""}
                                lg:col-span-1
                                py-2 px-0
                            `}
                        >
                            <CardHeader className="p-0 mb-0 pb-0">
                                <CardTitle className="w-full text-center text-sm font-semibold">
                                    {FIELD_LABELS[issue.field] ?? issue.field}
                                </CardTitle>
                            </CardHeader>

                            <CardContent className="flex flex-col items-center gap-1 p-0">
                                <ProgressRing
                                    value={confidence}
                                    size={72}
                                    stroke={6}
                                    color={color}
                                    label={`${FIELD_LABELS[issue.field] ?? issue.field}: ${confidence.toFixed(1)}% confidence of a match`}
                                />

                                <p
                                    className="w-full truncate text-center text-sm text-muted-foreground"
                                    title={targetValues[issue.field]}
                                >
                                    {targetValues[issue.field]}
                                </p>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>
        );
    }


    return (
        <div className="flex flex-1 min-w-0 min-h-0 flex-col gap-2">
            <div className="flex flex-1 min-h-0 flex-col gap-2">
                {/* Document preview */}
                <div className="flex flex-1 min-h-0 flex-col">
                    <div className="flex min-h-0 flex-1 items-center justify-center">
                        <SyllabusViewer
                            url={url}
                            contentType={contentType}
                            currentPageIndex={0}
                        />
                    </div>
                </div>

                {/* General explanation */}
                {!isNotSyllabus && (
                    <p className="shrink-0 text-sm text-center text-muted-foreground">
                        Potential mismatches detected. Review and confirm upload.
                    </p>
                )}

                {/* Evaluation results */}
                <div className="w-full shrink-0 overflow-hidden rounded-lg bg-muted p-3">
                    {isNotSyllabus
                        ? renderNotSyllabus()
                        : renderMatchResults()}
                </div>
            </div>

            <DialogFooter className="shrink-0 flex items-center justify-between gap-4">
                {errorMessage && (
                    <div className="flex flex-1 min-w-0 flex-col">
                        <span className="text-sm font-medium text-destructive">
                            {errorMessage.main}
                        </span>

                        {errorMessage.sub && (
                            <span className="text-xs text-muted-foreground">
                                {errorMessage.sub}
                            </span>
                        )}
                    </div>
                )}

                <div className="flex shrink-0 gap-2">
                    <Button
                        variant="outline"
                        className="w-36"
                        disabled={isCompleting}
                        onClick={onConfirm}
                    >
                        {isCompleting ? "Completing..." : "Continue Anyway"}
                    </Button>

                    <Button
                        className="w-36"
                        disabled={isCompleting}
                        onClick={onCancel}
                    >
                        Cancel Upload
                    </Button>
                </div>
            </DialogFooter>
        </div>
    );
}


export default SyllabusMatchReview;