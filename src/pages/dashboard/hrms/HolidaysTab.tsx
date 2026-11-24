import { useEffect, useState } from "react";
import { Plus, Trash2, CalendarDays } from "lucide-react";
import Panel from "../../../components/Panel";
import Modal from "../../../components/Modal";
import { api, fmtDate, istToday } from "../../../lib/attendanceApi";

interface Holiday {
  id: string;
  name: string;
  holiday_date: string;
  description: string | null;
}

export default function HolidaysTab({ isHr }: { isHr: boolean }) {
  const [rows, setRows] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", holiday_date: "", description: "" });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ data: Holiday[] }>("/api/holidays?order=holiday_date&dir=asc&limit=1000");
      setRows((res.data || []).sort((a, b) => String(a.holiday_date).localeCompare(String(b.holiday_date))));
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      await api("/api/holidays", { method: "POST", body: JSON.stringify({ ...form, description: form.description || null }) });
      setOpen(false);
      setForm({ name: "", holiday_date: "", description: "" });
      await load();
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  const remove = async (row: Holiday) => {
    if (!confirm(`Delete holiday "${row.name}"?`)) return;
    try {
      await api(`/api/holidays/${row.id}`, { method: "DELETE" });
      await load();
    } catch (e: any) { setError(e.message); }
  };

  const today = istToday();
  const upcoming = rows.filter((r) => String(r.holiday_date) >= today);
  const past = rows.filter((r) => String(r.holiday_date) < today);

  return (
    <Panel
      title={`Holiday Calendar (${rows.length})`}
      action={isHr ? <button onClick={() => { setOpen(true); setError(null); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Holiday</button> : undefined}
    >
      {error && <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      <div className="p-5">
        <p className="text-sm text-slate-500 mb-4">Only the dates listed here are treated as holidays. Weekly offs (Saturday and Sunday by default) are configured in Settings.</p>
        {loading ? <p className="text-sm text-slate-500">Loading...</p> : rows.length === 0 ? (
          <div className="text-center py-10 text-slate-500">
            <CalendarDays size={36} className="mx-auto text-slate-300 mb-2" />
            <p className="text-sm">No holidays added yet. Use "Add Holiday" to build the calendar.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {[{ label: "Upcoming", list: upcoming }, { label: "Past", list: past.slice().reverse() }].map((group) => group.list.length > 0 && (
              <div key={group.label}>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{group.label} ({group.list.length})</h4>
                <div className="space-y-2">
                  {group.list.map((h) => (
                    <div key={h.id} className="flex items-center justify-between bg-white rounded-lg px-4 py-2.5 border border-slate-200">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <CalendarDays size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-800">{h.name}</p>
                          <p className="text-xs text-slate-500">{fmtDate(h.holiday_date)}{h.description ? ` · ${h.description}` : ""}</p>
                        </div>
                      </div>
                      {isHr && <button onClick={() => remove(h)} title="Delete holiday" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition cursor-pointer"><Trash2 size={15} /></button>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add Holiday">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Holiday Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Diwali" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
            <input required type="date" value={form.holiday_date} onChange={(e) => setForm({ ...form, holiday_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Saving..." : "Add Holiday"}</button>
          </div>
        </form>
      </Modal>
    </Panel>
  );
}
