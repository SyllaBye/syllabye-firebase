import { Badge } from "@/shadcn/ui/badge";
import { useAuth } from "@/context/AuthContext";

function OfferingStatusBadge({ status }) {
    const { userDoc } = useAuth();
    const isAdmin = userDoc.data.activeAdmin === true;

    const statusConfig = {
        NOT_UPLOADED: {
            label: "Not Uploaded",
            className: "bg-muted text-muted-foreground"
        },
        PENDING_APPROVAL: {
            label: isAdmin ? "Pending Review" : "Uploaded",
            className: isAdmin
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                : "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
        },
        APPROVED: {
            label: isAdmin ? "Approved" : "Uploaded",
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
            className={`w-20 justify-center text-[10px] leading-tight sm:w-24 sm:text-xs md:w-28 md:text-sm ${config.className}`}
        >
            {config.label}
        </Badge>
    );
}

export default OfferingStatusBadge;