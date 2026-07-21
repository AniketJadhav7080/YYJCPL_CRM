"use client";

import { useState, useEffect } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import Modal from "@/components/Modal";
import { useCrud } from "@/lib/useCrud";
import { Calendar, Clock, DollarSign, Plus } from "lucide-react";

interface Employee {
  id: string; employee_code: string | null; full_name: string; email: string | null;
  phone: string | null; department: string | null; designation: string | null;
  joining_date: string | null; monthly_salary: number | null; status: string;
}

const columns: Column<Employee>[] = [
  { key: "employee_code", label: "Code" }, { key: "full_name", label: "Name" },
  { key: "email", label: "Email" }, { key: "department", label: "Dept" },
  { key: "designation", label: "Designation" }, { key: "status", label: "Status" },
];

const defaultForm = { employee_code: "", full_name: "", email: "", phone: "", department: "", designation: "", joining_date: "", monthly_salary: "", status: "active" as const };

export default function HRMSPage() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Employee>("employees", ["full_name", "email", "department", "designation"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);

  const [activeTab, setActiveTab] = useState("employees");
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [payrolls, setPayrolls] = useState<any[]>([]);
  const [subModal, setSubModal] = useState(false);
  const [subModalType, setSubModalType] = useState("");
  const [subForm, setSubForm] = useState<any>({});
  const [submittingSub, setSubmittingSub] = useState(false);
  const [employees, setEmployees] = useState<{ id: string; full_name: string }[]>([]);

  const empMap = employees.reduce((acc: any, e) => { acc[e.id] = e.full_name; return acc; }, {} as Record<string, string>);

  useEffect(() => {
    supabase.from("employees").select("id, full_name").then(({ data: d }) => { if (d) setEmployees(d); });
  }, []);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Employee) => { setEditing(item); setForm({ employee_code: item.employee_code || "", full_name: item.full_name, email: item.email || "", phone: item.phone || "", department: item.department || "", designation: item.designation || "", joining_date: item.joining_date || "", monthly_salary: item.monthly_salary?.toString() || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const payload = { employee_code: form.employee_code || null, full_name: form.full_name, email: form.email || null, phone: form.phone || null, department: form.department || null, designation: form.designation || null, joining_date: form.joining_date || null, monthly_salary: form.monthly_salary ? parseFloat(form.monthly_salary) : null, status: form.status };
    const { error } = editing ? await supabase.from("employees").update(payload).eq("id", editing.id) : await supabase.from("employees").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Employee) => { if (await remove(item.id)) fetch(searchQuery); };

  const loadTab = async (tab: string) => {
    setActiveTab(tab);
    if (tab === "attendance") { const { data: d } = await supabase.from("employee_attendance").select("*").order("attendance_date", { ascending: false }).limit(50); if (d) setAttendance(d); }
    if (tab === "leaves") { const { data: d } = await supabase.from("employee_leaves").select("*").order("created_at", { ascending: false }); if (d) setLeaves(d); }
    if (tab === "payroll") { const { data: d } = await supabase.from("payroll").select("*").order("year", { ascending: false }); if (d) setPayrolls(d); }
    supabase.from("employees").select("id, full_name").then(({ data: d }) => { if (d) setEmployees(d); });
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSub(true);
    const { error } = await supabase.from(subModalType).insert([subForm]);
    if (error) { setSubmittingSub(false); return; }
    setSubmittingSub(false);
    setSubModal(false); setSubForm({}); loadTab(subModalType === "employee_attendance" ? "attendance" : subModalType === "employee_leaves" ? "leaves" : "payroll");
  };

  return (
    <div>
      <div className="flex gap-3 mb-6">
        <button onClick={() => setActiveTab("employees")} className={`px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "employees" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}>Employees</button>
        <button onClick={() => loadTab("attendance")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "attendance" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><Calendar size={15} /> Attendance</button>
        <button onClick={() => loadTab("leaves")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "leaves" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><Clock size={15} /> Leaves</button>
        <button onClick={() => loadTab("payroll")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "payroll" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><DollarSign size={15} /> Payroll</button>
      </div>

      {activeTab === "attendance" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Attendance</h2>
            <button onClick={() => { setSubModal(true); setSubModalType("employee_attendance"); setSubForm({ employee_id: "", attendance_date: new Date().toISOString().split("T")[0], status: "present" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Mark Attendance</button>
          </div>
          {attendance.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No attendance records.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Date", "Status", "Check In", "Check Out"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{attendance.map((a: any) => (
                  <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{empMap[a.employee_id] || a.employee_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3">{new Date(a.attendance_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${a.status === "present" ? "bg-green-100 text-green-700" : a.status === "absent" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>{a.status}</span></td>
                    <td className="px-4 py-3">{a.check_in || "—"}</td>
                    <td className="px-4 py-3">{a.check_out || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "leaves" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Leave Management</h2>
            <button onClick={() => { setSubModal(true); setSubModalType("employee_leaves"); setSubForm({ employee_id: "", leave_type: "sick", from_date: "", to_date: "", reason: "", status: "pending" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Apply Leave</button>
          </div>
          {leaves.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No leave records.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Type", "From", "To", "Reason", "Status"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{leaves.map((l: any) => (
                  <tr key={l.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{empMap[l.employee_id] || l.employee_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3 capitalize">{l.leave_type}</td>
                    <td className="px-4 py-3">{new Date(l.from_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3">{new Date(l.to_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-slate-500">{l.reason || "—"}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === "approved" ? "bg-green-100 text-green-700" : l.status === "rejected" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>{l.status}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "payroll" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Payroll</h2>
            <button onClick={() => { setSubModal(true); setSubModalType("payroll"); setSubForm({ employee_id: "", month: new Date().getMonth() + 1, year: new Date().getFullYear(), basic: "", allowances: "0", deductions: "0", net_salary: "", status: "generated" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Generate Payroll</button>
          </div>
          {payrolls.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No payroll records.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Period", "Basic", "Allowances", "Deductions", "Net Salary", "Status"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{payrolls.map((p: any) => (
                  <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{empMap[p.employee_id] || p.employee_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3">{p.month}/{p.year}</td>
                    <td className="px-4 py-3">₹{Number(p.basic).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">₹{Number(p.allowances).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">₹{Number(p.deductions).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 font-semibold">₹{Number(p.net_salary).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${p.status === "generated" ? "bg-blue-100 text-blue-700" : p.status === "paid" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>{p.status}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "employees" && (
        <DataTable title="Employee Management" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by name, email, department..." onEdit={openEdit} onDelete={handleDelete} />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Employee" : "Add Employee"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label><input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee Code</label><input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Department</label><input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Designation</label><input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Joining Date</label><input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Monthly Salary</label><input type="number" value={form.monthly_salary} onChange={(e) => setForm({ ...form, monthly_salary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Add Employee"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={subModal} onClose={() => { setSubModal(false); setSubForm({}); }} title={`Add ${subModalType.replace("employee_", "").replace("_", " ")}`}>
        <form onSubmit={handleSubSubmit} className="space-y-4">
          {subModalType === "employee_attendance" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label><select required value={subForm.employee_id || ""} onChange={(e) => setSubForm({ ...subForm, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Employee</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" required value={subForm.attendance_date || ""} onChange={(e) => setSubForm({ ...subForm, attendance_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "present"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="present">Present</option><option value="absent">Absent</option><option value="half_day">Half Day</option><option value="leave">Leave</option></select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Check In</label><input type="time" value={subForm.check_in || ""} onChange={(e) => setSubForm({ ...subForm, check_in: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Check Out</label><input type="time" value={subForm.check_out || ""} onChange={(e) => setSubForm({ ...subForm, check_out: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModalType === "employee_leaves" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label><select required value={subForm.employee_id || ""} onChange={(e) => setSubForm({ ...subForm, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Employee</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Leave Type</label><select value={subForm.leave_type || "sick"} onChange={(e) => setSubForm({ ...subForm, leave_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="sick">Sick Leave</option><option value="casual">Casual Leave</option><option value="earned">Earned Leave</option><option value="other">Other</option></select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">From *</label><input type="date" required value={subForm.from_date || ""} onChange={(e) => setSubForm({ ...subForm, from_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">To *</label><input type="date" required value={subForm.to_date || ""} onChange={(e) => setSubForm({ ...subForm, to_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Reason</label><textarea value={subForm.reason || ""} onChange={(e) => setSubForm({ ...subForm, reason: e.target.value })} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "pending"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
            </div>
          )}
          {subModalType === "payroll" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label><select required value={subForm.employee_id || ""} onChange={(e) => setSubForm({ ...subForm, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Employee</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Month</label><input type="number" min="1" max="12" value={subForm.month || ""} onChange={(e) => setSubForm({ ...subForm, month: parseInt(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Year</label><input type="number" value={subForm.year || ""} onChange={(e) => setSubForm({ ...subForm, year: parseInt(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Basic</label><input type="number" value={subForm.basic || ""} onChange={(e) => setSubForm({ ...subForm, basic: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Allowances</label><input type="number" value={subForm.allowances || ""} onChange={(e) => setSubForm({ ...subForm, allowances: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Deductions</label><input type="number" value={subForm.deductions || ""} onChange={(e) => setSubForm({ ...subForm, deductions: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Net Salary</label><input type="number" value={subForm.net_salary || ""} onChange={(e) => setSubForm({ ...subForm, net_salary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => { setSubModal(false); setSubForm({}); }} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submittingSub} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submittingSub ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
