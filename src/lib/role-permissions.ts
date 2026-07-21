import type { UserRole } from "./types";

export interface RouteAccess {
  path: string;
  label: string;
  roles: UserRole[];
}

export const MODULE_ACCESS: RouteAccess[] = [
  { path: "/dashboard", label: "Dashboard", roles: ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "franchise_owner", "accountant"] },
  { path: "/dashboard/clients", label: "Clients", roles: ["super_admin", "director", "hr_manager", "sales_executive", "accountant"] },
  { path: "/dashboard/candidates", label: "Candidates", roles: ["super_admin", "director", "hr_manager", "recruiter", "franchise_owner"] },
  { path: "/dashboard/requirements", label: "Requirements", roles: ["super_admin", "director", "hr_manager", "recruiter"] },
  { path: "/dashboard/pipeline", label: "Pipeline", roles: ["super_admin", "director", "hr_manager", "recruiter"] },
  { path: "/dashboard/staffing", label: "Staffing", roles: ["super_admin", "director", "hr_manager"] },
  { path: "/dashboard/franchise", label: "Franchise", roles: ["super_admin", "director", "franchise_owner"] },
  { path: "/dashboard/hrms", label: "HRMS", roles: ["super_admin", "director", "hr_manager"] },
  { path: "/dashboard/sales", label: "Sales CRM", roles: ["super_admin", "director", "sales_executive"] },
  { path: "/dashboard/accounts", label: "Accounts", roles: ["super_admin", "director", "accountant"] },
  { path: "/dashboard/documents", label: "Documents", roles: ["super_admin", "director", "hr_manager", "recruiter", "franchise_owner"] },
  { path: "/dashboard/reports", label: "Reports", roles: ["super_admin", "director", "hr_manager", "franchise_owner", "accountant"] },
  { path: "/dashboard/notifications", label: "Notifications", roles: ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "franchise_owner", "accountant"] },
  { path: "/dashboard/users", label: "Users", roles: ["super_admin", "director"] },
];

export function hasAccess(role: UserRole | null | undefined, path: string): boolean {
  if (!role) return false;
  if (role === "super_admin" || role === "director") return true;
  const module = MODULE_ACCESS.find((m) => path.startsWith(m.path));
  return module ? module.roles.includes(role) : false;
}

export function getAllowedModules(role: UserRole | null | undefined): RouteAccess[] {
  if (!role) return [];
  if (role === "super_admin" || role === "director") return MODULE_ACCESS;
  return MODULE_ACCESS.filter((m) => m.roles.includes(role));
}
