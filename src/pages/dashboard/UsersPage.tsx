import { useEffect, useState, useMemo } from "react";
import Modal from "../../components/Modal";
import Avatar from "../../components/Avatar";
import { supabase, API_BASE } from "../../lib/supabase/client";
import { USER_ROLES, type UserRole } from "../../lib/types";
import { DEPARTMENTS, defaultDeptForRole } from "../../contexts/DepartmentContext";
import { Shield, Plus, Search, MapPin, Key, Eye, EyeOff } from "lucide-react";

interface Profile {
  id: string; email: string | null; full_name: string | null; role: UserRole | null;
  role_label?: string | null;
  phone: string | null; is_active: boolean; created_at: string; branch_id: string | null;
  avatar_url: string | null; department_id: string | null;
}

interface CustomRole { id: string; label: string; base_role: UserRole; }
interface DeptOption { id: string; label: string; }
interface RoleChoice { pick: string; label: string; role: UserRole; roleLabel: string | null; }

export default function UsersPage() {
  const [data, setData] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState(false);
  const [createModal, setCreateModal] = useState(false);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<UserRole>("recruiter");
  const [newDept, setNewDept] = useState<string>("");
  const [newBranch, setNewBranch] = useState<string>("");
  const [createForm, setCreateForm] = useState({ email: "", password: "", full_name: "", phone: "", role: "recruiter" as UserRole, client_id: "", branch_id: "", department_id: defaultDeptForRole("recruiter") || "" });
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [employees, setEmployees] = useState<{ user_id: string | null; email: string | null; photo_url: string | null; full_name: string | null }[]>([]);
  const [currentUserBranch, setCurrentUserBranch] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [pwModal, setPwModal] = useState(false);
  const [pwTarget, setPwTarget] = useState<Profile | null>(null);
  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [showPw, setShowPw] = useState({ current: false, new: false, confirm: false });
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [deptOptions, setDeptOptions] = useState<DeptOption[]>(DEPARTMENTS.map((d) => ({ id: d.id, label: d.label })));
  const [createRolePick, setCreateRolePick] = useState("base:recruiter");
  const [editRolePick, setEditRolePick] = useState("base:recruiter");
  const [newRoleLabel, setNewRoleLabel] = useState<string | null>(null);
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleBase, setNewRoleBase] = useState<UserRole>("recruiter");
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState("");
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [optionSaving, setOptionSaving] = useState(false);
  const filtered = useMemo(() => {
    if (!searchQuery) return data;
    const q = searchQuery.toLowerCase();
    return data.filter((p) =>
      (p.full_name || "").toLowerCase().includes(q) || (p.email || "").toLowerCase().includes(q) ||
      (p.phone || "").toLowerCase().includes(q) || (p.role || "").toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  const loadUsers = async () => {
    setLoading(true);
    const { data: d } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
    if (d) setData(d as Profile[]);
    setLoading(false);
  };

  // Load the roles / departments / branches that HR & the Owner manage. The
  // static departments are kept as a fallback so the form always works.
  const loadOptions = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch(`${API_BASE}/api/auth/options`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!res.ok) return;
      const j = await res.json();
      if (Array.isArray(j.roles)) setCustomRoles(j.roles);
      if (Array.isArray(j.departments) && j.departments.length) setDeptOptions(j.departments);
      if (Array.isArray(j.branches)) setBranches(j.branches.map((b: any) => ({ id: b.id, name: b.name })));
    } catch { /* keep fallbacks */ }
  };

  useEffect(() => {
    loadUsers();
    loadOptions();
    supabase.from("clients").select("id, company_name").order("company_name").then(({ data: d }) => { if (d) setClients(d); }, () => {});
    supabase.from("branches").select("id, name").order("name").then(({ data: d }) => { if (d) setBranches(d); }, () => {});
    supabase.from("employees").select("user_id, email, photo_url, full_name").then(({ data: d }) => { if (d) setEmployees(d); }, () => {});
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then((result) => {
      const user = result.data?.user ?? null;
      if (user) {
        setCurrentUserId(user.id);
        supabase.from("profiles").select("role, branch_id").eq("id", user.id).single().then(({ data }) => {
          if (data) { setCurrentRole(data.role); setCurrentUserBranch(data.branch_id ?? null); }
        }, () => {});
      }
    }, () => {});
  }, []);

  const branchMap = useMemo(() => {
    const m: Record<string, string> = {};
    branches.forEach((b) => { m[b.id] = b.name; });
    return m;
  }, [branches]);

  const photoFor = (profile: Profile): string | null => {
    if (profile.avatar_url) return profile.avatar_url;
    const email = (profile.email || "").toLowerCase();
    const emp = employees.find((e) =>
      (e.user_id && e.user_id === profile.id) ||
      (email && e.email && String(e.email).toLowerCase() === email)
    );
    return emp?.photo_url || null;
  };

  const isSuperAdmin = currentRole === "super_admin";

  // HR gets the same user-management actions as the Owner, but never on Owner /
  // Director / Franchise-Owner accounts (those stay Owner-only).
  const canManageUsers = currentRole === "super_admin" || currentRole === "hr_manager";
  const canToggleActive = currentRole === "super_admin" || currentRole === "director" || currentRole === "hr_manager";
  const canDelete = currentRole === "super_admin" || currentRole === "director" || currentRole === "hr_manager";
  const PROTECTED_ROLES = ["super_admin", "director", "franchise_owner"];
  // HR may not act on Owner / Director / Franchise-Owner accounts, and the
  // server keeps HR writes inside its own branch, so hide actions that would
  // just fail there.
  const canActOnRow = (profile: Profile) => {
    if (currentRole !== "hr_manager") return true;
    if (PROTECTED_ROLES.includes(profile.role || "")) return false;
    if (currentUserBranch && profile.branch_id !== currentUserBranch) return false;
    return true;
  };

  const allowedRoles = useMemo(() => {
    if (currentRole === "super_admin") return USER_ROLES;
    if (currentRole === "director") return USER_ROLES.filter((r) => r.value !== "super_admin");
    return USER_ROLES.filter((r) => !["super_admin", "director", "franchise_owner"].includes(r.value));
  }, [currentRole]);

  // Existing base roles + any custom roles HR/Owner added. A custom role keeps
  // its own label but uses its base role's permissions.
  const roleChoices = useMemo<RoleChoice[]>(() => {
    const baseLabel = (v: string) => USER_ROLES.find((r) => r.value === v)?.label || v;
    const base: RoleChoice[] = allowedRoles.map((r) => ({ pick: `base:${r.value}`, label: r.label, role: r.value, roleLabel: null }));
    const custom: RoleChoice[] = customRoles
      .filter((c) => allowedRoles.some((r) => r.value === c.base_role))
      .map((c) => ({ pick: `custom:${c.id}`, label: `${c.label} (${baseLabel(c.base_role)})`, role: c.base_role, roleLabel: c.label }));
    return [...base, ...custom];
  }, [allowedRoles, customRoles]);

  const postOption = async (path: string, body: Record<string, any>) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not signed in");
    const res = await fetch(`${API_BASE}/api/auth/options/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error || "Could not save");
    return j;
  };

  const addRoleOption = async () => {
    if (!newRoleName.trim()) { setFormError("Enter a role name"); return; }
    setFormError(null); setOptionSaving(true);
    try {
      const j = await postOption("role", { label: newRoleName.trim(), base_role: newRoleBase });
      await loadOptions();
      const base = (j?.role?.base_role || newRoleBase) as UserRole;
      setNewRoleLabel(j?.role?.label || newRoleName.trim());
      setCreateForm((f) => ({ ...f, role: base }));
      setCreateRolePick(`custom:${j?.role?.id}`);
      setNewRoleName(""); setAddRoleOpen(false);
    } catch (e: any) { setFormError(e?.message || "Could not add role"); }
    setOptionSaving(false);
  };

  const addDepartmentOption = async () => {
    if (!newDeptName.trim()) { setFormError("Enter a department name"); return; }
    setFormError(null); setOptionSaving(true);
    try {
      const j = await postOption("department", { label: newDeptName.trim() });
      await loadOptions();
      const id = j?.department?.id;
      setCreateForm((f) => ({ ...f, department_id: id }));
      setNewDept(id); // keep the Change Role dialog in step when used there
      setNewDeptName(""); setAddDeptOpen(false);
    } catch (e: any) { setFormError(e?.message || "Could not add department"); }
    setOptionSaving(false);
  };

  const addBranchOption = async () => {
    if (!newBranchName.trim()) { setFormError("Enter a branch name"); return; }
    setFormError(null); setOptionSaving(true);
    try {
      const j = await postOption("branch", { name: newBranchName.trim() });
      await loadOptions();
      const id = j?.branch?.id;
      setCreateForm((f) => ({ ...f, branch_id: id }));
      setNewBranch(id);
      setNewBranchName(""); setAddBranchOpen(false);
    } catch (e: any) { setFormError(e?.message || "Could not add branch"); }
    setOptionSaving(false);
  };

  const updateRole = async () => {
    if (!selected) return;
    const dept = newRole === "super_admin" || newRole === "director" ? null : (newDept || null);
    const branch = newRole === "super_admin" || newRole === "director" ? null : (newBranch || null);
    const { error } = await supabase.from("profiles").update({ role: newRole, role_label: newRoleLabel, department_id: dept, branch_id: branch }).eq("id", selected.id);
    if (error) {
      const status = (error as any)?.status;
      if (status === 401 || status === 403) {
        // The server decides by the role on record, not by what this tab
        // displays. Re-read my own role: if this tab's session went stale
        // (another login replaced it, or it expired), say so exactly.
        try {
          const { data: me } = await supabase.from("profiles").select("role").eq("id", currentUserId).limit(1);
          const myRole = Array.isArray(me) ? (me[0] as any)?.role : (me as any)?.role;
          if (!myRole || myRole !== "super_admin") {
            alert("This session is no longer an Owner session (it changed or expired in another tab/window). Please log out and log in again, then retry.");
            setEditModal(false);
            await loadUsers();
            return;
          }
        } catch { /* fall through to raw message */ }
      }
      alert(error.message);
      return;
    }
    if (branch) {
      await supabase.from("employees").update({ branch_id: branch }).eq("user_id", selected.id);
      if (selected.email) {
        const { data: empByEmail } = await supabase.from("employees").select("id").eq("email", selected.email).limit(1);
        if (empByEmail && empByEmail[0]) await supabase.from("employees").update({ branch_id: branch }).eq("id", empByEmail[0].id);
      }
    }
    // Keep the linked employee record's HR-facing department in step with the
    // login account (employees.department stores the readable label).
    const empDept = deptOptions.find((d) => d.id === dept)?.label || null;
    await supabase.from("employees").update({ department: empDept }).eq("user_id", selected.id);
    if (selected.email) {
      const { data: empByEmail } = await supabase.from("employees").select("id").eq("email", selected.email).limit(1);
      if (empByEmail && empByEmail[0]) await supabase.from("employees").update({ department: empDept }).eq("id", empByEmail[0].id);
    }
    setEditModal(false); await loadUsers();
  };

  const toggleActive = async (profile: Profile) => {
    if (!canToggleActive) { alert("Only admins can activate or deactivate users"); return; }
    if (profile.id === currentUserId) { alert("You cannot deactivate your own account"); return; }
    const { error } = await supabase.from("profiles").update({ is_active: !profile.is_active }).eq("id", profile.id);
    if (error) alert(error.message);
    await loadUsers();
  };

  const handleDelete = async (profile: Profile) => {
    if (!confirm(`Permanently delete user ${profile.full_name || profile.email}?`)) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { alert("Not signed in"); return; }
    const res = await fetch(`${API_BASE}/api/auth/users/${encodeURIComponent(profile.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) {
      const resBody = await res.json().catch(() => ({}));
      alert("Delete failed: " + (resBody?.error || "Unknown error"));
      return;
    }
    await loadUsers();
  };

  const handleChangePassword = async () => {
    if (!pwTarget) return;
    setPwError(null);
    if (pwForm.new_password.length < 6) { setPwError("Password must be at least 6 characters"); return; }
    if (pwForm.new_password !== pwForm.confirm_password) { setPwError("Passwords do not match"); return; }
    const isSelf = pwTarget.id === currentUserId;
    if (isSelf && !pwForm.current_password) { setPwError("Current password is required"); return; }
    setPwLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not signed in");
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ user_id: pwTarget.id, new_password: pwForm.new_password, current_password: isSelf ? pwForm.current_password : undefined }),
      });
      const resBody = await res.json();
      if (!res.ok) throw new Error(resBody?.error || "Failed to change password");
      alert("Password changed successfully");
      setPwModal(false);
      setPwForm({ current_password: "", new_password: "", confirm_password: "" });
    } catch (err: any) { setPwError(err?.message || "Error"); }
    setPwLoading(false);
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
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500" />
        {loading ? (
          <div className="flex items-center justify-center py-16"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 bg-slate-50">
                {["Name", "Email", "Phone", "Role", "Department", "Branch", "Status", "Joined", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {filtered.map((profile) => (
                  <tr key={profile.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
                    <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar src={photoFor(profile)} name={profile.full_name} size={32} /><span className="font-medium text-slate-900">{profile.full_name || "—"}</span></div></td>
                    <td className="px-4 py-3 text-slate-700">{profile.email || "—"}</td>
                    <td className="px-4 py-3 text-slate-700">{profile.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        profile.role === "super_admin" ? "bg-purple-100 text-purple-700" : profile.role === "director" ? "bg-red-100 text-red-700" :
                        profile.role === "hr_manager" ? "bg-blue-100 text-blue-700" : profile.role === "recruiter" ? "bg-green-100 text-green-700" :
                        profile.role === "sales_executive" ? "bg-orange-100 text-orange-700" : profile.role === "franchise_owner" ? "bg-teal-100 text-teal-700" :
                        profile.role === "accountant" ? "bg-indigo-100 text-indigo-700" : profile.role === "client" ? "bg-pink-100 text-pink-700" :
                        profile.role === "it_team" ? "bg-cyan-100 text-cyan-700" : profile.role === "personal_assistant" ? "bg-amber-100 text-amber-700" :
                        profile.role === "operational_executive" ? "bg-lime-100 text-lime-700" :
                        "bg-slate-100 text-slate-700"}`}>
                        <Shield size={11} /> {(profile.role_label || profile.role)?.replace(/_/g, " ") || "unassigned"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {profile.role === "super_admin" || profile.role === "director" ? (
                        <span className="text-xs text-slate-400">All</span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                          {DEPARTMENTS.find((d) => d.id === profile.department_id)?.label || "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {profile.branch_id ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-600"><MapPin size={11} /> {branchMap[profile.branch_id] || "—"}</span>
                      ) : (
                        <span className="text-xs text-slate-400">All</span>
                      )}
                    </td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${profile.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{profile.is_active ? "Active" : "Inactive"}</span></td>
                    <td className="px-4 py-3 text-slate-500">{new Date(profile.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {canManageUsers && canActOnRow(profile) && <button onClick={() => {
                          const match = profile.role_label ? customRoles.find((c) => c.label === profile.role_label && c.base_role === profile.role) : null;
                          setSelected(profile);
                          setNewRole(profile.role || "recruiter");
                          setNewRoleLabel(profile.role_label || null);
                          setEditRolePick(match ? `custom:${match.id}` : `base:${profile.role || "recruiter"}`);
                          setNewDept(profile.department_id || "");
                          setNewBranch(profile.branch_id || "");
                          setEditModal(true);
                        }} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">Change Role</button>}
                        {canManageUsers && canActOnRow(profile) && <button onClick={() => { setPwTarget(profile); setPwForm({ current_password: "", new_password: "", confirm_password: "" }); setPwError(null); setShowPw({ current: false, new: false, confirm: false }); setPwModal(true); }} className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-800 font-medium cursor-pointer"><Key size={12} /> Password</button>}
                        {canToggleActive && canActOnRow(profile) && <button onClick={() => toggleActive(profile)} className={`text-xs font-medium cursor-pointer ${profile.is_active ? "text-red-600 hover:text-red-800" : "text-green-600 hover:text-green-800"}`}>{profile.is_active ? "Deactivate" : "Activate"}</button>}
                        {canDelete && canActOnRow(profile) && <button onClick={() => handleDelete(profile)} className="text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer">Delete</button>}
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
          <div><label className="block text-sm font-medium text-slate-700 mb-2">Select Role</label>
            <select value={editRolePick} onChange={(e) => {
              const pick = e.target.value;
              const choice = roleChoices.find((c) => c.pick === pick);
              setEditRolePick(pick);
              if (choice) {
                setNewRole(choice.role);
                setNewRoleLabel(choice.roleLabel);
                setNewDept(choice.role === "super_admin" || choice.role === "director" ? "" : (defaultDeptForRole(choice.role) || ""));
              }
            }} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none">
              {roleChoices.map((c) => (<option key={c.pick} value={c.pick}>{c.label}</option>))}
            </select>
          </div>
          {newRole !== "super_admin" && newRole !== "director" && (
            <div><label className="block text-sm font-medium text-slate-700 mb-2">Branch</label>
              <select value={newBranch} onChange={(e) => setNewBranch(e.target.value)} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="">Select Branch</option>
                {branches.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
              </select>
              <p className="text-xs text-slate-400 mt-1.5">The linked employee record moves to this branch too.</p>
            </div>
          )}
          {newRole !== "super_admin" && newRole !== "director" && newRole !== "client" && (
            <div><label className="block text-sm font-medium text-slate-700 mb-2">Department</label>
              <select value={newDept} onChange={(e) => setNewDept(e.target.value)} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="">Select Department</option>
                {deptOptions.map((d) => (<option key={d.id} value={d.id}>{d.label}</option>))}
              </select>
              <p className="text-xs text-slate-400 mt-1.5">The user will only see this department's data after logging in.</p>
            </div>
          )}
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
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error("Not signed in");
            if (createForm.password.length < 6) throw new Error("Password must be at least 6 characters");
            const chosen = roleChoices.find((c) => c.pick === createRolePick);
            const role = chosen?.role || createForm.role;
            const role_label = chosen?.roleLabel ?? null;
            const canAssignBranch = isSuperAdmin || currentRole === "director" || currentRole === "hr_manager";
            if (canAssignBranch && role !== "super_admin" && !createForm.branch_id) throw new Error("Select a branch for this user");
            const payload = {
              ...createForm,
              role,
              role_label,
              ...(canAssignBranch ? {} : { branch_id: undefined }),
            };
            const res = await fetch(`${API_BASE}/api/auth/create-user`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
              body: JSON.stringify(payload),
            });
            const resBody = await res.json();
            if (!res.ok) throw new Error(resBody?.error || "Failed to create user");
            alert("Account created successfully");
            setCreateModal(false);
            setCreateForm({ email: "", password: "", full_name: "", phone: "", role: "recruiter", client_id: "", branch_id: "", department_id: defaultDeptForRole("recruiter") || "" });
            setCreateRolePick("base:recruiter");
            setNewRoleLabel(null);
            await loadUsers();
          } catch (err: any) { setFormError(err?.message || "Error"); }
          setCreating(false);
        }} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Email *</label><input required type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Password *</label><input required type="password" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label><input value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">Role *</label>
              <button type="button" onClick={() => setAddRoleOpen((o) => !o)} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">+ Add role</button>
            </div>
            <select value={createRolePick} onChange={(e) => {
              const pick = e.target.value;
              const choice = roleChoices.find((c) => c.pick === pick);
              setCreateRolePick(pick);
              if (choice) {
                setNewRoleLabel(choice.roleLabel);
                setCreateForm({ ...createForm, role: choice.role, client_id: "", department_id: defaultDeptForRole(choice.role) || "" });
              }
            }} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
              {roleChoices.map((c) => (<option key={c.pick} value={c.pick}>{c.label}</option>))}
            </select>
            {addRoleOpen && (
              <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="New role name (e.g. Branch Manager)" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                <select value={newRoleBase} onChange={(e) => setNewRoleBase(e.target.value as UserRole)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                  {allowedRoles.map((r) => (<option key={r.value} value={r.value}>{r.label}</option>))}
                </select>
                <p className="text-[11px] text-slate-500">The new role gets the same access as the base role you choose.</p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAddRoleOpen(false)} className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">Cancel</button>
                  <button type="button" disabled={optionSaving} onClick={addRoleOption} className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">{optionSaving ? "Adding..." : "Add role"}</button>
                </div>
              </div>
            )}
          </div>
          {createForm.role !== "super_admin" && createForm.role !== "director" && createForm.role !== "client" && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">Department</label>
                <button type="button" onClick={() => setAddDeptOpen((o) => !o)} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">+ Add department</button>
              </div>
              <select value={createForm.department_id} onChange={(e) => setCreateForm({ ...createForm, department_id: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select Department</option>
                {deptOptions.map((d) => (<option key={d.id} value={d.id}>{d.label}</option>))}
              </select>
              {addDeptOpen && (
                <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <input value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} placeholder="New department name" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setAddDeptOpen(false)} className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">Cancel</button>
                    <button type="button" disabled={optionSaving} onClick={addDepartmentOption} className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">{optionSaving ? "Adding..." : "Add department"}</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {createForm.role === "client" && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Company *</label>
              <select required value={createForm.client_id} onChange={(e) => setCreateForm({ ...createForm, client_id: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select Company</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
              </select>
            </div>
          )}
          {(isSuperAdmin || currentRole === "director" || currentRole === "hr_manager") && createForm.role !== "super_admin" && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">Branch *</label>
                <button type="button" onClick={() => setAddBranchOpen((o) => !o)} className="text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">+ Add branch</button>
              </div>
              <select required value={createForm.branch_id} onChange={(e) => setCreateForm({ ...createForm, branch_id: e.target.value })} className="w-full px-3 py-2.5 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Select Branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              {addBranchOpen && (
                <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <input value={newBranchName} onChange={(e) => setNewBranchName(e.target.value)} placeholder="New branch name" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setAddBranchOpen(false)} className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">Cancel</button>
                    <button type="button" disabled={optionSaving} onClick={addBranchOption} className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">{optionSaving ? "Adding..." : "Add branch"}</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {!isSuperAdmin && currentRole !== "director" && currentRole !== "hr_manager" && currentUserBranch && (
            <p className="text-xs text-slate-500">New account will join your branch: {branchMap[currentUserBranch] || currentUserBranch}</p>
          )}
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={creating} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{creating ? "Creating..." : "Create User"}</button>
          </div>
        </form>
      </Modal>
      <Modal open={pwModal} onClose={() => setPwModal(false)} title={`Change Password — ${pwTarget?.full_name || pwTarget?.email}`}>
        <div className="space-y-4">
          {pwTarget?.id === currentUserId && (
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Current Password *</label>
              <div className="relative"><input type={showPw.current ? "text" : "password"} value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} className="w-full px-3 py-2.5 pr-10 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /><button type="button" onClick={() => setShowPw({ ...showPw, current: !showPw.current })} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">{showPw.current ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
            </div>
          )}
          <div><label className="block text-sm font-medium text-slate-700 mb-1">New Password *</label>
            <div className="relative"><input type={showPw.new ? "text" : "password"} value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} className="w-full px-3 py-2.5 pr-10 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /><button type="button" onClick={() => setShowPw({ ...showPw, new: !showPw.new })} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">{showPw.new ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password *</label>
            <div className="relative"><input type={showPw.confirm ? "text" : "password"} value={pwForm.confirm_password} onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })} className="w-full px-3 py-2.5 pr-10 bg-white text-gray-900 border border-slate-400 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /><button type="button" onClick={() => setShowPw({ ...showPw, confirm: !showPw.confirm })} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">{showPw.confirm ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          </div>
          {pwError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{pwError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button onClick={() => setPwModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button onClick={handleChangePassword} disabled={pwLoading} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{pwLoading ? "Saving..." : "Change Password"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
