import { useCallback, useEffect, useMemo, useState } from "react";
import { api, downloadRowsCsv, istToday, minutesText } from "../../../lib/attendanceApi";
import {
  Activity, Calendar, ChevronDown, ChevronUp, Clock, Download, RefreshCw, Search, Users, AlertCircle,
} from "lucide-react";
import { ACTIVITY_LABEL, fmtDateTime, minutesText as fmtMins } from "./crmShared";

interface ReportRow {
  employee_id: string;
  full_name: string;
  department: string | null;
  designation: string | null;
  status: string;
  attendance: any | null;
  leave: any | null;
  crm_minutes: number;
  first_activity_at: string | null;
  last_activity_at: string | null;
  activity_span_minutes: number;
  activities: any[];
  tasks: any[];
}
interface ReportData {
  date: string;
  generated_at: string;
  window: { start: string; end: string };
  totals: { employees: number; present: number; on_leave: number; not_marked: number; crm_minutes: number; activities: number };
  data: ReportRow[];
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  present: { label: "Present", cls: "bg-green-100 text-green-700" },
  late: { label: "Late", cls: "bg-amber-100 text-amber-700" },
  absent: { label: "Absent", cls: "bg-red-100 text-red-700" },
  leave: { label: "On Leave", cls: "bg-purple-100 text-purple-700" },
  not_marked: { label: "Not Marked", cls: "bg-slate-100 text-slate-600" },
  pending: { label: "Pending", cls: "bg-slate-100 text-slate-600" },
  half_day: { label: "Half Day", cls: "bg-amber-100 text-amber-700" },
};

function hhmm(t?: string | null): string {
  if (!t) return "—";
  return String(t).slice(0, 5);
}

