import { createClient } from "@/lib/supabase/server";
import {
  Building2, ClipboardList, UserCheck, CalendarCheck,
  TrendingUp, DollarSign, Clock, Users, FileText,
  Handshake, GraduationCap, Target, PieChart, CreditCard,
  Bell,
} from "lucide-react";

interface StatCard {
  label: string; icon: any; color: string; key: string; format?: string;
}

async function getCurrentUserProfile(): Promise<{ role: string; client_id: string | null } | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role, client_id").eq("id", user.id).single();
  return data ?? null;
}

async function count(supabase: any, table: string, filter?: any, dateCol?: string, dateGte?: string, dateLte?: string): Promise<number> {
  let q = supabase.from(table).select("*", { count: "exact", head: true });
  if (filter) {
    for (const [col, val] of Object.entries(filter)) {
      if (Array.isArray(val)) q = q.in(col, val);
      else q = q.eq(col, val);
    }
  }
  if (dateCol && dateGte) q = q.gte(dateCol, dateGte);
  if (dateCol && dateLte) q = q.lte(dateCol, dateLte);
  const { count: c } = await q;
  return c ?? 0;
}

async function sum(supabase: any, table: string, column: string, filter?: any): Promise<number> {
  if (filter) {
    const { data } = await supabase.from(table).select(column).match(filter);
    if (!data) return 0;
    return data.reduce((acc: number, r: any) => acc + (Number(r[column]) || 0), 0);
  }
  const { data } = await supabase.from(table).select(column);
  if (!data) return 0;
  return data.reduce((acc: number, r: any) => acc + (Number(r[column]) || 0), 0);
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
};

function formatValue(val: number | null | undefined, format?: string) {
  if (val == null) return "0";
  if (format === "currency") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency", currency: "INR", maximumFractionDigits: 0,
    }).format(val);
  }
  return new Intl.NumberFormat("en-IN").format(val);
}

export default async function DashboardPage() {
  const profile = await getCurrentUserProfile();
  const role = profile?.role ?? null;
  const clientId = profile?.client_id ?? null;
  const cards = (role && roleCards[role]) || roleCards.super_admin;
  const supabase = await createClient();

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
  const today = now.toISOString().split("T")[0];

  const stats: Record<string, number> = {};

  if (["super_admin", "director"].includes(role!)) {
    const [total_clients, active_requirements, candidates_available, interviews_today, placements_this_month] = await Promise.all([
      count(supabase, "clients"),
      count(supabase, "requirements", { status: ["open", "in_progress"] }),
      count(supabase, "candidates"),
      count(supabase, "interviews", null, "scheduled_at", today, today),
      count(supabase, "placements", null, "joining_date", monthStart, today),
    ]);
    Object.assign(stats, { total_clients, active_requirements, candidates_available, interviews_today, placements_this_month });
    stats.revenue_total = await sum(supabase, "invoices", "total", { status: "paid" });
    stats.pending_payments = await sum(supabase, "invoices", "total");
  } else if (role === "hr_manager") {
    const [total_employees, open_requirements, pending_leaves, interviews_today, placements_this_month, active_placements, total_candidates] = await Promise.all([
      count(supabase, "employees"),
      count(supabase, "requirements", { status: ["open", "in_progress"] }),
      count(supabase, "employee_leaves", { status: "pending" }),
      count(supabase, "interviews", null, "scheduled_at", today, today),
      count(supabase, "placements", null, "joining_date", monthStart, today),
      count(supabase, "placements", { status: "active" }),
      count(supabase, "candidates"),
    ]);
    Object.assign(stats, { total_employees, open_requirements, pending_leaves, interviews_today, placements_this_month, active_placements, total_candidates });
  } else if (role === "recruiter") {
    const [total_candidates, open_requirements, interviews_today, placements_this_month, total_clients, active_placements] = await Promise.all([
      count(supabase, "candidates"),
      count(supabase, "requirements", { status: ["open", "in_progress"] }),
      count(supabase, "interviews", null, "scheduled_at", today, today),
      count(supabase, "placements", null, "joining_date", monthStart, today),
      count(supabase, "clients"),
      count(supabase, "placements", { status: "active" }),
    ]);
    Object.assign(stats, { total_candidates, open_requirements, interviews_today, placements_this_month, total_clients, active_placements });
  } else if (role === "sales_executive") {
    const [total_leads, won_this_month, quotations_sent, deals_in_progress, pending_followups] = await Promise.all([
      count(supabase, "leads"),
      count(supabase, "leads", { status: "won" }, "updated_at", monthStart, today),
      count(supabase, "quotations", { status: "sent" }),
      count(supabase, "deals"),
      count(supabase, "lead_followups", null, "next_followup_date", today),
    ]);
    Object.assign(stats, { total_leads, won_this_month, quotations_sent, deals_in_progress, pending_followups });
    stats.total_deals_value = await sum(supabase, "deals", "value");
  } else if (role === "franchise_owner") {
    const [my_leads, trainings_completed, total_trainings, my_documents, active_franchises] = await Promise.all([
      count(supabase, "franchise_leads"),
      count(supabase, "franchise_trainings", { status: "completed" }),
      count(supabase, "franchise_trainings"),
      count(supabase, "documents"),
      count(supabase, "franchises", { status: "active" }),
    ]);
    Object.assign(stats, { my_leads, trainings_completed, total_trainings, my_documents, active_franchises });
  } else if (role === "accountant") {
    const [paid_this_month, pending_invoices, overdue_invoices] = await Promise.all([
      count(supabase, "invoices", { status: "paid" }),
      count(supabase, "invoices", { status: "sent" }),
      count(supabase, "invoices", { status: "overdue" }),
    ]);
    Object.assign(stats, { paid_this_month, pending_invoices, overdue_invoices });
    stats.total_revenue = await sum(supabase, "invoices", "total", { status: "paid" });
    stats.pending_payments = await sum(supabase, "invoices", "total");
    stats.total_expenses = await sum(supabase, "transactions", "amount", { type: "expense" });
  } else if (role === "client") {
    if (!clientId) {
      Object.assign(stats, { my_agreements: 0, my_documents: 0, my_invoices: 0, pending_payments: 0, my_contacts: 0 });
    } else {
      const [my_agreements, my_documents, my_invoices, my_contacts] = await Promise.all([
        count(supabase, "client_agreements", { client_id: clientId }),
        count(supabase, "client_documents", { client_id: clientId }),
        count(supabase, "invoices", { client_id: clientId }),
        count(supabase, "client_contacts", { client_id: clientId }),
      ]);
      Object.assign(stats, { my_agreements, my_documents, my_invoices, pending_payments: 0, my_contacts });
    }
  } else {
    const { data } = await supabase.from("dashboard_stats").select("*").single();
    if (data) Object.assign(stats, data);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Dashboard</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center gap-3 mb-3">
              <div className={`p-2.5 rounded-lg ${card.color}`}>
                <card.icon size={20} className="text-white" />
              </div>
            </div>
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {formatValue(stats?.[card.key] as number | undefined, card.format)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
