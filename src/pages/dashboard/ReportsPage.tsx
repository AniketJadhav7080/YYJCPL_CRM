import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase/client";
import { useAuth } from "../../contexts/AuthContext";
import { TrendingUp, Users, Building2, DollarSign, Store, CalendarDays } from "lucide-react";

interface Counts {
  total_clients: number; active_requirements: number; candidates_available: number;
  placements_this_month: number; revenue_total: number; pending_payments: number;
}

const GRADIENT: Record<string, string> = {
  "bg-blue-500": "from-blue-500 to-indigo-600",
  "bg-indigo-500": "from-indigo-500 to-blue-600",
  "bg-purple-500": "from-purple-500 to-fuchsia-500",
  "bg-teal-500": "from-teal-500 to-emerald-500",
  "bg-emerald-500": "from-emerald-500 to-green-600",
  "bg-orange-500": "from-orange-500 to-amber-500",
};

export default function ReportsPage() {
  const { role } = useAuth();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [placementsByMonth, setPlacementsByMonth] = useState<any[] | null>(null);
  const [dailyCandidates, setDailyCandidates] = useState<any[] | null>(null);
  const [franchiseCount, setFranchiseCount] = useState<number | null>(null);
  const [franchiseLeadCount, setFranchiseLeadCount] = useState<number | null>(null);
  const [recruiterPlacements, setRecruiterPlacements] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);

  const canReadProfiles = role === "super_admin" || role === "director" || role === "hr_manager";
  const canReadFranchise = role === "super_admin" || role === "director" || role === "operational_executive" || role === "franchise_owner";
  const canReadPlacements = role === "super_admin" || role === "director" || role === "hr_manager" || role === "accountant" || role === "operational_executive";
  const canReadCandidates = role === "super_admin" || role === "director" || role === "hr_manager" || role === "recruiter" || role === "personal_assistant";

  useEffect(() => {
    const empty = { data: null };
    const emptyCount = { count: null };

    const isGlobal = role === "super_admin" || role === "director";
    const statsPromise = isGlobal
      ? (async () => {
          const monthStart = new Date(); monthStart.setDate(1);
          const ms = monthStart.toISOString().split("T")[0];
          const today = new Date().toISOString().split("T")[0];
          const [clients, reqs, placements, revenue, pending] = await Promise.all([
            supabase.from("clients").select("*", { count: "exact", head: true }),
            supabase.from("requirements").select("*", { count: "exact", head: true }).in("status", ["open", "in_progress"]),
            supabase.from("placements").select("*", { count: "exact", head: true }).gte("joining_date", ms).lte("joining_date", today),
            supabase.from("invoices").select("total").eq("status", "paid"),
            supabase.from("invoices").select("total").in("status", ["sent", "overdue"]),
          ]);
          const sum = (rows: any[]) => (rows || []).reduce((a: number, r: any) => a + (Number(r.total) || 0), 0);
          return { data: { total_clients: clients.count ?? 0, active_requirements: reqs.count ?? 0, candidates_available: 0, placements_this_month: placements.count ?? 0, revenue_total: sum(revenue.data), pending_payments: sum(pending.data) } };
        })()
      : supabase.from("dashboard_stats").select("*").single();

    const placementsPromise = canReadPlacements ? supabase.from("placements").select("created_at, candidate_id").gte("created_at", new Date(Date.now() - 90 * 86400000).toISOString()) : Promise.resolve(empty);
    const candidatesPromise = canReadCandidates ? supabase.from("candidates").select("created_at").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()) : Promise.resolve(empty);
    const recruiterPromise = canReadProfiles
      ? supabase.from("profiles").select("id, full_name").eq("role", "recruiter").then(async ({ data: profiles }) => {
          if (!profiles) return { data: [] };
          const { data: reqs } = await supabase.from("requirements").select("assigned_recruiter_id").in("status", ["open", "in_progress"]);
          const counts = new Map<string, number>();
          (reqs || []).forEach((r: any) => {
            if (r.assigned_recruiter_id) counts.set(r.assigned_recruiter_id, (counts.get(r.assigned_recruiter_id) || 0) + 1);
          });
          return { data: profiles.map((p: { id: string; full_name: string }) => ({ ...p, placement_count: counts.get(p.id) ?? 0 })) };
        })
      : Promise.resolve(empty);
    const franchisePromise = canReadFranchise ? supabase.from("franchises").select("id", { count: "exact", head: true }) : Promise.resolve(emptyCount);
    const leadPromise = canReadFranchise ? supabase.from("franchise_leads").select("id", { count: "exact", head: true }) : Promise.resolve(emptyCount);

    Promise.all([statsPromise, recruiterPromise, placementsPromise, candidatesPromise, franchisePromise, leadPromise])
      .then(([stats, rec, placements, candidates, fr, fl]) => {
        setCounts(stats.data as Counts);
        setRecruiters(rec.data || []);
        setPlacementsByMonth(placements.data || null);
        setDailyCandidates(candidates.data || null);
        setFranchiseCount(fr.count ?? null);
        setFranchiseLeadCount(fl.count ?? null);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));

    if (canReadPlacements) {
      supabase.from("placements").select("candidate:candidates(full_name)").gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()).then(({ data }) => {
        setRecruiterPlacements(data || null);
      }, () => {});
    }
  }, [canReadProfiles, canReadFranchise, canReadPlacements, canReadCandidates]);

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const reportSections = [
    {
      title: "Daily Report", icon: CalendarDays, color: "bg-blue-500",
      content: (
        <div className="text-sm space-y-2">
          <p className="text-slate-500 mb-2">{today}</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-blue-600">{dailyCandidates === null ? "—" : dailyCandidates.length}</p><p className="text-xs text-slate-500">New Candidates (7d)</p></div>
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-green-600">{counts?.placements_this_month || 0}</p><p className="text-xs text-slate-500">Placements (Month)</p></div>
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-purple-600">{counts?.active_requirements || 0}</p><p className="text-xs text-slate-500">Active Requirements</p></div>
          </div>
        </div>
      ),
    },
    {
      title: "Recruiter Performance", icon: Users, color: "bg-indigo-500",
      content: !canReadProfiles ? (
        <p className="text-sm text-slate-500">Recruiter performance is available to admin users only.</p>
      ) : recruiters.length > 0 ? (
        <div className="text-sm space-y-2">{recruiters.slice(0, 5).map((r: any, i: number) => (
          <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0"><span className="text-slate-700">{r.full_name}</span><span className="text-xs text-slate-400">{r.placement_count ?? 0} active requirements</span></div>
        ))}</div>
      ) : <p className="text-sm text-slate-500">No recruiters found.</p>,
    },
    {
      title: "Client Report", icon: Building2, color: "bg-purple-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-purple-600">{counts?.total_clients || 0}</p><p className="text-xs text-slate-500">Total Clients</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-purple-600">{counts?.active_requirements || 0}</p><p className="text-xs text-slate-500">Active Req</p></div>
          </div>
          <p className="text-xs text-slate-400 mt-2">{recruiterPlacements === null ? "Placement details not available for your role." : `${recruiterPlacements.length} placements in last 30 days`}</p>
        </div>
      ),
    },
    {
      title: "Placement Report", icon: TrendingUp, color: "bg-teal-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-teal-600">{counts?.placements_this_month || 0}</p><p className="text-xs text-slate-500">This Month</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-teal-600">{placementsByMonth === null ? "—" : placementsByMonth.length}</p><p className="text-xs text-slate-500">Last 90 Days</p></div>
          </div>
          {placementsByMonth !== null && <div className="mt-3"><p className="text-xs font-medium text-slate-600 mb-1">Recent placements:</p>{placementsByMonth.slice(0, 5).map((p: any, i: number) => <p key={i} className="text-xs text-slate-500">{new Date(p.created_at).toLocaleDateString()}</p>)}</div>}
        </div>
      ),
    },
    {
      title: "Revenue Report", icon: DollarSign, color: "bg-emerald-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-emerald-600">₹{(counts?.revenue_total || 0).toLocaleString("en-IN")}</p><p className="text-xs text-slate-500">Total Revenue</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-red-600">₹{(counts?.pending_payments || 0).toLocaleString("en-IN")}</p><p className="text-xs text-slate-500">Pending</p></div>
          </div>
        </div>
      ),
    },
    {
      title: "Franchise Report", icon: Store, color: "bg-orange-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-orange-600">{franchiseCount === null ? "—" : franchiseCount}</p><p className="text-xs text-slate-500">Active Franchises</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-orange-600">{franchiseLeadCount === null ? "—" : franchiseLeadCount}</p><p className="text-xs text-slate-500">Total Leads</p></div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        {reportSections.map((section) => (
          <div key={section.title} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-lg transition-shadow duration-300">
            <div className={`h-1 bg-gradient-to-r ${GRADIENT[section.color] || "from-blue-500 to-indigo-600"}`} />
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-3">
                <section.icon size={18} className={section.color.replace("bg-", "text-")} />
                <h2 className="font-semibold text-slate-900 text-sm">{section.title}</h2>
              </div>
            </div>
            <div className="p-5">{section.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
