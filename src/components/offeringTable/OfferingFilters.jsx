import { Label } from "@/shadcn/ui/label";

import SelectSemester from '@/components/selectors/SelectSemester';
import SelectOfferingStatus from '@/components/selectors/SelectOfferingStatus';
import SelectSubject from '@/components/selectors/SelectSubject';
import SelectUser from '@/components/selectors/SelectUser';

function OfferingFilters({ filters, setFilters }) {
    return (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] justify-items-center gap-x-6 gap-y-4">
            <div className="space-y-1 mx-1">
                <Label>Status</Label>
                <SelectOfferingStatus
                    value={filters.status.value}
                    onValueChange={newItem => setFilters(prev => ({
                        ...prev,
                        status: newItem
                    }))}
                    selectionMode='all'
                />
            </div>

            <div className="space-y-1 mx-1">
                <Label>Semester</Label>
                <SelectSemester
                    value={filters.semester.value}
                    onValueChange={newItem => setFilters(prev => ({
                        ...prev,
                        semester: newItem
                    }))}
                    selectionMode='all'
                />
            </div>

            <div className="space-y-1 mx-1">
                <Label>Subject</Label>
                <SelectSubject 
                    value={filters.subject.value}
                    onValueChange={newItem => setFilters(prev => ({
                        ...prev,
                        subject: newItem
                    }))}
                    selectionMode='all'
                />
            </div>

            <div className="space-y-1 mx-1">
                <Label>Professor</Label>
                <SelectUser
                    value={filters.professor.value}
                    onValueChange={newItem => setFilters(prev => ({
                        ...prev,
                        professor: newItem
                    }))}
                    selectionMode='all'
                    activeProfessor={true}
                    placeholder="All professors"
                />
            </div>
        </div>
    )
}

export default OfferingFilters