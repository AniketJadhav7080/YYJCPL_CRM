import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { supabase, getActiveDepartment, readStoredSession } from "../../lib/supabase/client";
import { api } from "../../lib/attendanceApi";
import Modal from "../../components/Modal";
import PremiumCard from "../../components/PremiumCard";
import {
  Building2, ClipboardList, UserCheck, CalendarCheck,
  TrendingUp, DollarSign, Clock, Users, FileText,
  Handshake, GraduationCap, Target, PieChart, CreditCard, Bell, Store, UserX, ArrowLeft, Briefcase,
} from "lucide-react";

interface StatCard { label: string; icon: any; color: string; key: string; format?: string; }

interface AttendanceSummary {
  date: string;
  month: string;
  headcount: {
    total: number; active: number; inactive: number;
    departments: { department: string; total: number; active: number; inactive: number }[];
  };
  today: { present: number; late: number; early: number; on_leave: number; not_marked: number; missing_checkout: number; is_off: boolean };
  pending: { leaves: number; corrections: number; missing_checkout: number; total: number };
  monthly: {
    month: string; working_days: number; present_days: number; leave_days: number; lwp_days: number;
    absent_days: number; late_count: number; early_count: number; missing_checkout_days: number;
    attendance_percent: number;
    departments: { department: string; employees: number; working_days: number; present_days: number; leave_days: number; attendance_percent: number; late_count: number; early_count: number; missing_checkout_days: number }[];
  };
}

