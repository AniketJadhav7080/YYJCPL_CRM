import { useCallback, useEffect, useState } from "react";
import { LogIn, LogOut, Coffee, Play, PenLine, CalendarDays } from "lucide-react";
import Panel from "../../../components/Panel";
import Modal from "../../../components/Modal";
import { api, fmtDate, minutesText, istToday, currentMonth, type Employee } from "../../../lib/attendanceApi";

interface Settings { office_start: string; office_end: string; grace_minutes: number; }
interface Attendance {
  id: string; attendance_date: string; status: string;
  check_in: string | null; check_out: string | null;
  punch_in_at: string | null; punch_out_at: string | null;
  break_started_at: string | null; break_minutes: number;
  worked_minutes: number | null; late_minutes: number; early_minutes: number;
  source: string | null; remark: string | null;
}
interface TodayData {
  settings: Settings; employee: Employee | null; today: string;
  attendance: Attendance | null; is_holiday: boolean; holiday: { name: string } | null; is_weekly_off: boolean;
  is_flexible_time?: boolean; weekly_off_days?: string; weekly_off_label?: string;
}
interface LeaveBalance {
  leave_type: string; entitled: number; used: number; leave_year: string;
  period_month?: string; remaining?: number; reserved?: number; available?: number;
  is_override?: boolean; default_days?: number;
}
function monthText(m: string | null | undefined) {
  const s = String(m || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(s)) return s || "—";
  const [y, mo] = s.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

// break_started_at is stored as an India-time datetime string.
function breakSeconds(started: string | null | undefined, now: Date): number {
  if (!started) return 0;
  const d = new Date(String(started).replace(" ", "T") + "+05:30");
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 1000));
}
function secondsText(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

export default function MyAttendanceTab({ isHr = false }: { isHr?: boolean }) {
  const [today, setToday] = useState<TodayData | null>(null);
  const [clock, setClock] = useState(new Date());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [historyMonth, setHistoryMonth] = useState(currentMonth());
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [summary, setSummary] = useState<any | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correction, setCorrection] = useState({ attendance_date: istToday(), requested_check_in: "", requested_check_out: "", reason: "" });
  const [correctionMsg, setCorrectionMsg] = useState<string | null>(null);

  const loadToday = useCallback(async () => {
    try {
      const res = await api<{ data: TodayData }>("/api/attendance/today");
      setToday(res.data);
      if (res.data.employee) {
        const bal = await api<{ data: LeaveBalance[] }>(`/api/attendance/leave-balances?employee_id=${res.data.employee.id}&month=${currentMonth()}`).catch(() => null);
        setBalances(bal?.data || []);
        const sum = await api<{ data: any[] }>(`/api/attendance/monthly-summary?month=${currentMonth()}&employee_id=${res.data.employee.id}`).catch(() => null);
        setSummary(sum?.data?.[0] || null);
      }
      setError(null);
    } catch (e: any) { setError(e.message); }
  }, []);

  const loadHistory = useCallback(async (month: string) => {
    if (!today?.employee) return;
    const [y, m] = month.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    try {
      const res = await api<{ data: Attendance[] }>(`/api/employee_attendance?employee_id=${today.employee.id}&attendance_date__gte=${month}-01&attendance_date__lte=${month}-${String(last).padStart(2, "0")}&order=attendance_date&dir=desc&limit=400`);
      setHistory(res.data || []);
    } catch (e: any) { setError(e.message); }
  }, [today?.employee]);

  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => { const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (today?.employee) loadHistory(historyMonth); }, [historyMonth, today?.employee, loadHistory]);

  const act = async (path: string) => {
    setBusy(true); setError(null);
    try {
      await api(`/api/attendance/${path}`, { method: "POST", body: JSON.stringify({}) });
      await loadToday();
      if (today?.employee) await loadHistory(historyMonth);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setCorrectionMsg(null);
    try {
      await api("/api/attendance/corrections", { method: "POST", body: JSON.stringify(correction) });
      setCorrectionOpen(false);
      setCorrection({ attendance_date: istToday(), requested_check_in: "", requested_check_out: "", reason: "" });
      setCorrectionMsg("Correction request submitted. Your Team Leader / HR will review it.");
    } catch (e: any) { setCorrectionMsg(e.message); }
    setBusy(false);
  };

  if (!today) return <Panel title="My Attendance">{error ? <p className="text-sm text-red-600 p-5">{error}</p> : <p className="text-sm text-slate-500 p-5">Loading...</p>}</Panel>;

  const a = today.attendance;
  const checkedIn = !!(a?.punch_in_at || a?.check_in);
  const checkedOut = !!(a?.punch_out_at || a?.check_out);
  const onBreak = !!a?.break_started_at;
  const liveBreakSeconds = onBreak ? breakSeconds(a?.break_started_at, clock) : 0;
  const off = today.is_holiday || today.is_weekly_off;
  const timeStr = clock.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = clock.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "2-digit", month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {correctionMsg && <div className="bg-blue-50 border border-blue-200 text-blue-700 px-4 py-2.5 rounded-lg text-sm">{correctionMsg}</div>}

      {!today.employee ? (
        <Panel title="My Attendance">
          <p className="text-sm text-slate-600 p-5">No employee record is linked to your login yet. Please contact HR so your profile can be linked before you can punch attendance.</p>
        </Panel>
      ) : (
        <Panel title="Today">
          <div className="grid lg:grid-cols-2 gap-0">
            <div className="p-6 border-b lg:border-b-0 lg:border-r border-slate-200">
              <p className="text-sm text-slate-500">{dateStr}</p>
              <p className="text-4xl font-bold text-slate-900 tabular-nums tracking-tight mt-1">{timeStr}</p>
              <p className="text-xs text-slate-400 mt-1">
                {today.is_flexible_time ? "Flexible timing (IT Department) · " : `Office hours ${today.settings.office_start?.slice(0, 5)} – ${today.settings.office_end?.slice(0, 5)} · ${today.settings.grace_minutes} min grace · `}
                Weekly off: {today.weekly_off_label || "—"}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {off && <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">{today.is_holiday ? `Holiday: ${today.holiday?.name || ""}` : "Weekly off"}</span>}
                {a && <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${a.status === "present" ? "bg-green-100 text-green-700" : a.status === "leave" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-700"}`}>{a.status}</span>}
                {a?.source === "manual" && <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">Marked by HR</span>}
                {onBreak && <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">On break for {secondsText(liveBreakSeconds)}</span>}
              </div>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Check In</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5">{a?.check_in?.slice(0, 5) || "—"}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Check Out</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5">{a?.check_out?.slice(0, 5) || "—"}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Worked</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5">{minutesText(a?.worked_minutes)}</p>
                </div>
                <div className={`rounded-xl border p-3 ${onBreak ? "bg-amber-50 border-amber-200" : "bg-slate-50 border-slate-200"}`}>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Break</p>
                  <p className={`text-lg font-bold mt-0.5 ${onBreak ? "text-amber-700" : "text-slate-900"}`}>
                    {onBreak ? secondsText(liveBreakSeconds) : minutesText(a?.break_minutes ?? 0)}
                  </p>
                  {onBreak && <p className="text-[10px] text-amber-600 font-medium">running</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!checkedIn && (
                  <button onClick={() => act("punch-in")} disabled={busy || off} title={off ? "Today is an off day" : ""} className="flex-1 min-w-32 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"><LogIn size={16} /> Check In</button>
                )}
                {checkedIn && !onBreak && (!checkedOut || isHr) && (
                  <button onClick={() => act("break-start")} disabled={busy} className="flex-1 min-w-32 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-amber-700 bg-amber-100 rounded-lg hover:bg-amber-200 disabled:opacity-50 transition cursor-pointer"><Coffee size={16} /> Start Break</button>
                )}
                {onBreak && (
                  <button onClick={() => act("break-end")} disabled={busy} className="flex-1 min-w-32 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-amber-700 bg-amber-100 rounded-lg hover:bg-amber-200 disabled:opacity-50 transition cursor-pointer"><Play size={16} /> End Break</button>
                )}
                {checkedIn && !checkedOut && (
                  <button onClick={() => act("punch-out")} disabled={busy} className="flex-1 min-w-32 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"><LogOut size={16} /> Check Out</button>
                )}
                {checkedOut && !onBreak && (
                  <div className="flex-1 text-center px-4 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg">Attendance completed for today</div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {a && Number(a.late_minutes) > 0 ? <span className="text-red-600 font-medium">Late by {minutesText(a.late_minutes)}</span>
                    : checkedIn && today.is_flexible_time ? <span className="text-green-600 font-medium">Flexible timing</span>
                    : checkedIn ? <span className="text-green-600 font-medium">On time</span> : "Not checked in"}
                  {!today.is_flexible_time && a && Number(a.early_minutes) > 0 ? <span className="text-amber-600 font-medium ml-2">Early by {minutesText(a.early_minutes)}</span> : null}
                </span>
                <button onClick={() => { setCorrectionOpen(true); setCorrectionMsg(null); setCorrection((c) => ({ ...c, attendance_date: istToday() })); }} className="flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><PenLine size={13} /> Request correction</button>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {today.employee && (
        <div className="grid lg:grid-cols-3 gap-6">
          <Panel title="Monthly Paid Leave" className="lg:col-span-1">
            <div className="p-5 space-y-3">
              {balances.length === 0 ? <p className="text-sm text-slate-500">No leave balance yet.</p> : balances.map((b) => {
                const entitled = Number(b.entitled) || 0;
                const used = Number(b.used) || 0;
                const left = b.remaining != null ? Number(b.remaining) : Math.max(0, entitled - used);
                return (
                  <div key={b.leave_type}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="font-medium text-slate-700">Paid Leave</span>
                      <span className="text-slate-500">{left} remaining / {entitled} entitled</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-blue-500" style={{ width: `${Math.min(100, (used / Math.max(1, entitled)) * 100)}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {monthText(b.period_month || b.leave_year)} · Used {used} · Entitled {entitled}{b.is_override ? " (custom)" : " (default)"}
                    </p>
                    {Number(b.reserved) > 0 && <p className="text-[11px] text-amber-600 mt-0.5">{b.reserved} day(s) pending approval · {b.available ?? left} available</p>}
                  </div>
                );
              })}
              <p className="text-xs text-slate-400 pt-2 border-t border-slate-100">Paid leave is month-wise and resets on the 1st of every month. Unused days lapse at month end — no carry-forward. Default: IT team 0, others 1 per month.</p>
            </div>
          </Panel>

          <Panel title={`This Month (${currentMonth()})`} className="lg:col-span-2">
            {summary ? (
              <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Present", value: summary.present_days, cls: "text-green-600" },
                  { label: "Paid leave", value: summary.leave_days, cls: "text-amber-600" },
                  { label: "LWP", value: summary.lwp_days, cls: "text-red-600" },
                  { label: "Payable days", value: summary.payable_days, cls: "text-blue-600" },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                    <p className={`text-2xl font-bold mt-1 ${s.cls}`}>{s.value}</p>
                  </div>
                ))}
                <p className="col-span-2 sm:col-span-4 text-xs text-slate-400">Working days this month: {summary.working_days} · Late arrivals: {summary.late_count} · Absent: {summary.absent_days}</p>
              </div>
            ) : <p className="text-sm text-slate-500 p-5">No summary available.</p>}
          </Panel>
        </div>
      )}

      {today.employee && (
        <Panel
          title="My Attendance History"
          action={<input type="month" value={historyMonth} onChange={(e) => setHistoryMonth(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />}
        >
          {history.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <CalendarDays size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm">No attendance records for this month.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Date", "Status", "In", "Out", "Worked", "Break", "Late", "Source", "Remark"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>{history.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">{fmtDate(r.attendance_date)}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.status === "present" ? "bg-green-100 text-green-700" : r.status === "leave" ? "bg-amber-100 text-amber-700" : r.status === "holiday" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>{r.status}</span></td>
                    <td className="px-4 py-3">{r.check_in?.slice(0, 5) || "—"}</td>
                    <td className="px-4 py-3">{r.check_out?.slice(0, 5) || "—"}</td>
                    <td className="px-4 py-3">{minutesText(r.worked_minutes)}</td>
                    <td className="px-4 py-3">{Number(r.break_minutes) > 0 ? minutesText(r.break_minutes) : "—"}</td>
                    <td className="px-4 py-3">{Number(r.late_minutes) > 0 ? <span className="text-red-600">{minutesText(r.late_minutes)}</span> : "—"}</td>
                    <td className="px-4 py-3 text-slate-500 capitalize">{r.source || "manual"}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-48 truncate" title={r.remark || ""}>{r.remark || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      <Modal open={correctionOpen} onClose={() => setCorrectionOpen(false)} title="Request Attendance Correction">
        <form onSubmit={submitCorrection} className="space-y-4">
          <p className="text-sm text-slate-500">Use this if you forgot to punch in/out. Only past and today's dates are allowed. Your Team Leader → HR will review it.</p>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
            <input required type="date" max={istToday()} value={correction.attendance_date} onChange={(e) => setCorrection({ ...correction, attendance_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Correct Check In</label>
              <input type="time" value={correction.requested_check_in} onChange={(e) => setCorrection({ ...correction, requested_check_in: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Correct Check Out</label>
              <input type="time" value={correction.requested_check_out} onChange={(e) => setCorrection({ ...correction, requested_check_out: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Reason *</label>
            <textarea required rows={3} value={correction.reason} onChange={(e) => setCorrection({ ...correction, reason: e.target.value })} placeholder="e.g. Forgot to punch out before leaving" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          {correctionMsg && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{correctionMsg}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setCorrectionOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy || (!correction.requested_check_in && !correction.requested_check_out)} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{busy ? "Submitting..." : "Submit Request"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
