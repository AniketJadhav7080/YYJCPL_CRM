import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, Info } from "lucide-react";
import Panel from "../../../components/Panel";
import { api, fmtDateTime } from "../../../lib/attendanceApi";

interface AuditRow {
  id: string;
  created_at: string;
  module: string;
  action: string;
  record_id: string | null;
  old_value: string | null;
  new_value: string | null;
  reason: string | null;
  user_id: string | null;
  user_name: string | null;
}

const MODULE_LABELS: Record<string, string> = {
  employee_attendance: "Attendance",
  employee_leaves: "Leave",
  attendance_corrections: "Attendance correction",
  attendance_periods: "Month lock / reopen",
  attendance_settings: "Attendance settings",
  attendance_reports: "Report export",
  payroll: "Payroll draft",
};

const ACTION_LABELS: Record<string, string> = {
  punch_in: "Punch in",
  punch_out: "Punch out",
  break_start: "Break start",
  break_end: "Break end",
  manual_mark: "Manual attendance",
  team_leader_approve: "Team Leader approved",
  team_leader_reject: "Team Leader rejected",
  create: "Created",
  approve: "Approved",
  reject: "Rejected",
  cancel: "Cancelled",
  close: "Month closed",
  reopen: "Month reopened",
  update: "Settings updated",
  export: "Report exported",
  generate_from_attendance: "Payroll draft generated",
  manual_create: "Payroll created",
  manual_update: "Payroll updated",
};

// Break events are useful in the raw trail but noisy in a business filter.
const HIDDEN_FILTER_ACTIONS = new Set(["break_start", "break_end"]);

const MODULE_HELP: { label: string; text: string }[] = [
  { label: "Attendance", text: "Punch in/out, breaks and manual attendance marks." },
  { label: "Leave", text: "Leave requests, Team Leader/HR approvals and cancellations." },
  { label: "Attendance correction", text: "Missed-punch correction requests and their approvals." },
  { label: "Month lock / reopen", text: "Closing an attendance month locks its rows; reopening unlocks them with a reason." },
  { label: "Attendance settings", text: "Office hours, grace period and weekly-off changes." },
  { label: "Report export", text: "CSV exports of attendance reports." },
  { label: "Payroll", text: "Payroll rows created or edited manually by HR/Accounts. Salary is never calculated automatically." },
];

const pretty = (v: string) => String(v || "").replace(/_/g, " ");
const actionLabel = (v: string) => ACTION_LABELS[v] || pretty(v);
const moduleLabel = (v: string) => MODULE_LABELS[v] || pretty(v);

function parse(value: string | null): Record<string, any> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const shortTime = (v: any) => (v ? String(v).slice(0, 5) : "");

function fmtRange(from: any, to: any) {
  if (!from && !to) return "";
  if (from && to && from !== to) return `${from} → ${to}`;
  return String(from || to);
}

// Turn the raw audit row into a sentence a human can read. The old/new payloads
// are JSON snapshots written by the attendance routes, so we merge them and
// pick the fields that matter for each action.
function describe(r: AuditRow): string {
  const oldV = parse(r.old_value);
  const newV = parse(r.new_value);
  const d = { ...oldV, ...newV };

  switch (r.module) {
    case "employee_attendance": {
      if (r.action === "manual_mark") {
        const status = pretty(d.status || "");
        const range = fmtRange(d.from, d.to);
        const counts = [
          `${d.employees ?? 0} employee(s)`,
          `${d.created ?? 0} created`,
          `${d.updated ?? 0} updated`,
        ];
        if (d.locked) counts.push(`${d.locked} locked`);
        return `Manual ${status || "attendance"}${range ? ` · ${range}` : ""} · ${counts.join(", ")}`;
      }
      const date = d.attendance_date || "";
      const status = pretty(d.status || "");
      const times = [
        d.check_in ? `in ${shortTime(d.check_in)}` : "",
        d.check_out ? `out ${shortTime(d.check_out)}` : "",
      ].filter(Boolean).join(", ");
      return `Attendance${date ? ` ${date}` : ""}${status ? ` · ${status}` : ""}${times ? ` · ${times}` : ""}`;
    }
    case "employee_leaves": {
      const type = d.type || d.leave_type;
      const range = fmtRange(d.from || d.from_date, d.to || d.to_date);
      const status = pretty(d.status || "");
      return [
        type ? `${pretty(type)} leave` : "Leave",
        range,
        d.days ? `${d.days} day(s)` : "",
        status,
      ].filter(Boolean).join(" · ");
    }
    case "attendance_corrections": {
      const date = d.attendance_date || "";
      const times = [
        d.requested_check_in ? `in ${shortTime(d.requested_check_in)}` : "",
        d.requested_check_out ? `out ${shortTime(d.requested_check_out)}` : "",
      ].filter(Boolean).join(", ");
      const status = pretty(d.status || "");
      return [
        date ? `Correction for ${date}` : "Correction",
        times,
        status,
      ].filter(Boolean).join(" · ");
    }
    case "attendance_periods": {
      const month = r.record_id || d.period_month || "";
      return `Attendance month ${month || "—"} ${r.action === "close" ? "closed (rows locked)" : r.action === "reopen" ? "reopened (rows unlocked)" : pretty(r.action)}`;
    }
    case "attendance_settings": {
      const before = parse(r.old_value);
      const after = parse(r.new_value);
      if (before.office_start || after.office_start) {
        const hours = `${shortTime(before.office_start || after.office_start)}–${shortTime(before.office_end || after.office_end)}`;
        const grace = after.grace_minutes ?? before.grace_minutes;
        return `Office hours ${hours}${grace != null ? ` · ${grace}-minute grace` : ""}`;
      }
      return "Attendance settings updated";
    }
    case "attendance_reports": {
      const type = d.type ? `${pretty(d.type)} report` : "Attendance report";
      const params = d.params || {};
      const period = params.month || params.date || params.from;
      return `${type}${period ? ` · ${period}` : ""} exported as CSV`;
    }
    case "payroll": {
      const month = d.month || "";
      const counts = [
        d.created != null ? `${d.created} created` : "",
        d.updated != null ? `${d.updated} updated` : "",
      ].filter(Boolean).join(", ");
      const net = d.net_salary != null ? ` · ₹${Number(d.net_salary).toLocaleString("en-IN")}` : "";
      return `Payroll${month ? ` for ${month}` : ""}${counts ? ` · ${counts}` : ""}${net}`;
    }
    default: {
      if (r.record_id && !/^[0-9a-f-]{36}$/i.test(r.record_id)) return `Record ${r.record_id}`;
      return `${moduleLabel(r.module)} ${actionLabel(r.action).toLowerCase()}`;
    }
  }
}

