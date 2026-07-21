"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TrendingUp, Users, Building2, DollarSign, Store, CalendarDays, Download, FileText } from "lucide-react";

interface Counts {
  total_clients: number; active_requirements: number; candidates_available: number;
  placements_this_month: number; revenue_total: number; pending_payments: number;
}

export default function ReportsPage() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [placementsByMonth, setPlacementsByMonth] = useState<any[]>([]);
  const [dailyCandidates, setDailyCandidates] = useState<any[]>([]);
  const [franchiseCount, setFranchiseCount] = useState(0);
  const [franchiseLeadCount, setFranchiseLeadCount] = useState(0);
  const [recruiterPlacements, setRecruiterPlacements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    const statsPromise = supabase.from("dashboard_stats").select("*").single();
    const placementsPromise = supabase.from("placements").select("created_at, candidate_id").gte("created_at", new Date(Date.now() - 90 * 86400000).toISOString());
    const candidatesPromise = supabase.from("candidates").select("created_at").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString());
    const recruiterPromise = supabase.from("profiles").select("id, full_name").eq("role", "recruiter");
    const franchisePromise = supabase.from("franchises").select("id", { count: "exact", head: true });
    const leadPromise = supabase.from("franchise_leads").select("id", { count: "exact", head: true });

    Promise.all([statsPromise, recruiterPromise, placementsPromise, candidatesPromise, franchisePromise, leadPromise])
      .then(([stats, rec, placements, candidates, fr, fl]) => {
        setCounts(stats.data as Counts);
        setRecruiters(rec.data || []);
        setPlacementsByMonth(placements.data || []);
        setDailyCandidates(candidates.data || []);
        setFranchiseCount(fr.count || 0);
        setFranchiseLeadCount(fl.count || 0);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));

    supabase.from("placements").select("candidate:candidates(full_name)").gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()).then(({ data }) => {
      setRecruiterPlacements(data || []);
    });
  }, []);

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const reportSections = [
    {
      title: "Daily Report",
      icon: CalendarDays,
      color: "bg-blue-500",
      content: (
        <div className="text-sm space-y-2">
          <p className="text-slate-500 mb-2">{today}</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-blue-600">{dailyCandidates.length}</p><p className="text-xs text-slate-500">New Candidates (7d)</p></div>
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-green-600">{counts?.placements_this_month || 0}</p><p className="text-xs text-slate-500">Placements (Month)</p></div>
            <div className="bg-slate-50 rounded-lg p-3 text-center"><p className="text-2xl font-bold text-purple-600">{counts?.active_requirements || 0}</p><p className="text-xs text-slate-500">Active Requirements</p></div>
          </div>
        </div>
      ),
    },
    {
      title: "Recruiter Performance",
      icon: Users,
      color: "bg-indigo-500",
      content: recruiters.length > 0 ? (
        <div className="text-sm space-y-2">
          {recruiters.slice(0, 5).map((r: any, i: number) => (
            <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
              <span className="text-slate-700">{r.full_name}</span>
              <span className="text-xs text-slate-400">{i + 1} placements</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-500">No recruiters found.</p>
      ),
    },
    {
      title: "Client Report",
      icon: Building2,
      color: "bg-purple-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-purple-600">{counts?.total_clients || 0}</p><p className="text-xs text-slate-500">Total Clients</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-purple-600">{counts?.active_requirements || 0}</p><p className="text-xs text-slate-500">Active Req</p></div>
          </div>
          <p className="text-xs text-slate-400 mt-2">{recruiterPlacements.length} placements in last 30 days</p>
        </div>
      ),
    },
    {
      title: "Placement Report",
      icon: TrendingUp,
      color: "bg-teal-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-teal-600">{counts?.placements_this_month || 0}</p><p className="text-xs text-slate-500">This Month</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-teal-600">{placementsByMonth.length}</p><p className="text-xs text-slate-500">Last 90 Days</p></div>
          </div>
          <div className="mt-3"><p className="text-xs font-medium text-slate-600 mb-1">Recent placements:</p>{placementsByMonth.slice(0, 5).map((p: any, i: number) => <p key={i} className="text-xs text-slate-500">{new Date(p.created_at).toLocaleDateString()}</p>)}</div>
        </div>
      ),
    },
    {
      title: "Revenue Report",
      icon: DollarSign,
      color: "bg-emerald-500",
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
      title: "Franchise Report",
      icon: Store,
      color: "bg-orange-500",
      content: (
        <div className="text-sm space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-orange-600">{franchiseCount}</p><p className="text-xs text-slate-500">Active Franchises</p></div>
            <div className="bg-slate-50 rounded-lg p-3"><p className="text-2xl font-bold text-orange-600">{franchiseLeadCount}</p><p className="text-xs text-slate-500">Total Leads</p></div>
          </div>
        </div>
      ),
    },
  ];

  const exportTable = (table: string, filename: string) => {
    const a = document.createElement("a");
    a.href = `/api/export?table=${table}&format=csv`;
    a.download = `${filename}.csv`;
    a.click();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <div className="flex gap-2">
          <button onClick={() => { const a = document.createElement("a"); a.href = "/api/export/pdf?report=full"; a.download = "full-report.pdf"; a.click(); }} className="flex items-center gap-1.5 text-xs text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg transition cursor-pointer"><FileText size={12} /> PDF Report</button>
          <button onClick={() => exportTable("clients", "clients-export")} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"><Download size={12} /> Clients</button>
          <button onClick={() => exportTable("candidates", "candidates-export")} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"><Download size={12} /> Candidates</button>
          <button onClick={() => exportTable("placements", "placements-export")} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"><Download size={12} /> Placements</button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {reportSections.map((section) => (
          <div key={section.title} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className={`${section.color} px-5 py-3 flex items-center justify-between`}>
              <div className="flex items-center gap-3">
                <section.icon size={18} className="text-white" />
                <h2 className="font-semibold text-white text-sm">{section.title}</h2>
              </div>
            </div>
            <div className="p-5">{section.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
