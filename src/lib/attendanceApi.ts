import { API_BASE } from "./supabase/client";

// Canonical HR/organisation departments used by the Employees module.
export const EMPLOYEE_DEPARTMENTS: string[] = [
  "Management & Ownership",
  "Human Resources (HR) Department",
  "Sales & Marketing Department",
  "Finance & Accounts Department",
  "IT Department",
  "Operations & Administration",
  "External Entity",
];

function token(): string {
  return localStorage.getItem("yyjcpl_token") || "";
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...((options.headers as Record<string, string>) || {}) };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let body: any = null;
  try { body = await res.json(); } catch { /* empty response */ }
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`) as Error & { body?: any; status?: number };
    err.body = body; err.status = res.status;
    throw err;
  }
  return body as T;
}

export async function downloadCsv(path: string, filename: string): Promise<void> {
  const t = token();
  const res = await fetch(`${API_BASE}${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  if (!res.ok) {
    let message = "Export failed";
    try { message = (await res.json())?.error || message; } catch { /* ignore */ }
    throw new Error(message);
  }
  const blob = await res.blob();
  saveBlob(blob, filename);
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function rowHeaders(rows: Record<string, any>[]): string[] {
  return rows.length ? Object.keys(rows[0]) : [];
}

// Export already-loaded, filtered rows so the file always matches the screen.
export function downloadRowsCsv(filename: string, rows: Record<string, any>[]): void {
  if (!rows.length) return;
  const headers = rowHeaders(rows);
  const esc = (v: any) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  saveBlob(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

// SpreadsheetML keeps the export dependency-free but still opens natively in
// Excel/LibreOffice with real columns and numeric cells.
export function downloadRowsExcel(filename: string, rows: Record<string, any>[]): void {
  if (!rows.length) return;
  const headers = rowHeaders(rows);
  const esc = (v: any) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
  const cell = (v: any) => {
    const numeric = typeof v === "number" && Number.isFinite(v);
    return `<Cell><Data ss:Type="${numeric ? "Number" : "String"}">${esc(v)}</Data></Cell>`;
  };
  const title = (h: string) => h.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const xml = `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Report"><Table><Row>${headers.map((h) => cell(title(h))).join("")}</Row>${rows.map((r) => `<Row>${headers.map((h) => cell(r[h])).join("")}</Row>`).join("")}</Table></Worksheet></Workbook>`;
  const blob = new Blob(["\uFEFF" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  saveBlob(blob, filename.endsWith(".xls") ? filename : `${filename}.xls`);
}

export function istToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function currentMonth(): string { return istToday().slice(0, 7); }

export function minutesText(mins: number | null | undefined): string {
  if (mins == null) return "—";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
export function fmtDate(d?: string | null): string {
  if (!d) return "—";
  return new Date(`${String(d).slice(0, 10)}T00:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
}
export function fmtDateTime(d?: string | null): string {
  if (!d) return "—";
  const raw = String(d).trim();
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const withZone = /[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}+05:30`;
  return new Date(withZone).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

export interface Employee {
  id: string;
  employee_code: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  department: string | null;
  designation: string | null;
  joining_date: string | null;
  monthly_salary?: number | null;
  status: string;
  photo_url: string | null;
  user_id: string | null;
  team_leader_id: string | null;
}

export async function loadEmployees(): Promise<Employee[]> {
  const select = "id,employee_code,full_name,email,phone,department,designation,joining_date,status,photo_url,user_id,team_leader_id";
  const res = await api<{ data: Employee[] }>(`/api/employees?limit=1000&select=${select}`);
  return res.data || [];
}
