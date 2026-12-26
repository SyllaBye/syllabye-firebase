import { Outlet, NavLink } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

const pages = [
    { name: "Syllabus Storage", path: "syllabus-storage" },
    { name: "Professor Management", path: "professor-management" },
    { name: "Email Center", path: "email-center" },
];

function AppLayout() {
    const { userDoc } = useAuth();

    return (
        <div className="min-h-screen w-full">
            {userDoc.data.activeAdmin === true && <header className="sticky top-0 z-50 border-b bg-background">
                <nav className="flex items-center gap-2 p-3">
                    {pages.map((page) => (
                        <NavLink
                            key={page.path}
                            to={`/app/${page.path}`}
                            className={({ isActive }) =>
                                `rounded-md px-3 py-2 text-sm font-medium no-underline transition-colors ${
                                    isActive
                                        ? "bg-muted text-foreground"
                                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                }`
                            }
                        >
                            {page.name}
                        </NavLink>
                    ))}
                </nav>
            </header>}

            <main>
                <Outlet />
            </main>
        </div>
    );
}

export default AppLayout;