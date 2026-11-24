import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Plus, Pencil, IndianRupee, Download } from "lucide-react";
import Panel from "../../../components/Panel";
import Avatar from "../../../components/Avatar";
import Modal from "../../../components/Modal";
import { api, currentMonth, downloadRowsCsv, downloadRowsExcel } from "../../../lib/attendanceApi";

interface PayrollRow {
  id?: string;
  basic?: string | number;
  allowances?: string | number;
  deductions?: string | number;
  net_salary?: string | number;
  status?: string;
}

const STATUSES = [
  { value: "generated", label: "Draft" },
  { value: "paid", label: "Paid" },
  { value: "on_hold", label: "On hold" },
];

const emptyForm = {
  basic: "",
  allowances: "",
  deductions: "",
  net_salary: "",
  status: "generated",
  reason: "",
};

export default function PayrollTab() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async (m = month) => {
    setLoading(true);
    try {
      const res = await api<{ data: any[] }>(`/api/attendance/payroll-summary?month=${m}`);
      setRows(res.data || []);
      setError(null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [month]);

  useEffect(() => { load(month); }, [month, load]);

  // The "Monthly Salary" column should reflect what HR entered in payroll. When
  // no payroll amount has been saved yet, fall back to the employee's stored
  // monthly salary instead of showing a misleading zero.
  const salaryOf = (row: any): number => {
    const basic = Number(row?.payroll?.basic);
    if (Number.isFinite(basic) && basic > 0) return basic;
    const stored = Number(row?.monthly_salary);
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  };

  const openEditor = (row: any) => {
    const p: PayrollRow = row.payroll || {};
    const stored = Number(row.monthly_salary);
    const hasSalary = Number.isFinite(stored) && stored > 0;
    // A generated/placeholder row can exist with all amounts at zero. In that
    // case prefill from the employee's Monthly Salary so editing doesn't start
    // at zero and then save over the real figure.
    const emptyRow = [p.basic, p.allowances, p.deductions, p.net_salary].every((v) => !Number(v));
    const basic = emptyRow
      ? (hasSalary ? String(stored) : "")
      : (p.basic != null ? String(Number(p.basic)) : "");
    const allowances = emptyRow ? "" : (p.allowances != null ? String(Number(p.allowances)) : "");
    const deductions = emptyRow ? "" : (p.deductions != null ? String(Number(p.deductions)) : "");
    const net = emptyRow
      ? (basic ? String(Math.max(0, Number(basic) + Number(allowances || 0) - Number(deductions || 0))) : "")
      : (p.net_salary != null ? String(Number(p.net_salary)) : "");
    setEditing(row);
    setNotice(null);
    setForm({
      basic,
      allowances,
      deductions,
      net_salary: net,
      status: p.status || "generated",
      reason: "",
    });
  };

  const setAmount = (field: "basic" | "allowances" | "deductions" | "net_salary", value: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field !== "net_salary") {
        const n = (v: string) => (v === "" ? 0 : Number(v) || 0);
        next.net_salary = String(Math.max(0, n(next.basic) + n(next.allowances) - n(next.deductions)));
      }
      return next;
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      await api("/api/attendance/payroll/save", {
        method: "POST",
        body: JSON.stringify({
          employee_id: editing.employee_id,
          month,
          basic: form.basic || 0,
          allowances: form.allowances || 0,
          deductions: form.deductions || 0,
          net_salary: form.net_salary || 0,
          status: form.status,
          reason: form.reason || null,
        }),
      });
      setNotice(`Payroll saved for ${editing.employee_name}.`);
      setEditing(null);
      await load(month);
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  const totals = rows.reduce((acc, r) => {
    acc.payable += Number(r.payable_days) || 0;
    acc.absent += Number(r.absent_days) || 0;
    acc.lwp += Number(r.lwp_days) || 0;
    return acc;
  }, { payable: 0, absent: 0, lwp: 0 });

  const exportRows = () => rows.map((r) => {
    const p = r.payroll || {};
    return {
      Month: month,
      Employee: r.employee_name || "",
      Department: r.department || "",
      Designation: r.designation || "",
      Present: Number(r.present_days) || 0,
      "Paid Leave": Number(r.leave_days) || 0,
      LWP: Number(r.lwp_days) || 0,
      Absent: Number(r.absent_days) || 0,
      "Payable Days": Number(r.payable_days) || 0,
      "Attendance %": Number(r.attendance_percent) || 0,
      "Missing Check-outs": Number(r.missing_checkout_days) || 0,
      "Monthly Salary": salaryOf(r),
      Basic: Number(p.basic) || 0,
      Allowances: Number(p.allowances) || 0,
      Deductions: Number(p.deductions) || 0,
      "Net Salary": Number(p.net_salary) || 0,
      Status: p.status || "not_entered",
      Flags: (r.flags || []).join("; "),
    };
  });
  const exportPayrollCsv = () => downloadRowsCsv(`payroll-${month}.csv`, exportRows());
  const exportPayrollExcel = () => downloadRowsExcel(`payroll-${month}.xls`, exportRows());

  return (
    <>
      <Panel
        title="Payroll — Manual Entry"
        action={<>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500" />
          <button onClick={exportPayrollCsv} disabled={!rows.length} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium disabled:opacity-40 cursor-pointer"><Download size={13} /> CSV</button>
          <button onClick={exportPayrollExcel} disabled={!rows.length} className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-800 font-medium disabled:opacity-40 cursor-pointer"><Download size={13} /> Excel</button>
          <button onClick={() => load(month)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer" title="Refresh"><RefreshCw size={14} /></button>
        </>}
      >
        {error && <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
        {notice && <div className="mx-5 mt-4 bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm">{notice}</div>}
        <div className="px-5 pt-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-800">
            <strong>Payroll is entered manually.</strong> Attendance days are shown for reference only. HR/Accounts must add or edit the salary amounts for each employee. Nothing is calculated or deducted automatically, and closing a month does not create payroll.
          </div>
        </div>
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200 bg-slate-50/50 mt-4">
            <span className="text-xs text-slate-500">{rows.length} employees</span>
            <span className="text-xs text-slate-500">Total payable: <strong className="text-slate-700">{totals.payable}</strong> days</span>
            <span className="text-xs text-slate-500">Absent: <strong className="text-red-600">{totals.absent}</strong></span>
            <span className="text-xs text-slate-500">LWP: <strong className="text-red-600">{totals.lwp}</strong></span>
          </div>
        )}
        {loading ? <p className="text-sm text-slate-500 p-5">Loading...</p> : rows.length === 0 ? (
          <div className="text-center py-12 text-slate-500"><IndianRupee size={34} className="mx-auto text-slate-300 mb-2" /><p className="text-sm">No attendance data for this month.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-100">{["Employee", "Present", "Paid Leave", "LWP", "Absent", "Payable Days", "Flags", "Monthly Salary", "Payroll", "Action"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{rows.map((r) => {
                const p: PayrollRow | null = r.payroll || null;
                return (
                  <tr key={r.employee_id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar src={r.photo_url} name={r.employee_name} size={28} /><div><p className="font-medium whitespace-nowrap">{r.employee_name}</p><p className="text-[11px] text-slate-400">{r.designation || "—"}{r.department ? ` · ${r.department}` : ""}</p></div></div></td>
                    <td className="px-4 py-3 text-green-600 font-medium">{r.present_days}</td>
                    <td className="px-4 py-3 text-amber-600">{r.leave_days}</td>
                    <td className="px-4 py-3 text-red-600">{r.lwp_days}</td>
                    <td className="px-4 py-3 text-red-600">{r.absent_days}</td>
                    <td className="px-4 py-3 font-semibold">{r.payable_days}</td>
                    <td className="px-4 py-3 text-xs">{r.flags?.length ? <span className="text-amber-700">{r.flags.join(" · ")}</span> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-4 py-3">₹{salaryOf(r).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">{p ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${p.status === "paid" ? "bg-green-100 text-green-700" : p.status === "on_hold" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}`}>{STATUSES.find((s) => s.value === p.status)?.label || p.status} · ₹{(Number(p.net_salary) || 0).toLocaleString("en-IN")}</span> : <span className="text-xs text-slate-400">Not entered</span>}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => openEditor(r)} className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 cursor-pointer">
                        {p ? <><Pencil size={12} /> Edit</> : <><Plus size={12} /> Add</>}
                      </button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Payroll — ${editing?.employee_name || ""}`}>
        <form onSubmit={save} className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-600">
            Attendance for {month}: {editing?.present_days ?? 0} present · {editing?.leave_days ?? 0} paid leave · {editing?.lwp_days ?? 0} LWP · {editing?.payable_days ?? 0} payable days.
            {Number(editing?.monthly_salary) > 0 && <> · Employee monthly salary: ₹{Number(editing.monthly_salary).toLocaleString("en-IN")}</>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Basic</label><input type="number" min="0" step="0.01" value={form.basic} onChange={(e) => setAmount("basic", e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Allowances</label><input type="number" min="0" step="0.01" value={form.allowances} onChange={(e) => setAmount("allowances", e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Deductions</label><input type="number" min="0" step="0.01" value={form.deductions} onChange={(e) => setAmount("deductions", e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Net Salary</label><input type="number" min="0" step="0.01" value={form.net_salary} onChange={(e) => setAmount("net_salary", e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Note</label><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Optional" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{saving ? "Saving..." : "Save Payroll"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
