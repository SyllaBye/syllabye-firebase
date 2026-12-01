import { Badge } from "@/shadcn/ui/badge";


function OfferingStatusBadge({ status }) {
    const statusConfig = {
        NOT_UPLOADED: {
            label: "Not Uploaded",
            className: "bg-muted text-muted-foreground"
        },
        PENDING_APPROVAL: {
            label: "Pending Review",
            className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
        },
        APPROVED: {
            label: "Approved",
            className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
        },
        DENIED: {
            label: "Rejected",
            className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
        }
    };

    const config = statusConfig[status];

    if (!config) {
        console.error(`Unknown status: ${status}`);
        return null;
    }

    return (
        <Badge
            className={`w-28 justify-center ${config.className}`}
        >
            {config.label}
        </Badge>
    );
}

export default OfferingStatusBadge;