export default function EmployeeReport({ canReport }: { canReport: boolean }) {
  const [date, setDate] = useState(istToday());
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async (d: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<ReportData>(`/api/crm/report/employees?date=${encodeURIComponent(d)}`);
      setData(res);
    } catch (e: any) {
      setError(e?.message || "Could not load employee report");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(date); }, [date, load]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    (data?.data || []).forEach((r) => { if (r.department) set.add(r.department); });
    return [...set].sort();
  }, [data]);

  const rows = useMemo(() => {
    let list = data?.data || [];
    if (dept) list = list.filter((r) => r.department === dept);
    if (statusFilter) list = list.filter((r) => r.status === statusFilter);
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((r) => `${r.full_name} ${r.department || ""} ${r.designation || ""}`.toLowerCase().includes(q));
    return list;
  }, [data, dept, statusFilter, search]);

  const exportCsv = () => {
    const flat = rows.map((r) => ({
      Employee: r.full_name,
      Department: r.department || "",
      Designation: r.designation || "",
      Status: STATUS_STYLE[r.status]?.label || r.status,
      "Check In": hhmm(r.attendance?.punch_in_at ? String(r.attendance.punch_in_at).slice(11, 16) : r.attendance?.check_in),
      "Check Out": hhmm(r.attendance?.punch_out_at ? String(r.attendance.punch_out_at).slice(11, 16) : r.attendance?.check_out),
      "Office Time": minutesText(r.attendance?.worked_minutes ?? null),
      "CRM Time (10-19)": minutesText(r.crm_minutes),
      "First Activity": r.first_activity_at ? fmtDateTime(r.first_activity_at) : "",
      "Last Activity": r.last_activity_at ? fmtDateTime(r.last_activity_at) : "",
      "Activities Count": r.activities.length,
      "Activities Performed": r.activities.map((a) => `${String(a.occurred_at || "").slice(11, 16)} ${ACTIVITY_LABEL[a.activity_type] || a.activity_type}: ${a.title}${a.company_name ? ` (${a.company_name})` : ""}`).join(" | "),
      "Assigned Tasks": r.tasks.map((t) => `${t.title}${t.company_name ? ` (${t.company_name})` : ""} - ${t.stage_label}`).join(" | "),
    }));
    if (!flat.length) return;
    downloadRowsCsv(`crm-employee-report-${date}.csv`, flat);
  };

  if (!canReport) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-sm">Employee CRM report is available to HR, Owner, Director and Operational Executive only.</div>;
  }

  const t = data?.totals;
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Report Date</label>
            <input type="date" value={date} max={istToday()} onChange={(e) => setDate(e.target.value || istToday())} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">Search Employee</label>
            <Search size={15} className="absolute left-3 top-[30px] text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, department, designation..." className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Department</label>
            <select value={dept} onChange={(e) => setDept(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Attendance</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">All</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
              <option value="leave">On Leave</option>
              <option value="not_marked">Not Marked</option>
            </select>
          </div>
          <button onClick={() => load(date)} className="flex items-center gap-1.5 px-3 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh</button>
          <button onClick={exportCsv} disabled={!rows.length} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"><Download size={15} /> Export CSV</button>
        </div>
      </div>

      {t && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1"><Users size={12} /> Employees</p>
            <p className="text-xl font-bold text-slate-900 mt-1">{t.employees}</p>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-xl p-3">
            <p className="text-[11px] text-green-700 font-medium">Present / Marked</p>
            <p className="text-xl font-bold text-green-700 mt-1">{t.present}</p>
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
            <p className="text-[11px] text-purple-700 font-medium">On Leave</p>
            <p className="text-xl font-bold text-purple-700 mt-1">{t.on_leave}</p>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <p className="text-[11px] text-blue-700 font-medium flex items-center gap-1"><Clock size={12} /> CRM Time (10–7)</p>
            <p className="text-xl font-bold text-blue-700 mt-1">{minutesText(t.crm_minutes)}</p>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1"><Activity size={12} /> Activities</p>
            <p className="text-xl font-bold text-amber-700 mt-1">{t.activities}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Employee</th>
                <th className="px-3 py-2.5 font-semibold">Attendance</th>
                <th className="px-3 py-2.5 font-semibold">Office Time</th>
                <th className="px-3 py-2.5 font-semibold">CRM Time (10–7)</th>
                <th className="px-3 py-2.5 font-semibold">Activities Performed</th>
                <th className="px-3 py-2.5 font-semibold">Tasks</th>
                <th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500"><div className="inline-flex items-center gap-2"><div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /> Loading report...</div></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No employees match this filter.</td></tr>
              ) : rows.map((r) => {
                const st = STATUS_STYLE[r.status] || { label: r.status, cls: "bg-slate-100 text-slate-600" };
                const att = r.attendance;
                const checkIn = att?.punch_in_at ? String(att.punch_in_at).slice(11, 16) : att?.check_in ? hhmm(att.check_in) : null;
                const checkOut = att?.punch_out_at ? String(att.punch_out_at).slice(11, 16) : att?.check_out ? hhmm(att.check_out) : null;
                const open = expanded === r.employee_id;
                return (
                  <tr key={r.employee_id} className={`align-top ${open ? "bg-blue-50/40" : "hover:bg-slate-50/70"}`}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">{r.full_name}</p>
                      <p className="text-[11px] text-slate-500">{r.designation || "—"}{r.department ? ` · ${r.department}` : ""}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${st.cls}`}>{st.label}</span>
                      {r.status === "leave" && r.leave && <p className="text-[11px] text-slate-500 mt-1 capitalize">{r.leave.leave_type} leave</p>}
                      {att && (checkIn || checkOut) && <p className="text-[11px] text-slate-500 mt-1">{checkIn || "—"} – {checkOut || "—"}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                      {att?.worked_minutes != null ? fmtMins(att.worked_minutes) : "—"}
                      {att?.break_minutes ? <p className="text-[11px] text-slate-400">Break {fmtMins(att.break_minutes)}</p> : null}
                      {att?.late_minutes ? <p className="text-[11px] text-amber-600">Late {fmtMins(att.late_minutes)}</p> : null}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className={`font-semibold ${r.crm_minutes > 0 ? "text-blue-700" : "text-slate-400"}`}>{r.crm_minutes > 0 ? fmtMins(r.crm_minutes) : "—"}</p>
                      {r.first_activity_at && r.last_activity_at && (
                        <p className="text-[11px] text-slate-400">{String(r.first_activity_at).slice(11, 16)} – {String(r.last_activity_at).slice(11, 16)}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.activities.length === 0 ? <span className="text-xs text-slate-400">No activity</span> : (
                        <div className="space-y-1 max-w-[300px]">
                          {r.activities.slice(0, 3).map((a) => (
                            <p key={a.id} className="text-xs text-slate-700 truncate" title={`${a.title}${a.notes ? " — " + a.notes : ""}`}>
                              <span className="text-slate-400">{String(a.occurred_at || "").slice(11, 16)}</span>{" "}
                              <span className="font-medium">{ACTIVITY_LABEL[a.activity_type] || a.activity_type}:</span> {a.title}
                              {a.company_name ? <span className="text-slate-400"> · {a.company_name}</span> : null}
                            </p>
                          ))}
                          {r.activities.length > 3 && <p className="text-[11px] text-blue-600 font-medium">+{r.activities.length - 3} more</p>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {r.tasks.length === 0 ? <span className="text-slate-400">—</span> : (
                        <div className="space-y-0.5 max-w-[220px]">
                          {r.tasks.slice(0, 2).map((task) => <p key={task.id} className="truncate" title={`${task.title} · ${task.company_name || ""}`}>{task.title}<span className="text-slate-400"> · {task.stage_label}</span></p>)}
                          {r.tasks.length > 2 && <p className="text-[11px] text-blue-600 font-medium">+{r.tasks.length - 2} more</p>}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
                      <button onClick={() => setExpanded(open ? null : r.employee_id)} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer" title="Full day report">
                        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {expanded && (() => {
        const r = rows.find((x) => x.employee_id === expanded);
        if (!r) return null;
        const st = STATUS_STYLE[r.status] || { label: r.status, cls: "bg-slate-100 text-slate-600" };
        return (
          <div className="bg-white border border-blue-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-base font-bold text-slate-900">{r.full_name} — Full Day Report</p>
                <p className="text-xs text-slate-500">{date} · {r.designation || "—"}{r.department ? ` · ${r.department}` : ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`px-2 py-0.5 rounded-full font-medium ${st.cls}`}>{st.label}</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium flex items-center gap-1"><Clock size={12} /> CRM time: {fmtMins(r.crm_minutes)}</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">Office: {r.attendance?.worked_minutes != null ? fmtMins(r.attendance.worked_minutes) : "—"}</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1"><Activity size={13} /> Activities Performed ({r.activities.length})</p>
                {r.activities.length === 0 ? <p className="text-sm text-slate-500">No CRM activity recorded on this day.</p> : (
                  <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                    {r.activities.map((a) => (
                      <div key={a.id} className="flex items-start gap-2 bg-slate-50 rounded-lg px-3 py-2 text-xs">
                        <span className="text-slate-400 shrink-0">{String(a.occurred_at || "").slice(11, 16)}</span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium shrink-0">{ACTIVITY_LABEL[a.activity_type] || a.activity_type}</span>
                        <div className="min-w-0">
                          <p className="text-slate-800 break-words">{a.title}{a.notes ? <span className="text-slate-500"> — {a.notes}</span> : null}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{[a.company_name, a.task_title].filter(Boolean).join(" · ") || "General"}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1"><Calendar size={13} /> Assigned Tasks ({r.tasks.length})</p>
                {r.tasks.length === 0 ? <p className="text-sm text-slate-500">No tasks assigned.</p> : (
                  <div className="space-y-1.5">
                    {r.tasks.map((task) => (
                      <div key={task.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 text-xs">
                        <div className="min-w-0"><p className="font-medium text-slate-800 truncate">{task.title}</p><p className="text-slate-500">{task.company_name || "—"}</p></div>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium shrink-0">{task.stage_label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
