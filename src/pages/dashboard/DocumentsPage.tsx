import { useEffect, useMemo, useState } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";
import { fileUrl } from "../../lib/supabase/client";
import { useAuth } from "../../contexts/AuthContext";
import { Upload } from "lucide-react";

interface Document {
  id: string; title: string; category: string; file_type: string | null;
  file_url: string; created_at: string; employee_id: string | null;
}

interface EmployeeOption { id: string; full_name: string; email: string | null; }

const DOCUMENT_ADMIN_ROLES = new Set(["super_admin", "director", "hr_manager", "operational_executive"]);

export default function DocumentsPage() {
  const { role } = useAuth();
  const isClient = role === "client";
  const isAdmin = !!role && DOCUMENT_ADMIN_ROLES.has(role);
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Document>("documents", ["title", "category"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [form, setForm] = useState({ title: "", category: "other", employee_id: "" });
  const [editing, setEditing] = useState<Document | null>(null);
  const [editForm, setEditForm] = useState({ title: "", category: "other", employee_id: "" });

  useEffect(() => {
    supabase.from("employees").select("id, full_name, email").order("full_name").then(({ data: d }) => {
      if (d) setEmployees(d as EmployeeOption[]);
    }, () => {});
  }, []);

  const employeeMap = useMemo(() => {
    const map: Record<string, string> = {};
    employees.forEach((e) => { map[e.id] = e.full_name; });
    return map;
  }, [employees]);

  const columns: Column<Document>[] = [
    { key: "title", label: "Title" },
    { key: "employee_id", label: "Employee", render: (d) => <span className="text-slate-700">{d.employee_id ? (employeeMap[d.employee_id] || "—") : <span className="text-slate-400">Unassigned</span>}</span> },
    { key: "category", label: "Category", render: (d) => <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{d.category.replace(/_/g, " ")}</span> },
    { key: "file_type", label: "Type" },
    { key: "created_at", label: "Uploaded", render: (d) => new Date(d.created_at).toLocaleDateString() },
    { key: "file_url", label: "", render: (d) => <a href={fileUrl(d.file_url) || "#"} target="_blank" className="text-blue-600 hover:underline text-xs font-medium">View</a> },
  ];

  const visibleData = employeeFilter ? data.filter((d) => d.employee_id === employeeFilter) : data;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!file) { setFormError("Please choose a file to upload"); return; }
    if (isAdmin && !form.employee_id) { setFormError("Select the employee this document belongs to"); return; }
    setSubmitting(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setFormError("Not authenticated"); setSubmitting(false); return; }
    const fileExt = (file.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "file";
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
    const { data: upData, error: uploadError } = await supabase.storage.from("documents").upload(fileName, file);
    if (uploadError) { console.error("Upload error:", uploadError); setFormError(uploadError.message); setSubmitting(false); return; }
    const publicUrl = (upData as any)?.url || supabase.storage.from("documents").getPublicUrl(fileName).data.publicUrl;
    const { error } = await supabase.from("documents").insert([{
      title: form.title,
      category: form.category,
      file_url: publicUrl,
      file_type: fileExt,
      employee_id: form.employee_id || null,
      uploaded_by: user.id,
    }]);
    if (error) { console.error("Insert error:", error); await supabase.storage.from("documents").remove([fileName]); setFormError(`${error.message} (code: ${error.code})`); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); setForm({ title: "", category: "other", employee_id: "" }); setFile(null); fetch(searchQuery);
  };

  const openEditor = (item: Document) => {
    setEditForm({ title: item.title, category: item.category, employee_id: item.employee_id || "" });
    setFormError(null);
    setEditing(item);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (isAdmin && !editForm.employee_id) { setFormError("Select the employee this document belongs to"); return; }
    setSubmitting(true); setFormError(null);
    const { error } = await supabase.from("documents").update({
      title: editForm.title,
      category: editForm.category,
      employee_id: editForm.employee_id || null,
    }).eq("id", editing.id);
    setSubmitting(false);
    if (error) { setFormError(error.message); return; }
    setEditing(null);
    fetch(searchQuery);
  };

  const handleDelete = async (item: Document) => {
    try {
      const url = new URL(item.file_url, window.location.origin);
      const fileName = decodeURIComponent(url.pathname.split("/").pop() || "");
      if (fileName) await supabase.storage.from("documents").remove([fileName]);
    } catch {
      const parts = item.file_url.split("/");
      const fileName = decodeURIComponent(parts[parts.length - 1] || "");
      if (fileName) await supabase.storage.from("documents").remove([fileName]);
    }
    if (await remove(item.id)) fetch(searchQuery);
  };

  return (
    <>
      {isAdmin && (
        <div className="flex items-center gap-3 mb-3">
          <label className="text-xs font-medium text-slate-600">Employee documents</label>
          <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All employees</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
          <span className="text-xs text-slate-400">{visibleData.length} file(s)</span>
        </div>
      )}
      <DataTable title="Document Center" columns={columns} data={visibleData} loading={loading} onAdd={isClient ? undefined : () => setModalOpen(true)} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search by title, category..." onEdit={isAdmin ? openEditor : undefined} onDelete={isClient ? undefined : handleDelete} />
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Document">
        <form onSubmit={handleSubmit} className="space-y-4">
          {isAdmin && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.email ? ` · ${emp.email}` : ""}</option>)}
              </select>
            </div>
          )}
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
          {!isAdmin && <p className="text-xs text-slate-500">This document will be attached to your own employee profile.</p>}
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Uploading..." : "Upload Document"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Document">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label>
            <select required value={editForm.employee_id} onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select employee</option>
              {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.email ? ` · ${emp.email}` : ""}</option>)}
            </select>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Category</label><select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="offer_letter">Offer Letter</option><option value="appointment_letter">Appointment Letter</option>
            <option value="agreement">Agreement</option><option value="gst">GST</option><option value="pan">PAN</option>
            <option value="certificate">Certificate</option><option value="digital_signature">Digital Signature</option><option value="other">Other</option>
          </select></div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : "Save Changes"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
