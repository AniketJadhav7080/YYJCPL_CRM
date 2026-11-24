import { useState } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";

interface Candidate {
  id: string; full_name: string; email: string | null; phone: string | null;
  skills: string[]; experience_years: number | null; current_location: string | null;
  preferred_location: string | null; current_ctc: number | null; expected_ctc: number | null;
  notice_period: string | null; status: string;
}

const columns: Column<Candidate>[] = [
  { key: "full_name", label: "Name" }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
  { key: "skills", label: "Skills", render: (c) => c.skills?.length ? c.skills.slice(0, 3).join(", ") + (c.skills.length > 3 ? "..." : "") : "—" },
  { key: "experience_years", label: "Exp" }, { key: "current_location", label: "Location" }, { key: "status", label: "Status" },
];

const defaultForm = { full_name: "", email: "", phone: "", skills: "", experience_years: "", current_location: "", preferred_location: "", current_ctc: "", expected_ctc: "", notice_period: "", status: "available" as const };

export default function CandidatesPage() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Candidate>("candidates", ["full_name", "email", "current_location"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Candidate) => { setEditing(item); setForm({ full_name: item.full_name, email: item.email || "", phone: item.phone || "", skills: (item.skills || []).join(", "), experience_years: item.experience_years?.toString() || "", current_location: item.current_location || "", preferred_location: item.preferred_location || "", current_ctc: item.current_ctc?.toString() || "", expected_ctc: item.expected_ctc?.toString() || "", notice_period: item.notice_period || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const toNum = (v: string) => { const n = parseFloat(v); return isNaN(n) ? null : n; };
    const payload = { full_name: form.full_name, email: form.email || null, phone: form.phone || null, skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean), experience_years: toNum(form.experience_years), current_location: form.current_location || null, preferred_location: form.preferred_location || null, current_ctc: toNum(form.current_ctc), expected_ctc: toNum(form.expected_ctc), notice_period: form.notice_period || null, status: form.status };
    const { error } = editing ? await supabase.from("candidates").update(payload).eq("id", editing.id) : await supabase.from("candidates").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false); setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Candidate) => { await remove(item.id); };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Candidate Management</h1>
      </div>
      <DataTable title="" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by name, email, skills, location..." onEdit={openEdit} onDelete={handleDelete} />
      <div className="flex items-center justify-between mt-10 px-4">
        <img src="/logo.png" alt="YYJCPL" className="h-28 w-auto" />
        <img src="/logo_2.png" alt="IT Solutions" className="h-28 w-auto" />
        <img src="/logo_3.png" alt="Job Searchers" className="h-28 w-auto" />
      </div>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Candidate" : "Add Candidate"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label><input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Skills (comma separated)</label><input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="React, Node.js, Python" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Experience (years)</label><input type="number" step="0.5" value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Current Location</label><input value={form.current_location} onChange={(e) => setForm({ ...form, current_location: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Preferred Location</label><input value={form.preferred_location} onChange={(e) => setForm({ ...form, preferred_location: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Notice Period</label><input value={form.notice_period} onChange={(e) => setForm({ ...form, notice_period: e.target.value })} placeholder="30 days" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Current CTC</label><input type="number" value={form.current_ctc} onChange={(e) => setForm({ ...form, current_ctc: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Expected CTC</label><input type="number" value={form.expected_ctc} onChange={(e) => setForm({ ...form, expected_ctc: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="available">Available</option><option value="shortlisted">Shortlisted</option><option value="placed">Placed</option><option value="not_interested">Not Interested</option></select></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update Candidate" : "Save Candidate"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
