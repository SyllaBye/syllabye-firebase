import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { Button } from "@/shadcn/ui/button";
import { Spinner } from "@/shadcn/ui/spinner";

const pages = [
    { name: "Syllabus Storage", path: "syllabus-storage" },
    { name: "Professor Management", path: "professor-management" },
    { name: "Email Center", path: "email-center" },
];

function AppLayout() {
    const { userDoc, signOutUser } = useAuth();
    const navigate = useNavigate();
    const [isSigningOut, setIsSigningOut] = useState(false);

    async function handleSignOut() {
        setIsSigningOut(true);
        try {
            await signOutUser();
            navigate("/", { replace: true });
        } catch (error) {
            console.error("Failed to sign out:", error);
            setIsSigningOut(false);
        }
    }

    return (
        <div className="min-h-screen w-full">
            <header className="sticky top-0 z-50 border-b bg-background">
                <nav className="flex items-center gap-2 p-3">
                    {userDoc.data.activeAdmin === true && pages.map((page) => (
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

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-auto w-28"
                        disabled={isSigningOut}
                        onClick={handleSignOut}
                    >
                        {isSigningOut ? (
                            <>
                                <Spinner />
                                Signing out
                            </>
                        ) : (
                            <>
                                <LogOut className="h-4 w-4" />
                                Sign Out
                            </>
                        )}
                    </Button>
                </nav>
            </header>

            <main>
                <Outlet />
            </main>
        </div>
    );
}

export default AppLayout;