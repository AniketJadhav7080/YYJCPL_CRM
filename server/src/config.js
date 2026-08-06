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

export const DEPARTMENTS = ["it_services", "staffing", "consulting"];

export const DEPT_SCOPED_TABLES = new Set([
  "clients", "client_contacts", "client_agreements", "client_followups", "client_documents",
  "candidates", "requirements", "pipeline", "interviews", "placements", "invoices",
  "franchises", "franchise_leads", "franchise_trainings", "leads", "lead_followups",
  "quotations", "deals", "sales_payments", "transactions", "receipts", "documents",
]);

export const CLIENT_READ_TABLES = new Set([
  "client_agreements", "client_documents", "client_contacts", "invoices", "documents", "notifications",
]);

const T = (roles, readOnly = false, write = null) => ({ roles, readOnly, write });

export const TABLES = {
  profiles: T(["super_admin", "director", "hr_manager"]),
  clients: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"]),
  client_contacts: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"]),
  client_agreements: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"]),
  client_followups: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"]),
  client_documents: T(["super_admin", "director", "hr_manager", "recruiter", "sales_executive", "personal_assistant", "operational_executive"]),
  candidates: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  requirements: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  pipeline: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  interviews: T(["super_admin", "director", "hr_manager", "recruiter", "personal_assistant"]),
  placements: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  staff_attendance: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  invoices: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  franchises: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  franchise_leads: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  franchise_trainings: T(["super_admin", "director", "operational_executive", "franchise_owner"]),
  employees: T(["super_admin", "director", "hr_manager", "operational_executive"]),
  employee_attendance: T(["super_admin", "director", "hr_manager", "operational_executive"]),
  employee_leaves: T(["super_admin", "director", "hr_manager", "operational_executive"]),
  payroll: T(["super_admin", "director", "hr_manager", "operational_executive"]),
  leads: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  lead_followups: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  quotations: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  deals: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  sales_payments: T(["super_admin", "director", "hr_manager", "sales_executive"]),
  transactions: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  receipts: T(["super_admin", "director", "hr_manager", "accountant", "operational_executive"]),
  documents: T(STAFF_ROLES),
  notifications: T(STAFF_ROLES),
  dashboard_stats: T([...ROLES], true),
  branches: T(STAFF_ROLES, false, ["super_admin"]),
};