const roleCards: Record<string, StatCard[]> = {
  super_admin: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Revenue (Total)", icon: DollarSign, color: "bg-emerald-500", key: "revenue_total", format: "currency" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
    { label: "Present Today", icon: UserCheck, color: "bg-green-600", key: "present_today" },
    { label: "Absent Today", icon: UserX, color: "bg-red-500", key: "absent_today" },
    { label: "On Leave Today", icon: CalendarCheck, color: "bg-amber-500", key: "leave_today" },
    { label: "Late Today", icon: Clock, color: "bg-orange-500", key: "late_today" },
    { label: "Early Departures", icon: Clock, color: "bg-amber-600", key: "early_today" },
    { label: "Pending Actions", icon: ClipboardList, color: "bg-purple-500", key: "pending_actions" },
    { label: "Attendance This Month", icon: TrendingUp, color: "bg-emerald-500", key: "attendance_percent", format: "percent" },
  ],
  director: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Revenue (Total)", icon: DollarSign, color: "bg-emerald-500", key: "revenue_total", format: "currency" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
    { label: "Total Employees", icon: Users, color: "bg-blue-600", key: "total_employees" },
    { label: "Present Today", icon: UserCheck, color: "bg-green-600", key: "present_today" },
    { label: "Absent Today", icon: UserX, color: "bg-red-500", key: "absent_today" },
    { label: "On Leave Today", icon: CalendarCheck, color: "bg-amber-500", key: "leave_today" },
    { label: "Late Today", icon: Clock, color: "bg-orange-500", key: "late_today" },
    { label: "Early Departures", icon: Clock, color: "bg-amber-600", key: "early_today" },
    { label: "Pending Actions", icon: ClipboardList, color: "bg-purple-500", key: "pending_actions" },
    { label: "Attendance This Month", icon: TrendingUp, color: "bg-emerald-500", key: "attendance_percent", format: "percent" },
  ],
  hr_manager: [
    { label: "Total Employees", icon: Users, color: "bg-blue-500", key: "total_employees" },
    { label: "Open Requirements", icon: ClipboardList, color: "bg-orange-500", key: "open_requirements" },
    { label: "Pending Leaves", icon: CalendarCheck, color: "bg-purple-500", key: "pending_leaves" },
    { label: "Interviews Today", icon: Target, color: "bg-teal-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-green-500", key: "placements_this_month" },
    { label: "Active Placements", icon: Handshake, color: "bg-indigo-500", key: "active_placements" },
    { label: "Total Candidates", icon: UserCheck, color: "bg-pink-500", key: "total_candidates" },
    { label: "Present Today", icon: UserCheck, color: "bg-green-600", key: "present_today" },
    { label: "Absent Today", icon: UserX, color: "bg-red-500", key: "absent_today" },
    { label: "On Leave Today", icon: CalendarCheck, color: "bg-amber-500", key: "leave_today" },
    { label: "Late Today", icon: Clock, color: "bg-orange-500", key: "late_today" },
    { label: "Early Departures", icon: Clock, color: "bg-amber-600", key: "early_today" },
    { label: "Pending Actions", icon: ClipboardList, color: "bg-purple-500", key: "pending_actions" },
    { label: "Attendance This Month", icon: TrendingUp, color: "bg-emerald-500", key: "attendance_percent", format: "percent" },
  ],
  recruiter: [
    { label: "Candidates", icon: Users, color: "bg-blue-500", key: "total_candidates" },
    { label: "Open Requirements", icon: ClipboardList, color: "bg-orange-500", key: "open_requirements" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Total Clients", icon: Building2, color: "bg-green-500", key: "total_clients" },
    { label: "Active Placements", icon: Handshake, color: "bg-indigo-500", key: "active_placements" },
  ],
  sales_executive: [
    { label: "Total Leads", icon: Users, color: "bg-blue-500", key: "total_leads" },
    { label: "Won This Month", icon: TrendingUp, color: "bg-green-500", key: "won_this_month" },
    { label: "Quotations Sent", icon: FileText, color: "bg-orange-500", key: "quotations_sent" },
    { label: "Deals in Progress", icon: Target, color: "bg-purple-500", key: "deals_in_progress" },
    { label: "Total Won Value", icon: DollarSign, color: "bg-emerald-500", key: "total_deals_value", format: "currency" },
    { label: "Pending Follow-ups", icon: Bell, color: "bg-red-500", key: "pending_followups" },
  ],
  franchise_owner: [
    { label: "My Leads", icon: Users, color: "bg-blue-500", key: "my_leads" },
    { label: "Trainings Completed", icon: GraduationCap, color: "bg-green-500", key: "trainings_completed" },
    { label: "Total Trainings", icon: FileText, color: "bg-orange-500", key: "total_trainings" },
    { label: "My Documents", icon: FileText, color: "bg-purple-500", key: "my_documents" },
    { label: "Active Franchises", icon: Building2, color: "bg-teal-500", key: "active_franchises" },
  ],
  accountant: [
    { label: "Paid This Month", icon: CreditCard, color: "bg-green-500", key: "paid_this_month" },
    { label: "Pending Invoices", icon: FileText, color: "bg-orange-500", key: "pending_invoices" },
    { label: "Overdue Invoices", icon: Clock, color: "bg-red-500", key: "overdue_invoices" },
    { label: "Total Revenue", icon: DollarSign, color: "bg-emerald-500", key: "total_revenue", format: "currency" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
    { label: "Total Expenses", icon: PieChart, color: "bg-indigo-500", key: "total_expenses", format: "currency" },
  ],
  client: [
    { label: "My Agreements", icon: FileText, color: "bg-blue-500", key: "my_agreements" },
    { label: "My Documents", icon: FileText, color: "bg-orange-500", key: "my_documents" },
    { label: "My Invoices", icon: DollarSign, color: "bg-green-500", key: "my_invoices" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
    { label: "My Contacts", icon: Users, color: "bg-purple-500", key: "my_contacts" },
    { label: "Active Services", icon: Building2, color: "bg-teal-500", key: "active_services" },
  ],
  it_team: [
    { label: "Total Documents", icon: FileText, color: "bg-blue-500", key: "my_documents" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
  ],
  personal_assistant: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Total Candidates", icon: UserCheck, color: "bg-green-500", key: "total_candidates" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Total Documents", icon: FileText, color: "bg-indigo-500", key: "my_documents" },
  ],
  operational_executive: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Total Employees", icon: Users, color: "bg-orange-500", key: "total_employees" },
    { label: "Active Franchises", icon: Store, color: "bg-purple-500", key: "active_franchises" },
    { label: "Pending Invoices", icon: FileText, color: "bg-red-500", key: "pending_invoices" },
    { label: "Total Documents", icon: FileText, color: "bg-indigo-500", key: "my_documents" },
  ],
};

