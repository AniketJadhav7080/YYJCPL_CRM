import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import { DEPARTMENTS, deptSlug, type DepartmentId } from "./contexts/DepartmentContext";
import { setActiveDepartment } from "./lib/supabase/client";
import { ROLE_PERMISSIONS, type ModuleKey } from "./lib/permissions";
import LoginPage from "./pages/LoginPage";
import DashboardLayout from "./layouts/DashboardLayout";
import DashboardPage from "./pages/dashboard/DashboardPage";
import ClientsPage from "./pages/dashboard/ClientsPage";
import CrmTrackerPage from "./pages/dashboard/crm/CrmTrackerPage";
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
import ClientStaffingPage from "./pages/dashboard/ClientStaffingPage";
import UsersPage from "./pages/dashboard/UsersPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function DeptScope({ dept }: { dept: DepartmentId }) {
  setActiveDepartment(dept);
  return <Outlet />;
}

function GlobalScope({ children }: { children: React.ReactNode }) {
  setActiveDepartment(null);
  return <>{children}</>;
}

function RequireModule({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const { role } = useAuth();
  const allowed = role ? (ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS] ?? []) : [];
  if (!role) return <Navigate to="/dashboard" replace />;
  if (!allowed.includes(module)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function RequireClientStaffing({ children }: { children: React.ReactNode }) {
  const { role } = useAuth();
  const allowed = role ? (ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS] ?? []) : [];
  if (role === "client" || allowed.includes("hrms")) return <>{children}</>;
  return <Navigate to="/dashboard" replace />;
}

const SCOPED_PAGES: Record<string, { comp: React.ComponentType; module: ModuleKey }> = {
  clients: { comp: ClientsPage, module: "clients" },
  crm: { comp: CrmTrackerPage, module: "crm" },
  candidates: { comp: CandidatesPage, module: "candidates" },
  requirements: { comp: RequirementsPage, module: "requirements" },
  pipeline: { comp: PipelinePage, module: "pipeline" },
  staffing: { comp: StaffingPage, module: "staffing" },
  franchise: { comp: FranchisePage, module: "franchise" },
  sales: { comp: SalesPage, module: "sales" },
  accounts: { comp: AccountsPage, module: "accounts" },
  documents: { comp: DocumentsPage, module: "documents" },
  reports: { comp: ReportsPage, module: "reports" },
};

function userDeptSlug(user: { department_id: string | null } | null): string {
  if (user?.department_id && DEPARTMENTS.some((d) => d.id === user.department_id)) return deptSlug(user.department_id as DepartmentId);
  const stored = localStorage.getItem("yyjcpl_dept");
  if (stored && DEPARTMENTS.some((d) => d.id === stored)) return deptSlug(stored as DepartmentId);
  return deptSlug(DEPARTMENTS[0].id);
}

function RootRedirect() {
  const { user, role } = useAuth();
  if (role === "client") {
    return <GlobalScope><DashboardPage /></GlobalScope>;
  }
  if (role === "super_admin" || role === "director" || role === "accountant" || role === "hr_manager") {
    return (
      <GlobalScope>
        <DashboardPage />
      </GlobalScope>
    );
  }
  return <Navigate to={`/dashboard/${userDeptSlug(user)}`} replace />;
}

function LegacyScoped({ page }: { page: string }) {
  const { user, role } = useAuth();
  const entry = SCOPED_PAGES[page];
  const Comp = entry.comp;
  const allowed = role ? (ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS] ?? []) : [];
  if (!allowed.includes(entry.module)) return <Navigate to="/dashboard" replace />;
  if (role === "super_admin" || role === "director" || role === "client" || role === "accountant" || role === "hr_manager") {
    return <GlobalScope><Comp /></GlobalScope>;
  }
  return <Navigate to={`/dashboard/${userDeptSlug(user)}/${page}`} replace />;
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
            {Object.entries(SCOPED_PAGES).map(([page, entry]) => (
              <Route key={page} path={page} element={<RequireModule module={entry.module}><entry.comp /></RequireModule>} />
            ))}
          </Route>
        ))}
        <Route path="hrms" element={<GlobalScope><RequireModule module="hrms"><HRMSPage /></RequireModule></GlobalScope>} />
        <Route path="users" element={<GlobalScope><RequireModule module="users"><UsersPage /></RequireModule></GlobalScope>} />
        <Route path="notifications" element={<GlobalScope><RequireModule module="notifications"><NotificationsPage /></RequireModule></GlobalScope>} />
        <Route path="client-staffing" element={<GlobalScope><RequireClientStaffing><ClientStaffingPage /></RequireClientStaffing></GlobalScope>} />
        {Object.keys(SCOPED_PAGES).map((page) => (
          <Route key={page} path={page} element={<LegacyScoped page={page} />} />
        ))}
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
