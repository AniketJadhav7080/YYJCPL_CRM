import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import Panel from "../../../components/Panel";
import { api } from "../../../lib/attendanceApi";

interface Settings {
  office_start: string; office_end: string; grace_minutes: number;
  weekly_off: string; medical_leave_days: number; casual_leave_days: number;
  financial_year_start_month: number; monthly_lock_enabled: boolean;
  half_day_enabled: boolean; overtime_enabled: boolean;
}

const WEEKDAYS = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" },
  { value: 4, label: "Thu" }, { value: 5, label: "Fri" }, { value: 6, label: "Sat" }, { value: 0, label: "Sun" },
];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function SettingsTab() {
  const [form, setForm] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ data: Settings }>("/api/attendance/settings").then((r) => setForm(r.data)).catch((e) => setError(e.message));
  }, []);

  const off = new Set(String(form?.weekly_off || "").split(",").map(Number));

  const toggleDay = (d: number) => {
    if (!form) return;
    const next = new Set(off);
    if (next.has(d)) next.delete(d); else next.add(d);
    setForm({ ...form, weekly_off: [...next].sort().join(",") });
  };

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
          <p className="text-xs text-slate-400 mt-1">Late after {form.office_start?.slice(0, 5)} + {form.grace_minutes} min</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Financial Year Starts</label>
          <select value={form.financial_year_start_month} onChange={(e) => setForm({ ...form, financial_year_start_month: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-2">Weekly Off</label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((d) => (
              <button type="button" key={d.value} onClick={() => toggleDay(d.value)} className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition cursor-pointer ${off.has(d.value) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300"}`}>{d.label}</button>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">Selected days are treated as off. Attendance can still be marked manually by HR.</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Medical Leave / Year</label>
          <input type="number" min={0} step="0.5" value={form.medical_leave_days} onChange={(e) => setForm({ ...form, medical_leave_days: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Casual Leave / Year</label>
          <input type="number" min={0} step="0.5" value={form.casual_leave_days} onChange={(e) => setForm({ ...form, casual_leave_days: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 md:col-span-2">
          <input type="checkbox" checked={form.monthly_lock_enabled} onChange={(e) => setForm({ ...form, monthly_lock_enabled: e.target.checked })} className="w-4 h-4" />
          Allow HR to close (lock) a month after review
        </label>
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
  );
}
