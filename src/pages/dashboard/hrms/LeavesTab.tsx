import { useCallback, useEffect, useState } from "react";
import { Plus, Check, X, Wallet, CalendarRange, Pencil, Trash2 } from "lucide-react";
import Panel from "../../../components/Panel";
import Modal from "../../../components/Modal";
import Avatar from "../../../components/Avatar";
import { api, fmtDate, loadEmployees, currentMonth, type Employee } from "../../../lib/attendanceApi";
import { useAuth } from "../../../contexts/AuthContext";

interface LeaveBalance {
  leave_type: string; entitled: number; used: number; leave_year: string;
  period_month?: string; remaining?: number; reserved?: number; available?: number;
  is_override?: boolean; default_days?: number; note?: string | null;
}
interface Leave {
  id: string; employee_id: string; leave_type: string; from_date: string; to_date: string;
  reason: string | null; status: string; days: number | null; leave_year: string | null;
  team_leader_id: string | null; team_leader_status: string | null; created_at: string;
}

function uiType(t: string | null | undefined) {
  const v = String(t || "").toLowerCase();
  if (v === "holiday") return "holiday";
  if (v === "unpaid" || v === "lwp") return "unpaid";
  return "paid";
}
function typeLabel(t: string | null | undefined) {
  const v = uiType(t);
  if (v === "holiday") return "Holiday";
  if (v === "unpaid") return "Unpaid Leave (LWP)";
  return "Paid Leave";
}
function monthText(m: string | null | undefined) {
  const s = String(m || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(s)) return s || "—";
  const [y, mo] = s.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function LeavesTab({ isHr }: { isHr: boolean }) {
  const { role } = useAuth();
  // The client asked for edit/delete on leave records for HR and the Owner.
  const canManage = role === "super_admin" || role === "hr_manager";
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [pending, setPending] = useState<Leave[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [balanceMonth, setBalanceMonth] = useState(currentMonth());
  const [balanceEmp, setBalanceEmp] = useState("");
  const [balanceLoaded, setBalanceLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [form, setForm] = useState({ employee_id: "", leave_type: "paid", from_date: "", to_date: "", reason: "" });
  const [filterEmp, setFilterEmp] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [editLeave, setEditLeave] = useState<Leave | null>(null);
  const [editForm, setEditForm] = useState({ leave_type: "paid", from_date: "", to_date: "", reason: "", status: "pending" });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const empName = (id: string) => employees.find((e) => e.id === id)?.full_name || "Employee";
  const empPhoto = (id: string) => employees.find((e) => e.id === id)?.photo_url || null;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [l, p] = await Promise.all([
        api<{ data: Leave[] }>("/api/attendance/leaves"),
        api<{ data: { leaves: Leave[] } }>("/api/attendance/pending-approvals"),
      ]);
      setLeaves(l.data || []);
      setPending(p.data?.leaves || []);
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  const loadBalances = useCallback(async () => {
    if (!isHr && !employees.length) return;
    const target = isHr ? balanceEmp : "";
    if (isHr && !target) { setBalances([]); setBalanceLoaded(false); return; }
    try {
      const q = target ? `?employee_id=${target}&month=${balanceMonth}` : `?month=${balanceMonth}`;
      const res = await api<{ data: LeaveBalance[]; year: string }>(`/api/attendance/leave-balances${q}`);
      setBalances(res.data || []);
      setBalanceLoaded(true);
    } catch (e: any) { setError(e.message); }
  }, [isHr, balanceEmp, balanceMonth, employees.length]);

  useEffect(() => { loadEmployees().then(setEmployees).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadBalances(); }, [loadBalances]);

  const openApply = () => {
    setForm({ employee_id: isHr ? (balanceEmp || "") : "", leave_type: "paid", from_date: "", to_date: "", reason: "" });
    setOpen(true); setError(null); setNotice(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const res = await api<{ data: Leave }>("/api/attendance/leaves", { method: "POST", body: JSON.stringify(form) });
      setOpen(false);
      setNotice(`Leave request submitted (${res.data?.days ?? "—"} working day(s)). ${form.employee_id && isHr ? "" : "Your Team Leader / HR will review it."}`);
      await load();
      if (isHr) { setBalanceEmp(form.employee_id); await loadBalances(); }
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  const review = async (id: string, action: "accept" | "reject") => {
    setReviewing(id);
    try {
      await api(`/api/attendance/leaves/${id}/review`, { method: "POST", body: JSON.stringify({ action }) });
      setNotice(`Leave ${action === "accept" ? "approved" : "rejected"}.`);
      await load();
      await loadBalances();
    } catch (e: any) { setError(e.message); }
    setReviewing(null);
  };

  const filtered = leaves.filter((l) =>
    (!filterEmp || l.employee_id === filterEmp) && (!filterStatus || l.status === filterStatus)
  );

  const openEdit = (l: Leave) => {
    setEditLeave(l);
    setEditForm({
      leave_type: uiType(l.leave_type),
      from_date: String(l.from_date).slice(0, 10),
      to_date: String(l.to_date).slice(0, 10),
      reason: l.reason || "",
      status: l.status,
    });
    setNotice(null); setError(null);
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLeave) return;
    setSavingEdit(true); setError(null);
    try {
      await api(`/api/attendance/leaves/${editLeave.id}`, { method: "PATCH", body: JSON.stringify(editForm) });
      setNotice("Leave record updated.");
      setEditLeave(null);
      await load();
      await loadBalances();
    } catch (err: any) { setError(err.message); }
    setSavingEdit(false);
  };

  const removeLeave = async (l: Leave) => {
    if (!confirm(`Delete the ${typeLabel(l.leave_type)} record for ${empName(l.employee_id)} (${fmtDate(l.from_date)} → ${fmtDate(l.to_date)})? Approved paid days will be returned to the employee's balance.`)) return;
    setDeletingId(l.id); setError(null);
    try {
      await api(`/api/attendance/leaves/${l.id}`, { method: "DELETE" });
      setNotice("Leave record deleted.");
      await load();
      await loadBalances();
    } catch (err: any) { setError(err.message); }
    setDeletingId(null);
  };

  return (
    <div className="space-y-6">
      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {notice && <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}

      <div className="grid lg:grid-cols-3 gap-6">
        <Panel title="Monthly Paid Leave" className="lg:col-span-1">
          <div className="p-5 space-y-3">
            <input type="month" value={balanceMonth} onChange={(e) => { if (e.target.value) setBalanceMonth(e.target.value); }} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            {isHr && (
              <select value={balanceEmp} onChange={(e) => setBalanceEmp(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select employee</option>
                {employees.filter((e) => e.status === "active").map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            )}
            {isHr && !balanceEmp ? <p className="text-sm text-slate-500 py-2">Choose an employee to view their balance.</p> : !balanceLoaded ? <p className="text-sm text-slate-500 py-2">Loading balance...</p> : balances.length === 0 ? <p className="text-sm text-slate-500 py-2">No leave balance for this month.</p> : balances.map((b) => {
              const entitled = Number(b.entitled) || 0;
              const used = Number(b.used) || 0;
              const left = b.remaining != null ? Number(b.remaining) : Math.max(0, entitled - used);
              const available = b.available != null ? Number(b.available) : left;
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
                  {Number(b.reserved) > 0 && <p className="text-[11px] text-amber-600 mt-0.5">{b.reserved} day(s) pending approval · {available} available to apply</p>}
                </div>
              );
            })}
            <div className="flex items-start gap-2 pt-2 border-t border-slate-100 text-xs text-slate-400"><Wallet size={13} className="mt-0.5 shrink-0" /> Paid leave is month-wise and resets on the 1st. Unused days lapse at month end (no carry-forward). Default: IT team 0, others 1 per month; HR/Owner can change the quota in Settings.</div>
          </div>
        </Panel>

        <Panel
          title={`Approval Queue (${pending.length})`}
          className="lg:col-span-2"
          action={<button onClick={openApply} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Apply Leave</button>}
        >
          {pending.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <Check size={32} className="mx-auto text-green-300 mb-2" />
              <p className="text-sm">Nothing awaiting your approval.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pending.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={empPhoto(l.employee_id)} name={empName(l.employee_id)} size={32} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{empName(l.employee_id)}</p>
                      <p className="text-xs text-slate-500">{typeLabel(l.leave_type)} · {fmtDate(l.from_date)} → {fmtDate(l.to_date)} · {l.days ?? "—"} day(s){l.reason ? ` · ${l.reason}` : ""}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => review(l.id, "accept")} disabled={reviewing === l.id} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50 transition cursor-pointer"><Check size={13} /> Approve</button>
                    <button onClick={() => review(l.id, "reject")} disabled={reviewing === l.id} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition cursor-pointer"><X size={13} /> Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title={`Leave Records (${filtered.length})`}>
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200 bg-slate-50/50">
          {isHr && (
            <select value={filterEmp} onChange={(e) => setFilterEmp(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 max-w-52">
              <option value="">All employees</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          )}
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
          {(filterEmp || filterStatus) && <button onClick={() => { setFilterEmp(""); setFilterStatus(""); }} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">Clear</button>}
          <span className="text-xs text-slate-500 ml-auto">{filtered.length} of {leaves.length}</span>
        </div>
        {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : filtered.length === 0 ? (
          <div className="text-center py-10 text-slate-500"><CalendarRange size={32} className="mx-auto text-slate-300 mb-2" /><p className="text-sm">No leave records.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-100">{["Employee", "Type", "From", "To", "Days", "Reason", "Approval", "Status", ...(canManage ? ["Actions"] : [])].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{filtered.map((l) => (
                <tr key={l.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar src={empPhoto(l.employee_id)} name={empName(l.employee_id)} size={28} /><span className="font-medium whitespace-nowrap">{empName(l.employee_id)}</span></div></td>
                  <td className="px-4 py-3">{typeLabel(l.leave_type)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(l.from_date)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(l.to_date)}</td>
                  <td className="px-4 py-3">{l.days ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-52 truncate" title={l.reason || ""}>{l.reason || "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{l.team_leader_id ? `TL: ${l.team_leader_status?.replace(/_/g, " ") || "pending"}` : "Direct to HR"}</td>
                  <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === "approved" ? "bg-green-100 text-green-700" : l.status === "rejected" ? "bg-red-100 text-red-700" : l.status === "cancelled" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-700"}`}>{l.status}</span></td>
                  {canManage && (
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(l)} className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer" title="Edit leave"><Pencil size={14} /></button>
                        <button onClick={() => removeLeave(l)} disabled={deletingId === l.id} className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-40" title="Delete leave"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal open={open} onClose={() => setOpen(false)} title="Apply for Leave">
        <form onSubmit={submit} className="space-y-4">
          {isHr && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select employee</option>
                {employees.filter((e) => e.status === "active").map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Leave Type</label>
            <select value={form.leave_type} onChange={(e) => setForm({ ...form, leave_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="paid">Paid Leave (monthly quota)</option>
              <option value="unpaid">Unpaid Leave (LWP)</option>
            </select>
            <p className="text-xs text-slate-400 mt-1">Paid Leave uses the employee's monthly quota (IT: 0 by default, others: 1 by default). Unpaid leave is deducted as LWP.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">From *</label>
              <input required type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value, to_date: form.to_date && form.to_date < e.target.value ? e.target.value : form.to_date })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">To *</label>
              <input required type="date" min={form.from_date} value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Reason</label>
            <textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <p className="text-xs text-slate-400">Weekly offs (as per department) and holidays inside the range are not counted as leave days. A request spanning two months is checked against each month's quota.</p>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Submitting..." : "Submit Request"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editLeave} onClose={() => setEditLeave(null)} title="Edit Leave Record">
        <form onSubmit={submitEdit} className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700">
            <span className="font-medium">{editLeave ? empName(editLeave.employee_id) : ""}</span>
            <span className="text-slate-400"> · changing approved leave adjusts the balance automatically.</span>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Leave Type</label>
            <select value={editForm.leave_type} onChange={(e) => setEditForm({ ...editForm, leave_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="paid">Paid Leave</option>
              <option value="unpaid">Unpaid Leave (LWP)</option>
              {editForm.leave_type === "holiday" && <option value="holiday">Holiday</option>}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">From *</label>
              <input required type="date" value={editForm.from_date} onChange={(e) => setEditForm({ ...editForm, from_date: e.target.value, to_date: editForm.to_date && editForm.to_date < e.target.value ? e.target.value : editForm.to_date })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">To *</label>
              <input required type="date" min={editForm.from_date} value={editForm.to_date} onChange={(e) => setEditForm({ ...editForm, to_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Reason</label>
            <textarea rows={3} value={editForm.reason} onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setEditLeave(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingEdit} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{savingEdit ? "Saving..." : "Save Changes"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
