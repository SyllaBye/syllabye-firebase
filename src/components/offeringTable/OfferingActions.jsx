import { Button } from "@/shadcn/ui/button";
import { Mail, Upload, Eye, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";


function OfferingActions({ professorKey, hasSyllabus, selectDialogOption, hovering = false }) {
    const { userDoc } = useAuth()

    const hasAdminAccess = ((userDoc?.data.activeAdmin) === true)
    const hasProfessorAccess = (userDoc?.data.activeProfessor === true && userDoc?.id === professorKey)

    return (
        (hasAdminAccess || hasProfessorAccess) ? (
            <div className="
                inline-flex w-fit items-center justify-end gap-1
                rounded-lg border
                bg-muted/10
                p-1
                transition-colors duration-200
                group-hover:bg-muted
            ">
                {/* Only admins can email */}
                {hasAdminAccess && <Button
                    variant={hovering ? "default" : "outline"}
                    size="icon"
                    className="transition-all duration-300 ease-in-out hover:scale-105"
                    title="Send reminder"
                    onClick={() => selectDialogOption("email")}
                >
                    <Mail className="h-4 w-4" />
                </Button>}

                <div
                    onClick={() => {
                        if (professorKey == null) {
                            toast.error("Uploads for unassigned course offerings are not allowed. Please assign a professor to the course offering first.", {
                                duration: 5000,
                                id: "offering-upload-unassigned"
                            });
                            return;
                        }
                    }}
                >
                    <Button
                        disabled={professorKey == null}
                        variant={(hovering && professorKey != null) ? "default" : "outline"}
                        size="icon"
                        className="transition-all duration-300 ease-in-out hover:scale-105"
                        title="Upload syllabus"
                        onClick={() => selectDialogOption("upload")}
                    >
                        <Upload className="h-4 w-4" />
                    </Button>
                </div>
                
                <div
                    onClick={() => {
                        if (!hasSyllabus) {
                            toast.error("No syllabus available to view. Please upload a syllabus to the course offering first.", {
                                duration: 5000,
                                id: "offering-view-not-available"
                            });
                            return;
                        }
                    }}
                >
                    <Button
                        disabled={!hasSyllabus}
                        variant={(hovering && hasSyllabus) ? "default" : "outline"}
                        size="icon"
                        className="transition-all duration-300 ease-in-out hover:scale-105"
                        title="View syllabus"
                        onClick={() => selectDialogOption("view")}
                    >
                        <Eye className="h-4 w-4" />
                    </Button>
                </div>

                {/* Only admins can edit */}
                {hasAdminAccess && <Button
                    variant={hovering ? "default" : "outline"}
                    size="icon"
                    className="transition-all duration-300 ease-in-out hover:scale-105"
                    title="Edit offering"
                    onClick={() => selectDialogOption("edit")}
                >
                    <Pencil className="h-4 w-4" />
                </Button>}
            </div>
        ) : (
            <div>
                --
            </div>
        )
    );
}

export default OfferingActions;