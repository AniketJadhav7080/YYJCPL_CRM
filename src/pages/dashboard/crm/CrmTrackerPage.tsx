import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../../lib/attendanceApi";
import { ArrowLeft, Building2, MapPin, Search, Target, Users, BarChart3, RefreshCw, AlertCircle } from "lucide-react";
import CompanyTracker from "./CompanyTracker";
import EmployeeReport from "./EmployeeReport";
import { STAGE_LABEL } from "./crmShared";

interface CompanyRow {
  id: string;
  company_name: string;
  industry: string | null;
  city: string | null;
  state: string | null;
  status: string;
  assigned_person: string | null;
  task_count: number;
  active_tasks: number;
  current_stage: string | null;
}

export default function CrmTrackerPage() {
  const [tab, setTab] = useState<"companies" | "report">("companies");
  const [config, setConfig] = useState<{ can_report: boolean; email_configured: boolean } | null>(null);
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CompanyRow | null>(null);

  useEffect(() => {
    api<{ can_report: boolean; email_configured: boolean }>("/api/crm/config")
      .then((c) => setConfig(c))
      .catch(() => setConfig({ can_report: false, email_configured: false }));
  }, []);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ data: CompanyRow[] }>("/api/crm/companies");
      setCompanies(res.data || []);
    } catch (e: any) {
      setError(e?.message || "Could not load companies");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCompanies(); }, [loadCompanies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((c) => `${c.company_name} ${c.industry || ""} ${c.city || ""} ${c.assigned_person || ""}`.toLowerCase().includes(q));
  }, [companies, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Target size={22} className="text-blue-600" /> CRM Tracker</h1>
          <p className="text-sm text-slate-500 mt-1">Company-wise task steps, assigned employees, proposals and payment status — plus the full-day employee CRM report.</p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
          <button onClick={() => setTab("companies")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${tab === "companies" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><Building2 size={15} /> Company Tracker</button>
          {config?.can_report && (
            <button onClick={() => setTab("report")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${tab === "report" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><BarChart3 size={15} /> Employee Report</button>
          )}
        </div>
      </div>

      {tab === "companies" && (
        selected ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button onClick={() => setSelected(null)} className="flex items-center gap-1.5 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"><ArrowLeft size={15} /> All Companies</button>
              <div className="text-right">
                <p className="text-lg font-bold text-slate-900">{selected.company_name}</p>
                <p className="text-xs text-slate-500">{[selected.industry, selected.city, selected.state].filter(Boolean).join(" · ") || "—"}</p>
              </div>
            </div>
            <CompanyTracker clientId={selected.id} onChanged={loadCompanies} />
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, industry, city, assigned person..." className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <button onClick={loadCompanies} className="flex items-center gap-1.5 px-3 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh</button>
              <span className="text-xs text-slate-500">{filtered.length} companies</span>
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</div>}

            {loading ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2"><div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /> Loading companies...</div>
            ) : filtered.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">No companies found. Add a company from the Clients page first.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filtered.map((c) => (
                  <button key={c.id} onClick={() => setSelected(c)} className="text-left bg-white border border-slate-200 hover:border-blue-400 hover:shadow-md rounded-xl p-4 transition cursor-pointer">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{c.company_name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">{[c.industry, c.city].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${c.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{c.status}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {c.current_stage ? <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">{STAGE_LABEL[c.current_stage] || c.current_stage}</span> : <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">No task yet</span>}
                      <span className="text-slate-500 flex items-center gap-1"><Users size={12} /> {c.active_tasks} active / {c.task_count} tasks</span>
                    </div>
                    {c.assigned_person && <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1"><MapPin size={11} /> Assigned: {c.assigned_person}</p>}
                  </button>
                ))}
              </div>
            )}
          </>
        )
      )}

      {tab === "report" && <EmployeeReport canReport={!!config?.can_report} />}
    </div>
  );
}
