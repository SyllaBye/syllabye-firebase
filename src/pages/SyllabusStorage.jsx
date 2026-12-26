import { useState, useEffect } from "react";

import { Button } from "@/shadcn/ui/button";
import { Card, CardContent, CardHeader } from "@/shadcn/ui/card"
import { Filter, ChevronUp, ChevronDown, Download } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import OfferingFilters from "@/components/offeringTable/OfferingFilters";
import OfferingTable from '@/components/offeringTable/OfferingTable';



function SyllabusStorage() {
    const { userDoc } = useAuth()
    const hasAdminAccess = ((userDoc?.data.activeAdmin) === true)

    const [displayFilters, setDisplayFilters] = useState(false)

    const [filters, setFilters] = useState({
        status: { value: null, label: null },
        semester: { value: null, label: null },
        subject: { value: null, label: null },
        professor: { value: null, label: null }
    });


    useEffect(() => {
        if (!userDoc?.id) return;

        setDisplayFilters(hasAdminAccess)
        setFilters({
            status: { value: null, label: null },
            semester: { value: "2027_1", label: "Spring 2027"},
            subject: { value: null, label: null },
            professor: {value: userDoc.id, label: `${userDoc.data.nameLast}, ${userDoc.data.nameFirst}`}
        })
    }, [userDoc])


    return (
        <div className="mx-auto max-w-7xl space-y-6 px-0 py-6 md:px-4">
            <h1 className="text-3xl font-bold tracking-tight">
                Syllabus Storage
            </h1>

            <Card className="overflow-hidden py-0 rounded-none shadow-none md:rounded-xl md:pb-4">
                <CardHeader className="py-3 gap-y-3 bg-muted/100 rounded-none md:rounded-t-xl">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            {hasAdminAccess && (
                                <Button variant="outline">
                                    <Download data-icon="inline-start" />
                                    Download All Filtered
                                </Button>
                            )}
                            <span className="hidden md:inline text-muted-foreground">
                                {[
                                    filters.status,
                                    filters.semester,
                                    filters.subject,
                                    filters.professor
                                ].filter(filter => filter.value !== null).map(filter => filter.label).join(" · ") || "No filters applied"}
                            </span>
                        </div>
                        <Button
                            variant="ghost"
                            onClick={() => setDisplayFilters(prev => !prev)}
                        >
                            <Filter className="h-4 w-4" />
                            Filters
                            {displayFilters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                    </div>

                    <div className={displayFilters ? "" : "hidden"}>
                        <OfferingFilters 
                            filters={filters}
                            setFilters={setFilters}
                        />
                    </div>
                </CardHeader>

                <CardContent className="pt-0 px-0 md:px-4 md:pt-6">
                    <OfferingTable 
                        filters={{
                            statusKey: filters.status.value, 
                            semesterKey: filters.semester.value, 
                            subjectKey: filters.subject.value,
                            professorKey: filters.professor.value
                        }}
                    />
                </CardContent>
            </Card>
        </div>
    );
}

export default SyllabusStorage;