import { useState } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";
import { fileUrl } from "../../lib/supabase/client";
import { Upload } from "lucide-react";

interface Document {
  id: string; title: string; category: string; file_type: string | null;
  file_url: string; created_at: string;
}

const columns: Column<Document>[] = [
  { key: "title", label: "Title" },
  { key: "category", label: "Category", render: (d) => <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{d.category.replace(/_/g, " ")}</span> },
  { key: "file_type", label: "Type" },
  { key: "created_at", label: "Uploaded", render: (d) => new Date(d.created_at).toLocaleDateString() },
  { key: "file_url", label: "", render: (d) => <a href={fileUrl(d.file_url) || "#"} target="_blank" className="text-blue-600 hover:underline text-xs font-medium">View</a> },
];

export default function DocumentsPage() {
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Document>("documents", ["title", "category"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ title: "", category: "other" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!file) return;
    setSubmitting(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setFormError("Not authenticated"); setSubmitting(false); return; }
    const fileExt = (file.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "file";
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
    const { error: uploadError } = await supabase.storage.from("documents").upload(fileName, file);
    if (uploadError) { console.error("Upload error:", uploadError); setFormError(uploadError.message); setSubmitting(false); return; }
    const { data: { publicUrl } } = supabase.storage.from("documents").getPublicUrl(fileName);
    const { error } = await supabase.from("documents").insert([{ title: form.title, category: form.category, file_url: publicUrl, file_type: fileExt, uploaded_by: user.id }]);
    if (error) { console.error("Insert error:", error); await supabase.storage.from("documents").remove([fileName]); setFormError(`${error.message} (code: ${error.code})`); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); setForm({ title: "", category: "other" }); setFile(null); fetch(searchQuery);
  };

  const handleDelete = async (item: Document) => {
    const fileName = item.file_url.split("/").pop();
    if (fileName) await supabase.storage.from("documents").remove([fileName]);
    if (await remove(item.id)) fetch(searchQuery);
  };

  return (
    <>
      <DataTable title="Document Center" columns={columns} data={data} loading={loading} onAdd={() => setModalOpen(true)} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by title, category..." onDelete={handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Document">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="offer_letter">Offer Letter</option><option value="appointment_letter">Appointment Letter</option>
            <option value="agreement">Agreement</option><option value="gst">GST</option><option value="pan">PAN</option>
            <option value="certificate">Certificate</option><option value="digital_signature">Digital Signature</option><option value="other">Other</option>
          </select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">File *</label>
            <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg p-6 cursor-pointer hover:border-blue-400 transition">
              <Upload size={20} className="text-slate-400" /><span className="text-sm text-slate-500">{file ? file.name : "Choose file"}</span>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Uploading..." : "Upload Document"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