function tooltip(r: AuditRow): string {
  const parts: string[] = [];
  if (r.record_id) parts.push(`Record ID: ${r.record_id}`);
  if (r.old_value) parts.push(`Before: ${r.old_value}`);
  if (r.new_value) parts.push(`After: ${r.new_value}`);
  return parts.join("\n");
}

export default function AuditTab() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [showHelp, setShowHelp] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ data: AuditRow[] }>("/api/attendance/audit-logs?limit=500");
      setRows(res.data || []);
      setError(null); setErrorDetail(null);
    } catch (e: any) {
      setError(e.message);
      const code = e?.body?.code ? `[${e.body.code}] ` : "";
      setErrorDetail(e?.body?.detail ? `${code}${e.body.detail}` : null);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const modules = [...new Set(rows.map((r) => r.module))].sort();
  // Only offer actions that exist in the selected module, so the filter stays
  // short and relevant instead of listing every technical event in the system.
  const actionSource = moduleFilter ? rows.filter((r) => r.module === moduleFilter) : rows;
  const actions = [...new Set(actionSource.map((r) => r.action))]
    .filter((a) => !HIDDEN_FILTER_ACTIONS.has(a))
    .sort((a, b) => actionLabel(a).localeCompare(actionLabel(b)));
  const users = [...new Set(rows.map((r) => r.user_name || "System"))].sort();
  const filtered = rows.filter((r) =>
    (!moduleFilter || r.module === moduleFilter) &&
    (!actionFilter || r.action === actionFilter) &&
    (!userFilter || (r.user_name || "System") === userFilter)
  );

  return (
    <Panel
      title={`Audit Trail (${filtered.length})`}
      action={<button onClick={load} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><RefreshCw size={13} /> Refresh</button>}
    >
      <div className="px-5 pt-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600">
          <button onClick={() => setShowHelp(!showHelp)} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
            <Info size={14} /> What these modules mean {showHelp ? "▾" : "▸"}
          </button>
          {showHelp && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-1.5 mt-2">
                {MODULE_HELP.map((m) => (
                  <p key={m.label}><span className="font-medium text-slate-700">{m.label}:</span> {m.text}</p>
                ))}
              </div>
              <p className="mt-2 text-blue-800 bg-blue-50 border border-blue-200 rounded px-3 py-1.5">
                <strong>Payroll is entered manually.</strong> Closing an attendance month only locks its rows. Payroll rows are created or edited by HR/Accounts in <strong>HRMS → Payroll</strong>, and salary is never calculated or deducted automatically.
              </p>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200 bg-slate-50/50 mt-4">
        <select value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setActionFilter(""); }} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">All modules</option>
          {modules.map((m) => <option key={m} value={m}>{moduleLabel(m)}</option>)}
        </select>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
        </select>
        <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">All users</option>
          {users.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        {(moduleFilter || actionFilter || userFilter) && <button onClick={() => { setModuleFilter(""); setActionFilter(""); setUserFilter(""); }} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">Clear</button>}
      </div>
      {error && (
        <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">
          <p>{error}</p>
          {errorDetail && <p className="mt-1 text-[11px] font-mono text-red-600/80 break-all">{errorDetail}</p>}
        </div>
      )}
      {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <ShieldCheck size={36} className="mx-auto text-slate-300 mb-2" />
          <p className="text-sm">No audit entries match these filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {["When", "User", "Module", "Action", "Details", "Reason"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDateTime(r.created_at)}</td>
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">{r.user_name || "System"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{moduleLabel(r.module)}</td>
                  <td className="px-4 py-3 whitespace-nowrap"><span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{actionLabel(r.action)}</span></td>
                  <td className="px-4 py-3 text-slate-700 min-w-64" title={tooltip(r)}>{describe(r)}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-56 truncate" title={r.reason || ""}>{r.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
