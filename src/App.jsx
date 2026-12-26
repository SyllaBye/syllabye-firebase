import './css/App.css';
import { Toaster } from "@/shadcn/ui/sonner";
import Login from './pages/Login';
import DeveloperInformation from './pages/DeveloperInformation';
import CompletePasswordReset from './pages/CompletePasswordReset';
import UnauthorizedAccess from "./pages/UnauthorizedAccess";
import {AuthProvider} from './context/AuthContext';
import { CheckAccess } from './components/CheckAccess';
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
                            <Route path="/" element={<Login />} />
                            <Route path="/reset-password" element={<CompletePasswordReset />} />
                            <Route path="/unauthorizedaccess" element={<UnauthorizedAccess />} />

                            <Route path="/developers" element={
                                <div>
                                    <AppMenu />
                                    <DeveloperInformation />
                                </div>
                            }/>


                            <Route path="/app" element={
                                <AppLayout />
                            }>
                                <Route index element={<Navigate to="syllabus-storage" replace />} />
                                <Route path="syllabus-storage" element={<SyllabusStorage />} />
                                <Route path="professor-management" element={<ProfessorManagement />} />
                                <Route path="email-center" element={<EmailCenter />} />
                            </Route>
                        </Routes>
                    </BrowserRouter>
                </ThemeProvider>
            </AuthProvider>
        </>
    );
}

export default App;
