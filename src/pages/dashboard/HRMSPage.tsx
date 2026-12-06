import { useState } from "react";
import { CalendarCheck, CalendarRange, Briefcase, Users, DollarSign, FileBarChart, CalendarDays, Settings, ShieldCheck } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import MyAttendanceTab from "./hrms/MyAttendanceTab";
import AttendanceAdminTab from "./hrms/AttendanceAdminTab";
import LeavesTab from "./hrms/LeavesTab";
import PayrollTab from "./hrms/PayrollTab";
import ReportsTab from "./hrms/ReportsTab";
import HolidaysTab from "./hrms/HolidaysTab";
import SettingsTab from "./hrms/SettingsTab";
import AuditTab from "./hrms/AuditTab";
import EmployeesTab from "./hrms/EmployeesTab";

type TabKey = "my" | "employees" | "attendance" | "leaves" | "payroll" | "reports" | "holidays" | "settings" | "audit";

// Management/ownership roles do not punch attendance, so the self-service tab
// is hidden for them. HR and staff retain it.
const SELF_ATTENDANCE_HIDDEN = new Set(["super_admin", "director", "franchise_owner"]);

const TAB_DEFS: { key: TabKey; label: string; icon: any; hrOnly?: boolean; payroll?: boolean; myOnly?: boolean }[] = [
  { key: "my", label: "My Attendance", icon: CalendarCheck },
  { key: "employees", label: "Employees", icon: Users, hrOnly: true },
  { key: "attendance", label: "Attendance", icon: CalendarRange },
  { key: "leaves", label: "Leaves", icon: Briefcase },
  { key: "payroll", label: "Payroll", icon: DollarSign, payroll: true },
  { key: "reports", label: "Reports", icon: FileBarChart, hrOnly: true },
  { key: "holidays", label: "Holidays", icon: CalendarDays },
  { key: "settings", label: "Settings", icon: Settings, hrOnly: true },
  { key: "audit", label: "Audit", icon: ShieldCheck, hrOnly: true },
];

export default function HRMSPage() {
  const { user } = useAuth();
  const role = user?.role;
  const isHr = role === "super_admin" || role === "director" || role === "hr_manager";
  const canPayroll = isHr || role === "accountant";

  const tabs = TAB_DEFS.filter((t) => {
    if (t.hrOnly && !isHr) return false;
    if (t.payroll && !canPayroll) return false;
    if (t.key === "my" && role && SELF_ATTENDANCE_HIDDEN.has(role)) return false;
    return true;
  });

  const [active, setActive] = useState<TabKey>(isHr ? "employees" : "my");
  const activeTab = tabs.some((t) => t.key === active) ? active : (tabs[0]?.key ?? "my");

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setActive(t.key)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${activeTab === t.key ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "my" && <MyAttendanceTab isHr={isHr} />}
      {activeTab === "employees" && isHr && <EmployeesTab />}
      {activeTab === "attendance" && <AttendanceAdminTab isHr={isHr} />}
      {activeTab === "leaves" && <LeavesTab isHr={isHr} />}
      {activeTab === "payroll" && canPayroll && <PayrollTab />}
      {activeTab === "reports" && isHr && <ReportsTab />}
      {activeTab === "holidays" && <HolidaysTab isHr={isHr} />}
      {activeTab === "settings" && isHr && <SettingsTab />}
      {activeTab === "audit" && isHr && <AuditTab />}
    </div>
  );
}
