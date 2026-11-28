import { useCallback, useEffect, useMemo, useState } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Modal from "../../components/Modal";
import { useCrud } from "../../lib/useCrud";
import { fileUrl } from "../../lib/supabase/client";
import { useAuth } from "../../contexts/AuthContext";
import { Upload, Plus } from "lucide-react";

interface Document {
  id: string; title: string; category: string; file_type: string | null;
  file_url: string; created_at: string; employee_id: string | null;
  document_type: string | null; branch_id: string | null;
}

interface EmployeeOption { id: string; full_name: string; email: string | null; }
interface BranchOption { id: string; name: string; }
interface DocCategory { id: string; name: string; target_type: "employee" | "branch" | string; is_system?: number; }
interface DocType { id: string; category_id: string; name: string; }

// HR and the Owner manage the Document Center and can see every employee's
// files. Everyone else sees and uploads documents only for their own record.
const DOCUMENT_ADMIN_ROLES = new Set(["super_admin", "hr_manager"]);

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export default function DocumentsPage() {
  const { role } = useAuth();
  const isClient = role === "client";
  const isAdmin = !!role && DOCUMENT_ADMIN_ROLES.has(role);
  const { data, loading, searchQuery, search, fetch, remove, supabase } = useCrud<Document>("documents", ["title", "category", "document_type"]);

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [categories, setCategories] = useState<DocCategory[]>([]);
  const [docTypes, setDocTypes] = useState<DocType[]>([]);

  const [employeeFilter, setEmployeeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const emptyForm = { title: "", category: "employee", document_type: "", employee_id: "", branch_id: "" };
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Document | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);

  const [newTypeName, setNewTypeName] = useState("");
  const [addTypeOpen, setAddTypeOpen] = useState(false);
  const [categoryModal, setCategoryModal] = useState(false);
  const [newCategory, setNewCategory] = useState({ name: "", target_type: "employee" });
  const [categorySaving, setCategorySaving] = useState(false);

  const loadTaxonomy = useCallback(async () => {
    const [cats, types, emps, brs] = await Promise.all([
      supabase.from("document_categories").select("*").order("name"),
      supabase.from("document_types").select("*").order("name"),
      supabase.from("employees").select("id, full_name, email").order("full_name"),
      supabase.from("branches").select("id, name").order("name"),
    ]);
    if (cats.data) setCategories(cats.data as DocCategory[]);
    if (types.data) setDocTypes(types.data as DocType[]);
    if (emps.data) setEmployees(emps.data as EmployeeOption[]);
    if (brs.data) setBranches(brs.data as BranchOption[]);
  }, [supabase]);

  useEffect(() => { loadTaxonomy().catch(() => {}); }, [loadTaxonomy]);

  const categoryMap = useMemo(() => {
    const m: Record<string, DocCategory> = {};
    categories.forEach((c) => { m[c.id] = c; });
    return m;
  }, [categories]);

  const employeeMap = useMemo(() => {
    const m: Record<string, string> = {};
    employees.forEach((e) => { m[e.id] = e.full_name; });
    return m;
  }, [employees]);

  const branchMap = useMemo(() => {
    const m: Record<string, string> = {};
    branches.forEach((b) => { m[b.id] = b.name; });
    return m;
  }, [branches]);

  const categoryName = (id: string | null | undefined) =>
    categoryMap[id || ""]?.name || (id ? id.replace(/_/g, " ") : "—");

  const employeeCategory = categories.find((c) => c.target_type === "employee")?.id || "employee";

  const targetFor = (categoryId: string) => categoryMap[categoryId]?.target_type || "employee";
  const formTarget = targetFor(form.category);
  const editTarget = targetFor(editForm.category);

  const typesFor = (categoryId: string) => docTypes.filter((t) => t.category_id === categoryId);
  const employeeTypes = docTypes.filter((t) => targetFor(t.category_id) === "employee");

  const columns: Column<Document>[] = [
    { key: "title", label: "Document" },
    { key: "document_type", label: "Type", render: (d) => d.document_type || <span className="text-slate-400">—</span> },
    { key: "category", label: "Category", render: (d) => <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{categoryName(d.category)}</span> },
    {
      key: "employee_id", label: "Assigned to", render: (d) => {
        if (d.employee_id) return <span className="text-slate-700">{employeeMap[d.employee_id] || "—"}</span>;
        if (d.branch_id) return <span className="text-slate-700">{branchMap[d.branch_id] || "—"} <span className="text-xs text-slate-400">(branch)</span></span>;
        return <span className="text-slate-400">Unassigned</span>;
      },
    },
    { key: "file_type", label: "File" },
    { key: "created_at", label: "Uploaded", render: (d) => new Date(d.created_at).toLocaleDateString() },
    { key: "file_url", label: "", render: (d) => <a href={fileUrl(d.file_url) || "#"} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-xs font-medium">View</a> },
  ];

  const visibleData = data.filter((d) =>
    (!employeeFilter || d.employee_id === employeeFilter) &&
    (!categoryFilter || d.category === categoryFilter)
  );

  const uploadFile = async (chosen: File) => {
    const ext = (chosen.name.split(".").pop() || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "file";
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { data: upData, error } = await supabase.storage.from("documents").upload(fileName, chosen);
    if (error) throw new Error(error.message);
    const publicUrl = (upData as any)?.url || supabase.storage.from("documents").getPublicUrl(fileName).data.publicUrl;
    return { publicUrl, ext, fileName };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!file) { setFormError("Please choose a file to upload"); return; }

    const category = isAdmin ? form.category : employeeCategory;
    const target = targetFor(category);
    if (!form.document_type) { setFormError("Select a document type (or add a new one)"); return; }
    if (isAdmin && target === "employee" && !form.employee_id) { setFormError("Select the employee this document belongs to"); return; }
    if (isAdmin && target === "branch" && !form.branch_id) { setFormError("Select the branch this document belongs to"); return; }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setFormError("Not authenticated"); return; }

    setSubmitting(true);
    try {
      const { publicUrl, ext, fileName } = await uploadFile(file);
      const { error } = await supabase.from("documents").insert([{
        title: form.title || form.document_type,
        category,
        document_type: form.document_type,
        file_url: publicUrl,
        file_type: ext,
        employee_id: target === "employee" ? (isAdmin ? form.employee_id : null) : null,
        branch_id: target === "branch" ? form.branch_id : null,
        uploaded_by: user.id,
      }]);
      if (error) {
        await supabase.storage.from("documents").remove([fileName]);
        throw new Error(`${error.message}${(error as any).code ? ` (code: ${(error as any).code})` : ""}`);
      }
      setModalOpen(false);
      setForm(emptyForm); setFile(null); setAddTypeOpen(false); setNewTypeName("");
      fetch(searchQuery);
    } catch (err: any) {
      setFormError(err?.message || "Upload failed");
    }
    setSubmitting(false);
  };

  const openEditor = (item: Document) => {
    setEditForm({
      title: item.title,
      category: item.category || employeeCategory,
      document_type: item.document_type || "",
      employee_id: item.employee_id || "",
      branch_id: item.branch_id || "",
    });
    setFormError(null);
    setEditing(item);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);
    const target = targetFor(editForm.category);
    if (target === "employee" && !editForm.employee_id) { setFormError("Select the employee this document belongs to"); return; }
    if (target === "branch" && !editForm.branch_id) { setFormError("Select the branch this document belongs to"); return; }
    if (!editForm.document_type) { setFormError("Select a document type"); return; }
    setSubmitting(true);
    const { error } = await supabase.from("documents").update({
      title: editForm.title,
      category: editForm.category,
      document_type: editForm.document_type,
      employee_id: target === "employee" ? (editForm.employee_id || null) : null,
      branch_id: target === "branch" ? (editForm.branch_id || null) : null,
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

  const addDocumentType = async () => {
    const name = newTypeName.trim();
    if (!name || !form.category) return;
    setFormError(null);
    const { error } = await supabase.from("document_types").insert([{ id: newId("type"), category_id: form.category, name }]);
    if (error) { setFormError(error.message); return; }
    await loadTaxonomy();
    setForm((f) => ({ ...f, document_type: name }));
    setNewTypeName(""); setAddTypeOpen(false);
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategory.name.trim();
    if (!name) { setFormError("Enter a category name"); return; }
    setCategorySaving(true); setFormError(null);
    const { error } = await supabase.from("document_categories").insert([{
      id: newId("cat"), name, target_type: newCategory.target_type, is_system: 0,
    }]);
    setCategorySaving(false);
    if (error) { setFormError(error.message); return; }
    await loadTaxonomy();
    setCategoryModal(false);
    setNewCategory({ name: "", target_type: "employee" });
  };

  const onTypeChange = (value: string) => {
    setForm((f) => ({ ...f, document_type: value, title: f.title || value }));
  };

  return (
    <>
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <label className="text-xs font-medium text-slate-600">Filter</label>
          <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All employees</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="text-xs text-slate-400">{visibleData.length} file(s)</span>
          <button onClick={() => { setFormError(null); setCategoryModal(true); }} className="ml-auto flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 cursor-pointer"><Plus size={14} /> Add category</button>
        </div>
      )}

      <DataTable
        title="Document Center"
        columns={columns}
        data={visibleData}
        loading={loading}
        onAdd={isClient ? undefined : () => { setForm(emptyForm); setFile(null); setFormError(null); setAddTypeOpen(false); setModalOpen(true); }}
        searchQuery={searchQuery}
        onSearchChange={search}
        searchPlaceholder="Search documents by type (Aadhaar card, PAN card...), title or category"
        onEdit={isAdmin ? openEditor : undefined}
        onDelete={isClient ? undefined : handleDelete}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Document">
        <form onSubmit={handleSubmit} className="space-y-4">
          {isAdmin ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">Category *</label>
                <button type="button" onClick={() => { setFormError(null); setCategoryModal(true); }} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">+ Add category</button>
              </div>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, document_type: "", employee_id: "", branch_id: "" })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.target_type})</option>)}
              </select>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-600">
              This document will be attached to your own employee profile.
            </div>
          )}

          {isAdmin && formTarget === "employee" && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.email ? ` · ${emp.email}` : ""}</option>)}
              </select>
            </div>
          )}
          {isAdmin && formTarget === "branch" && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Branch *</label>
              <select required value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">Document Type *</label>
              {!isClient && <button type="button" onClick={() => setAddTypeOpen((o) => !o)} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">+ Add type</button>}
            </div>
            <select required value={form.document_type} onChange={(e) => onTypeChange(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select document type</option>
              {(isAdmin ? typesFor(form.category) : employeeTypes).map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
            </select>
            {addTypeOpen && (
              <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg flex gap-2">
                <input value={newTypeName} onChange={(e) => setNewTypeName(e.target.value)} placeholder="e.g. Aadhaar Card" className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                <button type="button" onClick={addDocumentType} className="px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer">Add</button>
              </div>
            )}
          </div>

          <div><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>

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

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Document">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
            <select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value, document_type: "", employee_id: "", branch_id: "" })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.target_type})</option>)}
            </select>
          </div>
          {editTarget === "employee" ? (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Employee *</label>
              <select required value={editForm.employee_id} onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.email ? ` · ${emp.email}` : ""}</option>)}
              </select>
            </div>
          ) : (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Branch *</label>
              <select required value={editForm.branch_id} onChange={(e) => setEditForm({ ...editForm, branch_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Document Type *</label>
            <select required value={editForm.document_type} onChange={(e) => setEditForm({ ...editForm, document_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select document type</option>
              {typesFor(editForm.category).map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
            </select>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Title *</label><input required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : "Save Changes"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={categoryModal} onClose={() => setCategoryModal(false)} title="Add Document Category">
        <form onSubmit={addCategory} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Category Name *</label><input required value={newCategory.name} onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })} placeholder="e.g. Company, Vendor" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Belongs To</label>
            <select value={newCategory.target_type} onChange={(e) => setNewCategory({ ...newCategory, target_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              <option value="employee">Employee</option>
              <option value="branch">Branch</option>
            </select>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setCategoryModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={categorySaving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{categorySaving ? "Adding..." : "Add Category"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
