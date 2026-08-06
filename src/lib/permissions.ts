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
  it_team: [
    "dashboard",
    "documents",
    "notifications",
  ],
  personal_assistant: [
    "dashboard",
    "clients",
    "candidates",
    "requirements",
    "pipeline",
    "documents",
    "notifications",
  ],
  operational_executive: [
    "dashboard",
    "clients",
    "staffing",
    "franchise",
    "hrms",
    "documents",
    "notifications",
  ],
};
