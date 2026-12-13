import { useState } from "react";

import { Button } from "@/shadcn/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/shadcn/ui/button-group";
import { Badge } from "@/shadcn/ui/badge";
import { Input } from "@/shadcn/ui/input";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shadcn/ui/dialog";

import SelectProfessor from "@/components/selectors/SelectProfessor";
import OfferingStatusBadge from "@/components/OfferingStatusBadge";

import { updateOffering, deleteOffering } from "@/firebase/functions";


function EditOfferingDialog({ offering, onClose }) {
    const [selectedStatus, setSelectedStatus] = useState(offering.fields.statusKey)

    const [selectedProfessorKey, setSelectedProfessorKey] = useState(offering.fields.professorKey)
    const [selectedProfessorDisplay, setSelectedProfessorDisplay] = useState({
        nameFirst: offering.display.professorNameFirst,
        nameLast: offering.display.professorNameLast,
        email: offering.display.professorEmail
    })
    const [isEditingProfessor, setIsEditingProfessor] = useState(false)

    const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)     // confirm the user wants to delete the offering
    const [deleteConfirmationText, setDeleteConfirmationText] = useState("")        // force extra deletion steps

    const [shakeDiscardButton, setShakeDiscardButton] = useState(false); // attempted close without saving or discarding changes

    const hasUnsavedChanges = (selectedProfessorKey != offering.fields.professorKey || selectedStatus != offering.fields.statusKey)



    async function handleDelete() {
        // TODO: Delete the offering in Firestore
        await deleteOffering({ offeringId: offering.id })
        onClose()
    }
    async function handleSave() {
        // TODO: Save offering changes to Firestore
        await updateOffering({
            offeringId: offering.id,
            statusKey: selectedStatus,
            professorKey: selectedProfessorKey
        })
        onClose()
    }


    // Render JSX
    function renderDeleteConfirmation() {
        // offeringIdentifier must be typed out to confirm deletion
        const offeringIdentifier = offering.fields.subjectKey + "-"
            + offering.fields.courseCode + "-"
            + offering.fields.sectionCodeKey;

        return (
            <DialogContent className="min-w-0 sm:max-w-lg" showCloseButton={false}>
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
                            />
                        </div>
                    </div>
                </div>

                <DialogFooter className="flex-row justify-end gap-2">
                    <Button
                        variant="outline"
                        onClick={() => {
                            setDeleteConfirmationText("");
                            setShowDeleteConfirmation(false);
                        }}
                    >
                        Cancel
                    </Button>

                    <Button
                        variant="destructive"
                        disabled={deleteConfirmationText !== offeringIdentifier}
                        onClick={handleDelete}
                    >
                        Delete Offering
                    </Button>
                </DialogFooter>
            </DialogContent>
        )
    }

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
                    {/* Professor selector */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium">
                            Assigned Professor
                        </label>

                        <div className="flex h-16 items-center gap-3 rounded-md border p-3">
                            <div className="min-w-0 flex-1">
                                <div className={isEditingProfessor ? "w-full" : "hidden"}>
                                    <SelectProfessor
                                        className={"h-full w-full"}
                                        value={selectedProfessorKey}
                                        onValueChange={(res) => {
                                            setSelectedProfessorKey(res.value);
                                            setSelectedProfessorDisplay(res.data);
                                            // Delay hiding the combobox briefly to allow its dropdown to close cleanly.
                                            setTimeout(() => setIsEditingProfessor(false), 70);
                                        }}
                                        selectionMode="optional"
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
                                onClick={() => setIsEditingProfessor(!isEditingProfessor)}
                            >
                                {isEditingProfessor ? "Cancel" : selectedProfessorKey == null ? "Assign" : "Change"}
                            </Button>
                        </div>
                    </div>

                    {/* Status selector */}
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

                <DialogFooter className="flex-row items-center justify-between sm:justify-between">
                    <Button
                        variant="ghost"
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
                            onAnimationEnd={() => setShakeDiscardButton(false)}
                            onClick={() => onClose()}
                        >
                            {hasUnsavedChanges ? "Discard Changes" : "Cancel"}
                        </Button>

                        <Button
                            className="w-30"
                            disabled={!hasUnsavedChanges}
                            onClick={handleSave}
                        >
                            Save Changes
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        )
    }

    return (
        <Dialog
            open={true}
            onOpenChange={(nextOpen) => {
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
    )
}


export default EditOfferingDialog;
