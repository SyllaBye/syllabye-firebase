const ALL_OFFERING_STATUSES = [
    {
        value: "NOT_UPLOADED",
        label: "Not Uploaded",
        statusKeys: ["NOT_UPLOADED"],
        adminView: true,
        professorView: true,
        className: "bg-muted text-muted-foreground"
    },
    {
        value: "PENDING_APPROVAL",
        label: "Pending Review",
        statusKeys: ["PENDING_APPROVAL"],
        adminView: true,
        professorView: false,
        className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
    },
    {
        value: "APPROVED",
        label: "Approved",
        statusKeys: ["APPROVED"],
        adminView: true,
        professorView: false,
        className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
    },
    {
        value: "DENIED",
        label: "Rejected",
        statusKeys: ["DENIED"],
        adminView: true,
        professorView: true,
        className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
    },
    {
        value: "UPLOADED",
        label: "Uploaded",
        statusKeys: ["PENDING_APPROVAL", "APPROVED"],
        adminView: false,
        professorView: true,
        className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
    }
];

export const ADMIN_OFFERING_STATUSES = ALL_OFFERING_STATUSES.filter(
    status => status.adminView
);

export const PROFESSOR_OFFERING_STATUSES = ALL_OFFERING_STATUSES.filter(
    status => status.professorView
);