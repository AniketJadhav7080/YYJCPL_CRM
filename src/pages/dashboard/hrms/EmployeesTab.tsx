import { useEffect, useState } from "react";
import DataTable, { type Column } from "../../../components/DataTable";
import Modal from "../../../components/Modal";
import Avatar from "../../../components/Avatar";
import { useCrud } from "../../../lib/useCrud";
import { api, EMPLOYEE_DEPARTMENTS, currentMonth } from "../../../lib/attendanceApi";
import { Upload, X } from "lucide-react";

interface Employee {
  id: string; employee_code: string | null; full_name: string; email: string | null;
  phone: string | null; department: string | null; designation: string | null;
  joining_date: string | null; monthly_salary: number | null; status: string;
  photo_url: string | null; team_leader_id: string | null; user_id: string | null;
}

const defaultForm = {
  employee_code: "", full_name: "", email: "", phone: "", department: "", designation: "",
  joining_date: "", monthly_salary: "", status: "active" as string, photo_url: "", team_leader_id: "", user_id: "",
};

export default function EmployeesTab() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Employee>("employees", ["full_name", "email", "department", "designation"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [allProfiles, setAllProfiles] = useState<any[]>([]);
  const [leaveInfo, setLeaveInfo] = useState<any | null>(null);

  useEffect(() => {
    supabase.from("employees").select("id, full_name, photo_url, status").order("full_name", { ascending: true }).limit(1000)
      .then(({ data: d }: any) => { if (d) setAllEmployees(d); }, () => {});
    supabase.from("profiles").select("id, full_name, email, role").order("full_name", { ascending: true }).limit(1000)
      .then(({ data: d }: any) => { if (d) setAllProfiles(d); }, () => {});
  }, [supabase]);

  const leaderName = (id: string | null) => (id && allEmployees.find((e) => e.id === id)?.full_name) || "—";

  const columns: Column<Employee>[] = [
    { key: "employee_code", label: "Code" },
    { key: "full_name", label: "Name", render: (e) => (
      <div className="flex items-center gap-2.5">
        <Avatar src={e.photo_url} name={e.full_name} size={32} />
        <span className="font-medium">{e.full_name}</span>
      </div>
    ) },
    { key: "email", label: "Email" },
    { key: "department", label: "Dept" },
    { key: "designation", label: "Designation" },
    { key: "team_leader_id", label: "Team Leader", render: (e) => leaderName(e.team_leader_id) },
    { key: "status", label: "Status" },
  ];

  const openAdd = () => { setEditing(null); setForm(defaultForm); setLeaveInfo(null); setModalOpen(true); setFormError(null); };
  const openEdit = (item: Employee) => {
    setEditing(item);
    setLeaveInfo(null);
    api<{ data: any[] }>(`/api/attendance/leave-entitlements?month=${currentMonth()}&employee_id=${item.id}`)
      .then((r) => setLeaveInfo(r.data?.[0] || null))
      .catch(() => setLeaveInfo(null));
    setForm({
      employee_code: item.employee_code || "", full_name: item.full_name, email: item.email || "",
      phone: item.phone || "", department: item.department || "", designation: item.designation || "",
      joining_date: item.joining_date ? String(item.joining_date).slice(0, 10) : "",
      monthly_salary: item.monthly_salary != null ? String(item.monthly_salary) : "",
      status: item.status, photo_url: item.photo_url || "", team_leader_id: item.team_leader_id || "",
      user_id: item.user_id || "",
    });
    setModalOpen(true); setFormError(null);
  };

  const uploadPhoto = async (file: File) => {
    const fileExt = (file.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "jpg";
    const fileName = `emp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const { data: upData, error } = await supabase.storage.from("employee_photos").upload(fileName, file);
    if (error) { setFormError(error.message); return; }
    const storedUrl = (upData as any)?.url || `/api/upload/${fileName}`;
    setForm((f) => ({ ...f, photo_url: storedUrl }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null); setSubmitting(true);
    const payload = {
      employee_code: form.employee_code || null,
      full_name: form.full_name,
      email: form.email || null,
      photo_url: form.photo_url || null,
      phone: form.phone || null,
      department: form.department || null,
      designation: form.designation || null,
      joining_date: form.joining_date || null,
      monthly_salary: form.monthly_salary ? parseFloat(form.monthly_salary) : null,
      status: form.status,
      team_leader_id: form.team_leader_id || null,
      user_id: form.user_id || null,
    };
    const { data: saved, error } = editing
      ? await supabase.from("employees").update(payload).eq("id", editing.id)
      : await supabase.from("employees").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    const empId = editing?.id ?? saved?.id ?? saved?.data?.id;
    if (empId && form.photo_url) {
      const { data: emp } = await supabase.from("employees").select("id, user_id, email, photo_url").eq("id", empId).single();
      if (emp) {
        const { data: profs } = await supabase.from("profiles").select("id, email, full_name");
        const match = (profs || []).find((p: any) =>
          (emp.user_id && p.id === emp.user_id) ||
          (emp.email && String(p.email || "").toLowerCase() === String(emp.email || "").toLowerCase())
        );
        if (match) await supabase.from("profiles").update({ avatar_url: emp.photo_url || null }).eq("id", match.id);
      }
    }
    setSubmitting(false); setModalOpen(false);
    await fetch(searchQuery);
    supabase.from("employees").select("id, full_name, photo_url, status").order("full_name", { ascending: true }).limit(1000)
      .then(({ data: d }: any) => { if (d) setAllEmployees(d); }, () => {});
  };

  const handleDelete = async (item: Employee) => {
    const ok = await remove(item.id);
    if (ok) {
      supabase.from("employees").select("id, full_name, photo_url, status").order("full_name", { ascending: true }).limit(1000)
        .then(({ data: d }: any) => { if (d) setAllEmployees(d); }, () => {});
    }
  };

  const leaders = allEmployees.filter((e) => e.id !== editing?.id);

  return (
    <>
      <DataTable
        title={`Employee Management (${data.length})`}
        columns={columns}
        data={data}
        loading={loading}
        onAdd={openAdd}
        searchQuery={searchQuery}
        onSearchChange={search}
        searchPlaceholder="Search by name, email, department..."
        onEdit={openEdit}
        onDelete={handleDelete}
      />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Employee" : "Add Employee"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Photo</label>
              <div className="flex items-center gap-4">
                <Avatar src={form.photo_url || null} name={form.full_name} size={56} />
                {form.photo_url ? (
                  <button type="button" onClick={() => setForm({ ...form, photo_url: "" })} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800 font-medium cursor-pointer"><X size={14} /> Remove</button>
                ) : (
                  <label className="flex items-center gap-2 border-2 border-dashed border-slate-300 rounded-lg px-4 py-2.5 cursor-pointer hover:border-blue-400 transition">
                    <Upload size={16} className="text-slate-400" /><span className="text-sm text-slate-500">Upload photo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(f); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            </div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee Code</label><input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
              <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select department</option>
                {form.department && !EMPLOYEE_DEPARTMENTS.includes(form.department) && <option value={form.department}>{form.department} (current)</option>}
                {EMPLOYEE_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Designation</label><input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Team Leader</label>
              <select value={form.team_leader_id} onChange={(e) => setForm({ ...form, team_leader_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">None (HR approves directly)</option>
                {leaders.filter((e) => e.status === "active" || e.id === form.team_leader_id).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
              <p className="text-xs text-slate-400 mt-1">Used for leave / correction approval. Optional.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Linked Login</label>
              <select value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Not linked</option>
                {allProfiles.map((p: any) => <option key={p.id} value={p.id}>{p.full_name}{p.email ? ` · ${p.email}` : ""}{p.role ? ` (${p.role})` : ""}</option>)}
              </select>
              <p className="text-xs text-slate-400 mt-1">Required before the employee can punch attendance.</p>
            </div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Joining Date</label><input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Monthly Salary</label><input type="number" value={form.monthly_salary} onChange={(e) => setForm({ ...form, monthly_salary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {editing && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-700">Employee profile · Monthly Paid Leave ({currentMonth()})</p>
              {leaveInfo ? (
                <>
                  <p>
                    Entitled <span className="font-semibold text-slate-800">{Number(leaveInfo.entitled)}</span> ·
                    Used <span className="font-semibold text-amber-700">{Number(leaveInfo.used)}</span> ·
                    Remaining <span className="font-semibold text-green-700">{Number(leaveInfo.remaining)}</span>
                    {leaveInfo.is_override ? " · Custom quota set by HR/Owner" : " · Default quota"}
                  </p>
                  <p>Weekly off: {leaveInfo.weekly_off_label || (leaveInfo.is_it ? "Saturday + Sunday" : "Sunday only")}{leaveInfo.is_it ? " · Flexible timing (IT Department)" : ""} · Paid leave resets monthly; unused days lapse.</p>
                </>
              ) : <p className="text-slate-400">Loading paid leave details...</p>}
              <p className="text-[11px] text-slate-400">Change the monthly quota in HRMS → Settings → Monthly Paid Leave Entitlements. Change the weekly off in HRMS → Settings → Weekly Off.</p>
            </div>
          )}
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Add Employee"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
