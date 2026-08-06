import { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { supabase, getActiveDepartment } from "../../lib/supabase/client";
import {
  Building2, ClipboardList, UserCheck, CalendarCheck,
  TrendingUp, DollarSign, Clock, Users, FileText,
  Handshake, GraduationCap, Target, PieChart, CreditCard, Bell, Store,
} from "lucide-react";

interface StatCard { label: string; icon: any; color: string; key: string; format?: string; }

const roleCards: Record<string, StatCard[]> = {
  super_admin: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Revenue (Total)", icon: DollarSign, color: "bg-emerald-500", key: "revenue_total", format: "currency" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
  ],
  director: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
    { label: "Interviews Today", icon: CalendarCheck, color: "bg-purple-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-teal-500", key: "placements_this_month" },
    { label: "Revenue (Total)", icon: DollarSign, color: "bg-emerald-500", key: "revenue_total", format: "currency" },
    { label: "Pending Payments", icon: Clock, color: "bg-red-500", key: "pending_payments", format: "currency" },
  ],
  hr_manager: [
    { label: "Total Employees", icon: Users, color: "bg-blue-500", key: "total_employees" },
    { label: "Open Requirements", icon: ClipboardList, color: "bg-orange-500", key: "open_requirements" },
    { label: "Pending Leaves", icon: CalendarCheck, color: "bg-purple-500", key: "pending_leaves" },
    { label: "Interviews Today", icon: Target, color: "bg-teal-500", key: "interviews_today" },
    { label: "Placements This Month", icon: TrendingUp, color: "bg-green-500", key: "placements_this_month" },
    { label: "Active Placements", icon: Handshake, color: "bg-indigo-500", key: "active_placements" },
    { label: "Total Candidates", icon: UserCheck, color: "bg-pink-500", key: "total_candidates" },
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
  ],
  it_team: [
    { label: "Total Documents", icon: FileText, color: "bg-blue-500", key: "my_documents" },
    { label: "Active Requirements", icon: ClipboardList, color: "bg-orange-500", key: "active_requirements" },
    { label: "Candidates Available", icon: UserCheck, color: "bg-green-500", key: "candidates_available" },
  ],
  personal_assistant: [
    { label: "Total Clients", icon: Building2, color: "bg-blue-500", key: "total_clients" },
    { label: "Total Candidates", icon: UserCheck, color: "bg-green-500", key: "total_candidates" },
    { label: "Open Requirements", icon: ClipboardList, color: "bg-orange-500", key: "open_requirements" },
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
  return new Intl.NumberFormat("en-IN").format(val);
}

const countCache = new Map<string, { value: number; ts: number }>();
const COUNT_TTL = 60_000;

async function count(supabase: any, table: string, filter?: any, dateCol?: string, dateGte?: string, dateLte?: string): Promise<number> {
  const key = `${table}|${JSON.stringify(filter)}|${dateCol}|${dateGte}|${dateLte}|dept:${getActiveDepartment() ?? ""}`;
  const cached = countCache.get(key);
  if (cached && Date.now() - cached.ts < COUNT_TTL) return cached.value;
  let q = supabase.from(table).select("*", { count: "exact", head: true });
  if (filter) { for (const [col, val] of Object.entries(filter)) { if (Array.isArray(val)) q = q.in(col, val); else q = q.eq(col, val); } }
  if (dateCol && dateGte) q = q.gte(dateCol, dateGte);
  if (dateCol && dateLte) q = q.lte(dateCol, dateLte);
  const { count: c } = await q;
  const value = c ?? 0;
  countCache.set(key, { value, ts: Date.now() });
  return value;
}

const sumCache = new Map<string, { value: number; ts: number }>();

async function sumCol(supabase: any, table: string, column: string, filter?: any): Promise<number> {
  const key = `${table}|${column}|${JSON.stringify(filter)}|dept:${getActiveDepartment() ?? ""}`;
  const cached = sumCache.get(key);
  if (cached && Date.now() - cached.ts < COUNT_TTL) return cached.value;
  let data;
  if (filter) { const r = await supabase.from(table).select(column).match(filter); data = r.data; } else { const r = await supabase.from(table).select(column); data = r.data; }
  const value = data ? data.reduce((acc: number, r: any) => acc + (Number(r[column]) || 0), 0) : 0;
  sumCache.set(key, { value, ts: Date.now() });
  return value;
}

export default function DashboardPage() {
  const { user, role } = useAuth();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const r = role;
      const clientId = user.client_id;
      const result: Record<string, number> = {};

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
      const today = now.toISOString().split("T")[0];
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString().split("T")[0];

      if (["super_admin", "director"].includes(r || "")) {
        const [total_clients, active_requirements, candidates_available, interviews_today, placements_this_month] = await Promise.all([
          count(supabase, "clients"), count(supabase, "requirements", { status: ["open", "in_progress"] }),
          count(supabase, "candidates"), count(supabase, "interviews", null, "scheduled_at", today, tomorrow),
          count(supabase, "placements", null, "joining_date", monthStart, today),
        ]);
        Object.assign(result, { total_clients, active_requirements, candidates_available, interviews_today, placements_this_month });
        result.revenue_total = await sumCol(supabase, "invoices", "total", { status: "paid" });
        result.pending_payments = await sumCol(supabase, "invoices", "total");
      } else if (r === "hr_manager") {
        const [total_employees, open_requirements, pending_leaves, interviews_today, placements_this_month, active_placements, total_candidates] = await Promise.all([
          count(supabase, "employees"), count(supabase, "requirements", { status: ["open", "in_progress"] }),
          count(supabase, "employee_leaves", { status: "pending" }), count(supabase, "interviews", null, "scheduled_at", today, tomorrow),
          count(supabase, "placements", null, "joining_date", monthStart, today), count(supabase, "placements", { status: "active" }),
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
          result.pending_payments = await sumCol(supabase, "invoices", "total", { client_id: clientId });
        }
      } else {
        const { data } = await supabase.from("dashboard_stats").select("*").single();
        if (data) Object.assign(result, data);
      }
      setStats(result);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
  }, [user, role]);

  const cards = (role && roleCards[role]) || roleCards.super_admin;

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Dashboard</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-3 mb-3">
              <div className={`p-2.5 rounded-lg ${card.color}`}><card.icon size={20} className="text-white" /></div>
            </div>
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{formatValue(stats?.[card.key] as number | undefined, card.format)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
