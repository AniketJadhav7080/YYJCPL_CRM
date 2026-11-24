import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase/client";
import Modal from "../../components/Modal";
import { Plus, CheckCircle2, Circle } from "lucide-react";

function StatusBadge({ status }: { status: string }) {
  const isDone = status === "done";
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${isDone ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
      {isDone ? <CheckCircle2 size={12} /> : <Circle size={12} />}
      {isDone ? "Done" : "Pending"}
    </span>
  );
}

export default function ClientStaffingPage() {
  const { user, role } = useAuth();
  const isClient = role === "client";
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ client_id: "", candidate_name: "", job_profile: "", job_location: "", interview_date: "" });
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from("client_staffing").select("*").order("created_at", { ascending: false });
      if (isClient) {
        if (!user?.client_id) { setData([]); setLoading(false); return; }
        query = query.eq("client_id", user.client_id);
      }
      const { data: rows } = await query;
      setData(rows || []);
    } catch { /* keep current data on failure */ }
    setLoading(false);
  }, [isClient, user?.client_id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (!isClient) {
      supabase.from("clients").select("id, company_name").then(({ data: d }) => { if (d) setClients(d); }, () => {});
    }
  }, [isClient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const clientId = isClient ? user?.client_id : form.client_id;
    if (!clientId) { setFormError("Please select a client"); return; }
    setSubmitting(true);
    const payload = {
      client_id: clientId,
      candidate_name: form.candidate_name,
      job_profile: form.job_profile || null,
      job_location: form.job_location || null,
      interview_date: form.interview_date || null,
    };
    const { error } = await supabase.from("client_staffing").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false);
    setForm({ client_id: "", candidate_name: "", job_profile: "", job_location: "", interview_date: "" });
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">YYJCPL Hiring Center</h1>
          <p className="text-sm text-slate-500">YYJCPL Hiring Center - Candidate tracking</p>
        </div>
        {!isClient && (
          <button onClick={() => setModalOpen(true)} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition cursor-pointer">
            <Plus size={16} /> Add Candidate
          </button>
        )}
      </div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
        ) : data.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-12">No candidates found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Candidate</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Job Profile</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Location</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Interview Date</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Resume</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Interview</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Offer</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Joining</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Salary</th>
                </tr>
              </thead>
              <tbody>
                {data.map((s: any) => (
                  <tr key={s.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{s.candidate_name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.job_profile || "—"}</td>
                    <td className="px-4 py-3 text-slate-600">{s.job_location || "—"}</td>
                    <td className="px-4 py-3 text-slate-600">{s.interview_date ? new Date(s.interview_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3 text-center"><StatusBadge status={s.resume_screening} /></td>
                    <td className="px-4 py-3 text-center"><StatusBadge status={s.interview} /></td>
                    <td className="px-4 py-3 text-center"><StatusBadge status={s.offer_letter} /></td>
                    <td className="px-4 py-3 text-center"><StatusBadge status={s.joining_letter} /></td>
                    <td className="px-4 py-3 text-center"><StatusBadge status={s.salary_credited} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Candidate">
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isClient && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Client *</label><select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}</select></div>
          )}
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Candidate Name *</label><input required value={form.candidate_name} onChange={(e) => setForm({ ...form, candidate_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Job Profile</label><input value={form.job_profile} onChange={(e) => setForm({ ...form, job_profile: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Job Location</label><input value={form.job_location} onChange={(e) => setForm({ ...form, job_location: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Interview Date</label><input type="date" value={form.interview_date} onChange={(e) => setForm({ ...form, interview_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
