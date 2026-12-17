import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard, Users, UserCheck, ClipboardList, GitBranch,
  Building2, Store, Briefcase, PhoneCall, Wallet, FileText,
  BarChart3, Bell, Shield, ChevronLeft, ChevronRight,
  ChevronDown, Check, Target,
} from "lucide-react";
import { ROLE_PERMISSIONS } from "../lib/permissions";
import { type UserRole } from "../lib/types";
import type { ModuleKey } from "../lib/permissions";
import { DEPARTMENTS, deptSlug, useDepartment, type DepartmentId } from "../contexts/DepartmentContext";

interface NavItem {
  label: string; href: string; icon: typeof LayoutDashboard; module: ModuleKey; global?: boolean;
}

const businessNav: NavItem[] = [
  { label: "Clients", href: "/dashboard/clients", icon: Users, module: "clients" },
  { label: "CRM Tracker", href: "/dashboard/crm", icon: Target, module: "crm" },
  { label: "Candidates", href: "/dashboard/candidates", icon: UserCheck, module: "candidates" },
  { label: "Requirements", href: "/dashboard/requirements", icon: ClipboardList, module: "requirements" },
  { label: "Pipeline", href: "/dashboard/pipeline", icon: GitBranch, module: "pipeline" },
  { label: "Staffing", href: "/dashboard/staffing", icon: Building2, module: "staffing" },
  { label: "Franchise", href: "/dashboard/franchise", icon: Store, module: "franchise" },
  { label: "Sales CRM", href: "/dashboard/sales", icon: PhoneCall, module: "sales" },
  { label: "Accounts", href: "/dashboard/accounts", icon: Wallet, module: "accounts" },
  { label: "Documents", href: "/dashboard/documents", icon: FileText, module: "documents" },
  { label: "Reports", href: "/dashboard/reports", icon: BarChart3, module: "reports" },
];

const globalNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, module: "dashboard" },
  { label: "HRMS", href: "/dashboard/hrms", icon: Briefcase, module: "hrms", global: true },
  { label: "Notifications", href: "/dashboard/notifications", icon: Bell, module: "notifications", global: true },
  { label: "Users", href: "/dashboard/users", icon: Shield, module: "users", global: true },
];

const BUSINESS_ROLES = new Set(["super_admin", "director", "accountant"]);

export default function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { role: userRole } = useAuth();
  const { dept, setDept } = useDepartment();
  const [collapsed, setCollapsed] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const deptRef = useRef<HTMLDivElement>(null);

  const role = userRole as UserRole | null;
  const allowed = role ? ROLE_PERMISSIONS[role] : (["dashboard"] as ModuleKey[]);
  const isSuperAdmin = role === "super_admin";
  const isGlobal = role === "super_admin" || role === "director" || role === "accountant" || role === "hr_manager";
  const showDeptSwitcher = role ? BUSINESS_ROLES.has(role) : false;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (deptRef.current && !deptRef.current.contains(e.target as Node)) setDeptOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const hrefFor = (item: NavItem) => {
    if (item.global) return item.href;
    if (item.href === "/dashboard") return dept ? `/dashboard/${deptSlug(dept)}` : "/dashboard";
    if (!dept) return item.href;
    return `/dashboard/${deptSlug(dept)}${item.href.replace("/dashboard", "")}`;
  };

  const chooseDept = (d: DepartmentId | null) => {
    setDept(d);
    setDeptOpen(false);
    navigate(d ? `/dashboard/${deptSlug(d)}` : "/dashboard");
  };

  const deptLabel = dept ? (DEPARTMENTS.find((d) => d.id === dept)?.label ?? "Department") : (isGlobal ? "All Departments" : "Select Department");

  const renderLink = (item: NavItem) => {
    const href = hrefFor(item);
    const active = pathname === href;
    return (
      <Link key={item.href} to={href}
        className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${active ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}
        title={collapsed ? item.label : undefined}>
        <item.icon size={18} className="shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  const visibleBusiness = businessNav.filter((i) => allowed.includes(i.module));
  const visibleGlobal = globalNav.filter((i) => allowed.includes(i.module));

    return (
    <aside className={`bg-slate-900 text-white flex flex-col transition-all duration-300 ${collapsed ? "w-16" : "w-60"} shrink-0`}>
      <div className={`flex items-center justify-between h-16 px-4 border-b ${collapsed ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white"}`}>
        {!collapsed && (
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="YYJCPL" className="h-10 w-auto" />
            <span className={`font-bold text-lg tracking-tight whitespace-nowrap ${collapsed ? "text-white" : "text-slate-900"}`}>YYJCPL CRM</span>
          </div>
        )}
        <button onClick={() => setCollapsed(!collapsed)} className={`p-1.5 rounded-lg cursor-pointer transition ${collapsed ? "hover:bg-slate-700 text-white" : "hover:bg-slate-100 text-slate-700"}`}>
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>
      {showDeptSwitcher && (
        <div className="px-2 pt-3" ref={deptRef}>
          <button onClick={() => setDeptOpen(!deptOpen)}
            className="flex items-center justify-between w-full px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm transition cursor-pointer">
            <span className="truncate">{deptLabel}</span>
            <ChevronDown size={15} className={`shrink-0 transition-transform ${deptOpen ? "rotate-180" : ""}`} />
          </button>
          {deptOpen && (
            <div className="mt-1 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden shadow-lg z-20">
              {isSuperAdmin && (
                <button onClick={() => chooseDept(null)} className={`flex items-center gap-2 w-full px-3 py-2 text-left text-sm hover:bg-slate-700 cursor-pointer ${dept === null ? "text-blue-400" : "text-slate-300"}`}>
                  <Check size={14} className={dept === null ? "opacity-100" : "opacity-0"} />
                  All Departments
                </button>
              )}
              {DEPARTMENTS.map((d) => (
                <button key={d.id} onClick={() => chooseDept(d.id)} className={`flex items-center gap-2 w-full px-3 py-2 text-left text-sm hover:bg-slate-700 cursor-pointer ${dept === d.id ? "text-blue-400" : "text-slate-300"}`}>
                  <Check size={14} className={dept === d.id ? "opacity-100" : "opacity-0"} />
                  {d.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {visibleGlobal.length > 0 && (
          <p className="px-3 pt-1 pb-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{collapsed ? "" : "Overview"}</p>
        )}
        {visibleGlobal.map(renderLink)}
        {role === "client" && (
          <>
            {!collapsed && <p className="px-3 pt-3 pb-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Services</p>}
            {renderLink({ label: "Staffing", href: "/dashboard/client-staffing", icon: Briefcase, module: "hrms", global: true })}
          </>
        )}
        {visibleBusiness.length > 0 && dept && (
          <p className="px-3 pt-3 pb-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{collapsed ? "" : deptLabel}</p>
        )}
        {visibleBusiness.length > 0 && !dept && isGlobal && (
          <p className="px-3 pt-3 pb-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{collapsed ? "" : "Business"}</p>
        )}
        {visibleBusiness.map(renderLink)}
      </nav>
    </aside>
  );
}
