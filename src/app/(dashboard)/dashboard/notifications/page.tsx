"use client";

import { useState, useEffect } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import Modal from "@/components/Modal";
import { useCrud } from "@/lib/useCrud";
import { Send, Loader2 } from "lucide-react";

interface Notification {
  id: string; user_id: string; channel: string; type: string | null;
  title: string | null; message: string | null; status: string; created_at: string;
}

const columns: Column<Notification>[] = [
  { key: "title", label: "Title" }, { key: "message", label: "Message" },
  { key: "channel", label: "Channel", render: (n) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${n.channel === "whatsapp" ? "bg-green-100 text-green-700" : n.channel === "email" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>{n.channel}</span> },
  { key: "status", label: "Status", render: (n) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${n.status === "sent" ? "bg-green-100 text-green-700" : n.status === "pending" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}>{n.status}</span> },
  { key: "created_at", label: "Created", render: (n) => new Date(n.created_at).toLocaleDateString() },
];

const defaultForm = { user_id: "", channel: "email", type: "", title: "", message: "" };

export default function NotificationsPage() {
  const { data, loading, searchQuery, search, fetch: fetchData, remove, supabase } = useCrud<Notification>("notifications", ["title", "channel", "status"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [users, setUsers] = useState<{ id: string; full_name: string | null; email: string | null }[]>([]);
  const [form, setForm] = useState(defaultForm);

  useEffect(() => { supabase.from("profiles").select("id, full_name, email").then(({ data: d }) => { if (d) setUsers(d); }); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const payload = { user_id: form.user_id || null, channel: form.channel, type: form.type || null, title: form.title, message: form.message, status: "pending" };
    const { data: inserted, error } = await supabase.from("notifications").insert([payload]).select("id").single();
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    try {
      await fetch("/api/notifications/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notification_id: inserted.id }),
      }).catch(() => { alert("Failed to send notification"); });
    } catch {}
    setSubmitting(false);
    setModalOpen(false);
    setForm(defaultForm);
    fetchData(searchQuery);
  };

  const handleDelete = async (item: Notification) => { if (await remove(item.id)) fetchData(searchQuery); };

  return (
    <>
      <DataTable title="Notification Center" columns={columns} data={data} loading={loading} onAdd={() => setModalOpen(true)} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by title, channel..." onDelete={handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Send Notification">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">User</label><select value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">All Users</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Channel *</label><select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Type</label><input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Message *</label><textarea required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={3} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"><Send size={14} />{submitting ? "Sending..." : "Send"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
