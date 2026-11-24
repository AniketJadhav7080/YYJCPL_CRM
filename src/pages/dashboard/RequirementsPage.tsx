import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";

interface Requirement {
  id: string; client_id: string; title: string; job_role: string | null;
  ticket_no: string | null; services: string | null; additional_service: string | null;
  opening_date: string | null; assigned_person: string | null;
  skills_required: string[]; experience_min: number | null; experience_max: number | null;
  location: string | null; vacancy_count: number; priority: string; deadline: string | null; status: string;
}

const columns: Column<Requirement>[] = [
  { key: "title", label: "Title" }, { key: "ticket_no", label: "Ticket No." },
  { key: "opening_date", label: "Opening Date", render: (r) => r.opening_date ? new Date(r.opening_date).toLocaleDateString() : "—" },
  { key: "job_role", label: "Role" }, { key: "services", label: "Services" },
  { key: "additional_service", label: "Additional Service" },
  { key: "skills_required", label: "Skills", render: (r) => { const skills = r.skills_required || []; return skills.slice(0, 3).join(", ") + (skills.length > 3 ? "..." : ""); } },
  { key: "vacancy_count", label: "Vacancies" },
  { key: "priority", label: "Priority", render: (r) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.priority === "urgent" ? "bg-red-100 text-red-700" : r.priority === "high" ? "bg-orange-100 text-orange-700" : r.priority === "medium" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-700"}`}>{r.priority}</span> },
  { key: "status", label: "Status" }, { key: "assigned_person", label: "Assigned Person" },
  { key: "deadline", label: "Deadline", render: (r) => r.deadline ? new Date(r.deadline).toLocaleDateString() : "—" },
];

const defaultForm = { client_id: "", title: "", ticket_no: "", services: "", additional_service: "", opening_date: "", assigned_person: "", description: "", job_role: "", skills_required: "", experience_min: "", experience_max: "", location: "", vacancy_count: "1", priority: "medium" as const, deadline: "", status: "open" as const };

export default function RequirementsPage() {
  const { pathname } = useLocation();
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Requirement>("requirements", ["title", "ticket_no", "job_role", "assigned_person", "status"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Requirement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);
  const [form, setForm] = useState(defaultForm);

  useEffect(() => { supabase.from("clients").select("id, company_name").then(({ data: d }) => { if (d) setClients(d); }, () => {}); }, [pathname]);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Requirement) => { setEditing(item); setForm({ client_id: item.client_id, title: item.title, ticket_no: item.ticket_no || "", services: item.services || "", additional_service: item.additional_service || "", opening_date: item.opening_date || "", assigned_person: item.assigned_person || "", description: (item as any).description || "", job_role: item.job_role || "", skills_required: (item.skills_required || []).join(", "), experience_min: item.experience_min?.toString() || "", experience_max: item.experience_max?.toString() || "", location: item.location || "", vacancy_count: item.vacancy_count.toString(), priority: item.priority as any, deadline: item.deadline || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null); setSubmitting(true);
    if (!form.client_id) { setFormError("Please select a client"); setSubmitting(false); return; }
    const expMin = form.experience_min ? parseFloat(form.experience_min) : null;
    const expMax = form.experience_max ? parseFloat(form.experience_max) : null;
    if (expMin !== null && expMax !== null && expMin > expMax) { setFormError("Min experience cannot exceed max experience"); setSubmitting(false); return; }
    const vacancies = parseInt(form.vacancy_count);
    if (isNaN(vacancies) || vacancies < 1) { setFormError("Vacancy count must be at least 1"); setSubmitting(false); return; }
    const payload = { client_id: form.client_id, title: form.title, ticket_no: form.ticket_no.trim() || null, services: form.services.trim() || null, additional_service: form.additional_service.trim() || null, opening_date: form.opening_date || null, assigned_person: form.assigned_person.trim() || null, description: form.description || null, job_role: form.job_role || null, skills_required: form.skills_required.split(",").map((s) => s.trim()).filter(Boolean), experience_min: expMin, experience_max: expMax, location: form.location || null, vacancy_count: vacancies, priority: form.priority, deadline: form.deadline || null, status: form.status };
    const { error } = editing ? await supabase.from("requirements").update(payload).eq("id", editing.id) : await supabase.from("requirements").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false); setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Requirement) => { await remove(item.id); };

  return (
    <>
      <DataTable title="Requirement Management" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by title, ticket, role, assignee..." onEdit={openEdit} onDelete={handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Requirement" : "Add Requirement"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Ticket No.</label><input value={form.ticket_no} onChange={(e) => setForm({ ...form, ticket_no: e.target.value })} placeholder="Type ticket number" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Opening Date</label><input type="date" value={form.opening_date} onChange={(e) => setForm({ ...form, opening_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Client *</label><select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Job Role</label><input value={form.job_role} onChange={(e) => setForm({ ...form, job_role: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Services</label><input value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} placeholder="e.g. Recruitment, Staffing" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Additional Service</label><input value={form.additional_service} onChange={(e) => setForm({ ...form, additional_service: e.target.value })} placeholder="Type additional service" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Skills Required (comma separated)</label><input value={form.skills_required} onChange={(e) => setForm({ ...form, skills_required: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Min Experience</label><input type="number" step="0.5" value={form.experience_min} onChange={(e) => setForm({ ...form, experience_min: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Max Experience</label><input type="number" step="0.5" value={form.experience_max} onChange={(e) => setForm({ ...form, experience_max: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Location</label><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Vacancy Count</label><input type="number" min="1" value={form.vacancy_count} onChange={(e) => setForm({ ...form, vacancy_count: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Deadline</label><input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="open">Open</option><option value="in_progress">In Progress</option><option value="on_hold">On Hold</option><option value="closed">Closed</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Assign Person</label><input value={form.assigned_person} onChange={(e) => setForm({ ...form, assigned_person: e.target.value })} placeholder="Type a person's name" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update Requirement" : "Save Requirement"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
