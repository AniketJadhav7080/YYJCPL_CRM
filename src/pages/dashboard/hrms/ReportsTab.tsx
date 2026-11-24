import { useCallback, useEffect, useState } from "react";
import { Download, Printer, FileBarChart } from "lucide-react";
import Panel from "../../../components/Panel";
import { api, downloadCsv, downloadRowsExcel, currentMonth, istToday } from "../../../lib/attendanceApi";

type ReportType = "daily" | "monthly" | "department" | "late" | "leave" | "missing" | "audit";

const TYPES: { value: ReportType; label: string; uses: "date" | "month" }[] = [
  { value: "daily", label: "Daily register", uses: "date" },
  { value: "monthly", label: "Monthly summary", uses: "month" },
  { value: "department", label: "Department comparison", uses: "month" },
  { value: "late", label: "Late / early departures", uses: "month" },
  { value: "leave", label: "Leave and LWP", uses: "month" },
  { value: "missing", label: "Missing check-outs", uses: "month" },
  { value: "audit", label: "Audit log", uses: "month" },
];

function humanize(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function cellText(v: any): string {
  if (v == null || v === "") return "—";
  return String(v);
}

export default function ReportsTab() {
  const [type, setType] = useState<ReportType>("daily");
  const [date, setDate] = useState(istToday());
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("Daily attendance register");

  const load = useCallback(async (nextType: ReportType = type) => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams({ type: nextType });
      const uses = TYPES.find((t) => t.value === nextType)?.uses;
      if (uses === "date") params.set("date", date);
      else params.set("month", month);
      const res = await api<{ data: any[]; title: string }>(`/api/attendance/reports?${params.toString()}`);
      setRows(res.data || []);
      setTitle(res.title || nextType);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [type, date, month]);

  useEffect(() => { load(); }, [load]);

  const query = () => {
    const params = new URLSearchParams({ type });
    const uses = TYPES.find((t) => t.value === type)?.uses;
    if (uses === "date") params.set("date", date);
    else params.set("month", month);
    return params.toString();
  };

  const exportCsv = async () => {
    try {
      await downloadCsv(`/api/attendance/reports/export?${query()}`, `${type}-attendance-${type === "daily" ? date : month}.csv`);
    } catch (e: any) { setError(e.message); }
  };

  const exportExcel = () => {
    if (!rows.length) return;
    downloadRowsExcel(`${type}-attendance-${type === "daily" ? date : month}.xls`, rows);
  };

  const print = () => {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    const w = window.open("", "_blank", "width=1100,height=800");
    if (!w) { setError("Please allow pop-ups to print the report."); return; }
    const esc = (s: any) => String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
    w.document.write(`<!doctype html><html><head><title>${esc(title)}</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;color:#111}h1{font-size:18px;margin:0 0 4px}p{color:#666;font-size:12px;margin:0 0 16px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}th{background:#f3f4f6;text-transform:uppercase;font-size:10px;letter-spacing:.03em}tr:nth-child(even){background:#fafafa}</style>
      </head><body><h1>${esc(title)}</h1><p>YYJCPL CRM · Generated ${new Date().toLocaleString("en-IN")}</p>
      <table><thead><tr>${headers.map((h) => `<th>${esc(humanize(h))}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${headers.map((h) => `<td>${esc(cellText(r[h]))}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  const headers = rows.length ? Object.keys(rows[0]) : [];
  const uses = TYPES.find((t) => t.value === type)?.uses;

  return (
    <Panel
      title="Attendance Reports"
      action={<>
        <button onClick={print} disabled={!rows.length} className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 font-medium disabled:opacity-40 cursor-pointer"><Printer size={13} /> Print</button>
        <button onClick={exportCsv} disabled={!rows.length} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium disabled:opacity-40 cursor-pointer"><Download size={13} /> Export CSV</button>
        <button onClick={exportExcel} disabled={!rows.length} className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-800 font-medium disabled:opacity-40 cursor-pointer"><Download size={13} /> Export Excel</button>
      </>}
    >
      <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-slate-200 bg-slate-50/50">
        <select value={type} onChange={(e) => setType(e.target.value as ReportType)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        {uses === "date" ? (
          <input type="date" value={date} max={istToday()} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
        ) : (
          <input type="month" value={month} max={currentMonth()} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
        )}
        <span className="text-xs text-slate-500 ml-auto">{rows.length} row{rows.length === 1 ? "" : "s"}</span>
      </div>
      {error && <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {loading ? <p className="text-sm text-slate-500 p-5">Building report...</p> : rows.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <FileBarChart size={36} className="mx-auto text-slate-300 mb-2" />
          <p className="text-sm">No data for this period.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {headers.map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{humanize(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-slate-50 hover:bg-slate-50">
                  {headers.map((h) => <td key={h} className="px-4 py-3 whitespace-nowrap">{cellText(r[h])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
