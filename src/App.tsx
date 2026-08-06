import { useEffect } from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import { DEPARTMENTS, deptSlug, type DepartmentId } from "./contexts/DepartmentContext";
import { setActiveDepartment } from "./lib/supabase/client";
import LoginPage from "./pages/LoginPage";
import DashboardLayout from "./layouts/DashboardLayout";
import DashboardPage from "./pages/dashboard/DashboardPage";
import ClientsPage from "./pages/dashboard/ClientsPage";
import CandidatesPage from "./pages/dashboard/CandidatesPage";
import RequirementsPage from "./pages/dashboard/RequirementsPage";
import PipelinePage from "./pages/dashboard/PipelinePage";
import StaffingPage from "./pages/dashboard/StaffingPage";
import FranchisePage from "./pages/dashboard/FranchisePage";
import HRMSPage from "./pages/dashboard/HRMSPage";
import SalesPage from "./pages/dashboard/SalesPage";
import AccountsPage from "./pages/dashboard/AccountsPage";
import DocumentsPage from "./pages/dashboard/DocumentsPage";
import ReportsPage from "./pages/dashboard/ReportsPage";
import NotificationsPage from "./pages/dashboard/NotificationsPage";
import UsersPage from "./pages/dashboard/UsersPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function DeptScope({ dept }: { dept: DepartmentId }) {
  useEffect(() => {
    setActiveDepartment(dept);
    return () => setActiveDepartment(null);
  }, [dept]);
  return <Outlet />;
}

function GlobalScope({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    setActiveDepartment(null);
  }, []);
  return <>{children}</>;
}

const SCOPED_PAGES: Record<string, React.ComponentType> = {
  clients: ClientsPage,
  candidates: CandidatesPage,
  requirements: RequirementsPage,
  pipeline: PipelinePage,
  staffing: StaffingPage,
  franchise: FranchisePage,
  sales: SalesPage,
  accounts: AccountsPage,
  documents: DocumentsPage,
  reports: ReportsPage,
};

function defaultDeptSlug(): string {
  const stored = localStorage.getItem("yyjcpl_dept");
  if (stored && DEPARTMENTS.some((d) => d.id === stored)) return deptSlug(stored as DepartmentId);
  return "staffing";
}

function RootRedirect() {
  const { role } = useAuth();
  if (role === "client") {
    return <GlobalScope><DashboardPage /></GlobalScope>;
  }
  if (role !== "super_admin") return <Navigate to={`/dashboard/${defaultDeptSlug()}`} replace />;
  return (
    <GlobalScope>
      <DashboardPage />
    </GlobalScope>
  );
}

function LegacyScoped({ page }: { page: string }) {
  const { role } = useAuth();
  const Comp = SCOPED_PAGES[page];
  if (role === "super_admin" || role === "client") {
    return <GlobalScope><Comp /></GlobalScope>;
  }
  return <Navigate to={`/dashboard/${defaultDeptSlug()}/${page}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<RootRedirect />} />
        {DEPARTMENTS.map((d) => (
          <Route key={d.id} path={d.slug} element={<DeptScope dept={d.id} />}>
            <Route index element={<DashboardPage />} />
            {Object.entries(SCOPED_PAGES).map(([page, Comp]) => (
              <Route key={page} path={page} element={<Comp />} />
            ))}
          </Route>
        ))}
        <Route path="hrms" element={<GlobalScope><HRMSPage /></GlobalScope>} />
        <Route path="users" element={<GlobalScope><UsersPage /></GlobalScope>} />
        <Route path="notifications" element={<GlobalScope><NotificationsPage /></GlobalScope>} />
        {Object.keys(SCOPED_PAGES).map((page) => (
          <Route key={page} path={page} element={<LegacyScoped page={page} />} />
        ))}
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
