import { Outlet, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { LogOut, ChevronDown } from "lucide-react";
import Sidebar from "../components/Sidebar";
import { useAuth } from "../contexts/AuthContext";
import { USER_ROLES } from "../lib/types";
import { supabase, refreshCurrentUser } from "../lib/supabase/client";
import { api } from "../lib/attendanceApi";
import Avatar from "../components/Avatar";

export default function DashboardLayout() {
  const navigate = useNavigate();
  const { user, role, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [branchName, setBranchName] = useState<string | null>(null);
  const [myPhoto, setMyPhoto] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const roleLabel = USER_ROLES.find((r) => r.value === role)?.label ?? "";

  useEffect(() => {
    if (!user?.branch_id) return;
    supabase.from("branches").select("id, name").then(({ data }) => {
      const b = data?.find((x: any) => x.id === user.branch_id);
      if (b) setBranchName(b.name);
    }, () => {});
  }, [user?.branch_id]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setMyPhoto(null);
    (async () => {
      let photo: string | null = null;
      // The login response can be stale (photo set later by HRMS, or account
      // linked after first login). Ask the API for the current avatar first.
      const fresh = await refreshCurrentUser();
      if (cancelled) return;
      const avatar = fresh?.avatar_url || user.avatar_url || null;
      const { data } = await supabase.from("employees").select("id, user_id, email, photo_url, full_name").eq("user_id", user.id).limit(1);
      if (cancelled) return;
      if (data && data[0]?.photo_url) photo = data[0].photo_url;
      if (!photo && user.email) {
        const { data: byEmail } = await supabase.from("employees").select("id, user_id, email, photo_url, full_name").eq("email", user.email).limit(1);
        if (cancelled) return;
        if (byEmail && byEmail[0]?.photo_url) photo = byEmail[0].photo_url;
      }
      if (cancelled) return;
      // Fall back to the profile avatar stored at login (set by HRMS photo sync),
      // so accounts without a linked employee record still show their picture.
      setMyPhoto(photo || avatar);
    })();
    return () => { cancelled = true; };
  }, [user?.id, user?.email, user?.avatar_url]);

  // CRM usage heartbeat: records how long each employee has the CRM open so the
  // CRM Tracker -> Employee Report can show time spent in CRM between 10:00-19:00.
  useEffect(() => {
    if (!user?.id) return;
    const KEY = "yyjcpl_crm_session";
    let sid = sessionStorage.getItem(KEY);
    if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
      sid = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      sessionStorage.setItem(KEY, sid);
    }
    let stopped = false;
    const ping = () => {
      if (stopped || document.visibilityState === "hidden") return;
      api("/api/crm/heartbeat", { method: "POST", body: JSON.stringify({ session_id: sid }) }).catch(() => {});
    };
    ping();
    const timer = setInterval(ping, 60000);
    const onVisible = () => { if (document.visibilityState === "visible") ping(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.id]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const handleLogout = () => {
    signOut();
    navigate("/login");
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-end px-6 shrink-0">
          <div className="relative" ref={ref}>
            <button
              onClick={() => setOpen(!open)}
              className="flex items-center gap-3 pl-2 pr-3 py-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <Avatar src={myPhoto} name={user?.full_name || user?.email} size={36} />
              <div className="text-left hidden sm:block">
                <p className="text-sm font-medium text-slate-900 leading-none truncate max-w-[150px]">{user?.full_name || user?.email}</p>
                <p className="text-xs text-slate-500 truncate">
                  {roleLabel}
                  {branchName ? ` · ${branchName}` : ""}
                </p>
              </div>
              <ChevronDown size={16} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-sm font-medium text-slate-900 truncate">{user?.full_name || user?.email}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition cursor-pointer"
                >
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
