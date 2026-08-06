import { createContext, useContext, useEffect, useRef, useState } from "react";
import { setActiveDepartment } from "../lib/supabase/client";

export type DepartmentId = "it_services" | "staffing" | "consulting";

export const DEPARTMENTS: { id: DepartmentId; label: string; slug: string }[] = [
  { id: "it_services", label: "IT Services", slug: "it" },
  { id: "staffing", label: "Staffing Solutions", slug: "staffing" },
  { id: "consulting", label: "Business Consulting", slug: "consulting" },
];

const STORAGE_KEY = "yyjcpl_dept";

export function deptSlug(id: DepartmentId): string {
  return DEPARTMENTS.find((d) => d.id === id)?.slug ?? "staffing";
}

export function deptBySlug(slug: string): DepartmentId | null {
  return DEPARTMENTS.find((d) => d.slug === slug)?.id ?? null;
}

interface DepartmentContextType {
  dept: DepartmentId | null;
  setDept: (dept: DepartmentId | null) => void;
}

const DepartmentContext = createContext<DepartmentContextType>({
  dept: null,
  setDept: () => {},
});

export function DepartmentProvider({ children }: { children: React.ReactNode }) {
  const [dept, setDeptState] = useState<DepartmentId | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const stored = localStorage.getItem(STORAGE_KEY);
    const found = DEPARTMENTS.find((d) => d.id === stored);
    if (found) {
      setDeptState(found.id);
      setActiveDepartment(found.id);
    }
  }, []);

  const setDept = (next: DepartmentId | null) => {
    setDeptState(next);
    if (next) localStorage.setItem(STORAGE_KEY, next);
    else localStorage.removeItem(STORAGE_KEY);
    setActiveDepartment(next);
  };

  return (
    <DepartmentContext.Provider value={{ dept, setDept }}>
      {children}
    </DepartmentContext.Provider>
  );
}

export function useDepartment() {
  return useContext(DepartmentContext);
}
