import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import Panel from "../../components/Panel";
import { useCrud } from "../../lib/useCrud";
import { Calendar, FileText, Plus } from "lucide-react";

interface Placement {
  id: string; candidate_id: string; client_id: string; designation: string | null;
  joining_date: string | null; contract_start: string | null; contract_end: string | null;
  monthly_salary: number | null; billing_rate: number | null; status: string;
}

const columns: Column<any>[] = [
  { key: "candidate_name", label: "Candidate" }, { key: "client_name", label: "Client" },
  { key: "designation", label: "Designation" },
  { key: "joining_date", label: "Joined", render: (p) => p.joining_date ? new Date(p.joining_date).toLocaleDateString() : "—" },
  { key: "monthly_salary", label: "Salary", render: (p) => p.monthly_salary ? `₹${p.monthly_salary.toLocaleString("en-IN")}` : "—" },
  { key: "status", label: "Status" },
];

const defaultForm = { candidate_id: "", client_id: "", designation: "", joining_date: "", contract_start: "", contract_end: "", monthly_salary: "", billing_rate: "", status: "active" as const };

export default function StaffingPage() {
  const { pathname } = useLocation();
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Placement>("placements", ["designation", "status"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Placement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [resolvedData, setResolvedData] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<{ id: string; full_name: string }[]>([]);
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);

  const cMap = candidates.reduce((acc: any, c) => { acc[c.id] = c.full_name; return acc; }, {} as Record<string, string>);
  const clMap = clients.reduce((acc: any, c) => { acc[c.id] = c.company_name; return acc; }, {} as Record<string, string>);

  useEffect(() => {
    setResolvedData(data.map((p: any) => ({ ...p, candidate_name: cMap[p.candidate_id] || p.candidate_id?.slice(0, 8), client_name: clMap[p.client_id] || p.client_id?.slice(0, 8) })));
  }, [data, candidates, clients]);

  useEffect(() => {
    supabase.from("candidates").select("id, full_name").then(({ data: d }) => { if (d) setCandidates(d); }, () => {});
    supabase.from("clients").select("id, company_name").then(({ data: d }) => { if (d) setClients(d); }, () => {});
  }, [pathname]);

  const [activeTab, setActiveTab] = useState("placements");
  const [attendance, setAttendance] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [subModal, setSubModal] = useState(false);
  const [subModalType, setSubModalType] = useState("");
  const [subForm, setSubForm] = useState<any>({});
  const [subFormError, setSubFormError] = useState<string | null>(null);
  const [submittingSub, setSubmittingSub] = useState(false);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Placement) => { setEditing(item); setForm({ candidate_id: item.candidate_id, client_id: item.client_id, designation: item.designation || "", joining_date: item.joining_date || "", contract_start: item.contract_start || "", contract_end: item.contract_end || "", monthly_salary: item.monthly_salary?.toString() || "", billing_rate: item.billing_rate?.toString() || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null); setSubmitting(true);
    const payload = { ...form, designation: form.designation || null, joining_date: form.joining_date || null, contract_start: form.contract_start || null, contract_end: form.contract_end || null, monthly_salary: form.monthly_salary ? parseFloat(form.monthly_salary) : null, billing_rate: form.billing_rate ? parseFloat(form.billing_rate) : null };
    const { error } = editing ? await supabase.from("placements").update(payload).eq("id", editing.id) : await supabase.from("placements").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false); setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Placement) => { await remove(item.id); };

  const loadTab = async (tab: string) => {
    setActiveTab(tab);
    try {
      if (tab === "attendance") { const { data: d } = await supabase.from("staff_attendance").select("*").order("attendance_date", { ascending: false }).limit(50); if (d) setAttendance(d); }
      if (tab === "invoices") { const { data: d } = await supabase.from("invoices").select("*").order("created_at", { ascending: false }); if (d) setInvoices(d); }
    } catch (err) { console.error("Failed to load tab:", err); }
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmittingSub(true); setSubFormError(null);
    const table = subModalType === "attendance" ? "staff_attendance" : "invoices";
    let payload: any = { ...subForm };
    if (table === "invoices") {
      if (!payload.client_id) { setSubFormError("Please select a client"); setSubmittingSub(false); return; }
      const amount = parseFloat(payload.amount);
      if (isNaN(amount)) { setSubFormError("Please enter a valid amount"); setSubmittingSub(false); return; }
      payload = { ...payload, amount, tax_amount: 0, total: amount };
    } else {
      if (!payload.placement_id) { setSubFormError("Please select a placement"); setSubmittingSub(false); return; }
    }
    const { error } = await supabase.from(table).insert([payload]);
    if (error) { setSubFormError(error.message); setSubmittingSub(false); return; }
    setSubmittingSub(false); setSubModal(false); setSubForm({}); setSubFormError(null); loadTab(subModalType);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-3">
          <button onClick={() => setActiveTab("placements")} className={`px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "placements" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}>Placements</button>
          <button onClick={() => loadTab("attendance")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "attendance" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><Calendar size={15} /> Attendance</button>
          <button onClick={() => loadTab("invoices")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "invoices" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><FileText size={15} /> Invoices</button>
        </div>
      </div>
      {activeTab === "attendance" && (
        <Panel
          title="Staff Attendance"
          action={<button onClick={() => { setSubModal(true); setSubModalType("attendance"); setSubForm({ placement_id: "", attendance_date: new Date().toISOString().split("T")[0], status: "present" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Mark</button>}
        >
          {attendance.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No records.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Placement", "Date", "Status", "In", "Out"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{attendance.map((a: any) => (
                  <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{a.placement_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3">{new Date(a.attendance_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${a.status === "present" ? "bg-green-100 text-green-700" : a.status === "absent" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>{a.status}</span></td>
                    <td className="px-4 py-3">{a.check_in || "—"}</td>
                    <td className="px-4 py-3">{a.check_out || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      {activeTab === "invoices" && (
        <Panel
          title="Invoices"
          action={<button onClick={() => { setSubModal(true); setSubModalType("invoices"); setSubForm({ client_id: "", invoice_number: `INV-${Date.now()}`, placement_id: "", amount: "", status: "draft" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> New Invoice</button>}
        >
          {invoices.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No invoices.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["#", "Placement", "Amount", "Status", "Date"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{inv.invoice_number}</td>
                    <td className="px-4 py-3">{inv.placement_id?.slice(0, 8) || "—"}</td>
                    <td className="px-4 py-3 font-semibold">₹{(Number(inv.amount ?? inv.total) || 0).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${inv.status === "paid" ? "bg-green-100 text-green-700" : inv.status === "overdue" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>{inv.status}</span></td>
                    <td className="px-4 py-3">{new Date(inv.invoice_date || inv.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      {activeTab === "placements" && <DataTable title="Staffing Management" columns={columns} data={resolvedData} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by designation, status..." onEdit={openEdit} onDelete={handleDelete} />}
      <div className="flex items-center justify-between mt-10 px-4">
        <img src="/logo.png" alt="YYJCPL" className="h-28 w-auto" />
        <img src="/logo_2.png" alt="IT Solutions" className="h-28 w-auto" />
        <img src="/logo_3.png" alt="Job Searchers" className="h-28 w-auto" />
      </div>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Placement" : "Add Placement"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Candidate *</label><select required value={form.candidate_id} onChange={(e) => setForm({ ...form, candidate_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Candidate</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Client *</label><select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Designation</label><input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Joining Date</label><input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Contract Start</label><input type="date" value={form.contract_start} onChange={(e) => setForm({ ...form, contract_start: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Contract End</label><input type="date" value={form.contract_end} onChange={(e) => setForm({ ...form, contract_end: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Monthly Salary</label><input type="number" value={form.monthly_salary} onChange={(e) => setForm({ ...form, monthly_salary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Billing Rate</label><input type="number" value={form.billing_rate} onChange={(e) => setForm({ ...form, billing_rate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Save Placement"}</button>
          </div>
        </form>
      </Modal>
      <Modal open={subModal} onClose={() => { setSubModal(false); setSubForm({}); setSubFormError(null); }} title={`Add ${subModalType}`}>
        <form onSubmit={handleSubSubmit} className="space-y-4">
          {subFormError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{subFormError}</div>}
          {subModalType === "attendance" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Placement *</label><select required value={subForm.placement_id || ""} onChange={(e) => setSubForm({ ...subForm, placement_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Placement</option>{data.map((p: any) => <option key={p.id} value={p.id}>{p.designation || p.id.slice(0, 8)}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" required value={subForm.attendance_date || ""} onChange={(e) => setSubForm({ ...subForm, attendance_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "present"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="present">Present</option><option value="absent">Absent</option><option value="half_day">Half Day</option></select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Check In</label><input type="time" value={subForm.check_in || ""} onChange={(e) => setSubForm({ ...subForm, check_in: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Check Out</label><input type="time" value={subForm.check_out || ""} onChange={(e) => setSubForm({ ...subForm, check_out: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModalType === "invoices" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Client *</label><select required value={subForm.client_id || ""} onChange={(e) => setSubForm({ ...subForm, client_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Invoice # *</label><input required value={subForm.invoice_number || ""} onChange={(e) => setSubForm({ ...subForm, invoice_number: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Placement</label><select value={subForm.placement_id || ""} onChange={(e) => setSubForm({ ...subForm, placement_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Placement</option>{data.map((p: any) => <option key={p.id} value={p.id}>{p.designation || p.id.slice(0, 8)}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required value={subForm.amount || ""} onChange={(e) => setSubForm({ ...subForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "draft"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="draft">Draft</option><option value="sent">Sent</option><option value="paid">Paid</option></select></div>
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
