import { istToday, minutesText } from "../../../lib/attendanceApi";

export { istToday, minutesText };

export const CRM_STAGES = [
  { key: "task_lead", label: "Task Lead" },
  { key: "follow_up", label: "Follow Up" },
  { key: "proposal_sent", label: "Proposal Sent" },
  { key: "proposal_signed", label: "Proposal Signed" },
  { key: "project_start", label: "Project Start" },
  { key: "project_mid", label: "Project Mid" },
  { key: "project_closed", label: "Project Closed" },
];

export const STAGE_LABEL: Record<string, string> = Object.fromEntries(CRM_STAGES.map((s) => [s.key, s.label]));
export const STAGE_INDEX: Record<string, number> = Object.fromEntries(CRM_STAGES.map((s, i) => [s.key, i]));

export const SOURCE_OPTIONS = [
  { value: "lead", label: "Lead" },
  { value: "referral", label: "Referral" },
  { value: "website", label: "Website" },
  { value: "cold_call", label: "Cold Call" },
  { value: "inbound", label: "Inbound Enquiry" },
  { value: "existing_client", label: "Existing Client" },
  { value: "other", label: "Other" },
];
export const SOURCE_LABEL: Record<string, string> = Object.fromEntries(SOURCE_OPTIONS.map((s) => [s.value, s.label]));

export const ACTIVITY_OPTIONS = [
  { value: "call", label: "Call" },
  { value: "meeting", label: "Meeting" },
  { value: "follow_up", label: "Follow-up" },
  { value: "email", label: "Email" },
  { value: "note", label: "Note" },
  { value: "other", label: "Other" },
];

export const ACTIVITY_LABEL: Record<string, string> = {
  task_lead: "Task Lead",
  task_assigned: "Task Assigned",
  follow_up: "Follow-up",
  proposal_sent: "Proposal Sent",
  proposal_signed: "Proposal Signed",
  proposal_rejected: "Proposal Declined",
  project_start: "Project Start",
  project_mid: "Project Mid",
  project_closed: "Project Closed",
  call: "Call",
  meeting: "Meeting",
  email: "Email",
  note: "Note",
  payment: "Payment",
  other: "Activity",
};

export function money(v: any): string {
  const n = Number(v || 0);
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function fmtDateTime(v?: string | null): string {
  if (!v) return "—";
  const raw = String(v).trim();
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const withZone = /[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}+05:30`;
  const d = new Date(withZone);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function fmtDate(v?: string | null): string {
  if (!v) return "—";
  const raw = String(v).slice(0, 10);
  const d = new Date(`${raw}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
}

// Remaining validity of a sent proposal link (72 hours by default).
export function remainingText(expiresAt?: string | null): string {
  if (!expiresAt) return "";
  const iso = String(expiresAt).replace(" ", "T");
  const ms = new Date(`${iso}+05:30`).getTime() - Date.now();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "Expired";
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export const STATUS_BADGE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  sent: "bg-blue-100 text-blue-700",
  signed: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  expired: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  failed: "bg-red-100 text-red-700",
};
