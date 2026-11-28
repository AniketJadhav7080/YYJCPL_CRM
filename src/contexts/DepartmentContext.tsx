import { createContext, useContext, useEffect, useState } from "react";
import { setActiveDepartment } from "../lib/supabase/client";
import { useAuth } from "./AuthContext";
import type { UserRole } from "../lib/types";

// Organisation departments (from HR). These replace the old business-vertical
// switcher. ids are stored in profiles.department_id and in the `department`
// column of department-scoped tables; slugs are used in dashboard URLs.
export type DepartmentId =
  | "management"
  | "hr"
  | "sales_marketing"
  | "finance"
  | "it"
  | "operations"
  | "external";

export const DEPARTMENTS: { id: DepartmentId; label: string; slug: string }[] = [
  { id: "management", label: "Management & Ownership", slug: "management" },
  { id: "hr", label: "Human Resources (HR) Department", slug: "hr" },
  { id: "sales_marketing", label: "Sales & Marketing Department", slug: "sales-marketing" },
  { id: "finance", label: "Finance & Accounts Department", slug: "finance" },
  { id: "it", label: "IT Department", slug: "it" },
  { id: "operations", label: "Operations & Administration", slug: "operations" },
  { id: "external", label: "External Entity", slug: "external" },
];

const STORAGE_KEY = "yyjcpl_dept";

export function deptSlug(id: DepartmentId): string {
  return DEPARTMENTS.find((d) => d.id === id)?.slug ?? "management";
}

export function deptBySlug(slug: string): DepartmentId | null {
  return DEPARTMENTS.find((d) => d.slug === slug)?.id ?? null;
}

export function deptLabel(id: string | null | undefined): string {
  return DEPARTMENTS.find((d) => d.id === id)?.label ?? "";
}

// Default organisation department for a role. Owners/directors are global, so
// they intentionally have no department. Used by Create User / Change Role.
export function defaultDeptForRole(role: UserRole | string | null | undefined): DepartmentId | null {
  switch (role) {
    case "franchise_owner": return "management";
    case "hr_manager":
    case "recruiter": return "hr";
    case "sales_executive": return "sales_marketing";
    case "accountant": return "finance";
    case "it_team": return "it";
    case "operational_executive":
    case "personal_assistant": return "operations";
    case "client": return "external";
    default: return null;
  }
}

interface DepartmentContextType {
  dept: DepartmentId | null;
  locked: boolean;
  setDept: (dept: DepartmentId | null) => void;
}

const DepartmentContext = createContext<DepartmentContextType>({
  dept: null,
  locked: false,
  setDept: () => {},
});

export function DepartmentProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [dept, setDeptState] = useState<DepartmentId | null>(null);
  const [locked, setLocked] = useState(false);

  const isGlobal = !!user && (user.role === "super_admin" || user.role === "director" || user.role === "accountant" || user.role === "hr_manager");
  const isFullGlobal = !!user && (user.role === "super_admin" || user.role === "director" || user.role === "accountant");

  useEffect(() => {
    if (!user) return;
    if (isFullGlobal) {
      setLocked(false);
      const stored = localStorage.getItem(STORAGE_KEY);
      const found = DEPARTMENTS.find((d) => d.id === stored);
      setDeptState(found ? found.id : null);
      setActiveDepartment(null);
    } else if (user.role === "hr_manager") {
      // HR always sees all departments: ignore (and clear) any previously
      // saved department so an old lock can't silently filter data.
      setLocked(false);
      setDeptState(null);
      localStorage.removeItem(STORAGE_KEY);
      setActiveDepartment(null);
    } else if (user.department_id) {
      // Lock to any assigned department, including custom ones added by HR
      // (not just the built-in list) so a new department's staff cannot see
      // other departments' data.
      setDeptState(user.department_id as DepartmentId);
      setLocked(true);
      setActiveDepartment(user.department_id);
    } else {
      setDeptState(null);
      setLocked(false);
    }
  }, [user?.id, user?.department_id, isGlobal]);

  const setDept = (next: DepartmentId | null) => {
    if (locked) return;
    setDeptState(next);
    if (next) localStorage.setItem(STORAGE_KEY, next);
    else localStorage.removeItem(STORAGE_KEY);
    setActiveDepartment(next);
  };

  return (
    <DepartmentContext.Provider value={{ dept, locked, setDept }}>
      {children}
    </DepartmentContext.Provider>
  );
}

export function useDepartment() {
  return useContext(DepartmentContext);
}
