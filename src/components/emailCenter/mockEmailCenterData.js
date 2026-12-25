// Sample data for building and reviewing the Email Center UI before wiring
// live Firestore collections and the sendSyllabusReminders Cloud Function.

export const COLLECTION_PERIODS = [
    {
        value: "first-eight-and-sixteen",
        label: "First 8 Weeks & Full 16 Weeks",
        expiresAtIso: "2027-01-31T23:59:59Z",
        expirationLabel: "Jan 31, 2027",
    },
    {
        value: "second-eight",
        label: "Second 8 Weeks",
        expiresAtIso: "2027-03-21T23:59:59Z",
        expirationLabel: "Mar 21, 2027",
    },
];

const daysAgoIso = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

export const MOCK_PROFESSORS = [
    {
        id: "prof-chen",
        periodId: "first-eight-and-sixteen",
        nameFirst: "Marcus",
        nameLast: "Chen",
        email: "mchen@example.edu",
        notUploadedCount: 2,
        rejectedCount: 1,
        lastRemindedAt: null,
        offerings: [
            "CPSC 24500-001: Object-Oriented Programming",
            "CPSC 34000-002: Algorithms and Data Structures",
            "CPSC 49200-001: Software Engineering Capstone",
        ],
    },
    {
        id: "prof-nair",
        periodId: "first-eight-and-sixteen",
        nameFirst: "Priya",
        nameLast: "Nair",
        email: "pnair@example.edu",
        notUploadedCount: 1,
        rejectedCount: 0,
        lastRemindedAt: daysAgoIso(1),
        offerings: ["MATH 20900-003: Discrete Mathematics"],
    },
    {
        id: "prof-vance",
        periodId: "first-eight-and-sixteen",
        nameFirst: "Elena",
        nameLast: "Vance",
        email: "evance@example.edu",
        notUploadedCount: 3,
        rejectedCount: 0,
        lastRemindedAt: daysAgoIso(9),
        offerings: [
            "CPSC 52500-001: Software Engineering",
            "DATA 55100-002: Data Visualization",
            "CPSC 60500-001: Distributed Systems",
        ],
    },
    {
        id: "prof-patel",
        periodId: "first-eight-and-sixteen",
        nameFirst: "Devon",
        nameLast: "Patel",
        email: "dpatel@example.edu",
        notUploadedCount: 0,
        rejectedCount: 2,
        lastRemindedAt: daysAgoIso(2),
        offerings: [
            "MATH 30500-001: Linear Algebra",
            "MATH 30500-002: Linear Algebra",
        ],
    },
    {
        id: "prof-brooks",
        periodId: "first-eight-and-sixteen",
        nameFirst: "Hannah",
        nameLast: "Brooks",
        email: "hbrooks@example.edu",
        notUploadedCount: 2,
        rejectedCount: 0,
        lastRemindedAt: null,
        offerings: [
            "SOCI 29000-005: Cultural Diversity",
            "SOCI 10000-001: Principles of Sociology",
        ],
    },
    {
        id: "prof-ortiz",
        periodId: "second-eight",
        nameFirst: "Mateo",
        nameLast: "Ortiz",
        email: "mortiz@example.edu",
        notUploadedCount: 1,
        rejectedCount: 1,
        lastRemindedAt: daysAgoIso(14),
        offerings: [
            "CPSC 61200-001: Cyber Security Management",
            "CPSC 66500-001: Cloud Computing",
        ],
    },
    {
        id: "prof-kim",
        periodId: "second-eight",
        nameFirst: "Sora",
        nameLast: "Kim",
        email: "skim@example.edu",
        notUploadedCount: 2,
        rejectedCount: 0,
        lastRemindedAt: null,
        offerings: [
            "CPSC 22000-001: Computer Organization",
            "CPSC 28100-002: Web and Distributed Programming",
        ],
    },
];
