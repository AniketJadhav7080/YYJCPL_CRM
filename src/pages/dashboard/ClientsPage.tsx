import { useState } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";
import { fileUrl } from "../../lib/supabase/client";
import { Plus, Phone, Calendar, FileText, Building2, Users, Upload, Target } from "lucide-react";
import CompanyTracker from "./crm/CompanyTracker";

interface Client {
  id: string; company_name: string; industry: string | null; website: string | null;
  gst_number: string | null; services: string | null; coordinator_name: string | null;
  coordinator_contact: string | null; assigned_person: string | null;
  address: string | null; city: string | null; state: string | null;
  country: string | null; status: string; created_at: string;
}

const columns: Column<Client>[] = [
  { key: "company_name", label: "Company" }, { key: "industry", label: "Industry" },
  { key: "services", label: "Services" }, { key: "coordinator_name", label: "Coordinator" },
  { key: "coordinator_contact", label: "Coordinator Contact" }, { key: "city", label: "City" },
  { key: "state", label: "State" }, { key: "assigned_person", label: "Assigned Person" },
  { key: "status", label: "Status", render: (c) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{c.status}</span> },
  { key: "created_at", label: "Created", render: (c) => new Date(c.created_at).toLocaleDateString() },
];

const defaultForm = { company_name: "", industry: "", website: "", gst_number: "", services: "", coordinator_name: "", coordinator_contact: "", assigned_person: "", address: "", city: "", state: "", country: "India", status: "active" as const };

