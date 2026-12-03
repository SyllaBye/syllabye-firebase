import { getProfessors } from '@/firebase/functions';
import { useEffect, useState, useMemo } from "react";

import { Combobox as ComboboxPrimitive } from "@base-ui/react"; 

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/shadcn/ui/combobox"
import { Skeleton } from "@/shadcn/ui/skeleton";



// selectionMode: "all" | "optional"
// "all"      - selecting the All option is allowed
// "optional" - selecting None is allowed

function SelectProfessor({ 
    value, 
    onValueChange, 
    selectionMode = "optional", 
    filterIsActive = true,
    className 
}) {
    // Validate Props
    const validModes = ["all", "optional"];

    if (!validModes.includes(selectionMode)) {
        throw new Error(`Invalid selectionMode: ${selectionMode}`);
    }    
   
    // Component Logic
    const [professors, setProfessors] = useState([])
    const [loading, setLoading] = useState(true)


    useEffect (() => {
        async function fetchProfessors() {
            try {
                const results = await getProfessors({isActive: filterIsActive})
                setProfessors(results.data)
            } catch (error) {
                console.error("Failed to fetch professors:", error)
            } finally {
                setLoading(false)
            }
        }

        fetchProfessors()
    }, [filterIsActive])


    const sortedProfessors = useMemo(() => {
        return [...professors].sort((a, b) => {
            const lastNameComparison = a.fields.nameLast.localeCompare(b.fields.nameLast)
            if (lastNameComparison !== 0) return lastNameComparison

            const firstNameComparison = a.fields.nameFirst.localeCompare(b.fields.nameFirst)
            if (firstNameComparison !== 0) return firstNameComparison

            return a.fields.email.localeCompare(b.fields.email)
        })
    }, [professors])
    const items = useMemo( // Create Combobox items using professor UUIDs as values
        () => ComboboxPrimitive.createItems(sortedProfessors, {
            getValue: (professor) => professor.id,
            getLabel: (professor) => `${professor.fields.nameLast}, ${professor.fields.nameFirst}`
        }),
        [sortedProfessors]
    )

    let placeholderText = ``;
    if (selectionMode === "all") {
        placeholderText = `All professors`;
    } else if (selectionMode === "optional") {
        placeholderText = `None`;
    }

    
    // Make sure to return both the new value and its label IDK WTF IM DOING!!!!
    function handleValueChange(selectedValue) {
        if (selectedValue === null) {
            onValueChange({value: null, label: placeholderText, data: null});
            return;
        }

        const selectedProfessor = professors.find((professor) => professor.id === selectedValue);
        const response = (selectedProfessor ? 
            { 
                value: selectedProfessor.id,
                label: `${selectedProfessor.fields.nameLast}, ${selectedProfessor.fields.nameFirst}`, 
                data: {
                    nameFirst: selectedProfessor.fields.nameFirst,
                    nameLast: selectedProfessor.fields.nameLast,
                    email: selectedProfessor.fields.email
                } 
            } 
            : null
        );
        onValueChange(response)
    }


    // Render JSX
    return (
        <Combobox
            items={items}
            value={loading ? null : value}
            onValueChange={handleValueChange}
            filter={(professor, query) => {
                const search = query.toLowerCase().trim()
                const fullNameOption1 = `${professor.fields.nameLast}, ${professor.fields.nameFirst}`.toLowerCase()
                const fullNameOption2 = `${professor.fields.nameFirst} ${professor.fields.nameLast}`.toLowerCase()
                return (
                    fullNameOption1.includes(search) ||
                    fullNameOption2.includes(search) ||
                    professor.fields.email?.toLowerCase().includes(search)
                )
            }}
            autoHighlight
        >
            <ComboboxInput 
                className={`h-8 w-64 font-normal! ${className ?? ""}`}
                placeholder={loading ? "Loading professors..." : placeholderText} 
                showClear 
            />

            <ComboboxContent>
                {loading ? (
                    <div className="flex flex-col gap-2 p-2" role="status">
                        <span className="sr-only">Loading professors...</span>
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-3/4" />
                    </div>
                ) : (
                    <>
                        <ComboboxEmpty>No items found.</ComboboxEmpty>

                        <ComboboxList>
                            {(professor) => (
                                <ComboboxItem
                                    key={professor.id}
                                    value={professor.id}
                                    className="py-2"
                                >
                                    <div className="flex min-w-0 flex-col gap-0.5">
                                        <span className="font-medium">
                                            {`${professor.fields.nameLast}, ${professor.fields.nameFirst}`}
                                        </span>

                                        <span className="truncate text-xs text-muted-foreground">
                                            {professor.fields.email}
                                        </span>
                                    </div>
                                </ComboboxItem>
                            )}
                        </ComboboxList>
                    </>
                )}
            </ComboboxContent>
        </Combobox>
    )
}

export default SelectProfessor;