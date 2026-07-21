"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  ClipboardList,
  GitBranch,
  Building2,
  Store,
  Briefcase,
  PhoneCall,
  Wallet,
  FileText,
  BarChart3,
  Bell,
  Shield,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { USER_ROLES, type UserRole } from "@/lib/types";
import type { ModuleKey } from "@/lib/permissions";

const navItems: { label: string; href: string; icon: typeof LayoutDashboard; module: ModuleKey }[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, module: "dashboard" },
  { label: "Clients", href: "/dashboard/clients", icon: Users, module: "clients" },
  { label: "Candidates", href: "/dashboard/candidates", icon: UserCheck, module: "candidates" },
  { label: "Requirements", href: "/dashboard/requirements", icon: ClipboardList, module: "requirements" },
  { label: "Pipeline", href: "/dashboard/pipeline", icon: GitBranch, module: "pipeline" },
  { label: "Staffing", href: "/dashboard/staffing", icon: Building2, module: "staffing" },
  { label: "Franchise", href: "/dashboard/franchise", icon: Store, module: "franchise" },
  { label: "HRMS", href: "/dashboard/hrms", icon: Briefcase, module: "hrms" },
  { label: "Sales CRM", href: "/dashboard/sales", icon: PhoneCall, module: "sales" },
  { label: "Accounts", href: "/dashboard/accounts", icon: Wallet, module: "accounts" },
  { label: "Documents", href: "/dashboard/documents", icon: FileText, module: "documents" },
  { label: "Reports", href: "/dashboard/reports", icon: BarChart3, module: "reports" },
  { label: "Notifications", href: "/dashboard/notifications", icon: Bell, module: "notifications" },
  { label: "Users", href: "/dashboard/users", icon: Shield, module: "users" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [collapsed, setCollapsed] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [userName, setUserName] = useState<string>("");

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();
      if (profile) {
        setRole(profile.role as UserRole);
        setUserName(profile.full_name || user.email || "");
      }
    });
  }, [supabase]);

  const allowed = role ? ROLE_PERMISSIONS[role] : (["dashboard"] as ModuleKey[]);
  const visibleNav = navItems.filter((item) => allowed.includes(item.module));
  const roleLabel = USER_ROLES.find((r) => r.value === role)?.label ?? "";

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <aside
      className={`bg-slate-900 text-white flex flex-col transition-all duration-300 ${
        collapsed ? "w-16" : "w-60"
      } shrink-0`}
    >
      <div className="flex items-center justify-between h-16 px-4 border-b border-slate-700">
        {!collapsed && (
          <span className="font-bold text-lg tracking-tight whitespace-nowrap">YYJCPL CRM</span>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded-lg hover:bg-slate-700 cursor-pointer transition"
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {visibleNav.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
              title={collapsed ? item.label : undefined}
            >
              <item.icon size={18} className="shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-700 p-2">
        {!collapsed && (userName || roleLabel) && (
          <div className="px-3 py-2 mb-1">
            <p className="text-sm font-medium text-white truncate">{userName}</p>
            <p className="text-xs text-slate-400 truncate">{roleLabel}</p>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          title={collapsed ? "Logout" : undefined}
        >
          <LogOut size={18} className="shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
