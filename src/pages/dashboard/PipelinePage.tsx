import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { PIPELINE_STAGE_LABELS, PIPELINE_STAGES } from "../../lib/types";
import { supabase } from "../../lib/supabase/client";

const stageColors: Record<string, string> = {
  applied: "bg-slate-100 text-slate-700", screening: "bg-blue-100 text-blue-700",
  interview_scheduled: "bg-purple-100 text-purple-700", selected: "bg-green-100 text-green-700",
  offered: "bg-teal-100 text-teal-700", joined: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
};

const columns: Column<any>[] = [
  { key: "requirement_title", label: "Requirement" },
  { key: "candidate_name", label: "Candidate" },
  { key: "stage", label: "Stage", render: (p) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${stageColors[p.stage] || "bg-slate-100 text-slate-700"}`}>{PIPELINE_STAGE_LABELS[p.stage as keyof typeof PIPELINE_STAGE_LABELS] || p.stage}</span> },
  { key: "applied_date", label: "Applied", render: (p) => new Date(p.applied_date).toLocaleDateString() },
  { key: "notes", label: "Notes" },
];

const defaultForm = { requirement_id: "", candidate_id: "", stage: "applied", notes: "" };

export default function PipelinePage() {
  const { pathname } = useLocation();
  const [data, setData] = useState<any[]>([]);
  const [allData, setAllData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<{ id: string; full_name: string }[]>([]);
  const [requirements, setRequirements] = useState<{ id: string; title: string }[]>([]);
  const [form, setForm] = useState(defaultForm);
  const [searchQuery, setSearchQuery] = useState("");

  const loadPipeline = async () => {
    setLoading(true);
    try {
      const { data: d } = await supabase.from("pipeline").select("*, candidate:candidates(full_name), requirement:requirements(title)").order("applied_date", { ascending: false });
      if (d) {
        const mapped = d.map((p: any) => ({ ...p, candidate_name: p.candidate?.full_name || "N/A", requirement_title: p.requirement?.title || "N/A" }));
        setAllData(mapped);
        setData(searchQuery ? mapped.filter((p: any) => matchesQuery(p, searchQuery)) : mapped);
      }
    } catch (err) { console.error("Failed to load pipeline:", err); }
    setLoading(false);
  };

  useEffect(() => {
    supabase.from("candidates").select("id, full_name").then(({ data: d }) => { if (d) setCandidates(d); });
    supabase.from("requirements").select("id, title").then(({ data: d }) => { if (d) setRequirements(d); });
    loadPipeline();
  }, [pathname]);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: any) => { setEditing(item); setForm({ requirement_id: item.requirement_id, candidate_id: item.candidate_id, stage: item.stage, notes: item.notes || "" }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null); setSubmitting(true);
    const payload = { requirement_id: form.requirement_id, candidate_id: form.candidate_id, stage: form.stage, notes: form.notes || null };
    const { error } = editing ? await supabase.from("pipeline").update(payload).eq("id", editing.id) : await supabase.from("pipeline").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false); setModalOpen(false); loadPipeline();
  };

  const handleDelete = async (item: any) => { const { error } = await supabase.from("pipeline").delete().eq("id", item.id); if (!error) loadPipeline(); };

  const matchesQuery = (p: any, q: string) => {
    const lower = q.toLowerCase();
    return p.candidate_name?.toLowerCase().includes(lower) || p.requirement_title?.toLowerCase().includes(lower) || p.stage?.toLowerCase().includes(lower) || p.notes?.toLowerCase().includes(lower);
  };

  const search = (q: string) => {
    setSearchQuery(q);
    if (!q) { setData(allData); return; }
    setData(allData.filter((p) => matchesQuery(p, q)));
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Recruitment Pipeline</h1>
      </div>
      <DataTable title="" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by candidate, requirement, stage..." onEdit={openEdit} onDelete={handleDelete} />
      <div className="flex items-center justify-between mt-10 px-4">
        <img src="/logo.png" alt="YYJCPL" className="h-28 w-auto" />
        <img src="/logo_2.png" alt="IT Solutions" className="h-28 w-auto" />
        <img src="/logo_3.png" alt="Job Searchers" className="h-28 w-auto" />
      </div>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Pipeline Entry" : "Add to Pipeline"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Candidate *</label><select required value={form.candidate_id} onChange={(e) => setForm({ ...form, candidate_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Requirement *</label><select required value={form.requirement_id} onChange={(e) => setForm({ ...form, requirement_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select</option>{requirements.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Stage</label><select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">{PIPELINE_STAGES.map((s) => <option key={s} value={s}>{PIPELINE_STAGE_LABELS[s]}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Add to Pipeline"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
