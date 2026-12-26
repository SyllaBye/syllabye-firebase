import { useState } from "react";
import { toast } from "sonner";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/shadcn/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/shadcn/ui/button-group";
import { Badge } from "@/shadcn/ui/badge";
import { Input } from "@/shadcn/ui/input";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shadcn/ui/dialog";

import SelectUser from "@/components/selectors/SelectUser";
import OfferingStatusBadge from "@/components/OfferingStatusBadge";

import { updateOffering, deleteOffering } from "@/firebase/functions";


function EditOfferingDialog({ offering, onClose }) {
    const [selectedStatus, setSelectedStatus] = useState(offering.fields.statusKey);

    const [selectedProfessorKey, setSelectedProfessorKey] = useState(offering.fields.professorKey);
    const [selectedProfessorDisplay, setSelectedProfessorDisplay] = useState({
        nameFirst: offering.display.professorNameFirst,
        nameLast: offering.display.professorNameLast,
        email: offering.display.professorEmail
    });
    const [isEditingProfessor, setIsEditingProfessor] = useState(false);

    const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
    const [deleteConfirmationText, setDeleteConfirmationText] = useState("");

    const [shakeDiscardButton, setShakeDiscardButton] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const hasUnsavedChanges = (
        selectedProfessorKey != offering.fields.professorKey ||
        selectedStatus != offering.fields.statusKey
    );


    async function handleDelete() {
        setIsSubmitting(true);

        try {
            await deleteOffering({ offeringId: offering.id });
            toast.success("Course offering deleted successfully.");
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleSave() {
        setIsSubmitting(true);

        try {
            await updateOffering({
                offeringId: offering.id,
                statusKey: selectedStatus,
                professorKey: selectedProfessorKey
            });

            toast.success("Course offering updated successfully.");
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    }


    // Delete confirmation dialog
    function renderDeleteConfirmation() {
        const offeringIdentifier = offering.fields.subjectKey + "-"
            + offering.fields.courseCode + "-"
            + offering.fields.sectionCodeKey;

        return (
            <DialogContent className="min-w-0 sm:max-w-lg" showCloseButton={!isSubmitting}>
                <DialogHeader>
                    <DialogTitle>Delete Offering</DialogTitle>
                </DialogHeader>

                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        This action is permanent and cannot be undone. Deleting this course offering will permanently remove it from SyllaBye.
                    </p>

                    <div className="flex items-center gap-2">
                        <div className="grid flex-1 gap-2">
                            <label htmlFor="delete-confirmation" className="text-sm font-medium">
                                To confirm, type <span className="font-mono font-semibold">{offeringIdentifier}</span> below:
                            </label>

                            <Input
                                id="delete-confirmation"
                                value={deleteConfirmationText}
                                onValueChange={(value) => setDeleteConfirmationText(value)}
                                placeholder={offeringIdentifier}
                                className="font-mono"
                                disabled={isSubmitting}
                            />
                        </div>
                    </div>
                </div>

                <DialogFooter className="flex-row items-center justify-end gap-2 h-14 p-3">
                    <Button
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => {
                            setDeleteConfirmationText("");
                            setShowDeleteConfirmation(false);
                        }}
                    >
                        Cancel
                    </Button>

                    <Button
                        variant="destructive"
                        className="relative min-w-36"
                        disabled={isSubmitting || deleteConfirmationText !== offeringIdentifier}
                        onClick={handleDelete}
                    >
                        {isSubmitting && (
                            <LoaderCircle
                                className="size-4 animate-spin"
                                data-icon="inline-start"
                            />
                        )}
                        {isSubmitting ? "Deleting..." : "Delete Offering"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        );
    }

    // Offering details and editing controls
    function renderMainContent() {
        return (
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{"Edit Offering (work in progress)"}</DialogTitle>
                    <div className="space-y-1">
                        <DialogDescription>
                            {offering.fields.subjectKey + "-"
                                + offering.fields.courseCode + "-"
                                + offering.fields.sectionCodeKey + " | "
                                + offering.display.courseName}
                        </DialogDescription>
                        <DialogDescription>
                            {offering.display.semesterName + " | "}
                            {offering.fields.professorKey == null ? (
                                "Unassigned"
                            ) : (
                                offering.display.professorNameLast + ", " + offering.display.professorNameFirst
                            )}
                        </DialogDescription>
                    </div>
                </DialogHeader>

                <div className="space-y-6">
                    {/* Professor assignment */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium">
                            Assigned Professor
                        </label>

                        <div className="flex h-16 items-center gap-3 rounded-md border p-3">
                            <div className="min-w-0 flex-1">
                                <div className={isEditingProfessor ? "w-full" : "hidden"}>
                                    <SelectUser
                                        className={"h-full w-full"}
                                        value={selectedProfessorKey}
                                        onValueChange={(res) => {
                                            setSelectedProfessorKey(res.value);
                                            setSelectedProfessorDisplay(res.data);
                                            setTimeout(() => setIsEditingProfessor(false), 70);
                                        }}
                                        selectionMode="optional"
                                        activeProfessor={true}
                                    />
                                </div>

                                {!isEditingProfessor && (
                                    <div className="flex min-w-0 flex-col gap-0.5">
                                        {selectedProfessorKey == null ? (
                                            <Badge className="w-fit bg-muted text-muted-foreground">
                                                Unassigned
                                            </Badge>
                                        ) : (
                                            <>
                                                <span className="text-sm font-medium">
                                                    {selectedProfessorDisplay.nameLast + ", " + selectedProfessorDisplay.nameFirst}
                                                </span>
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {selectedProfessorDisplay.email}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>

                            <Button
                                className="h-full w-16"
                                variant="outline"
                                size="sm"
                                disabled={isSubmitting}
                                onClick={() => setIsEditingProfessor(!isEditingProfessor)}
                            >
                                {isEditingProfessor ? "Cancel" : selectedProfessorKey == null ? "Assign" : "Change"}
                            </Button>
                        </div>
                    </div>

                    {/* Offering status */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium">
                            Status
                        </label>

                        <div className="flex min-h-12 items-center justify-center rounded-md border bg-muted/40 p-3">
                            {selectedStatus === "NOT_UPLOADED" ? (
                                <span className="text-sm text-muted-foreground">
                                    No syllabus has been uploaded yet. Status cannot be changed.
                                </span>
                            ) : (
                                <ButtonGroup className="flex h-12 w-full">
                                    <Button
                                        variant="secondary"
                                        disabled={isSubmitting}
                                        onClick={() => setSelectedStatus("PENDING_APPROVAL")}
                                        className={`h-full min-w-0 flex-1 rounded-r-none ${selectedStatus === "PENDING_APPROVAL"
                                            ? "bg-secondary-foreground/20 hover:bg-secondary-foreground/25"
                                            : ""
                                            }`}
                                    >
                                        <OfferingStatusBadge status="PENDING_APPROVAL" />
                                    </Button>

                                    <ButtonGroupSeparator className="bg-secondary-foreground/20" />

                                    <Button
                                        variant="secondary"
                                        disabled={isSubmitting}
                                        onClick={() => setSelectedStatus("APPROVED")}
                                        className={`h-full min-w-0 flex-1 rounded-none ${selectedStatus === "APPROVED"
                                            ? "bg-secondary-foreground/20 hover:bg-secondary-foreground/25"
                                            : ""
                                            }`}
                                    >
                                        <OfferingStatusBadge status="APPROVED" />
                                    </Button>

                                    <ButtonGroupSeparator className="bg-secondary-foreground/20" />

                                    <Button
                                        variant="secondary"
                                        disabled={isSubmitting}
                                        onClick={() => setSelectedStatus("DENIED")}
                                        className={`h-full min-w-0 flex-1 rounded-l-none ${selectedStatus === "DENIED"
                                            ? "bg-secondary-foreground/20 hover:bg-secondary-foreground/25"
                                            : ""
                                            }`}
                                    >
                                        <OfferingStatusBadge status="DENIED" />
                                    </Button>
                                </ButtonGroup>
                            )}
                        </div>
                    </div>
                </div>

                <DialogFooter className="flex-row items-center justify-between sm:justify-between h-14 p-3">
                    <Button
                        variant="ghost"
                        disabled={isSubmitting}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setShowDeleteConfirmation(true)}
                    >
                        Delete Offering
                    </Button>

                    <div className="flex items-center gap-2">
                        <Button
                            className={`w-30 ${
                                shakeDiscardButton
                                    ? "animate-shake border-destructive text-destructive"
                                    : ""
                            }`}
                            variant="outline"
                            disabled={isSubmitting}
                            onAnimationEnd={() => setShakeDiscardButton(false)}
                            onClick={() => onClose()}
                        >
                            {hasUnsavedChanges ? "Discard Changes" : "Cancel"}
                        </Button>

                        <Button
                            className="relative w-30"
                            disabled={isSubmitting || !hasUnsavedChanges}
                            onClick={handleSave}
                        >
                            {isSubmitting && (
                                <LoaderCircle
                                    className="size-4 animate-spin"
                                    data-icon="inline-start"
                                />
                            )}
                            {isSubmitting ? "Saving..." : "Save Changes"}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        );
    }

    // Dialog dismissal and view selection
    return (
        <Dialog
            open={true}
            onOpenChange={(nextOpen) => {
                if (isSubmitting) return;
                if (nextOpen) return;

                if (showDeleteConfirmation) {
                    setDeleteConfirmationText("");
                    setShowDeleteConfirmation(false);
                    return;
                }

                if (hasUnsavedChanges) {
                    setShakeDiscardButton(true);
                } else {
                    onClose();
                }
            }}
        >
            {showDeleteConfirmation === true ? (
                renderDeleteConfirmation()
            ) : (
                renderMainContent()
            )}
        </Dialog>
    );
}


export default EditOfferingDialog;