import './css/App.css';
import { Toaster } from "@/shadcn/ui/sonner";
import Login from './pages/Login';
import EmailLinkCallback from './pages/EmailLinkCallback';
import DeveloperInformation from './pages/DeveloperInformation';
import UnauthorizedAccess from "./pages/UnauthorizedAccess";
import {AuthProvider} from './context/AuthContext';
import { CheckAccess, RedirectIfAuthenticated } from './components/CheckAccess';
import {BrowserRouter, Routes, Route} from "react-router-dom";
import { ThemeProvider } from "./components/ThemeContext";
import AppMenu from './components/AppMenu';

import { Navigate } from 'react-router-dom';
import AppLayout from './components/AppLayout';

import SyllabusStorage from './pages/SyllabusStorage';
import ProfessorManagement from './pages/ProfessorManagement';
import EmailCenter from './pages/EmailCenter';


function App() {
    return (
        <>
            <Toaster />      
      
            <AuthProvider>
                <ThemeProvider>
                    <BrowserRouter>
                        <Routes>
                            <Route path="/" element={
                                <RedirectIfAuthenticated>
                                    <Login />
                                </RedirectIfAuthenticated>
                            } />
                            <Route path="/auth/email-link" element={<EmailLinkCallback />} />
                            <Route path="/unauthorizedaccess" element={<UnauthorizedAccess />} />

                            <Route path="/developers" element={
                                <div>
                                    <AppMenu />
                                    <DeveloperInformation />
                                </div>
                            }/>


                            <Route path="/app" element={
                                <CheckAccess allowedRoles={["admin", "professor"]}>
                                    <AppLayout />
                                </CheckAccess>
                            }>
                                <Route index element={<Navigate to="syllabus-storage" replace />} />
                                <Route path="syllabus-storage" element={<SyllabusStorage />} />
                                <Route path="professor-management" element={
                                    <CheckAccess allowedRoles={["admin"]}>
                                        <ProfessorManagement />
                                    </CheckAccess>
                                } />
                                <Route path="email-center" element={
                                    <CheckAccess allowedRoles={["admin"]}>
                                        <EmailCenter />
                                    </CheckAccess>
                                } />
                            </Route>
                        </Routes>
                    </BrowserRouter>
                </ThemeProvider>
            </AuthProvider>
        </>
    );
}

export default App;
