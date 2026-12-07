
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/shadcn/ui/button";
import { Input } from "@/shadcn/ui/input";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/shadcn/ui/dialog";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/shadcn/ui/table";

import {
    getProfessors,
    createProfessor,
    updateProfessor,
} from "@/firebase/functions";

const emptyForm = {
    nameFirst: "",
    nameLast: "",
    email: "",
    activeProfessor: true,
};

function ProfessorManagement() {
    const [professors, setProfessors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    const [dialogOpen, setDialogOpen] = useState(false);
    const [selectedProfessor, setSelectedProfessor] = useState(null);
    const [formData, setFormData] = useState(emptyForm);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // Get all professors from Firebase
    async function loadProfessors() {
        try {
            setLoading(true);

            const results = await getProfessors({ isActive: null });

            setProfessors(results.data);
        } catch (err) {
            console.error("Failed to load professors:", err);
            setError("Unable to load professors.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadProfessors();
    }, []);

    // Search professors by name or email
    const filteredProfessors = useMemo(() => {
        const search = searchTerm.toLowerCase().trim();

        return professors.filter((professor) => {
            const firstName = professor.fields.nameFirst || "";
            const lastName = professor.fields.nameLast || "";
            const email = professor.fields.email || "";

            return (
                firstName.toLowerCase().includes(search) ||
                lastName.toLowerCase().includes(search) ||
                email.toLowerCase().includes(search)
            );
        });
    }, [professors, searchTerm]);

    // Open the form to add a professor
    function handleAddProfessor() {
        setSelectedProfessor(null);
        setFormData({ ...emptyForm });
        setError("");
        setDialogOpen(true);
    }

    // Open the form to edit an existing professor
    function handleEditProfessor(professor) {
        setSelectedProfessor(professor);

        setFormData({
            nameFirst: professor.fields.nameFirst || "",
            nameLast: professor.fields.nameLast || "",
            email: professor.fields.email || "",
            activeProfessor: professor.fields.activeProfessor === true,
        });

        setError("");
        setDialogOpen(true);
    }

    // Save a new professor or update an existing professor
    async function handleSubmit(event) {
        event.preventDefault();

        setError("");

        if (
            !formData.nameFirst.trim() ||
            !formData.nameLast.trim() ||
            !formData.email.trim()
        ) {
            setError("Please fill in all fields.");
            return;
        }

        setSaving(true);

        try {
            const professorData = {
                nameFirst: formData.nameFirst.trim(),
                nameLast: formData.nameLast.trim(),
                email: formData.email.trim().toLowerCase(),
                activeProfessor: formData.activeProfessor,
            };

            if (selectedProfessor) {
                await updateProfessor({
                    professorId: selectedProfessor.id,
                    ...professorData,
                });
            } else {
                await createProfessor(professorData);
            }

            setDialogOpen(false);
            setSelectedProfessor(null);
            setFormData({ ...emptyForm });

            await loadProfessors();
        } catch (err) {
            console.error("Failed to save professor:", err);
            setError(err.message || "Something went wrong.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="mx-auto w-full max-w-screen-2xl space-y-6 px-4 py-6">

            <h1 className="text-3xl font-bold tracking-tight">
                Professor Management
            </h1>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

                <div>
                    <h2 className="text-xl font-semibold">
                        Professors
                    </h2>

                    <p className="text-sm text-muted-foreground">
                        Add, edit, and manage professor information.
                    </p>
                </div>

                <Button onClick={handleAddProfessor}>
                    Add Professor
                </Button>

            </div>

            {/* Search Professors */}
            <Input
                placeholder="Search by name or email..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="max-w-sm"
            />

            {/* Professor Table */}
            {loading ? (
                <p>Loading professors...</p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>First Name</TableHead>
                            <TableHead>Last Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">
                                Actions
                            </TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {filteredProfessors.length > 0 ? (
                            filteredProfessors.map((professor) => (
                                <TableRow key={professor.id}>

                                    <TableCell>
                                        {professor.fields.nameFirst}
                                    </TableCell>

                                    <TableCell>
                                        {professor.fields.nameLast}
                                    </TableCell>

                                    <TableCell>
                                        {professor.fields.email}
                                    </TableCell>

                                    <TableCell>
                                        {professor.fields.activeProfessor
                                            ? "Active"
                                            : "Inactive"}
                                    </TableCell>

                                    <TableCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                handleEditProfessor(professor)
                                            }
                                        >
                                            Edit
                                        </Button>
                                    </TableCell>

                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={5}
                                    className="text-center"
                                >
                                    No professors found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            )}

            {/* Add/Edit Professor Dialog */}
            <Dialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
            >
                <DialogContent className="sm:max-w-lg">

                    <DialogHeader>
                        <DialogTitle>
                            {selectedProfessor
                                ? "Edit Professor"
                                : "Add Professor"}
                        </DialogTitle>

                        <DialogDescription>
                            Enter the professor's information below.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit} className="space-y-4">

                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                First Name
                            </label>

                            <Input
                                value={formData.nameFirst}
                                onChange={(event) =>
                                    setFormData({
                                        ...formData,
                                        nameFirst: event.target.value,
                                    })
                                }
                                placeholder="First name"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Last Name
                            </label>

                            <Input
                                value={formData.nameLast}
                                onChange={(event) =>
                                    setFormData({
                                        ...formData,
                                        nameLast: event.target.value,
                                    })
                                }
                                placeholder="Last name"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Email
                            </label>

                            <Input
                                type="email"
                                value={formData.email}
                                onChange={(event) =>
                                    setFormData({
                                        ...formData,
                                        email: event.target.value,
                                    })
                                }
                                placeholder="professor@lewisu.edu"
                            />
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={formData.activeProfessor}
                                onChange={(event) =>
                                    setFormData({
                                        ...formData,
                                        activeProfessor: event.target.checked,
                                    })
                                }
                            />

                            <label className="text-sm font-medium">
                                Active Professor
                            </label>
                        </div>

                        {error && (
                            <p className="text-sm text-destructive">
                                {error}
                            </p>
                        )}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDialogOpen(false)}
                                disabled={saving}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="submit"
                                disabled={saving}
                            >
                                {saving
                                    ? "Saving..."
                                    : selectedProfessor
                                        ? "Save Changes"
                                        : "Add Professor"}
                            </Button>
                        </DialogFooter>

                    </form>

                </DialogContent>
            </Dialog>

        </div>
    );
}

export default ProfessorManagement;
