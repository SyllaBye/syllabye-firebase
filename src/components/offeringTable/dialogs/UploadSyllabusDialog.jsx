import { useRef, useState } from "react";

import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "@/firebase/firebase";

import {
    createSyllabusMetadata,
    scoreSyllabusOfferingMatch,
    completeSyllabusMetadataReview,
} from "@/firebase/functions";

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/shadcn/ui/dialog";

import SyllabusUpload from "./components/SyllabusUpload";
import SyllabusMatchReview from "./components/SyllabusMatchReview";


const MAX_FILE_SIZE_MB = 10;
const MATCH_THRESHOLD = 0.95; // Scores below this threshold require manual review.
const MISMATCH_THRESHOLD = 0.05; // Scores at or below this threshold are classified as mismatches.


function UploadSyllabusDialog({ offering, onClose }) {
    // Stores the current workflow status and any data needed by the current step.
    const [workflow, setWorkflow] = useState({
        status: "idle",
        file: null,
        error: null,
    });

    const isProcessing = useRef(false); // Prevents multiple upload or completion requests from running simultaneously.


    // Helper functions

    /**
     * Updates the workflow when the user selects or removes a file.
     */
    function handleFileSelect(file, error) {
        if (error) {
            setWorkflow({
                status: "upload-error",
                file,
                error,
            });
            return;
        }

        setWorkflow(file
            ? {
                status: "selected",
                file,
                error: null,
            }
            : {
                status: "idle",
                file: null,
                error: null,
            }
        );
    }


    /**
     * Classifies matching results and determines which fields to display for review.
     */
    function getMatchIssues(results) {
        const fields = results.isSyllabus <= MISMATCH_THRESHOLD
            ? ["isSyllabus"]
            : [
                "academicTermMatches",
                "subjectCodeMatches",
                "courseCodeMatches",
                "sectionCodeMatches",
                "professorMatches",
            ];

        return fields.map((field) => ({
            field,
            score: results[field],
            isMatch: results[field] >= MATCH_THRESHOLD,
            isUncertain:
                results[field] > MISMATCH_THRESHOLD &&
                results[field] < MATCH_THRESHOLD,
            isMismatch: results[field] <= MISMATCH_THRESHOLD,
        }));
    }


    /**
     * Marks the syllabus review as complete and updates the workflow.
     */
    async function completeSyllabusUpload(
        pendingUpload,
        processingStatus,
        errorStatus
    ) {
        setWorkflow((current) => ({
            ...current,
            status: processingStatus,
            error: null,
        }));

        try {
            // Mark the metadata as having completed the matching review.
            await completeSyllabusMetadataReview({
                syllabusMetadataKey: pendingUpload.syllabusMetadataUUID,
            });

            setWorkflow({
                status: "success",
                file: null,
                error: null,
            });
        } catch (error) {
            console.error("Failed to complete syllabus review:", error);

            setWorkflow((current) => ({
                ...current,
                status: errorStatus,
                error: {
                    main: "Could not complete upload",
                    sub: error.message || "An unknown error occurred.",
                },
            }));
        }
    }


    /**
     * Determines whether the dialog can be closed.
     */
    function canCloseDialog() {
        return (
            workflow.status === "idle" ||
            workflow.status === "success"
        );
    }


    // Workflow handlers

    /**
     * Uploads the selected syllabus, evaluates it, and determines whether review is necessary.
     */
    async function handleUploadConfirmation() {
        if (!workflow.file || isProcessing.current) return;

        isProcessing.current = true;

        try {
            const selectedFile = workflow.file;
            const syllabusMetadataUUID = crypto.randomUUID();

            const storageRef = ref(
                storage,
                `offerings/${offering.id}/${syllabusMetadataUUID}`
            );

            setWorkflow({
                status: "uploading",
                file: selectedFile,
                error: null,
            });

            // 1. Upload the file and create its Firestore metadata.
            try {
                await uploadBytes(storageRef, selectedFile);

                await createSyllabusMetadata({
                    offeringKey: offering.id,
                    syllabusMetadataUUID,
                });
            } catch (error) {
                setWorkflow({
                    status: "upload-error",
                    file: selectedFile,
                    error: {
                        main: "Upload failed",
                        sub: error.message || "An unknown error occurred.",
                    },
                });

                return;
            }

            const pendingUpload = {
                storageRef,
                syllabusMetadataUUID,
            };

            // 2. Get the Storage download URL for the document preview.
            let url;

            try {
                url = await getDownloadURL(storageRef);
            } catch (error) {
                console.error("Failed to retrieve syllabus URL:", error);

                setWorkflow({
                    status: "upload-error",
                    file: selectedFile,
                    pendingUpload,
                    error: {
                        main: "Could not load syllabus preview",
                        sub: error.message || "An unknown error occurred.",
                    },
                });

                return;
            }

            // 3. Evaluate the uploaded syllabus.
            let results;

            try {
                const response = await scoreSyllabusOfferingMatch({
                    syllabusMetadataKey: syllabusMetadataUUID,
                });

                results = response.data.results;
            } catch (error) {
                console.error("Syllabus evaluation failed:", error);

                setWorkflow({
                    status: "upload-error",
                    file: selectedFile,
                    pendingUpload,
                    url,
                    error: {
                        main: "Evaluation failed",
                        sub: error.message || "Could not evaluate the syllabus.",
                    },
                });

                return;
            }

            // 4. Check for ambiguous or mismatched fields.
            const issues = getMatchIssues(results);

            if (issues.some((issue) => !issue.matches)) { // if we are uncertain about even a single field
                setWorkflow({
                    status: "reviewing",
                    file: selectedFile,
                    pendingUpload,
                    url,
                    issues,
                    error: null,
                });

                return;
            }

            // 5. No issues were found. Complete the upload automatically.
            await completeSyllabusUpload(
                pendingUpload,
                "finalizing",
                "upload-error"
            );
        } finally {
            isProcessing.current = false;
        }
    }


    /**
     * Handles the user's decision to continue despite potential matching issues.
     */
    async function handleContinueAnyway() {
        if (
            !workflow.pendingUpload ||
            isProcessing.current
        ) {
            return;
        }

        isProcessing.current = true;

        try {
            await completeSyllabusUpload(
                workflow.pendingUpload,
                "review-completing",
                "review-error"
            );
        } finally {
            isProcessing.current = false;
        }
    }


    /**
     * Cancels the current upload and returns to the file selection screen.
     * The incomplete upload is left in Firebase for scheduled cleanup.
     */
    function handleCancelUpload() {
        setWorkflow({
            status: "idle",
            file: null,
            error: null,
        });
    }


    const isReviewStep = [
        "reviewing",
        "review-completing",
        "review-error",
    ].includes(workflow.status);


    return (
        <Dialog
            open={true}
            onOpenChange={() => {
                if (canCloseDialog()) {
                    onClose(offering);
                }
            }}
        >
            <DialogContent
                className={`
                    flex flex-col min-w-0 min-h-0
                    ${isReviewStep
                        ? "min-w-[min(95vw,900px)] h-full max-h-[80dvh]"
                        : "sm:min-w-md"
                    }
                `}
                showCloseButton={canCloseDialog()}
            >
                <DialogHeader>
                    <DialogTitle className="mb-0">
                        {isReviewStep
                            ? "Review Syllabus"
                            : "Upload Syllabus"}
                    </DialogTitle>

                    {!isReviewStep && (
                        <div className="space-y-1">
                            <DialogDescription className="mt-0">
                                {offering.fields.subjectKey + "-"
                                    + offering.fields.courseCode + "-"
                                    + offering.fields.sectionCodeKey + " | "
                                    + offering.display.courseName}
                            </DialogDescription>

                            <DialogDescription className="mt-0">
                                {offering.display.semesterName + " | "}
                                {offering.fields.professorKey == null
                                    ? "Unassigned"
                                    : offering.display.professorNameLast
                                        + ", "
                                        + offering.display.professorNameFirst}
                            </DialogDescription>
                        </div>
                    )}
                </DialogHeader>

                {isReviewStep ? (
                    <SyllabusMatchReview
                        offering={offering}
                        url={workflow.url}
                        contentType={workflow.file.type}
                        issues={workflow.issues}
                        errorMessage={workflow.error}
                        isCompleting={workflow.status === "review-completing"}
                        onCancel={handleCancelUpload}
                        onConfirm={handleContinueAnyway}
                    />
                ) : (
                    <SyllabusUpload
                        selectedFile={workflow.file}
                        onFileSelect={handleFileSelect}
                        maxFileSizeMB={MAX_FILE_SIZE_MB}
                        status={workflow.status}
                        errorMessage={workflow.error}
                        onConfirm={handleUploadConfirmation}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}


export default UploadSyllabusDialog;
