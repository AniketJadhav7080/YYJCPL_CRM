import type { UserRole } from "./types";

export const ALL_MODULES = [
  "dashboard",
  "clients",
  "candidates",
  "requirements",
  "pipeline",
  "staffing",
  "franchise",
  "hrms",
  "sales",
  "accounts",
  "documents",
  "reports",
  "notifications",
  "users",
] as const;

export type ModuleKey = (typeof ALL_MODULES)[number];

export const ROLE_PERMISSIONS: Record<UserRole, ModuleKey[]> = {
  super_admin: [...ALL_MODULES],
  director: [...ALL_MODULES],
  hr_manager: [
    "dashboard",
    "clients",
    "candidates",
    "requirements",
    "pipeline",
    "staffing",
    "hrms",
    "documents",
    "notifications",
    "reports",
  ],
  recruiter: [
    "dashboard",
    "clients",
    "candidates",
    "requirements",
    "pipeline",
    "documents",
    "notifications",
  ],
  sales_executive: [
    "dashboard",
    "clients",
    "sales",
    "documents",
    "notifications",
  ],
  franchise_owner: [
    "dashboard",
    "franchise",
    "documents",
    "notifications",
  ],
  accountant: [
    "dashboard",
    "staffing",
    "accounts",
    "documents",
    "reports",
  ],
  client: [
    "dashboard",
    "documents",
    "notifications",
  ],
};

export function canAccess(role: UserRole | null | undefined, module: ModuleKey): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(module) ?? false;
}

const MODULE_PATH_MAP: Record<string, ModuleKey> = {
  "/dashboard": "dashboard",
  "/dashboard/clients": "clients",
  "/dashboard/candidates": "candidates",
  "/dashboard/requirements": "requirements",
  "/dashboard/pipeline": "pipeline",
  "/dashboard/staffing": "staffing",
  "/dashboard/franchise": "franchise",
  "/dashboard/hrms": "hrms",
  "/dashboard/sales": "sales",
  "/dashboard/accounts": "accounts",
  "/dashboard/documents": "documents",
  "/dashboard/reports": "reports",
  "/dashboard/notifications": "notifications",
  "/dashboard/users": "users",
};

export function moduleFromPath(pathname: string): ModuleKey | null {
  for (const [path, key] of Object.entries(MODULE_PATH_MAP)) {
    if (pathname === path || pathname.startsWith(path + "/")) {
      return key;
    }
  }
  return null;
}
