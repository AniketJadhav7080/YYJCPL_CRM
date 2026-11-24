import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import Panel from "../../components/Panel";
import { useCrud } from "../../lib/useCrud";
import { Users, GraduationCap, Plus } from "lucide-react";

interface Franchise {
  id: string; franchise_name: string; owner_name: string | null; email: string | null;
  phone: string | null; city: string | null; commission_rate: number | null; status: string;
}

const columns: Column<Franchise>[] = [
  { key: "franchise_name", label: "Franchise" }, { key: "owner_name", label: "Owner" },
  { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "city", label: "City" },
  { key: "commission_rate", label: "Commission", render: (f) => f.commission_rate ? `${f.commission_rate}%` : "—" },
  { key: "status", label: "Status" },
];

const defaultForm = { franchise_name: "", owner_name: "", email: "", phone: "", city: "", state: "", commission_rate: "", status: "active" as const };

export default function FranchisePage() {
  const { pathname } = useLocation();
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Franchise>("franchises", ["franchise_name", "owner_name", "city"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Franchise | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [activeTab, setActiveTab] = useState("franchises");
  const [leads, setLeads] = useState<any[]>([]);
  const [trainings, setTrainings] = useState<any[]>([]);
  const [subModal, setSubModal] = useState(false);
  const [subModalType, setSubModalType] = useState("");
  const [subForm, setSubForm] = useState<any>({});
  const [subFormError, setSubFormError] = useState<string | null>(null);
  const [submittingSub, setSubmittingSub] = useState(false);
  const [franchises, setFranchises] = useState<{ id: string; franchise_name: string }[]>([]);

  useEffect(() => { supabase.from("franchises").select("id, franchise_name").then(({ data: d }) => { if (d) setFranchises(d); }, () => {}); }, [pathname]);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Franchise) => { setEditing(item); setForm({ franchise_name: item.franchise_name, owner_name: item.owner_name || "", email: item.email || "", phone: item.phone || "", city: item.city || "", state: (item as any).state || "", commission_rate: item.commission_rate?.toString() || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null); setSubmitting(true);
    const payload = { franchise_name: form.franchise_name, owner_name: form.owner_name || null, email: form.email || null, phone: form.phone || null, city: form.city || null, state: form.state || null, commission_rate: form.commission_rate ? parseFloat(form.commission_rate) : null, status: form.status };
    const { error } = editing ? await supabase.from("franchises").update(payload).eq("id", editing.id) : await supabase.from("franchises").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false); setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Franchise) => { await remove(item.id); };

  const loadTab = async (tab: string) => {
    setActiveTab(tab);
    try {
      if (tab === "leads") { const { data: d } = await supabase.from("franchise_leads").select("*").order("created_at", { ascending: false }); if (d) setLeads(d); }
      if (tab === "training") { const { data: d } = await supabase.from("franchise_trainings").select("*").order("created_at", { ascending: false }); if (d) setTrainings(d); }
    } catch (err) { console.error("Failed to load tab:", err); }
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmittingSub(true); setSubFormError(null);
    const table = subModalType === "leads" ? "franchise_leads" : "franchise_trainings";
    const { error } = await supabase.from(table).insert([subForm]);
    if (error) { setSubFormError(error.message); setSubmittingSub(false); return; }
    setSubmittingSub(false); setSubModal(false); setSubForm({}); setSubFormError(null); loadTab(subModalType);
  };

  return (
    <div>
      <div className="flex gap-3 mb-6">
        <button onClick={() => setActiveTab("franchises")} className={`px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "franchises" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}>Franchises</button>
        <button onClick={() => loadTab("leads")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "leads" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><Users size={15} /> Leads</button>
        <button onClick={() => loadTab("training")} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === "training" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"}`}><GraduationCap size={15} /> Training</button>
      </div>
      {activeTab === "leads" && (
        <Panel
          title="Franchise Leads"
          action={<button onClick={() => { setSubModal(true); setSubModalType("leads"); setSubForm({ franchise_id: "", lead_name: "", contact: "", status: "new" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Lead</button>}
        >
          {leads.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No leads.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Name", "Contact", "Status", "Date"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{leads.map((l: any) => (
                  <tr key={l.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{l.lead_name}</td>
                    <td className="px-4 py-3">{l.contact || "—"}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === "new" ? "bg-purple-100 text-purple-700" : l.status === "qualified" ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700"}`}>{l.status}</span></td>
                    <td className="px-4 py-3">{new Date(l.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      {activeTab === "training" && (
        <Panel
          title="Training Programs"
          action={<button onClick={() => { setSubModal(true); setSubModalType("training"); setSubForm({ franchise_id: "", training_name: "", description: "", scheduled_date: "" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Training</button>}
        >
          {trainings.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No training programs.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Training", "Description", "Scheduled", "Completed"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{trainings.map((t: any) => (
                  <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{t.training_name}</td>
                    <td className="px-4 py-3 text-slate-500">{t.description || "—"}</td>
                    <td className="px-4 py-3">{t.scheduled_date ? new Date(t.scheduled_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3">{t.completed ? <span className="text-green-600 font-medium">Yes</span> : <span className="text-yellow-600">No</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      {activeTab === "franchises" && <DataTable title="Franchise Panel" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by name, owner, city..." onEdit={openEdit} onDelete={handleDelete} />}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Franchise" : "Add Franchise"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Franchise Name *</label><input required value={form.franchise_name} onChange={(e) => setForm({ ...form, franchise_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Owner Name</label><input value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Commission (%)</label><input type="number" step="0.01" value={form.commission_rate} onChange={(e) => setForm({ ...form, commission_rate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Save Franchise"}</button>
          </div>
        </form>
      </Modal>
      <Modal open={subModal} onClose={() => { setSubModal(false); setSubForm({}); setSubFormError(null); }} title={`Add ${subModalType === "leads" ? "Franchise Lead" : "Training Program"}`}>
        <form onSubmit={handleSubSubmit} className="space-y-4">
          {subFormError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{subFormError}</div>}
          {subModalType === "leads" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Lead Name *</label><input required value={subForm.lead_name || ""} onChange={(e) => setSubForm({ ...subForm, lead_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Franchise *</label><select required value={subForm.franchise_id || ""} onChange={(e) => setSubForm({ ...subForm, franchise_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Franchise</option>{franchises.map((f) => <option key={f.id} value={f.id}>{f.franchise_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Contact</label><input value={subForm.contact || ""} onChange={(e) => setSubForm({ ...subForm, contact: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "new"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="new">New</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option></select></div>
            </div>
          )}
          {subModalType === "training" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Training Name *</label><input required value={subForm.training_name || ""} onChange={(e) => setSubForm({ ...subForm, training_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Franchise *</label><select required value={subForm.franchise_id || ""} onChange={(e) => setSubForm({ ...subForm, franchise_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Franchise</option>{franchises.map((f) => <option key={f.id} value={f.id}>{f.franchise_name}</option>)}</select></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Description</label><textarea value={subForm.description || ""} onChange={(e) => setSubForm({ ...subForm, description: e.target.value })} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Scheduled Date</label><input type="date" value={subForm.scheduled_date || ""} onChange={(e) => setSubForm({ ...subForm, scheduled_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={subForm.completed || false} onChange={(e) => setSubForm({ ...subForm, completed: e.target.checked })} className="rounded" /> Completed</label></div>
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
