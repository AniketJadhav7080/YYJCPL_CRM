import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users, CheckCircle2, Clock3, Coffee, LogOut, XCircle, Lock, Unlock, PenLine, Plus } from "lucide-react";
import Panel from "../../../components/Panel";
import Modal from "../../../components/Modal";
import Avatar from "../../../components/Avatar";
import { api, fmtDate, fmtDateTime, minutesText, istToday, currentMonth, loadEmployees, type Employee } from "../../../lib/attendanceApi";

interface LiveRow extends Employee { state: string; attendance: any; exception?: string | null }
interface LiveData { date: string; rows: LiveRow[]; summary: { total: number; in: number; break: number; out: number; leave: number; absent: number }; holiday: any; is_weekly_off: boolean }

const STATE_STYLE: Record<string, { label: string; cls: string; icon: any }> = {
  in: { label: "In office", cls: "bg-green-100 text-green-700", icon: CheckCircle2 },
  break: { label: "On break", cls: "bg-amber-100 text-amber-700", icon: Coffee },
  out: { label: "Checked out", cls: "bg-blue-100 text-blue-700", icon: LogOut },
  present: { label: "Present", cls: "bg-green-100 text-green-700", icon: CheckCircle2 },
  leave: { label: "On leave", cls: "bg-amber-100 text-amber-700", icon: Clock3 },
  holiday: { label: "Holiday", cls: "bg-indigo-100 text-indigo-700", icon: Clock3 },
  off: { label: "Off day", cls: "bg-slate-100 text-slate-600", icon: Clock3 },
  absent: { label: "Not marked", cls: "bg-red-100 text-red-700", icon: XCircle },
};

// Hard break_started_at is an India-time datetime string; show live elapsed time
// for anyone currently on break and the completed total for everyone else.
function breakSeconds(started: string | null | undefined, nowMs: number): number {
  if (!started) return 0;
  const d = new Date(String(started).replace(" ", "T") + "+05:30");
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((nowMs - d.getTime()) / 1000));
}
function breakDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

