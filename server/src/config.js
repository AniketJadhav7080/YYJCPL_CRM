export const ROLES = [
  "super_admin",
  "director",
  "hr_manager",
  "recruiter",
  "sales_executive",
  "franchise_owner",
  "accountant",
  "client",
  "it_team",
  "personal_assistant",
  "operational_executive",
];

export const STAFF_ROLES = ROLES.filter((r) => r !== "client");

export const STAFF_EMPLOYEE_ROLES = STAFF_ROLES.filter((r) => r !== "franchise_owner");

export const HR_ADMIN_ROLES = new Set(["super_admin", "director", "hr_manager", "operational_executive"]);

// Tables where HR (hr_manager) sees all branches + all departments, same as Owner.
// Sales-money tables (deals, quotations, sales_payments, transactions, receipts,
// invoices, leads, lead_followups, franchises...) stay branch/department-scoped.
// Revert by deleting the hr_manager condition that references this set in crud.js.
export const HR_GLOBAL_TABLES = new Set([
  "employees", "employee_attendance", "employee_leaves", "payroll",
  "clients", "client_contacts", "client_agreements", "client_followups", "client_documents", "client_staffing",
  "candidates", "requirements", "pipeline", "interviews", "placements",
  "documents", "notifications",
]);

// Organisation departments. ids are stored in profiles.department_id and in
// the department column of department-scoped tables; labels are stored in
// employees.department (the HR-facing list).
export const DEPARTMENTS = ["management", "hr", "sales_marketing", "finance", "it", "operations", "external"];

export const DEPARTMENT_LABELS = {
  management: "Management & Ownership",
  hr: "Human Resources (HR) Department",
  sales_marketing: "Sales & Marketing Department",
  finance: "Finance & Accounts Department",
  it: "IT Department",
  operations: "Operations & Administration",
  external: "External Entity",
};

// Default department for each staff role. Personal Assistance and Operational
// Executive both sit under Operations & Administration.
export const ROLE_DEPARTMENTS = {
  franchise_owner: "management",
  hr_manager: "hr",
  recruiter: "hr",
  sales_executive: "sales_marketing",
  accountant: "finance",
  it_team: "it",
  operational_executive: "operations",
  personal_assistant: "operations",
  client: "external",
};

export function employeeDepartmentFor(departmentId) {
  return DEPARTMENT_LABELS[departmentId] || null;
}

// Roles that see ALL rows (all branches + all departments) for these tables,
// exactly like Owner/HR — used so business roles don't miss requirements or
// clients created by other branches/departments.
export const GLOBAL_VIEW_ROLES = new Set(["sales_executive", "operational_executive", "franchise_owner"]);
export const GLOBAL_VIEW_TABLES = new Set(["clients", "requirements"]);

export const DEPT_SCOPED_TABLES = new Set([
  "clients", "client_contacts", "client_agreements", "client_followups", "client_documents",
  "candidates", "requirements", "pipeline", "interviews", "placements", "invoices",
  "franchise_leads", "franchise_trainings", "leads", "lead_followups",
  "quotations", "deals", "sales_payments", "transactions", "receipts", "documents",
]);

export const CLIENT_READ_TABLES = new Set([
  "client_agreements", "client_documents", "client_contacts", "client_staffing", "invoices", "documents", "notifications",
]);

const T = (roles, readOnly = false, write = null) => ({ roles, readOnly, write });

export const TABLES = {
  profiles: T(["super_admin", "director", "hr_manager"]),
  clients: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive", "accountant", "franchise_owner"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "operational_executive", "accountant"]),
  client_contacts: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant"]),
  client_agreements: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant"]),
  client_followups: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant"]),
  client_documents: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant"]),
  client_staffing: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant", "operational_executive"], false, [...HR_ADMIN_ROLES]),
  candidates: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  // PA keeps read-only access here (Pipeline needs requirement titles) but has
  // no Requirements module; write list excludes PA.
  requirements: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "operational_executive", "franchise_owner", "personal_assistant"], false, ["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "operational_executive", "franchise_owner"]),
  pipeline: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  interviews: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  placements: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  staff_attendance: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  invoices: T(["super_admin", "director", "hr_manager", "accountant"]),
  franchises: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  franchise_leads: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  franchise_trainings: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  employees: T(STAFF_EMPLOYEE_ROLES, false, ["super_admin", "director", "hr_manager"]),
  // Attendance and leave writes must go through /api/attendance so punch rules,
  // approvals, month locks, balances and audit logging cannot be bypassed.
  employee_attendance: T(STAFF_EMPLOYEE_ROLES, false, []),
  employee_leaves: T(STAFF_EMPLOYEE_ROLES, false, []),
  payroll: T(["super_admin", "director", "hr_manager", "accountant"], false, ["super_admin", "director", "hr_manager", "accountant"]),
  leads: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  lead_followups: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  quotations: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  deals: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  sales_payments: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  transactions: T(["super_admin", "director", "hr_manager", "accountant"]),
  receipts: T(["super_admin", "director", "hr_manager", "accountant"]),
  documents: T(STAFF_ROLES),
  // Document taxonomy: every staff member can read it (needed for the upload
  // form), but only HR and the Owner can create/edit categories and types.
  document_categories: T(STAFF_ROLES, false, ["super_admin", "hr_manager"]),
  document_types: T(STAFF_ROLES, false, ["super_admin", "hr_manager"]),
  holidays: T(STAFF_ROLES, false, ["super_admin", "director", "hr_manager"]),
  notifications: T(STAFF_ROLES),
  students: T(["super_admin", "director", "hr_manager", "operational_executive"], true, ["super_admin", "director", "hr_manager", "operational_executive"]),
  staff: T(["super_admin", "director", "hr_manager", "operational_executive"], true, ["super_admin", "director", "hr_manager", "operational_executive"]),
  change_requests: T(["super_admin", "director", "hr_manager", "operational_executive"], true, []),
  dashboard_stats: T([...ROLES], true),
  branches: T(STAFF_ROLES, false, ["super_admin"]),
};
