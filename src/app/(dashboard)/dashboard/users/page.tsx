"use client";

import { useEffect, useState, useMemo } from "react";
import Modal from "@/components/Modal";
import { createClient } from "@/lib/supabase/client";
import { USER_ROLES, type UserRole } from "@/lib/types";
import { Shield, Plus, Search } from "lucide-react";

interface Profile {
  id: string; email: string | null; full_name: string | null; role: UserRole | null;
  phone: string | null; is_active: boolean; created_at: string;
}

export default function UsersPage() {
  const [data, setData] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState(false);
  const [createModal, setCreateModal] = useState(false);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<UserRole>("recruiter");
  const [createForm, setCreateForm] = useState({ email: "", password: "", full_name: "", phone: "", role: "recruiter" as UserRole, client_id: "" });
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const supabase = createClient();

  const filtered = useMemo(() => {
    if (!searchQuery) return data;
    const q = searchQuery.toLowerCase();
    return data.filter((p) =>
      (p.full_name || "").toLowerCase().includes(q) ||
      (p.email || "").toLowerCase().includes(q) ||
      (p.phone || "").toLowerCase().includes(q) ||
      (p.role || "").toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  const loadUsers = async () => {
    setLoading(true);
    const { data: d } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
    if (d) setData(d as Profile[]);
    setLoading(false);
  };

  useEffect(() => { loadUsers(); supabase.from("clients").select("id, company_name").order("company_name").then(({ data: d }) => { if (d) setClients(d); }); }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) supabase.from("profiles").select("role").eq("id", user.id).single().then(({ data }) => {
        if (data) setCurrentRole(data.role);
      });
    });
  }, []);

  const canDelete = currentRole === "super_admin" || currentRole === "director";

  const updateRole = async () => {
    if (!selected) return;
    const { error } = await supabase.from("profiles").update({ role: newRole }).eq("id", selected.id);
    if (!error) { setEditModal(false); loadUsers(); }
  };

  const toggleActive = async (profile: Profile) => {
    await supabase.from("profiles").update({ is_active: !profile.is_active }).eq("id", profile.id);
    loadUsers();
  };

  const handleDelete = async (profile: Profile) => {
    if (!confirm(`Delete user ${profile.full_name || profile.email}? This cannot be undone.`)) return;
    const res = await fetch("/api/users/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: profile.id }),
    });
    if (!res.ok) { const d = await res.json(); alert(d.error || "Delete failed"); return; }
    loadUsers();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <button onClick={() => setCreateModal(true)} className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition cursor-pointer"><Plus size={16} /> Create User</button>
      </div>

      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by name, email, phone, role..." className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {["Name", "Email", "Phone", "Role", "Status", "Joined", "Actions"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((profile) => (
                  <tr key={profile.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
                    <td className="px-4 py-3 font-medium text-slate-900">{profile.full_name || "—"}</td>
                    <td className="px-4 py-3 text-slate-700">{profile.email || "—"}</td>
                    <td className="px-4 py-3 text-slate-700">{profile.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        profile.role === "super_admin" ? "bg-purple-100 text-purple-700" :
                        profile.role === "director" ? "bg-red-100 text-red-700" :
                        profile.role === "hr_manager" ? "bg-blue-100 text-blue-700" :
                        profile.role === "recruiter" ? "bg-green-100 text-green-700" :
                        profile.role === "sales_executive" ? "bg-orange-100 text-orange-700" :
                        profile.role === "franchise_owner" ? "bg-teal-100 text-teal-700" :
                        profile.role === "accountant" ? "bg-indigo-100 text-indigo-700" :
                        profile.role === "client" ? "bg-pink-100 text-pink-700" :
                        "bg-slate-100 text-slate-700"
                      }`}>
                        <Shield size={11} />
                        {profile.role?.replace("_", " ") || "unassigned"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${profile.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {profile.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{new Date(profile.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { setSelected(profile); setNewRole(profile.role || "recruiter"); setEditModal(true); }}
                          className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                        >
                          Change Role
                        </button>
                        <button
                          onClick={() => toggleActive(profile)}
                          className={`text-xs font-medium cursor-pointer ${profile.is_active ? "text-red-600 hover:text-red-800" : "text-green-600 hover:text-green-800"}`}
                        >
                          {profile.is_active ? "Deactivate" : "Activate"}
                        </button>
                        {canDelete && (
                          <button onClick={() => handleDelete(profile)} className="text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer">Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={editModal} onClose={() => setEditModal(false)} title={`Change Role — ${selected?.full_name || selected?.email}`}>
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Select Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {USER_ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button onClick={() => setEditModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button onClick={updateRole} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition cursor-pointer">Update Role</button>
          </div>
        </div>
      </Modal>

      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Create User">
        <form onSubmit={async (e) => {
          e.preventDefault();
          setFormError(null);
          setCreating(true);
          try {
            const res = await fetch("/api/users/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(createForm),
            });
            const data = await res.json();
            if (!res.ok) { setFormError(data.error || "Failed to create user"); setCreating(false); return; }
            setCreateModal(false);
            setCreateForm({ email: "", password: "", full_name: "", phone: "", role: "recruiter", client_id: "" });
            loadUsers();
          } catch (err: any) { setFormError(err?.message || "Network error"); }
          setCreating(false);
        }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
            <input required type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password *</label>
            <input required type="text" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
            <input value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
            <input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role *</label>
            <select value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole, client_id: "" })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              {USER_ROLES.map((r) => (<option key={r.value} value={r.value}>{r.label}</option>))}
            </select>
          </div>
          {createForm.role === "client" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Company *</label>
              <select required value={createForm.client_id} onChange={(e) => setCreateForm({ ...createForm, client_id: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select Company</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
              </select>
            </div>
          )}
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={creating} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{creating ? "Creating..." : "Create User"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