function formatValue(val: number | null | undefined, format?: string) {
  if (val == null) return "0";
  if (format === "currency") return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val);
  if (format === "percent") return `${Number(val).toFixed(1)}%`;
  return new Intl.NumberFormat("en-IN").format(val);
}

const attCardKeys = new Set(["present_today", "absent_today", "leave_today", "late_today", "early_today", "active_services"]);
const statusOfKey: Record<string, string> = {
  present_today: "present", absent_today: "absent", leave_today: "leave", late_today: "late", early_today: "early",
};
const attStatusLabels: Record<string, string> = { present: "Present", absent: "Absent", half_day: "Half Day", leave: "Leave", late: "Late", early: "Early" };

function todayStr(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

function currentMonthStr(): string { return todayStr().slice(0, 7); }

function monthEndStr(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return `${monthStr}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

function monthDisplay(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

const countCache = new Map<string, { value: number; ts: number }>();
const COUNT_TTL = 60_000;

async function count(supabase: any, table: string, filter?: any, dateCol?: string, dateGte?: string, dateLte?: string, exclusiveEnd = false): Promise<number> {
  const key = `${table}|${readStoredSession().user?.id ?? ""}|${JSON.stringify(filter)}|${dateCol}|${dateGte}|${dateLte}|${exclusiveEnd}|dept:${getActiveDepartment() ?? ""}`;
  const cached = countCache.get(key);
  if (cached && Date.now() - cached.ts < COUNT_TTL) return cached.value;
  let q = supabase.from(table).select("*", { count: "exact", head: true });
  if (filter) { for (const [col, val] of Object.entries(filter)) { if (Array.isArray(val)) q = q.in(col, val); else q = q.eq(col, val); } }
  if (dateCol && dateGte) q = q.gte(dateCol, dateGte);
  if (dateCol && dateLte) q = exclusiveEnd ? q.lt(dateCol, dateLte) : q.lte(dateCol, dateLte);
  const { count: c, error } = await q;
  if (error) return 0;
  const value = c ?? 0;
  countCache.set(key, { value, ts: Date.now() });
  return value;
}

const sumCache = new Map<string, { value: number; ts: number }>();

async function sumCol(supabase: any, table: string, column: string, filter?: any, dateCol?: string, dateGte?: string, dateLte?: string): Promise<number> {
  const key = `${table}|${column}|${readStoredSession().user?.id ?? ""}|${JSON.stringify(filter)}|${dateCol}|${dateGte}|${dateLte}|dept:${getActiveDepartment() ?? ""}`;
  const cached = sumCache.get(key);
  if (cached && Date.now() - cached.ts < COUNT_TTL) return cached.value;
  let q = supabase.from(table).select(column);
  if (filter) { for (const [col, val] of Object.entries(filter)) { if (Array.isArray(val)) q = q.in(col, val); else q = q.eq(col, val); } }
  if (dateCol && dateGte) q = q.gte(dateCol, dateGte);
  if (dateCol && dateLte) q = q.lte(dateCol, dateLte);
  const { data, error } = await q;
  if (error) return 0;
  const value = data ? data.reduce((acc: number, row: any) => acc + (Number(row[column]) || 0), 0) : 0;
  sumCache.set(key, { value, ts: Date.now() });
  return value;
}

export default function DashboardPage() {
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [attSummary, setAttSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [empList, setEmpList] = useState<any[]>([]);
  const [attPanel, setAttPanel] = useState<string | null>(null);
  const [panelDate, setPanelDate] = useState(todayStr());
  const [panelRows, setPanelRows] = useState<any[] | null>(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelEmp, setPanelEmp] = useState<any | null>(null);
  const [empMonth, setEmpMonth] = useState(currentMonthStr());
  const [empRows, setEmpRows] = useState<any[] | null>(null);
  const [empLoading, setEmpLoading] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const SERVICES_COUNT = 3;
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const r = role;
      const clientId = user.client_id;
      const result: Record<string, number> = {};

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
      const today = todayStr();
      const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const tomorrow = `${tomorrowDate.getFullYear()}-${pad(tomorrowDate.getMonth() + 1)}-${pad(tomorrowDate.getDate())}`;
      const monthEnd = monthEndStr(today.slice(0, 7));

      if (["super_admin", "director"].includes(r || "")) {
        const [total_clients, active_requirements, candidates_available, interviews_today, placements_this_month] = await Promise.all([
          count(supabase, "clients"), count(supabase, "requirements", { status: ["open", "in_progress"] }),
          count(supabase, "candidates"), count(supabase, "interviews", null, "scheduled_at", today, tomorrow, true),
          count(supabase, "placements", null, "joining_date", monthStart, monthEnd),
        ]);
        Object.assign(result, { total_clients, active_requirements, candidates_available, interviews_today, placements_this_month });
        result.revenue_total = await sumCol(supabase, "invoices", "total", { status: "paid" });
        result.pending_payments = await sumCol(supabase, "invoices", "total", { status: ["sent", "overdue"] });
      } else if (r === "hr_manager") {
        const [total_employees, open_requirements, pending_leaves, interviews_today, placements_this_month, active_placements, total_candidates] = await Promise.all([
          count(supabase, "employees"), count(supabase, "requirements", { status: ["open", "in_progress"] }),
          count(supabase, "employee_leaves", { status: "pending" }), count(supabase, "interviews", null, "scheduled_at", today, tomorrow, true),
          count(supabase, "placements", null, "joining_date", monthStart, monthEnd), count(supabase, "placements", { status: "active" }),
          count(supabase, "candidates"),
        ]);
        Object.assign(result, { total_employees, open_requirements, pending_leaves, interviews_today, placements_this_month, active_placements, total_candidates });
      } else if (r === "client") {
        if (!clientId) { Object.assign(result, { my_agreements: 0, my_documents: 0, my_invoices: 0, pending_payments: 0, my_contacts: 0 }); }
        else {
          const [my_agreements, my_documents, my_invoices, my_contacts] = await Promise.all([
            count(supabase, "client_agreements", { client_id: clientId }), count(supabase, "client_documents", { client_id: clientId }),
            count(supabase, "invoices", { client_id: clientId }), count(supabase, "client_contacts", { client_id: clientId }),
          ]);
          result.my_agreements = my_agreements;
          result.my_documents = my_documents;
          result.my_invoices = my_invoices;
          result.my_contacts = my_contacts;
          result.pending_payments = await sumCol(supabase, "invoices", "total", { client_id: clientId, status: ["sent", "overdue"] });
        }
      } else {
        const myId = user.id;
        if (r === "recruiter" || r === "personal_assistant") {
          const [total_clients, total_candidates, interviews_today, placements_this_month] = await Promise.all([
            count(supabase, "clients"), count(supabase, "candidates"),
            count(supabase, "interviews", null, "scheduled_at", today, tomorrow, true),
            count(supabase, "placements", null, "joining_date", monthStart, monthEnd),
          ]);
          Object.assign(result, { total_clients, total_candidates, interviews_today, placements_this_month });
          if (r === "recruiter") {
            result.open_requirements = await count(supabase, "requirements", { status: ["open", "in_progress"] });
            result.active_placements = await count(supabase, "placements", { status: "active" });
          } else {
            result.my_documents = await count(supabase, "documents", { uploaded_by: myId });
          }
        } else if (r === "sales_executive") {
          const [total_leads, won_this_month, quotations_sent, deals_in_progress, total_deals_value, pending_followups] = await Promise.all([
            count(supabase, "leads"),
            count(supabase, "deals", { stage: "closed_won" }, "created_at", monthStart),
            count(supabase, "quotations", { status: "sent" }),
            count(supabase, "deals", { stage: ["prospecting", "qualified", "proposal", "negotiation"] }),
            sumCol(supabase, "deals", "value", { stage: "closed_won" }),
            count(supabase, "lead_followups", null, "next_followup_date", undefined, today),
          ]);
          Object.assign(result, { total_leads, won_this_month, quotations_sent, deals_in_progress, total_deals_value, pending_followups });
        } else if (r === "franchise_owner") {
          const [trainings_completed, total_trainings, my_documents, active_franchises, myFranchises] = await Promise.all([
            count(supabase, "franchise_trainings", { completed: true }),
            count(supabase, "franchise_trainings"),
            count(supabase, "documents", { uploaded_by: myId }),
            count(supabase, "franchises", { status: "active" }),
            supabase.from("franchises").select("id").eq("owner_user_id", myId),
          ]);
          const ids = (myFranchises.data ?? []).map((f: any) => f.id);
          result.my_leads = ids.length ? await count(supabase, "franchise_leads", { franchise_id: ids }) : 0;
          Object.assign(result, { trainings_completed, total_trainings, my_documents, active_franchises });
        } else if (r === "accountant") {
          const [paid_this_month, pending_invoices, overdue_invoices, total_revenue, pending_payments, total_expenses] = await Promise.all([
            sumCol(supabase, "receipts", "amount", null, "receipt_date", monthStart, today),
            count(supabase, "invoices", { status: ["sent", "overdue"] }),
            count(supabase, "invoices", { status: "overdue" }),
            sumCol(supabase, "invoices", "total", { status: "paid" }),
            sumCol(supabase, "invoices", "total", { status: ["sent", "overdue"] }),
            sumCol(supabase, "transactions", "amount", { type: "expense" }),
          ]);
          Object.assign(result, { paid_this_month, pending_invoices, overdue_invoices, total_revenue, pending_payments, total_expenses });
        } else if (r === "operational_executive") {
          const [total_clients, placements_this_month, total_employees, active_franchises, pending_invoices, my_documents] = await Promise.all([
            count(supabase, "clients"),
            count(supabase, "placements", null, "joining_date", monthStart, monthEnd),
            count(supabase, "employees"),
            count(supabase, "franchises", { status: "active" }),
            count(supabase, "invoices", { status: ["sent", "overdue"] }),
            count(supabase, "documents", { uploaded_by: myId }),
          ]);
          Object.assign(result, { total_clients, placements_this_month, total_employees, active_franchises, pending_invoices, my_documents });
        } else {
          const [active_requirements, candidates_available, my_documents] = await Promise.all([
            count(supabase, "requirements", { status: ["open", "in_progress"] }),
            count(supabase, "candidates"),
            count(supabase, "documents", { uploaded_by: myId }),
          ]);
          Object.assign(result, { active_requirements, candidates_available, my_documents });
        }
      }
      if (r === "super_admin" || r === "hr_manager" || r === "director" || r === "operational_executive") {
        const [present_today, absent_today] = await Promise.all([
          count(supabase, "employee_attendance", { status: "present" }, "attendance_date", today, today),
          count(supabase, "employee_attendance", { status: "absent" }, "attendance_date", today, today),
        ]);
        let leave_today = 0;
        try {
          const [{ data: leaveAtt }, { data: apprLeaves }] = await Promise.all([
            supabase.from("employee_attendance").select("employee_id").eq("attendance_date", today).eq("status", "leave"),
            supabase.from("employee_leaves").select("employee_id").eq("status", "approved").lte("from_date", today).gte("to_date", today),
          ]);
          const ids = new Set<string>();
          (leaveAtt || []).forEach((x: any) => { if (x.employee_id) ids.add(x.employee_id); });
          (apprLeaves || []).forEach((x: any) => { if (x.employee_id) ids.add(x.employee_id); });
          leave_today = ids.size;
        } catch { leave_today = 0; }
        Object.assign(result, { present_today, absent_today, leave_today });
        const { data: empRows } = await supabase.from("employees").select("id, full_name");
        if (empRows) setEmpList(empRows);
      }
      if (["super_admin", "director", "hr_manager"].includes(r || "")) {
        try {
          const res = await api<{ data: AttendanceSummary }>(
            `/api/attendance/dashboard-summary?date=${today}&month=${today.slice(0, 7)}`
          );
          setAttSummary(res.data);
          Object.assign(result, {
            present_today: res.data.today.present,
            absent_today: res.data.today.not_marked,
            leave_today: res.data.today.on_leave,
            late_today: res.data.today.late,
            early_today: res.data.today.early,
            pending_actions: res.data.pending.total,
            attendance_percent: res.data.monthly.attendance_percent,
            total_employees: res.data.headcount.total,
            active_employees: res.data.headcount.active,
            inactive_employees: res.data.headcount.inactive,
          });
        } catch { setAttSummary(null); }
      }
      setStats(result);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
  }, [user, role, pathname]);

  const cards = (role && roleCards[role]) || [];

  const empName = new Map((empList || []).map((e: any) => [e.id, e.full_name]));

  useEffect(() => {
    if (!attPanel) { setPanelRows(null); return; }
    let cancelled = false;
    setPanelLoading(true);
    (async () => {
      if (attPanel === "leave") {
        const q = supabase.from("employee_leaves").select("id, employee_id, leave_type, from_date, to_date, reason, status").eq("status", "approved").lte("from_date", panelDate).gte("to_date", panelDate);
        const { data } = await q;
        if (!cancelled) { setPanelRows(data || []); setPanelLoading(false); }
      } else {
        let q = supabase
          .from("employee_attendance")
          .select("id, employee_id, status, check_in, check_out, late_minutes, early_minutes, remark")
          .eq("attendance_date", panelDate);
        if (attPanel === "late") q = q.gt("late_minutes", 0);
        else if (attPanel === "early") q = q.gt("early_minutes", 0);
        else q = q.eq("status", attPanel);
        const { data } = await q.order("check_in", { ascending: true });
        if (!cancelled) { setPanelRows(data || []); setPanelLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [attPanel, panelDate]);

  useEffect(() => {
    if (!panelEmp) { setEmpRows(null); return; }
    let cancelled = false;
    setEmpLoading(true);
    (async () => {
      if (panelEmp.status === "leave") {
        const { data } = await supabase
          .from("employee_leaves")
          .select("id, leave_type, from_date, to_date, reason, status")
          .eq("employee_id", panelEmp.id)
          .eq("status", "approved")
          .gte("to_date", `${empMonth}-01`)
          .lte("from_date", monthEndStr(empMonth))
          .order("from_date", { ascending: true });
        if (!cancelled) { setEmpRows(data || []); setEmpLoading(false); }
      } else {
        let q = supabase
          .from("employee_attendance")
          .select("id, attendance_date, status, check_in, check_out, late_minutes, early_minutes, remark")
          .eq("employee_id", panelEmp.id)
          .gte("attendance_date", `${empMonth}-01`)
          .lte("attendance_date", monthEndStr(empMonth));
        if (panelEmp.status === "late") q = q.gt("late_minutes", 0);
        else if (panelEmp.status === "early") q = q.gt("early_minutes", 0);
        else q = q.eq("status", panelEmp.status);
        const { data } = await q.order("attendance_date", { ascending: true });
        if (!cancelled) { setEmpRows(data || []); setEmpLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [panelEmp, empMonth]);

  const openAttPanel = (key: string) => { 
    if (key === "active_services") { setServicesOpen(true); return; }
    setAttPanel(statusOfKey[key]); setPanelDate(todayStr()); setPanelEmp(null); 
  };

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div>
      <div className="mb-6">
        {role === "client" ? (
          <>
            <h1 className="text-lg font-medium text-slate-500">Welcome back 🎉</h1>
            <h2 className="text-3xl font-bold text-slate-900">Dashboard</h2>
            {(() => {
              const hour = new Date().getHours();
              const greeting = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : hour < 21 ? "Good Evening" : "Good Night";
              return <p className="text-sm text-slate-500 mt-1">{greeting}, have a good day sir</p>;
            })()}
          </>
        ) : (
          <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((card, i) => {
          const clickable = attCardKeys.has(card.key);
          const isServices = card.key === "active_services";
          const subtitle = card.key === "total_employees" && attSummary
            ? `${attSummary.headcount.active} active · ${attSummary.headcount.inactive} inactive`
            : card.key === "pending_actions" && attSummary
              ? `${attSummary.pending.leaves} leave · ${attSummary.pending.corrections} correction · ${attSummary.pending.missing_checkout} missing`
              : clickable
                ? (isServices ? "Click to view services" : "Click to view employees")
                : undefined;
          return (
            <PremiumCard
              key={card.key}
              label={card.label}
              value={isServices ? `${SERVICES_COUNT} Services` : formatValue(stats?.[card.key] as number | undefined, card.format)}
              icon={card.icon}
              variant={i}
              onClick={clickable ? () => openAttPanel(card.key) : undefined}
              subtitle={subtitle}
            />
          );
        })}
      </div>
      {attSummary && ["super_admin", "director", "hr_manager"].includes(role || "") && (
        <div className="mt-8 grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Monthly Analytics</h3>
                <p className="text-xs text-slate-500">{monthDisplay(attSummary.monthly.month)} · attendance, punctuality and department trends</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-emerald-600">{attSummary.monthly.attendance_percent}%</p>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Attendance</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
              {[
                { label: "Present days", value: attSummary.monthly.present_days, cls: "text-green-600" },
                { label: "Paid leave", value: attSummary.monthly.leave_days, cls: "text-amber-600" },
                { label: "LWP", value: attSummary.monthly.lwp_days, cls: "text-red-600" },
                { label: "Late marks", value: attSummary.monthly.late_count, cls: "text-orange-600" },
                { label: "Missing check-outs", value: attSummary.monthly.missing_checkout_days, cls: "text-red-600" },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">{s.label}</p>
                  <p className={`text-xl font-bold mt-0.5 ${s.cls}`}>{s.value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Department", "Employees", "Attendance", "Late", "Early", "Missing"].map((h) => <th key={h} className="text-left px-3 py-2 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>
                  {attSummary.monthly.departments.map((d) => (
                    <tr key={d.department} className="border-b border-slate-50">
                      <td className="px-3 py-2 font-medium">{d.department}</td>
                      <td className="px-3 py-2">{d.employees}</td>
                      <td className="px-3 py-2 text-emerald-600 font-medium">{d.attendance_percent}%</td>
                      <td className="px-3 py-2 text-orange-600">{d.late_count}</td>
                      <td className="px-3 py-2 text-amber-600">{d.early_count}</td>
                      <td className="px-3 py-2 text-red-600">{d.missing_checkout_days}</td>
                    </tr>
                  ))}
                  {attSummary.monthly.departments.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-4 text-center text-slate-400 text-xs">No department data for this month.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900">Headcount</h3>
            <p className="text-xs text-slate-500">Active / inactive employees and department breakdown</p>
            <div className="grid grid-cols-3 gap-2 my-4 text-center">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2"><p className="text-[10px] uppercase text-slate-500">Total</p><p className="text-xl font-bold text-slate-900">{attSummary.headcount.total}</p></div>
              <div className="rounded-xl bg-green-50 border border-green-200 p-2"><p className="text-[10px] uppercase text-green-700">Active</p><p className="text-xl font-bold text-green-700">{attSummary.headcount.active}</p></div>
              <div className="rounded-xl bg-red-50 border border-red-200 p-2"><p className="text-[10px] uppercase text-red-700">Inactive</p><p className="text-xl font-bold text-red-700">{attSummary.headcount.inactive}</p></div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {attSummary.headcount.departments.map((d) => (
                <div key={d.department} className="flex items-center justify-between gap-2 text-sm border-b border-slate-50 pb-1.5">
                  <span className="text-slate-700 truncate" title={d.department}>{d.department}</span>
                  <span className="text-xs text-slate-500 whitespace-nowrap">{d.active} active · {d.inactive} inactive</span>
                </div>
              ))}
              {attSummary.headcount.departments.length === 0 && <p className="text-xs text-slate-400">No employees yet.</p>}
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between mt-10 px-4">
        <img src="/logo.png" alt="YYJCPL" className="h-28 w-auto" />
        <img src="/logo_2.png" alt="IT Solutions" className="h-28 w-auto" />
        <img src="/logo_3.png" alt="Job Searchers" className="h-28 w-auto" />
      </div>
      <Modal open={attPanel !== null} onClose={() => { setAttPanel(null); setPanelEmp(null); }} title={`${attPanel ? attPanel.charAt(0).toUpperCase() + attPanel.slice(1) : ""} — ${panelRows?.length ?? 0} Employee${panelRows?.length === 1 ? "" : "s"}`}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">Date <input type="date" max={todayStr()} value={panelDate} onChange={(e) => setPanelDate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></label>
          <span className="text-xs text-slate-400">Click an employee to view their month</span>
        </div>
        {panelLoading ? <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
          : !panelRows || panelRows.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No employees marked {attPanel} on this date.</p>
          : attPanel === "leave" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Leave Type", "From", "To", "Reason"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{panelRows.map((a: any) => (
                  <tr key={a.id} onClick={() => { setPanelEmp({ id: a.employee_id, full_name: empName.get(a.employee_id) || a.employee_id?.slice(0, 8), status: attPanel }); setEmpMonth(panelDate.slice(0, 7)); }} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-medium">{empName.get(a.employee_id) || a.employee_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3 capitalize">{a.leave_type || "—"}</td>
                    <td className="px-4 py-3">{a.from_date ? new Date(a.from_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3">{a.to_date ? new Date(a.to_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-40 truncate" title={a.reason || ""}>{a.reason || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Employee", "Check In", "Check Out", "Remark"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{panelRows.map((a) => (
                  <tr key={a.id} onClick={() => { setPanelEmp({ id: a.employee_id, full_name: empName.get(a.employee_id) || a.employee_id?.slice(0, 8), status: attPanel }); setEmpMonth(panelDate.slice(0, 7)); }} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-medium">{empName.get(a.employee_id) || a.employee_id?.slice(0, 8)}</td>
                    <td className="px-4 py-3">{a.check_in || "—"}</td>
                    <td className="px-4 py-3">{a.check_out || "—"}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-40 truncate" title={a.remark || ""}>{a.remark || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
      </Modal>
      <Modal open={panelEmp !== null} onClose={() => setPanelEmp(null)} title={`${panelEmp?.full_name || ""} — ${panelEmp?.status ? attStatusLabels[panelEmp.status] : ""} Days`}>
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setPanelEmp(null)} title="Back to list" className="p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"><ArrowLeft size={18} /></button>
          <input type="month" max={currentMonthStr()} value={empMonth} onChange={(e) => setEmpMonth(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          <span className="text-xs text-slate-400 ml-auto">{empRows?.length ?? 0} day{(empRows?.length ?? 0) === 1 ? "" : "s"} this month</span>
        </div>
        {empLoading ? <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
          : !empRows || empRows.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No {attStatusLabels[panelEmp?.status]?.toLowerCase() || ""} records for {monthDisplay(empMonth)}.</p>
          : panelEmp?.status === "leave" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Leave Type", "From", "To", "Reason"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{empRows.map((a: any) => (
                  <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 capitalize">{a.leave_type || "—"}</td>
                    <td className="px-4 py-3">{a.from_date ? new Date(a.from_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3">{a.to_date ? new Date(a.to_date).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-40 truncate" title={a.reason || ""}>{a.reason || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Date", "Check In", "Check Out", "Remark"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{empRows.map((a) => (
                  <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3">{new Date(a.attendance_date).toLocaleDateString()}</td>
                    <td className="px-4 py-3">{a.check_in || "—"}</td>
                    <td className="px-4 py-3">{a.check_out || "—"}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-40 truncate" title={a.remark || ""}>{a.remark || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
      </Modal>
      <Modal open={servicesOpen} onClose={() => setServicesOpen(false)} title="Active Services">
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center"><Building2 size={20} className="text-white" /></div>
              <div>
                <h3 className="font-bold text-slate-900">YYJCPL</h3>
                <p className="text-xs text-slate-500">Yo Yo Job Care Private Limited</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">Complete business solutions including recruitment, staffing, IT services, and career consulting.</p>
          </div>
          <div className="bg-gradient-to-r from-green-50 to-green-100 border border-green-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center"><Users size={20} className="text-white" /></div>
              <div>
                <h3 className="font-bold text-slate-900">Staffing Business Solution</h3>
                <p className="text-xs text-slate-500">Manpower staffing & outsourcing</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">Temporary and permanent staffing, payroll management, and workforce solutions.</p>
          </div>
          <div className="bg-gradient-to-r from-purple-50 to-purple-100 border border-purple-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center"><Briefcase size={20} className="text-white" /></div>
              <div>
                <h3 className="font-bold text-slate-900">IT Solutions</h3>
                <p className="text-xs text-slate-500">Software & technology services</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">Web development, mobile apps, cloud solutions, and IT consulting services.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
