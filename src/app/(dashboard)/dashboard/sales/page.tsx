"use client";

import { useState, useEffect } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import Modal from "@/components/Modal";
import { useCrud } from "@/lib/useCrud";
import { Phone, FileText, TrendingUp, CreditCard, Plus } from "lucide-react";

interface Lead {
  id: string; lead_name: string; company: string | null; email: string | null;
  phone: string | null; source: string | null; status: string;
}

const columns: Column<Lead>[] = [
  { key: "lead_name", label: "Name" }, { key: "company", label: "Company" },
  { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "source", label: "Source" },
  { key: "status", label: "Status", render: (l) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === "won" ? "bg-green-100 text-green-700" : l.status === "lost" ? "bg-red-100 text-red-700" : l.status === "qualified" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>{l.status}</span> },
];

const defaultForm = { lead_name: "", company: "", email: "", phone: "", source: "", status: "new" as const };

export default function SalesPage() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Lead>("leads", ["lead_name", "company", "email"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);

  const [tab, setTab] = useState("followups");
  const [followups, setFollowups] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [subModal, setSubModal] = useState<{ open: boolean; type: string }>({ open: false, type: "" });
  const [subForm, setSubForm] = useState<any>({});
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subFormError, setSubFormError] = useState<string | null>(null);

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Lead) => { setEditing(item); setForm({ lead_name: item.lead_name, company: item.company || "", email: item.email || "", phone: item.phone || "", source: item.source || "", status: item.status as any }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const payload = { ...form, company: form.company || null, email: form.email || null, phone: form.phone || null, source: form.source || null };
    const { error } = editing ? await supabase.from("leads").update(payload).eq("id", editing.id) : await supabase.from("leads").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Lead) => { if (await remove(item.id)) fetch(searchQuery); };

  const openDetail = async (item: Lead) => {
    setSelected(item);
    setTab("followups");
    setDetailOpen(true);
    try {
      const [f, q, d] = await Promise.all([
        supabase.from("lead_followups").select("*").eq("lead_id", item.id).order("created_at", { ascending: false }),
        supabase.from("quotations").select("*").eq("lead_id", item.id),
        supabase.from("deals").select("*").eq("lead_id", item.id),
      ]);
      setFollowups(f.data || []);
      setQuotations(q.data || []);
      setDeals(d.data || []);
      const dealIds = (d.data || []).map((deal: any) => deal.id);
      if (dealIds.length > 0) {
        const { data: p } = await supabase.from("sales_payments").select("*").in("deal_id", dealIds);
        setPayments(p || []);
      } else {
        setPayments([]);
      }
    } catch (err) { console.error(err); }
  };

  const addSubItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubFormError(null);
    setSubmittingSub(true);
    const payload: Record<string, any> = { ...subForm };
    if (subModal.type === "lead_followups" || subModal.type === "quotations" || subModal.type === "deals") {
      payload.lead_id = selected?.id;
    }
    if (subModal.type === "sales_payments") {
      delete payload.lead_id;
      payload.deal_id = subForm.deal_id || null;
    }
    const { error } = await supabase.from(subModal.type).insert([payload]);
    if (error) { setSubFormError(error.message); setSubmittingSub(false); return; }
    setSubmittingSub(false);
    setSubModal({ open: false, type: "" }); setSubForm({}); if (selected) openDetail(selected);
  };

  return (
    <>
      <DataTable title="Sales CRM - Leads" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by name, company, email..." onView={openDetail} onEdit={openEdit} onDelete={handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Lead" : "Add Lead"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Lead Name *</label><input required value={form.lead_name} onChange={(e) => setForm({ ...form, lead_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Company</label><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Source</label><select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select</option><option value="website">Website</option><option value="referral">Referral</option><option value="social_media">Social Media</option><option value="cold_call">Cold Call</option><option value="event">Event</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="new">New</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option><option value="proposal_sent">Proposal Sent</option><option value="won">Won</option><option value="lost">Lost</option></select></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Save Lead"}</button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={selected?.lead_name || "Lead Details"}>
        {selected && (
          <div>
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm bg-slate-50 rounded-lg p-4">
              <div><span className="text-slate-500">Company:</span> <span className="font-medium">{selected.company || "—"}</span></div>
              <div><span className="text-slate-500">Email:</span> <span className="font-medium">{selected.email || "—"}</span></div>
              <div><span className="text-slate-500">Phone:</span> <span className="font-medium">{selected.phone || "—"}</span></div>
              <div><span className="text-slate-500">Status:</span> <span className="font-medium">{selected.status}</span></div>
            </div>

            <div className="flex gap-1 border-b border-slate-200 mb-4">
              {[
                { key: "followups", label: "Follow-ups", count: followups.length, icon: Phone },
                { key: "quotations", label: "Quotations", count: quotations.length, icon: FileText },
                { key: "deals", label: "Deals", count: deals.length, icon: TrendingUp },
                { key: "payments", label: "Payments", count: payments.length, icon: CreditCard },
              ].map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer ${tab === t.key ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
                  <t.icon size={14} /> {t.label} {t.count > 0 && <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full text-[10px]">{t.count}</span>}
                </button>
              ))}
            </div>

            {tab === "followups" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "lead_followups" }); setSubForm({ notes: "", next_followup_date: "" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Follow-up</button>
                </div>
                {followups.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No follow-ups.</p> : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {followups.map((f: any) => (
                      <div key={f.id} className="bg-slate-50 rounded-lg p-3 text-sm border-l-4 border-blue-400">
                        <p className="text-slate-700">{f.notes || "No notes"}</p>
                        <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-500">
                          <span>{new Date(f.followup_date || f.created_at).toLocaleDateString()}</span>
                          {f.next_followup_date && <span>Next: {new Date(f.next_followup_date).toLocaleDateString()}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "quotations" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "quotations" }); setSubForm({ quote_number: `Q-${Date.now()}`, amount: "", status: "draft" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Quotation</button>
                </div>
                {quotations.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No quotations.</p> : (
                  <div className="space-y-2">
                    {quotations.map((q: any) => (
                      <div key={q.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                        <div><p className="font-medium">{q.quote_number}</p><p className="text-xs text-slate-500">{new Date(q.quote_date || q.created_at).toLocaleDateString()}</p></div>
                        <div className="text-right"><p className="font-medium">₹{Number(q.amount).toLocaleString("en-IN")}</p><span className="text-xs text-slate-500">{q.status}</span></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "deals" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "deals" }); setSubForm({ title: "", value: "", stage: "prospecting", expected_close_date: "" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Deal</button>
                </div>
                {deals.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No deals.</p> : (
                  <div className="space-y-2">
                    {deals.map((d: any) => (
                      <div key={d.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                        <div><p className="font-medium">{d.title}</p><p className="text-xs text-slate-500">{d.stage.replace(/_/g, " ")}</p></div>
                        <div className="text-right"><p className="font-medium">₹{Number(d.value).toLocaleString("en-IN")}</p>{d.expected_close_date && <p className="text-xs text-slate-500">Close: {new Date(d.expected_close_date).toLocaleDateString()}</p>}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "payments" && (
              <div>
                <div className="flex justify-end mb-3">
                  <button onClick={() => { setSubModal({ open: true, type: "sales_payments" }); setSubForm({ amount: "", payment_date: "", method: "", deal_id: "" }); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> Add Payment</button>
                </div>
                {payments.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">No payments.</p> : (
                  <div className="space-y-2">
                    {payments.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3 text-sm">
                        <div><p className="font-medium">₹{Number(p.amount).toLocaleString("en-IN")}</p><p className="text-xs text-slate-500">{new Date(p.payment_date || p.created_at).toLocaleDateString()}</p></div>
                        <div className="text-right"><span className="text-xs text-slate-500">{p.method || "—"}</span><p className={`text-xs font-medium ${p.status === "completed" ? "text-green-600" : "text-yellow-600"}`}>{p.status}</p></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Sub-feature Add Modal */}
      <Modal open={subModal.open} onClose={() => setSubModal({ open: false, type: "" })} title={`Add ${subModal.type.replace("_", " ")}`}>
        <form onSubmit={addSubItem} className="space-y-4">
          {subModal.type === "lead_followups" && (
            <div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes *</label><textarea required value={subForm.notes || ""} onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })} rows={3} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div className="mt-4"><label className="block text-sm font-medium text-slate-700 mb-1">Next Follow-up</label><input type="date" value={subForm.next_followup_date || ""} onChange={(e) => setSubForm({ ...subForm, next_followup_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModal.type === "quotations" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Quote Number *</label><input required value={subForm.quote_number || ""} onChange={(e) => setSubForm({ ...subForm, quote_number: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required value={subForm.amount || ""} onChange={(e) => setSubForm({ ...subForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "draft"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="draft">Draft</option><option value="sent">Sent</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></select></div>
            </div>
          )}
          {subModal.type === "deals" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Deal Title *</label><input required value={subForm.title || ""} onChange={(e) => setSubForm({ ...subForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Value *</label><input type="number" required value={subForm.value || ""} onChange={(e) => setSubForm({ ...subForm, value: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Stage</label><select value={subForm.stage || "prospecting"} onChange={(e) => setSubForm({ ...subForm, stage: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="prospecting">Prospecting</option><option value="qualified">Qualified</option><option value="proposal">Proposal</option><option value="negotiation">Negotiation</option><option value="closed_won">Closed Won</option><option value="closed_lost">Closed Lost</option></select></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Expected Close Date</label><input type="date" value={subForm.expected_close_date || ""} onChange={(e) => setSubForm({ ...subForm, expected_close_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          {subModal.type === "sales_payments" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Deal *</label><select required value={subForm.deal_id || ""} onChange={(e) => setSubForm({ ...subForm, deal_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Deal</option>{deals.map((d: any) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required value={subForm.amount || ""} onChange={(e) => setSubForm({ ...subForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Date</label><input type="date" value={subForm.payment_date || ""} onChange={(e) => setSubForm({ ...subForm, payment_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Method</label><select value={subForm.method || ""} onChange={(e) => setSubForm({ ...subForm, method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select</option><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="cheque">Cheque</option><option value="upi">UPI</option></select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={subForm.status || "pending"} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="pending">Pending</option><option value="completed">Completed</option><option value="failed">Failed</option></select></div>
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
