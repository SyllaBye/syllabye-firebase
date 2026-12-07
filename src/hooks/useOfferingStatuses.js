import { useRole } from "@/context/AuthContext";
import {
    ADMIN_OFFERING_STATUSES,
    PROFESSOR_OFFERING_STATUSES
} from "@/constants/offeringStatuses";


export function useOfferingStatuses() {
    const { userDoc } = useRole();

    return userDoc.data.activeAdmin === true
        ? ADMIN_OFFERING_STATUSES
        : PROFESSOR_OFFERING_STATUSES;
}