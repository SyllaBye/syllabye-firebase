import { useAuth } from "@/context/AuthContext";
import {
    ADMIN_OFFERING_STATUSES,
    PROFESSOR_OFFERING_STATUSES
} from "@/constants/offeringStatuses";


export function useOfferingStatuses() {
    const { userDoc } = useAuth();

    return userDoc.data.activeAdmin === true
        ? ADMIN_OFFERING_STATUSES
        : PROFESSOR_OFFERING_STATUSES;
}