export default function ClientsPage() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Client>("clients", ["company_name", "city", "industry", "services", "assigned_person"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<Client | null>(null);
  const [editing, setEditing] = useState<Client | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [tab, setTab] = useState("tracker");
  const [contacts, setContacts] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [followups, setFollowups] = useState<any[]>([]);
  const [clientDocs, setClientDocs] = useState<any[]>([]);
  const [linkedUsers, setLinkedUsers] = useState<any[]>([]);
  const [subModal, setSubModal] = useState<{ open: boolean; type: string }>({ open: false, type: "" });
  const [subForm, setSubForm] = useState<any>({});
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subFormError, setSubFormError] = useState<string | null>(null);
  const [subFile, setSubFile] = useState<File | null>(null);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Client) => { setEditing(item); setForm({ company_name: item.company_name, industry: item.industry || "", website: item.website || "", gst_number: item.gst_number || "", services: item.services || "", coordinator_name: item.coordinator_name || "", coordinator_contact: item.coordinator_contact || "", assigned_person: item.assigned_person || "", address: item.address || "", city: item.city || "", state: item.state || "", country: item.country || "India", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const { error } = editing ? await supabase.from("clients").update(form).eq("id", editing.id) : await supabase.from("clients").insert([form]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Client) => { await remove(item.id); };

  const fetchDetails = async (id: string) => {
    const safe = async (q: any) => { try { const r = await q; return r.data || []; } catch { return []; } };
    const [c, a, f, d, u] = await Promise.all([
      safe(supabase.from("client_contacts").select("*").eq("client_id", id)),
      safe(supabase.from("client_agreements").select("*").eq("client_id", id)),
      safe(supabase.from("client_followups").select("*").eq("client_id", id).order("created_at", { ascending: false })),
      safe(supabase.from("client_documents").select("*").eq("client_id", id)),
      safe(supabase.from("profiles").select("id, email, full_name, phone, role, is_active").eq("client_id", id)),
    ]);
    setContacts(Array.isArray(c) ? c : []); setAgreements(Array.isArray(a) ? a : []);
    setFollowups(Array.isArray(f) ? f : []); setClientDocs(Array.isArray(d) ? d : []);
    setLinkedUsers(Array.isArray(u) ? u : []);
  };

  const openDetail = async (item: Client) => {
    setSelected(item);
    setTab("tracker");
    setDetailOpen(true);
    await fetchDetails(item.id);
  };

  const addSubItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubFormError(null);
    setSubmittingSub(true);
    let uploadFileName = "";
    const table = subModal.type;
    if (!table) { setSubFormError("Invalid form type"); setSubmittingSub(false); return; }
    if (table === "client_documents" && subFile) {
      const fileExt = (subFile.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "file";
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
      const { data: upData, error: uploadError } = await supabase.storage.from("documents").upload(fileName, subFile);
      if (uploadError) { setSubFormError(uploadError.message); setSubmittingSub(false); return; }
      const storedName = String((upData as any)?.url || "").split("/").pop() || fileName;
      uploadFileName = storedName;
      subForm.file_url = (upData as any)?.url || supabase.storage.from("documents").getPublicUrl(fileName).data.publicUrl;
      subForm.file_type = fileExt;
    }
    if (table === "client_agreements" && subFile) {
      const fileExt = (subFile.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "file";
      const fileName = `agreement-${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
      const { data: upDataAgr, error: uploadError } = await supabase.storage.from("documents").upload(fileName, subFile);
      if (uploadError) { setSubFormError(uploadError.message); setSubmittingSub(false); return; }
      uploadFileName = String((upDataAgr as any)?.url || "").split("/").pop() || fileName;
      subForm.document_url = (upDataAgr as any)?.url || supabase.storage.from("documents").getPublicUrl(fileName).data.publicUrl;
      delete subForm.file_type;
    }
    const payload: any = { client_id: selected?.id, ...subForm };
    if (table === "client_followups") {
      payload.followup_date = subForm.followup_date || new Date().toISOString();
    } else {
      delete payload.followup_date;
    }
    const { error } = await supabase.from(table).insert([payload]);
    if (error) { if (uploadFileName) await supabase.storage.from("documents").remove([uploadFileName]); setSubFormError(error.message); setSubmittingSub(false); return; }
    setSubmittingSub(false);
    const id = selected?.id;
    setSubModal({ open: false, type: "" }); setSubForm({}); setSubFile(null); if (id) await fetchDetails(id);
  };

  return (
    <>
      <DataTable title="Client Management" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by name, city, industry, services..." onView={openDetail} onEdit={openEdit} onDelete={handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Client" : "Add Client"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Company Name *</label><input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Industry</label><input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Website</label><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">GST Number</label><input value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Services</label><input value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} placeholder="e.g. Recruitment, Staffing, IT Services" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Coordinator Name</label><input value={form.coordinator_name} onChange={(e) => setForm({ ...form, coordinator_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Coordinator Contact</label><input value={form.coordinator_contact} onChange={(e) => setForm({ ...form, coordinator_contact: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Assign Person</label><input value={form.assigned_person} onChange={(e) => setForm({ ...form, assigned_person: e.target.value })} placeholder="Type a person's name" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Address</label><textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">State</label><input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update Client" : "Save Client"}</button>
          </div>
        </form>
      </Modal>
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={selected?.company_name || "Client Details"} wide>
        {selected && (
          <div>
            <div className="grid grid-cols-3 gap-3 mb-5 text-sm bg-slate-50 rounded-lg p-4">
              <div><span className="text-slate-500">City:</span> <span className="font-medium">{selected.city || "—"}</span></div>
              <div><span className="text-slate-500">State:</span> <span className="font-medium">{selected.state || "—"}</span></div>
              <div><span className="text-slate-500">GST:</span> <span className="font-medium">{selected.gst_number || "—"}</span></div>
              <div><span className="text-slate-500">Industry:</span> <span className="font-medium">{selected.industry || "—"}</span></div>
              <div><span className="text-slate-500">Status:</span> <span className={`font-medium ${selected.status === "active" ? "text-green-600" : "text-red-600"}`}>{selected.status}</span></div>
              <div><span className="text-slate-500">Website:</span> <span className="font-medium">{selected.website ? <a href={/^https?:\/\//i.test(selected.website) ? selected.website : `https://${selected.website}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">{selected.website}</a> : "—"}</span></div>
              <div><span className="text-slate-500">Services:</span> <span className="font-medium">{selected.services || "—"}</span></div>
              <div><span className="text-slate-500">Coordinator:</span> <span className="font-medium">{selected.coordinator_name || "—"}</span></div>
              <div><span className="text-slate-500">Coordinator Contact:</span> <span className="font-medium">{selected.coordinator_contact || "—"}</span></div>
              <div><span className="text-slate-500">Assigned Person:</span> <span className="font-medium">{selected.assigned_person || "—"}</span></div>
            </div>
            <div className="flex gap-1 border-b border-slate-200 mb-4 overflow-x-auto">
              {[
                { key: "tracker", label: "CRM Tracker", count: 0, icon: Target },
                { key: "contacts", label: "Contacts", count: contacts.length, icon: Phone },
                { key: "agreements", label: "Agreements", count: agreements.length, icon: FileText },
                { key: "followups", label: "Follow-ups", count: followups.length, icon: Calendar },
                { key: "documents", label: "Documents", count: clientDocs.length, icon: Building2 },
                { key: "users", label: "Users", count: linkedUsers.length, icon: Users },
              ].map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${tab === t.key ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
                  <t.icon size={14} /> {t.label} {t.count > 0 && <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full text-[10px]">{t.count}</span>}
                </button>
              ))}
            </div>
            {tab === "tracker" && <CompanyTracker clientId={selected.id} onChanged={() => { if (selected) fetchDetails(selected.id); }} />}
            {tab === "contacts" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "client_contacts" }); setSubForm({ name: "", designation: "", email: "", phone: "", is_primary: false }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Contact</button>
                </div>
                {contacts.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No contacts added yet.</p> : (
                  <div className="space-y-2">{contacts.map((c: any) => (
                    <div key={c.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                      <div><p className="font-medium text-slate-900">{c.name} {c.is_primary && <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">Primary</span>}</p><p className="text-xs text-slate-500">{c.designation}</p></div>
                      <div className="text-right text-xs text-slate-500">{c.email && <p>{c.email}</p>}{c.phone && <p>{c.phone}</p>}</div>
                    </div>
                  ))}</div>
                )}
              </div>
            )}
            {tab === "agreements" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "client_agreements" }); setSubForm({ agreement_type: "", start_date: "", end_date: "", value: "", status: "open" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Agreement</button>
                </div>
                {agreements.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No agreements added yet.</p> : (
                  <div className="space-y-2">{agreements.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                      <div><p className="font-medium text-slate-900">{a.agreement_type || "Agreement"}</p><p className="text-xs text-slate-500">{a.start_date && new Date(a.start_date).toLocaleDateString()} — {a.end_date && new Date(a.end_date).toLocaleDateString()}</p>{a.document_url && <a href={a.document_url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline mt-1 inline-block">View File</a>}</div>
                      <div className="text-right">{a.value && <p className="font-medium">₹{Number(a.value).toLocaleString("en-IN")}</p>}<span className={`text-xs px-1.5 py-0.5 rounded-full ${a.status === "open" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-700"}`}>{a.status}</span></div>
                    </div>
                  ))}</div>
                )}
              </div>
            )}
            {tab === "followups" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "client_followups" }); setSubForm({ notes: "", next_followup_date: "" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Follow-up</button>
                </div>
                {followups.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No follow-ups yet.</p> : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">{followups.map((f: any) => (
                    <div key={f.id} className="bg-slate-50 rounded-lg p-3 text-sm border-l-4 border-blue-400">
                      <p className="text-slate-700">{f.notes || "No notes"}</p>
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-500"><span>{new Date(f.followup_date || f.created_at).toLocaleDateString()}</span>{f.next_followup_date && <span>Next: {new Date(f.next_followup_date).toLocaleDateString()}</span>}</div>
                    </div>
                  ))}</div>
                )}
              </div>
            )}
            {tab === "documents" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "client_documents" }); setSubForm({ file_name: "", file_url: "", file_type: "" }); setSubFile(null); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Upload Document</button>
                </div>
                {clientDocs.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No documents uploaded.</p> : (
                  <div className="space-y-2">{clientDocs.map((d: any) => (
                    <div key={d.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm"><span className="font-medium text-slate-900">{d.file_name}</span><a href={fileUrl(d.file_url) || "#"} target="_blank" className="text-blue-600 hover:underline text-xs">View</a></div>
                  ))}</div>
                )}
              </div>
            )}
            {tab === "users" && (
              <div>
                {linkedUsers.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No users linked to this company.</p> : (
                  <div className="space-y-2">{linkedUsers.map((u: any) => (
                    <div key={u.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                      <div><p className="font-medium text-slate-900">{u.full_name || "Unnamed"}</p><p className="text-xs text-slate-500">{u.email}</p></div>
                      <div className="text-right flex items-center gap-2"><span className={`text-xs px-2 py-0.5 rounded-full ${u.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{u.is_active ? "Active" : "Inactive"}</span><span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full capitalize">{u.role?.replace(/_/g, " ")}</span></div>
                    </div>
                  ))}</div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
      <Modal open={subModal.open} onClose={() => setSubModal({ open: false, type: "" })} title={`Add ${subModal.type.replace("client_", "").replace("_", " ")}`}>
        <form onSubmit={addSubItem} className="space-y-4">
          {subModal.type === "client_contacts" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Name *</label><input required value={subForm.name || ""} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Designation</label><input value={subForm.designation || ""} onChange={(e) => setSubForm({ ...subForm, designation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={subForm.is_primary || false} onChange={(e) => setSubForm({ ...subForm, is_primary: e.target.checked })} className="rounded" /> Primary Contact</label></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={subForm.email || ""} onChange={(e) => setSubForm({ ...subForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={subForm.phone || ""} onChange={(e) => setSubForm({ ...subForm, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModal.type === "client_agreements" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Agreement Type</label><input value={subForm.agreement_type || ""} onChange={(e) => setSubForm({ ...subForm, agreement_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label><input type="date" value={subForm.start_date || ""} onChange={(e) => setSubForm({ ...subForm, start_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">End Date</label><input type="date" value={subForm.end_date || ""} onChange={(e) => setSubForm({ ...subForm, end_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Value</label><input type="number" value={subForm.value || ""} onChange={(e) => setSubForm({ ...subForm, value: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "open"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="open">Open</option><option value="closed">Closed</option></select></div>
              </div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Agreement File</label>
                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg p-4 cursor-pointer hover:border-blue-400 transition">
                  <Upload size={18} className="text-slate-400" /><span className="text-sm text-slate-500">{subFile ? subFile.name : "Choose file (PDF, DOC, Image)"}</span>
                  <input type="file" className="hidden" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(e) => setSubFile(e.target.files?.[0] || null)} />
                </label>
              </div>
            </div>
          )}
          {subModal.type === "client_followups" && (
            <div className="space-y-4">
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes *</label><textarea required value={subForm.notes || ""} onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })} rows={3} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Next Follow-up Date</label><input type="date" value={subForm.next_followup_date || ""} onChange={(e) => setSubForm({ ...subForm, next_followup_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModal.type === "client_documents" && (
            <div className="space-y-4">
              <div><label className="block text-sm font-medium text-slate-700 mb-1">File Name *</label><input required value={subForm.file_name || ""} onChange={(e) => setSubForm({ ...subForm, file_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">File *</label>
                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg p-4 cursor-pointer hover:border-blue-400 transition">
                  <Upload size={18} className="text-slate-400" /><span className="text-sm text-slate-500">{subFile ? subFile.name : "Choose file"}</span>
                  <input type="file" className="hidden" onChange={(e) => setSubFile(e.target.files?.[0] || null)} />
                </label>
              </div>
            </div>
          )}
          {subFormError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{subFormError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setSubModal({ open: false, type: "" })} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submittingSub} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submittingSub ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
