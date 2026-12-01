import { useOfferingStatuses } from "@/hooks/useOfferingStatuses";

import ResourceSelect from "./ResourceSelect";


function SelectOfferingStatus({ value, onValueChange, selectionMode = "required" }) {
    const offeringStatuses = useOfferingStatuses();

    const items = offeringStatuses.map((status) => ({
        value: status.value,
        label: status.label
    }));


    // Render JSX
    return (
        <ResourceSelect
            value={value}
            onValueChange={onValueChange}
            items={items}
            label="Offering Statuses"
            resourceName="status"
            selectionMode={selectionMode}
        />
    )
}

export default SelectOfferingStatus;