export default function AttendanceAdminTab({ isHr }: { isHr: boolean }) {
  const [sub, setSub] = useState<"live" | "register" | "monthly" | "corrections">(isHr ? "live" : "corrections");
  const [date, setDate] = useState(istToday());
  const [month, setMonth] = useState(currentMonth());
  const [live, setLive] = useState<LiveData | null>(null);
  const [register, setRegister] = useState<any[]>([]);
  const [monthly, setMonthly] = useState<any[]>([]);
  const [period, setPeriod] = useState<any>({ status: "open" });
  const [corrections, setCorrections] = useState<any[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [ownEmployeeId, setOwnEmployeeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [regSearch, setRegSearch] = useState("");
  const [regDept, setRegDept] = useState("");
  const [regStatus, setRegStatus] = useState("");
  const [nowMs, setNowMs] = useState(Date.now());
  const [cardKey, setCardKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [markOpen, setMarkOpen] = useState(false);
  const [mark, setMark] = useState({ from_date: istToday(), to_date: istToday(), status: "present", check_in: "10:00", check_out: "19:00", remark: "", all: true, ids: [] as string[] });
  const [saving, setSaving] = useState(false);

  const [closeOpen, setCloseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reviewing, setReviewing] = useState<string | null>(null);

  const loadLive = useCallback(async (d = date, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api<{ data: LiveData }>(`/api/attendance/live?date=${d}`);
      setLive(res.data);
      setError(null);
    } catch (e: any) { setError(e.message); }
    if (!silent) setLoading(false);
  }, [date]);

  const loadRegister = useCallback(async (d = date) => {
    setLoading(true);
    try {
      const res = await api<{ data: { rows: any[] } }>(`/api/attendance/register?date=${d}`);
      setRegister(res.data.rows || []);
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [date]);

  const loadMonthly = useCallback(async (m = month) => {
    setLoading(true);
    try {
      const res = await api<{ data: any[]; period: any }>(`/api/attendance/monthly-summary?month=${m}`);
      setMonthly(res.data || []);
      setPeriod(res.period || { status: "open" });
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [month]);

  const loadCorrections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ data: any[] }>("/api/attendance/corrections");
      setCorrections(res.data || []);
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  useEffect(() => { loadEmployees().then(setEmployees).catch(() => {}); }, []);
  useEffect(() => {
    api<{ data: { employee: Employee | null } }>("/api/attendance/today")
      .then((r) => setOwnEmployeeId(r.data.employee?.id || null))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (isHr && sub === "live") loadLive(date);
    if (isHr && sub === "register") loadRegister(date);
    if (isHr && sub === "monthly") loadMonthly(month);
    if (sub === "corrections") loadCorrections();
  }, [sub, date, month, isHr, loadLive, loadRegister, loadMonthly, loadCorrections]);

  useEffect(() => {
    if (!isHr || sub !== "live") return;
    const t = setInterval(() => loadLive(date, true), 30000);
    return () => clearInterval(t);
  }, [sub, date, isHr, loadLive]);

  // Tick every second so the "On break" duration counts up on the Live Board.
  useEffect(() => {
    if (sub !== "live") return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sub]);

  const openMark = () => {
    setMark({ from_date: date, to_date: date, status: "present", check_in: "10:00", check_out: "19:00", remark: "", all: true, ids: [] });
    setMarkOpen(true); setError(null); setNotice(null);
  };

  const submitMark = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const ids = mark.all ? employees.filter((x) => x.status === "active").map((x) => x.id) : mark.ids;
      const res = await api<any>("/api/attendance/mark", {
        method: "POST",
        body: JSON.stringify({
          employee_ids: ids,
          from_date: mark.from_date,
          to_date: mark.to_date,
          status: mark.status,
          check_in: mark.status === "present" ? mark.check_in : null,
          check_out: mark.status === "present" ? mark.check_out : null,
          remark: mark.remark || null,
        }),
      });
      setMarkOpen(false);
      setNotice(`Attendance saved: ${res.created} created, ${res.updated} updated${res.locked ? `, ${res.locked} locked and skipped` : ""}.`);
      if (sub === "register") loadRegister(date); else loadLive(date);
      if (sub === "monthly") loadMonthly(month);
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  const doClose = async () => {
    setSaving(true); setError(null);
    try {
      await api(`/api/attendance/periods/${month}/close`, { method: "POST", body: JSON.stringify({}) });
      setCloseOpen(false);
      setNotice(`${month} closed. Attendance rows are locked.`);
      loadMonthly(month);
    } catch (e: any) { setError(e.message); }
    setSaving(false);
  };

  const doReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      await api(`/api/attendance/periods/${month}/reopen`, { method: "POST", body: JSON.stringify({ reason: reopenReason }) });
      setReopenOpen(false); setReopenReason("");
      setNotice(`${month} reopened. All changes are audited.`);
      loadMonthly(month);
    } catch (e: any) { setError(e.message); }
    setSaving(false);
  };

  const review = async (id: string, action: "accept" | "reject") => {
    setReviewing(id);
    try {
      await api(`/api/attendance/corrections/${id}/review`, { method: "POST", body: JSON.stringify({ action }) });
      setNotice(`Correction ${action === "accept" ? "approved" : "rejected"}.`);
      loadCorrections();
    } catch (e: any) { setError(e.message); }
    setReviewing(null);
  };

  const total = (key: string) => monthly.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  const employeeBreak = async (row: LiveRow, action: "break-start" | "break-end") => {
    if (!row.attendance?.id) return;
    setBusyId(row.attendance.id); setError(null);
    try {
      await api(`/api/attendance/records/${row.attendance.id}/${action}`, { method: "POST" });
      await loadLive(date, true);
      setNotice(action === "break-start" ? `${row.full_name} is on break.` : `${row.full_name}'s break ended.`);
    } catch (e: any) { setError(e.message); }
    setBusyId(null);
  };

  const removeAttendance = async (id: string, name: string) => {
    if (!confirm(`Delete ${name}'s attendance record for ${fmtDate(date)}?\n\nThis removes the check-in/out so the day can be marked as leave or corrected. This cannot be undone.`)) return;
    setBusyId(id); setError(null);
    try {
      await api(`/api/attendance/records/${id}`, { method: "DELETE" });
      setNotice(`${name}'s attendance for ${fmtDate(date)} was deleted.`);
      await loadLive(date, true);
      await loadRegister(date);
    } catch (e: any) { setError(e.message); }
    setBusyId(null);
  };

  // Each summary card opens the list of employees it counts.
  const CARD_DEFS = [
    { key: "total", label: "Total employees", value: live?.summary.total ?? 0, cls: "text-slate-900", match: (_r: LiveRow) => true },
    { key: "in", label: "In office", value: live?.summary.in ?? 0, cls: "text-green-600", match: (r: LiveRow) => r.state === "in" },
    { key: "break", label: "On break", value: live?.summary.break ?? 0, cls: "text-amber-600", match: (r: LiveRow) => r.state === "break" },
    { key: "out", label: "Checked out", value: live?.summary.out ?? 0, cls: "text-blue-600", match: (r: LiveRow) => r.state === "out" || r.state === "present" },
    { key: "leave", label: "On leave", value: live?.summary.leave ?? 0, cls: "text-amber-600", match: (r: LiveRow) => r.state === "leave" },
    { key: "absent", label: "Not marked", value: live?.summary.absent ?? 0, cls: "text-red-600", match: (r: LiveRow) => r.state === "absent" },
    { key: "missing", label: "Missing check-out", value: (live?.summary as any)?.missing_checkout ?? 0, cls: "text-red-600", match: (r: LiveRow) => r.exception === "missed_checkout" },
  ];
  const cardDef = CARD_DEFS.find((c) => c.key === cardKey);
  const cardRows = cardDef ? (live?.rows || []).filter(cardDef.match) : [];

  const SUB_TABS = ([
    { key: "live", label: "Live Board", icon: Users },
    { key: "register", label: "Day Register", icon: CheckCircle2 },
    { key: "monthly", label: "Monthly & Close", icon: Lock },
    { key: "corrections", label: "Corrections", icon: PenLine },
  ] as const).filter((t) => isHr || t.key === "corrections");
  const pendingCorrections = corrections.filter((c) => c.status === "pending" || c.status === "team_leader_approved").length;
  const registerDepts = [...new Set(register.map((r) => r.department).filter(Boolean))].sort() as string[];
  const filteredRegister = register.filter((r) => {
    const q = regSearch.trim().toLowerCase();
    const statusMatch = !regStatus
      || (regStatus === "late" ? Number(r.late_minutes) > 0
        : regStatus === "early" ? Number(r.early_minutes) > 0
        : regStatus === "missing" ? r.exception === "missed_checkout"
        : r.status === regStatus);
    return (!q || String(r.employee_name || "").toLowerCase().includes(q))
      && (!regDept || r.department === regDept)
      && statusMatch;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => setSub(t.key)} className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${sub === t.key ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
              <Icon size={15} /> {t.label}
              {t.key === "corrections" && pendingCorrections > 0 && <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${sub === t.key ? "bg-white/20" : "bg-amber-100 text-amber-700"}`}>{pendingCorrections}</span>}
            </button>
          );
        })}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {notice && <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}

      {sub === "live" && (
        <Panel
          title="Live Attendance"
          action={<>
            <input type="date" value={date} max={istToday()} onChange={(e) => setDate(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />
            <button onClick={() => loadLive(date)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer" title="Refresh"><RefreshCw size={14} /></button>
            <button onClick={openMark} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Mark</button>
          </>}
        >
          {live && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 p-5 border-b border-slate-200">
                {CARD_DEFS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setCardKey(c.key)}
                    title={`Show ${c.label.toLowerCase()}`}
                    className="text-left rounded-xl bg-slate-50 border border-slate-200 p-3 hover:border-blue-300 hover:bg-blue-50/60 transition cursor-pointer"
                  >
                    <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">{c.label}</p>
                    <p className={`text-2xl font-bold mt-0.5 ${c.cls}`}>{c.value}</p>
                  </button>
                ))}
              </div>
              {(live.is_weekly_off || live.holiday) && (
                <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-700">
                  {live.holiday ? `Holiday: ${live.holiday.name}` : "Weekly off"} · {fmtDate(live.date)}
                </div>
              )}
              {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : live.rows.length === 0 ? <p className="text-sm text-slate-500 p-5">No active employees visible.</p> : (
                <div className="divide-y divide-slate-100">
                  {live.rows.map((r) => {
                    const st = STATE_STYLE[r.state] || STATE_STYLE.absent;
                    const Icon = st.icon;
                    return (
                      <div key={r.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={r.photo_url} name={r.full_name} size={34} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{r.full_name}</p>
                            <p className="text-xs text-slate-500 truncate">{r.designation || "—"}{r.department ? ` · ${r.department}` : ""}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right hidden sm:block">
                            <p className="text-xs text-slate-500">{r.attendance?.check_in?.slice(0, 5) || "—"} → {r.attendance?.check_out?.slice(0, 5) || "—"}</p>
                            {r.state === "break" && r.attendance?.break_started_at ? (
                              <p className="text-[11px] font-medium text-amber-600">On break {breakDuration(breakSeconds(r.attendance.break_started_at, nowMs))}</p>
                            ) : (
                              <p className="text-[11px] text-slate-400">{minutesText(r.attendance?.worked_minutes)} worked{Number(r.attendance?.break_minutes) > 0 ? ` · ${minutesText(Number(r.attendance.break_minutes))} break` : ""}</p>
                            )}
                          </div>
                          {r.exception === "missed_checkout" && <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">Missing check-out</span>}
                          <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${st.cls}`}><Icon size={12} /> {st.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </Panel>
      )}

      {sub === "register" && (
        <Panel
          title={`Day Register — ${fmtDate(date)}`}
          action={<>
            <input type="date" value={date} max={istToday()} onChange={(e) => setDate(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />
            <button onClick={openMark} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Mark Attendance</button>
          </>}
        >
          {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : register.length === 0 ? <p className="text-sm text-slate-500 p-5">No attendance marked for this date yet. Use "Mark Attendance".</p> : (
            <>
              <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-slate-200 bg-slate-50/50">
                <input value={regSearch} onChange={(e) => setRegSearch(e.target.value)} placeholder="Search employee..." className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500 min-w-44" />
                <select value={regDept} onChange={(e) => setRegDept(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">All departments</option>
                  {registerDepts.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <select value={regStatus} onChange={(e) => setRegStatus(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">All statuses</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="leave">Leave</option>
                  <option value="holiday">Holiday</option>
                  <option value="off">Off day</option>
                  <option value="late">Late arrival</option>
                  <option value="early">Early departure</option>
                  <option value="missing">Missing check-out</option>
                </select>
                <span className="text-xs text-slate-500 ml-auto">{filteredRegister.length} of {register.length} employees</span>
              </div>
              {filteredRegister.length === 0 ? <p className="text-sm text-slate-500 p-5">No employees match these filters.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-100">{["Employee", "Status", "In", "Out", "Worked", "Break", "Late", "Early", "Source", "Remark", "Exception", "Actions"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
                  <tbody>{filteredRegister.map((r) => (
                    <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar src={r.photo_url} name={r.employee_name} size={28} /><span className="font-medium whitespace-nowrap">{r.employee_name}</span></div></td>
                      <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.status === "present" ? "bg-green-100 text-green-700" : r.status === "leave" ? "bg-amber-100 text-amber-700" : r.status === "holiday" ? "bg-indigo-100 text-indigo-700" : r.status === "off" ? "bg-slate-100 text-slate-600" : "bg-red-100 text-red-700"}`}>{r.status}</span></td>
                      <td className="px-4 py-3">{r.check_in?.slice(0, 5) || "—"}</td>
                      <td className="px-4 py-3">{r.check_out?.slice(0, 5) || "—"}</td>
                      <td className="px-4 py-3">{minutesText(r.worked_minutes)}</td>
                      <td className="px-4 py-3">{r.break_started_at ? <span className="text-amber-600 font-medium">{breakDuration(breakSeconds(r.break_started_at, nowMs))}</span> : Number(r.break_minutes) > 0 ? minutesText(r.break_minutes) : "—"}</td>
                      <td className="px-4 py-3">{Number(r.late_minutes) > 0 ? <span className="text-red-600">{r.late_minutes}m</span> : "—"}</td>
                      <td className="px-4 py-3">{Number(r.early_minutes) > 0 ? <span className="text-amber-600">{r.early_minutes}m</span> : "—"}</td>
                      <td className="px-4 py-3 text-slate-500 capitalize">{r.source || "manual"}</td>
                      <td className="px-4 py-3 text-slate-500 max-w-52 truncate" title={r.remark || ""}>{r.remark || "—"}</td>
                      <td className="px-4 py-3">{r.exception === "missed_checkout" ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Missing check-out</span> : <span className="text-slate-300">—</span>}</td>
                      <td className="px-4 py-3">
                        {isHr && r.marked && !r.synthetic ? (
                          <button
                            onClick={() => removeAttendance(r.id, r.employee_name)}
                            disabled={busyId === r.id}
                            className="text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === r.id ? "Deleting..." : "Delete"}
                          </button>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              )}
            </>
          )}
        </Panel>
      )}

      {sub === "monthly" && (
        <Panel
          title={`Monthly Summary — ${month}`}
          action={<>
            <input type="month" value={month} max={currentMonth()} onChange={(e) => setMonth(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />
            {period?.status === "closed" ? (
              <button onClick={() => { setReopenOpen(true); setError(null); }} className="flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-900 cursor-pointer"><Unlock size={14} /> Reopen Month</button>
            ) : (
              <button onClick={() => { setCloseOpen(true); setError(null); }} className="flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer"><Lock size={14} /> Close Month</button>
            )}
          </>}
        >
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200 bg-slate-50/50">
            <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${period?.status === "closed" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{period?.status === "closed" ? "Month closed — rows locked" : "Month open"}</span>
            {period?.closed_at && <span className="text-xs text-slate-500">Closed {fmtDateTime(period.closed_at)}</span>}
            {period?.reopened_at && <span className="text-xs text-slate-500">Reopened {fmtDateTime(period.reopened_at)}</span>}
            <span className="text-xs text-slate-500 ml-auto">{monthly.length} employees</span>
          </div>
          {loading ? <p className="text-sm text-slate-500 p-5">Calculating...</p> : monthly.length === 0 ? <p className="text-sm text-slate-500 p-5">No data for this month.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Working", "Present", "Paid leave", "LWP", "Absent", "Late", "Early", "Payable", "Flags"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>
                  {monthly.map((r) => (
                    <tr key={r.employee_id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar src={r.photo_url} name={r.employee_name} size={28} /><span className="font-medium whitespace-nowrap">{r.employee_name}</span></div></td>
                      <td className="px-4 py-3">{r.working_days}</td>
                      <td className="px-4 py-3 text-green-600 font-medium">{r.present_days}</td>
                      <td className="px-4 py-3 text-amber-600">{r.leave_days}</td>
                      <td className="px-4 py-3 text-red-600">{r.lwp_days}</td>
                      <td className="px-4 py-3 text-red-600">{r.absent_days}</td>
                      <td className="px-4 py-3">{r.late_count}</td>
                      <td className="px-4 py-3">{r.early_count}</td>
                      <td className="px-4 py-3 font-semibold">{r.payable_days}</td>
                      <td className="px-4 py-3 text-xs">{r.flags?.length ? <span className="text-amber-700">{r.flags.join(" · ")}</span> : <span className="text-slate-300">—</span>}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold">
                    <td className="px-4 py-3">Total</td>
                    <td className="px-4 py-3">{total("working_days")}</td>
                    <td className="px-4 py-3 text-green-600">{total("present_days")}</td>
                    <td className="px-4 py-3 text-amber-600">{total("leave_days")}</td>
                    <td className="px-4 py-3 text-red-600">{total("lwp_days")}</td>
                    <td className="px-4 py-3 text-red-600">{total("absent_days")}</td>
                    <td className="px-4 py-3">{total("late_count")}</td>
                    <td className="px-4 py-3">{total("early_count")}</td>
                    <td className="px-4 py-3">{total("payable_days")}</td>
                    <td className="px-4 py-3" />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {sub === "corrections" && (
        <Panel title={`Missed-Punch Corrections (${corrections.length})`} action={<button onClick={loadCorrections} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer" title="Refresh"><RefreshCw size={14} /></button>}>
          {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : corrections.length === 0 ? <p className="text-sm text-slate-500 p-5">No correction requests yet.</p> : (
            <div className="divide-y divide-slate-100">
              {corrections.map((c) => {
                const emp = employees.find((x) => x.id === c.employee_id);
                const open = c.status === "pending" || c.status === "team_leader_approved";
                const assignedToMe = !!ownEmployeeId && c.team_leader_id === ownEmployeeId;
                const canApprove = isHr
                  ? (c.status === "team_leader_approved" || (c.status === "pending" && (!c.team_leader_id || assignedToMe)))
                  : (c.status === "pending" && assignedToMe);
                const canReject = isHr
                  ? open
                  : (c.status === "pending" && assignedToMe);
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={emp?.photo_url} name={emp?.full_name || "Employee"} size={32} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">{emp?.full_name || "Employee"}</p>
                        <p className="text-xs text-slate-500">{fmtDate(c.attendance_date)} · In {c.requested_check_in?.slice(0, 5) || "—"} / Out {c.requested_check_out?.slice(0, 5) || "—"} · {c.reason}</p>
                        {c.team_leader_id && <p className="text-[11px] text-slate-400">Team Leader stage: {c.status === "pending" ? "pending" : c.status === "team_leader_approved" ? "approved, awaiting HR" : "—"}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.status === "approved" ? "bg-green-100 text-green-700" : c.status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{c.status.replace(/_/g, " ")}</span>
                      {canApprove && <button onClick={() => review(c.id, "accept")} disabled={reviewing === c.id} className="px-3 py-1.5 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50 transition cursor-pointer">Approve</button>}
                      {canReject && <button onClick={() => review(c.id, "reject")} disabled={reviewing === c.id} className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition cursor-pointer">Reject</button>}
                      {open && !canApprove && !canReject && <span className="text-[11px] text-slate-400">Awaiting reviewer</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      <Modal open={!!cardKey} onClose={() => setCardKey(null)} title={`${cardDef?.label ?? "Employees"} (${cardRows.length})`}>
        {cardRows.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No employees in this group.</p>
        ) : (
          <div className="divide-y divide-slate-100 -mx-5 -my-4 max-h-[65vh] overflow-y-auto">
            {cardRows.map((r) => {
              const att = r.attendance;
              const st = STATE_STYLE[r.state] || STATE_STYLE.absent;
              const canBreak = !!att && !att.check_out && !att.punch_out_at && (att.check_in || att.punch_in_at);
              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={r.photo_url} name={r.full_name} size={32} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{r.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">{r.designation || "—"}{r.department ? ` · ${r.department}` : ""}</p>
                      <p className="text-[11px] text-slate-400">
                        {att?.check_in?.slice(0, 5) || "—"} → {att?.check_out?.slice(0, 5) || "—"}
                        {att?.break_started_at ? ` · break ${breakDuration(breakSeconds(att.break_started_at, nowMs))}` : Number(att?.break_minutes) > 0 ? ` · break ${minutesText(Number(att.break_minutes))}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
                    {isHr && canBreak && (
                      att.break_started_at ? (
                        <button onClick={() => employeeBreak(r, "break-end")} disabled={busyId === att.id} className="px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-100 rounded-lg hover:bg-amber-200 disabled:opacity-50 cursor-pointer">Off break</button>
                      ) : (
                        <button onClick={() => employeeBreak(r, "break-start")} disabled={busyId === att.id} className="px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-100 rounded-lg hover:bg-amber-200 disabled:opacity-50 cursor-pointer">On break</button>
                      )
                    )}
                    {isHr && att?.id && (
                      <button onClick={() => removeAttendance(att.id, r.full_name)} disabled={busyId === att.id} className="px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 disabled:opacity-50 cursor-pointer">Delete</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <Modal open={markOpen} onClose={() => setMarkOpen(false)} title="Mark Attendance">
        <form onSubmit={submitMark} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">From *</label>
              <input required type="date" max={istToday()} value={mark.from_date} onChange={(e) => setMark({ ...mark, from_date: e.target.value, to_date: e.target.value < mark.to_date ? mark.to_date : e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">To *</label>
              <input required type="date" min={mark.from_date} max={istToday()} value={mark.to_date} onChange={(e) => setMark({ ...mark, to_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select value={mark.status} onChange={(e) => setMark({ ...mark, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="holiday">Holiday</option>
              </select>
              <p className="text-[11px] text-slate-400 mt-1">Use the Leaves tab for leave; it deducts balance and audits.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Remark</label>
              <input value={mark.remark} onChange={(e) => setMark({ ...mark, remark: e.target.value })} placeholder="Optional note" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            {mark.status === "present" && <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Check In</label>
                <input type="time" value={mark.check_in} onChange={(e) => setMark({ ...mark, check_in: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Check Out</label>
                <input type="time" value={mark.check_out} onChange={(e) => setMark({ ...mark, check_out: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </>}
          </div>
          <div className="border-t border-slate-200 pt-3">
            <label className="flex items-center gap-2 text-sm text-slate-700 mb-2">
              <input type="checkbox" checked={mark.all} onChange={(e) => setMark({ ...mark, all: e.target.checked })} className="w-4 h-4" /> All active employees
            </label>
            {!mark.all && (
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg p-2 grid sm:grid-cols-2 gap-1">
                {employees.filter((e) => e.status === "active").map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-sm text-slate-600 px-2 py-1 rounded hover:bg-slate-50">
                    <input type="checkbox" checked={mark.ids.includes(e.id)} onChange={(e2) => setMark((m) => ({ ...m, ids: e2.target.checked ? [...m.ids, e.id] : m.ids.filter((x) => x !== e.id) }))} className="w-3.5 h-3.5" />
                    {e.full_name}
                  </label>
                ))}
              </div>
            )}
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setMarkOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Saving..." : "Save Attendance"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={closeOpen} onClose={() => setCloseOpen(false)} title={`Close ${month}?`}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Closing the month locks all attendance rows for {month}. Locked rows cannot be edited until HR reopens the month with a reason. Payroll summaries remain available.</p>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button onClick={() => setCloseOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button onClick={doClose} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Closing..." : "Close & Lock Month"}</button>
          </div>
        </div>
      </Modal>

      <Modal open={reopenOpen} onClose={() => setReopenOpen(false)} title={`Reopen ${month}?`}>
        <form onSubmit={doReopen} className="space-y-4">
          <p className="text-sm text-slate-600">Reopening unlocks every attendance row for {month}. The reason is stored in the audit trail.</p>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Reason *</label>
            <textarea required rows={3} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="e.g. Correction requested by employee" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setReopenOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving || !reopenReason.trim()} className="px-4 py-2 text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Reopening..." : "Reopen Month"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
