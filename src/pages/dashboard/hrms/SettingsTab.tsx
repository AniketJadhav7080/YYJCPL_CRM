import { useCallback, useEffect, useState } from "react";
import { Save, RotateCcw, Wallet } from "lucide-react";
import Panel from "../../../components/Panel";
import Avatar from "../../../components/Avatar";
import { api, currentMonth } from "../../../lib/attendanceApi";

interface Policy {
  paid_leave_per_month: number; it_paid_leave_per_month: number;
  standard_weekly_off: string; it_weekly_off: string;
}
interface Settings {
  office_start: string; office_end: string; grace_minutes: number;
  financial_year_start_month: number; monthly_lock_enabled: boolean;
  half_day_enabled: boolean; overtime_enabled: boolean;
  policy?: Policy;
}
interface EntitlementRow {
  employee_id: string; full_name: string; department: string | null; designation: string | null;
  photo_url: string | null; month: string; is_it: boolean;
  entitled: number; used: number; remaining: number; reserved: number; available: number;
  is_override: boolean; default_days: number; note: string | null;
}

export default function SettingsTab() {
  const [form, setForm] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ data: Settings }>("/api/attendance/settings").then((r) => setForm(r.data)).catch((e) => setError(e.message));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true); setError(null); setSaved(false);
    try {
      await api("/api/attendance/settings", { method: "PATCH", body: JSON.stringify(form) });
      setSaved(true);
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  if (!form) return <Panel title="Attendance Settings">{error ? <p className="text-sm text-red-600 p-5">{error}</p> : <p className="text-sm text-slate-500 p-5">Loading...</p>}</Panel>;

  return (
    <div className="space-y-6">
      <Panel title="Attendance Settings">
        <form onSubmit={save} className="p-5 grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Office Start</label>
            <input type="time" value={form.office_start?.slice(0, 5) || "10:00"} onChange={(e) => setForm({ ...form, office_start: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Office End</label>
            <input type="time" value={form.office_end?.slice(0, 5) || "19:00"} onChange={(e) => setForm({ ...form, office_end: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Grace Period (minutes)</label>
            <input type="number" min={0} value={form.grace_minutes} onChange={(e) => setForm({ ...form, grace_minutes: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 md:col-span-2">
            <input type="checkbox" checked={form.monthly_lock_enabled} onChange={(e) => setForm({ ...form, monthly_lock_enabled: e.target.checked })} className="w-4 h-4" />
            Allow HR to close (lock) a month after review
          </label>
          <div className="md:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-600">Weekly off &amp; leave policy (fixed)</p>
            <p>• IT Department: Saturday + Sunday off, flexible timing, {form.policy?.it_paid_leave_per_month ?? 0} paid leave / month by default.</p>
            <p>• All other employees: Sunday off (Saturday working), office hours above, {form.policy?.paid_leave_per_month ?? 1} paid leave / month by default.</p>
            <p>Paid leave is month-wise and resets on the 1st of every month. Unused days lapse at month end — no carry-forward.</p>
          </div>
          <div className="md:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
            Company policy: no half-day and no overtime. These are disabled and cannot be switched on.
          </div>
          {error && <div className="md:col-span-2 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          {saved && <div className="md:col-span-2 bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">Settings saved.</div>}
          <div className="md:col-span-2 flex justify-end">
            <button type="submit" disabled={saving} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"><Save size={15} /> {saving ? "Saving..." : "Save Settings"}</button>
          </div>
        </form>
      </Panel>

      <WeeklyOffPanel />

      <MonthlyEntitlementsPanel />
    </div>
  );
}

interface WeeklyOffRow {
  employee_id: string; full_name: string; department: string | null; designation: string | null;
  photo_url: string | null; is_it: boolean;
  weekly_off_days: string; weekly_off_label: string;
  weekly_off_custom: boolean; weekly_off_effective_from: string | null;
  default_weekly_off_days: string; default_weekly_off_label: string;
}

function WeeklyOffPanel() {
  const [rows, setRows] = useState<WeeklyOffRow[]>([]);
  const [today, setToday] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api<{ data: WeeklyOffRow[]; today: string }>("/api/attendance/weekly-off");
      const list = res.data || [];
      setRows(list);
      setToday(res.today || "");
      const next: Record<string, string> = {};
      list.forEach((r) => { next[r.employee_id] = r.weekly_off_days; });
      setDrafts(next);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveRow = async (row: WeeklyOffRow) => {
    const value = drafts[row.employee_id];
    if (value === undefined || value === row.weekly_off_days) return;
    setBusyId(row.employee_id); setError(null); setNotice(null);
    try {
      const res = await api<{ data: WeeklyOffRow }>("/api/attendance/weekly-off", {
        method: "PUT",
        body: JSON.stringify({ employee_id: row.employee_id, off_days: value }),
      });
      const updated = res.data;
      setRows((prev) => prev.map((r) => (r.employee_id === row.employee_id ? { ...r, ...updated } : r)));
      setDrafts((prev) => ({ ...prev, [row.employee_id]: updated.weekly_off_days }));
      const eff = updated.weekly_off_effective_from ? ` from ${updated.weekly_off_effective_from}` : "";
      setNotice(`${row.full_name}'s weekly off set to ${updated.weekly_off_label}${eff} onward.`);
    } catch (e: any) { setError(e.message); }
    setBusyId(null);
  };

  return (
    <Panel title="Weekly Off">
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/50 text-xs text-slate-500">
        <span>Default: IT Department = Saturday + Sunday, all other employees = Sunday only. Each employee can be changed here — a change applies from the date you save it onward (today: <span className="font-medium text-slate-700">{today || "—"}</span>); earlier attendance is not changed. IT flexible timing is unchanged.</span>
      </div>
      {error && <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {notice && <div className="mx-5 mt-4 bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}
      {loading ? <p className="text-sm text-slate-500 p-5">Loading employees...</p> : rows.length === 0 ? <p className="text-sm text-slate-500 p-5">No active employees found.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {["Employee", "Department", "Weekly Off", "Applies From", "Action"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const draft = drafts[r.employee_id] ?? r.weekly_off_days;
                const changed = draft !== r.weekly_off_days;
                const busy = busyId === r.employee_id;
                return (
                  <tr key={r.employee_id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={r.photo_url} name={r.full_name} size={28} />
                        <div>
                          <span className="font-medium whitespace-nowrap">{r.full_name}</span>
                          {r.is_it && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">IT · flexible timing</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.department || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <select
                          value={draft}
                          onChange={(e) => setDrafts((prev) => ({ ...prev, [r.employee_id]: e.target.value }))}
                          className="px-2 py-1.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        >
                          <option value="0">Sunday only</option>
                          <option value="0,6">Saturday + Sunday</option>
                        </select>
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-slate-100 text-slate-600">
                          {r.weekly_off_custom ? "Custom" : `Default`}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 text-xs">
                      {r.weekly_off_custom && r.weekly_off_effective_from ? r.weekly_off_effective_from : "Department default"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => saveRow(r)}
                        disabled={busy || !changed}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 transition cursor-pointer"
                      >
                        <Save size={12} /> {busy ? "Saving..." : "Save"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function defaultDraft(row: EntitlementRow) {
  return { paid_days: String(row.entitled), note: row.note || "" };
}

function MonthlyEntitlementsPanel() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<EntitlementRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { paid_days: string; note: string }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (m: string) => {
    setLoading(true); setError(null);
    try {
      const res = await api<{ data: EntitlementRow[] }>(`/api/attendance/leave-entitlements?month=${m}`);
      const list = res.data || [];
      setRows(list);
      const next: Record<string, { paid_days: string; note: string }> = {};
      list.forEach((r) => { next[r.employee_id] = defaultDraft(r); });
      setDrafts(next);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  useEffect(() => { load(month); }, [month, load]);

  const applyRow = (row: EntitlementRow) => {
    setRows((prev) => prev.map((r) => (r.employee_id === row.employee_id ? { ...r, ...row } : r)));
    setDrafts((prev) => ({ ...prev, [row.employee_id]: defaultDraft({ ...row, ...row }) }));
  };

  const saveRow = async (row: EntitlementRow) => {
    const draft = drafts[row.employee_id];
    if (!draft) return;
    if (draft.paid_days === "" || Number.isNaN(Number(draft.paid_days)) || Number(draft.paid_days) < 0) {
      setError("Enter a valid paid leave quota (0 or more).");
      return;
    }
    setBusyId(row.employee_id); setError(null); setNotice(null);
    try {
      const res = await api<{ data: EntitlementRow }>("/api/attendance/leave-entitlements", {
        method: "PUT",
        body: JSON.stringify({ employee_id: row.employee_id, month, paid_days: Number(draft.paid_days), note: draft.note }),
      });
      applyRow(res.data);
      setNotice(`${row.full_name}'s paid leave quota for ${month} saved.`);
    } catch (e: any) { setError(e.message); }
    setBusyId(null);
  };

  const resetRow = async (row: EntitlementRow) => {
    setBusyId(row.employee_id); setError(null); setNotice(null);
    try {
      const res = await api<{ data: EntitlementRow }>("/api/attendance/leave-entitlements", {
        method: "PUT",
        body: JSON.stringify({ employee_id: row.employee_id, month, reset: true }),
      });
      applyRow(res.data);
      setNotice(`${row.full_name}'s quota for ${month} reset to the default.`);
    } catch (e: any) { setError(e.message); }
    setBusyId(null);
  };

  return (
    <Panel
      title="Monthly Paid Leave Entitlements"
      action={
        <input type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />
      }
    >
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/50 text-xs text-slate-500 flex items-center gap-2">
        <Wallet size={14} />
        <span>Set the paid leave quota per employee for <span className="font-medium text-slate-700">{month}</span>. Blank/default = IT 0, others 1. Unused days lapse at month end.</span>
      </div>
      {error && <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {notice && <div className="mx-5 mt-4 bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}
      {loading ? <p className="text-sm text-slate-500 p-5">Loading employees...</p> : rows.length === 0 ? <p className="text-sm text-slate-500 p-5">No active employees found.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {["Employee", "Department", "Monthly Quota", "Used", "Remaining", "Note", "Action"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const draft = drafts[r.employee_id] || defaultDraft(r);
                const busy = busyId === r.employee_id;
                return (
                  <tr key={r.employee_id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={r.photo_url} name={r.full_name} size={28} />
                        <span className="font-medium whitespace-nowrap">{r.full_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.department || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number" min={0} max={31} step="0.5"
                          value={draft.paid_days}
                          onChange={(e) => setDrafts((prev) => ({ ...prev, [r.employee_id]: { ...draft, paid_days: e.target.value } }))}
                          className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-slate-100 text-slate-600">
                          {r.is_override ? "Custom" : `Default ${r.default_days}`}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-amber-600">{r.used}</td>
                    <td className="px-4 py-3 font-medium text-slate-700">{r.remaining}</td>
                    <td className="px-4 py-3">
                      <input
                        value={draft.note}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [r.employee_id]: { ...draft, note: e.target.value } }))}
                        placeholder="Optional note"
                        className="w-40 px-2 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => saveRow(r)} disabled={busy} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">
                          <Save size={12} /> {busy ? "Saving..." : "Save"}
                        </button>
                        {r.is_override && (
                          <button type="button" onClick={() => resetRow(r)} disabled={busy} title="Reset to department default" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition cursor-pointer">
                            <RotateCcw size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
