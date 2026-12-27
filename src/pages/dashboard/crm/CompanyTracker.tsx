import { useEffect, useState, useCallback } from "react";
import { api } from "../../../lib/attendanceApi";
import { supabase } from "../../../lib/supabase/client";
import {
  Plus, X, CheckCircle2, Circle, Clock, Mail, FileText, Users, Trash2, Upload,
  ChevronDown, ChevronUp, Send, RefreshCw, AlertCircle, Copy, ExternalLink,
  Wallet, Target, Activity, Link2, Pencil,
} from "lucide-react";
import {
  CRM_STAGES, STAGE_LABEL, SOURCE_OPTIONS, SOURCE_LABEL, ACTIVITY_OPTIONS,
  ACTIVITY_LABEL, money, fmtDateTime, fmtDate, remainingText, STATUS_BADGE, istToday,
} from "./crmShared";

interface CompanyData {
  client: any;
  tasks: any[];
  stage_progress: { key: string; label: string; reached: boolean; reached_at: string | null }[];
  active_workers: { id: string; full_name: string; department: string | null }[];
  proposals: any[];
  activities: any[];
  financials: any;
  contacts: any[];
  employees: { id: string; full_name: string; department: string | null; designation: string | null }[];
  can_write: boolean;
  email_configured: boolean;
}

const emptyTaskForm = {
  title: "", description: "", source_type: "lead", source_detail: "", value: "",
  start_date: "", expected_close_date: "", assignee_ids: [] as string[],
};
const emptyProposalForm = { id: "", title: "", amount: "", task_id: "", content: "", file_url: "", file_name: "" };
const emptyPaymentForm = { amount: "", payment_date: istToday(), method: "bank_transfer", status: "completed" };

export default function CompanyTracker({ clientId, onChanged }: { clientId: string; onChanged?: () => void }) {
  const [data, setData] = useState<CompanyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  // Task form state
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskForm, setTaskForm] = useState(emptyTaskForm);
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [assignPick, setAssignPick] = useState<Record<string, string>>({});
  const [taskActForm, setTaskActForm] = useState<{ task_id: string; activity_type: string; title: string; notes: string } | null>(null);

  // Proposal state
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [proposalForm, setProposalForm] = useState(emptyProposalForm);
  const [proposalFile, setProposalFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [expandedProposal, setExpandedProposal] = useState<string | null>(null);
  const [sendFor, setSendFor] = useState<string | null>(null);
  const [sendForm, setSendForm] = useState({ to: "", subject: "", message: "" });
  const [signedBy, setSignedBy] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Payment state
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentForm, setPaymentForm] = useState(emptyPaymentForm);

  // Refresh the 72-hour countdown every 30 seconds.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api<CompanyData>(`/api/crm/clients/${encodeURIComponent(clientId)}/summary`);
      setData(d);
    } catch (e: any) {
      setError(e?.message || "Could not load CRM tracker");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    setLoading(true);
    setData(null);
    setShowTaskForm(false); setTaskForm(emptyTaskForm);
    setShowProposalForm(false); setProposalForm(emptyProposalForm); setProposalFile(null);
    setSendFor(null); setShowPaymentForm(false); setEditingPaymentId(null); setExpandedTask(null); setExpandedProposal(null);
    setActionError(null); setNotice(null);
    load();
  }, [clientId, load]);

  const run = async (fn: () => Promise<any>, okMsg?: string) => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      await load();
      if (okMsg) setNotice(okMsg);
      onChanged?.();
      return true;
    } catch (e: any) {
      setActionError(e?.message || "Action failed");
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-500 gap-2">
        <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /> Loading CRM tracker...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="space-y-3 py-4">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error || "Could not load CRM tracker"}
        </div>
        <button onClick={() => { setLoading(true); load(); }} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"><RefreshCw size={14} /> Retry</button>
      </div>
    );
  }

  const canWrite = data.can_write;
  const latestTask = data.tasks[0] || null;
  const sourceText = latestTask
    ? `${SOURCE_LABEL[latestTask.source_type] || "Other"}${latestTask.source_detail ? ` — ${latestTask.source_detail}` : ""}`
    : (data.client.assigned_person ? `Assigned person: ${data.client.assigned_person}` : "No task added yet");
  const currentStageIdx = data.stage_progress.reduce((max, s, i) => (s.reached ? Math.max(max, i) : max), -1);

  // ------------------------------------------------------------------ Tasks
  const submitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) { setActionError("Task title is required"); return; }
    const ok = await run(() => api(`/api/crm/clients/${encodeURIComponent(clientId)}/tasks`, {
      method: "POST",
      body: JSON.stringify({
        ...taskForm,
        value: taskForm.value === "" ? 0 : Number(taskForm.value),
        start_date: taskForm.start_date || null,
        expected_close_date: taskForm.expected_close_date || null,
      }),
    }), "Task created");
    if (ok) { setTaskForm(emptyTaskForm); setShowTaskForm(false); }
  };

  const changeStage = (task: any, stage: string) => run(
    () => api(`/api/crm/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify({ stage }) }),
    `Moved to ${STAGE_LABEL[stage] || stage}`
  );

  const addAssignee = (taskId: string, employeeId: string) => {
    if (!employeeId) return;
    run(async () => {
      await api(`/api/crm/tasks/${taskId}/assignees`, { method: "POST", body: JSON.stringify({ employee_ids: [employeeId] }) });
      setAssignPick((p) => ({ ...p, [taskId]: "" }));
    }, "Employee assigned");
  };

  const removeAssignee = (taskId: string, employeeId: string) => run(
    () => api(`/api/crm/tasks/${taskId}/assignees/${employeeId}`, { method: "DELETE" }),
    "Employee removed from task"
  );

  const deleteTask = (task: any) => {
    if (!confirm(`Delete task "${task.title}"? Its timeline entries stay in the company history.`)) return;
    run(() => api(`/api/crm/tasks/${task.id}`, { method: "DELETE" }), "Task deleted");
  };

  const submitTaskActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskActForm || !taskActForm.title.trim()) { setActionError("Activity title is required"); return; }
    const ok = await run(() => api(`/api/crm/tasks/${taskActForm.task_id}/activities`, {
      method: "POST", body: JSON.stringify({ activity_type: taskActForm.activity_type, title: taskActForm.title, notes: taskActForm.notes }),
    }), "Activity logged");
    if (ok) setTaskActForm(null);
  };

  // -------------------------------------------------------------- Proposals
  const resetProposalForm = () => {
    setProposalForm(emptyProposalForm); setProposalFile(null); setFileInputKey((k) => k + 1); setShowProposalForm(false);
  };

  const submitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposalForm.title.trim()) { setActionError("Proposal title is required"); return; }
    if (!proposalFile && !proposalForm.file_url) { setActionError("Upload the proposal PDF"); return; }
    if (proposalFile && !/\.pdf$/i.test(proposalFile.name)) { setActionError("Only PDF files are allowed for proposals"); return; }
    if (proposalFile && proposalFile.size > 20 * 1024 * 1024) { setActionError("Proposal PDF must be 20 MB or smaller"); return; }
    setBusy(true); setActionError(null); setNotice(null);
    try {
      let file_url = proposalForm.file_url;
      let file_name = proposalForm.file_name;
      if (proposalFile) {
        const ext = "pdf";
        const fileName = `proposal-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { data: up, error: upErr } = await supabase.storage.from("documents").upload(fileName, proposalFile);
        if (upErr) throw new Error(upErr.message || "File upload failed");
        file_url = (up as any)?.url || `/api/upload/${fileName}`;
        file_name = proposalFile.name;
      }
      if (!file_url) throw new Error("Upload the proposal PDF");
      const payload = {
        title: proposalForm.title, amount: proposalForm.amount === "" ? 0 : Number(proposalForm.amount),
        task_id: proposalForm.task_id || null, content: "",
        file_url, file_name: file_name || null,
      };
      if (proposalForm.id) {
        await api(`/api/crm/proposals/${proposalForm.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await api(`/api/crm/clients/${encodeURIComponent(clientId)}/proposals`, { method: "POST", body: JSON.stringify(payload) });
      }
      await load();
      onChanged?.();
      setNotice(proposalForm.id ? "Proposal updated" : "Proposal saved as draft");
      resetProposalForm();
    } catch (e: any) {
      setActionError(e?.message || "Could not save proposal");
    } finally {
      setBusy(false);
    }
  };

  const editProposal = (p: any) => {
    setProposalForm({
      id: p.id, title: p.title || "", amount: p.amount != null ? String(p.amount) : "", task_id: p.task_id || "",
      content: p.content || "", file_url: p.file_url || "", file_name: p.file_name || "",
    });
    setProposalFile(null); setFileInputKey((k) => k + 1);
    setShowProposalForm(true);
    setExpandedProposal(null);
  };

  const openSend = (p: any) => {
    const email = data.contacts.find((c) => c.email)?.email || "";
    setSendFor(p.id);
    setSendForm({ to: p.sent_to || email || "", subject: `Proposal: ${p.title}${data.client.company_name ? ` — ${data.client.company_name}` : ""}`, message: "" });
    setExpandedProposal(null);
  };

  const submitSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendFor) return;
    const p = data.proposals.find((x) => x.id === sendFor);
    const ok = await run(() => api(`/api/crm/proposals/${sendFor}/send`, { method: "POST", body: JSON.stringify(sendForm) }), "Proposal emailed. Link is valid for 72 hours.");
    if (ok) { setSendFor(null); if (p) setExpandedProposal(p.id); }
  };

  const setProposalStatus = (p: any, status: "signed" | "rejected") => {
    const by = signedBy[p.id] || "";
    if (status === "rejected" && !confirm(`Mark proposal "${p.title}" as declined?`)) return;
    run(() => api(`/api/crm/proposals/${p.id}/status`, { method: "POST", body: JSON.stringify({ status, signed_by: by || null }) }),
      status === "signed" ? "Proposal marked as signed" : "Proposal marked as declined");
  };

  const deleteProposal = (p: any) => {
    if (!confirm(`Delete draft proposal "${p.title}"?`)) return;
    run(() => api(`/api/crm/proposals/${p.id}`, { method: "DELETE" }), "Draft deleted");
  };

  const copyProposalLink = async (p: any) => {
    const url = `${window.location.origin}${p.public_url}`;
    try { await navigator.clipboard.writeText(url); setCopiedId(p.id); setTimeout(() => setCopiedId(null), 2000); }
    catch { window.prompt("Copy proposal link", url); }
  };

  // --------------------------------------------------------------- Payments
  const PAY_METHODS = ["bank_transfer", "upi", "cheque", "cash", "other"];
  const closePaymentForm = () => {
    setShowPaymentForm(false);
    setEditingPaymentId(null);
    setPaymentForm({ ...emptyPaymentForm, payment_date: istToday() });
  };
  const openEditPayment = (p: any) => {
    setPaymentForm({
      amount: p.amount != null ? String(p.amount) : "",
      payment_date: String(p.date || "").slice(0, 10) || istToday(),
      method: PAY_METHODS.includes(p.method) ? p.method : "other",
      status: p.status || "completed",
    });
    setEditingPaymentId(p.id);
    setShowPaymentForm(true);
    setActionError(null);
    setNotice(null);
  };
  const deletePayment = (p: any) => {
    if (!confirm(`Remove payment of ${money(p.amount)}? This also removes it from Accounts and cannot be undone.`)) return;
    run(() => api(`/api/crm/payments/${p.id}`, { method: "DELETE" }), "Payment removed");
  };
  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(Number(paymentForm.amount) > 0)) { setActionError("Enter a payment amount greater than 0"); return; }
    const body = { amount: Number(paymentForm.amount), payment_date: paymentForm.payment_date, method: paymentForm.method, status: paymentForm.status };
    const ok = editingPaymentId
      ? await run(() => api(`/api/crm/payments/${editingPaymentId}`, { method: "PATCH", body: JSON.stringify(body) }), "Payment updated")
      : await run(() => api(`/api/crm/clients/${encodeURIComponent(clientId)}/payments`, { method: "POST", body: JSON.stringify(body) }), "Payment recorded");
    if (ok) closePaymentForm();
  };

  const busyCls = busy ? "opacity-60 pointer-events-none" : "";
  const inputCls = "w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500";
  const fin = data.financials || {};

  return (
    <div className={`space-y-5 ${busyCls}`}>
      {!data.email_configured && canWrite && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2.5 rounded-lg text-xs flex items-start gap-2">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>To send proposal emails, configure SMTP (<code className="bg-amber-100 px-1 rounded">SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM</code>) or <code className="bg-amber-100 px-1 rounded">RESEND_API_KEY</code> in the server <code className="bg-amber-100 px-1 rounded">.env</code> file. You can still save proposal drafts, but emails will not be sent until this is configured.</span>
        </div>
      )}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm flex items-start justify-between gap-3">
          <span className="flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {actionError}</span>
          <button onClick={() => setActionError(null)} className="cursor-pointer"><X size={15} /></button>
        </div>
      )}
      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-2.5 rounded-lg text-sm flex items-start justify-between gap-3">
          <span className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {notice}</span>
          <button onClick={() => setNotice(null)} className="cursor-pointer"><X size={15} /></button>
        </div>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1"><Target size={12} /> Task source</p>
          <p className="text-sm font-medium text-slate-900 mt-1 break-words">{sourceText}</p>
          {data.client.coordinator_name && <p className="text-xs text-slate-500 mt-0.5">Coordinator: {data.client.coordinator_name}{data.client.coordinator_contact ? ` · ${data.client.coordinator_contact}` : ""}</p>}
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1"><Users size={12} /> Employees working</p>
          <p className="text-lg font-bold text-slate-900 mt-0.5">{data.active_workers.length} <span className="text-xs font-medium text-slate-500">on active tasks</span></p>
          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{data.active_workers.length ? data.active_workers.map((w) => w.full_name).join(", ") : "No active assignees"}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1"><Activity size={12} /> Tasks & proposals</p>
          <p className="text-lg font-bold text-slate-900 mt-0.5">{data.tasks.length} <span className="text-xs font-medium text-slate-500">tasks</span> · {data.proposals.length} <span className="text-xs font-medium text-slate-500">proposals</span></p>
          <p className="text-xs text-slate-600 mt-0.5">{data.active_workers.length} working · current step: <span className="font-medium">{currentStageIdx >= 0 ? CRM_STAGES[currentStageIdx].label : "Not started"}</span></p>
        </div>
      </div>

      {/* 7-step tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-1.5"><Link2 size={15} className="text-blue-600" /> Task / Project Steps</p>
        <div className="flex items-start gap-0 overflow-x-auto pb-1">
          {data.stage_progress.map((s, i) => {
            const isCurrent = i === currentStageIdx;
            return (
              <div key={s.key} className="flex items-start flex-1 min-w-[88px]">
                <div className="flex flex-col items-center flex-1 px-1">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${s.reached ? "bg-green-500 border-green-500 text-white" : isCurrent ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300 text-slate-300"}`}>
                    {s.reached ? <CheckCircle2 size={17} /> : <Circle size={15} />}
                  </div>
                  <p className={`mt-1.5 text-[11px] font-medium text-center leading-tight ${s.reached ? "text-slate-900" : "text-slate-400"}`}>{s.label}</p>
                  {s.reached && s.reached_at && <p className="text-[10px] text-slate-400 text-center mt-0.5">{fmtDateTime(s.reached_at)}</p>}
                </div>
                {i < data.stage_progress.length - 1 && (
                  <div className={`h-0.5 flex-1 mt-4 min-w-[10px] ${data.stage_progress[i + 1].reached ? "bg-green-400" : "bg-slate-200"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tasks */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><Target size={15} className="text-blue-600" /> Tasks <span className="text-xs font-normal text-slate-500">({data.tasks.length})</span></p>
          {canWrite && (
            <button onClick={() => { setShowTaskForm(!showTaskForm); setTaskForm(emptyTaskForm); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">
              {showTaskForm ? <X size={14} /> : <Plus size={14} />} {showTaskForm ? "Cancel" : "New Task"}
            </button>
          )}
        </div>

        {showTaskForm && canWrite && (
          <form onSubmit={submitTask} className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Task Title *</label>
                <input required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className={inputCls} placeholder="e.g. Recruitment for 5 positions" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Task source</label>
                <select value={taskForm.source_type} onChange={(e) => setTaskForm({ ...taskForm, source_type: e.target.value })} className={inputCls}>
                  {SOURCE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Through / Reference (person, lead, campaign)</label>
                <input value={taskForm.source_detail} onChange={(e) => setTaskForm({ ...taskForm, source_detail: e.target.value })} className={inputCls} placeholder="e.g. Rohan Sharma / Website form" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Project / Deal Value (₹)</label>
                <input type="number" min="0" step="0.01" value={taskForm.value} onChange={(e) => setTaskForm({ ...taskForm, value: e.target.value })} className={inputCls} placeholder="0" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                  <input type="date" value={taskForm.start_date} onChange={(e) => setTaskForm({ ...taskForm, start_date: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Expected Close</label>
                  <input type="date" value={taskForm.expected_close_date} onChange={(e) => setTaskForm({ ...taskForm, expected_close_date: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Assign Employees</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {taskForm.assignee_ids.map((id) => {
                    const emp = data.employees.find((x) => x.id === id);
                    return (
                      <span key={id} className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full text-xs">
                        {emp?.full_name || "Employee"}
                        <button type="button" onClick={() => setTaskForm({ ...taskForm, assignee_ids: taskForm.assignee_ids.filter((x) => x !== id) })} className="cursor-pointer"><X size={12} /></button>
                      </span>
                    );
                  })}
                </div>
                <select value="" onChange={(e) => { const v = e.target.value; if (v) setTaskForm({ ...taskForm, assignee_ids: [...taskForm.assignee_ids, v] }); }} className={inputCls}>
                  <option value="">+ Add employee...</option>
                  {data.employees.filter((e) => !taskForm.assignee_ids.includes(e.id)).map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}{e.department ? ` — ${e.department}` : ""}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Description / Scope</label>
                <textarea value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} rows={2} className={inputCls} placeholder="Scope, deliverables, notes..." />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowTaskForm(false)} className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">Cancel</button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">Save Task</button>
            </div>
          </form>
        )}

        {data.tasks.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-5">No tasks yet. {canWrite ? 'Click "New Task" to start tracking this company.' : ""}</p>
        ) : (
          <div className="space-y-3">
            {data.tasks.map((t: any) => {
              const taskActs = data.activities.filter((a: any) => a.task_id === t.id);
              const actForm = taskActForm && taskActForm.task_id === t.id ? taskActForm : null;
              const open = expandedTask === t.id;
              const candidates = data.employees.filter((e) => !t.assignees.some((a: any) => a.employee_id === e.id));
              return (
                <div key={t.id} className="border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 break-words">{t.title}</p>
                      {t.description && <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap">{t.description}</p>}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-500">
                        <span>Through: <span className="font-medium text-slate-700">{SOURCE_LABEL[t.source_type] || t.source_type || "—"}</span>{t.source_detail ? ` (${t.source_detail})` : ""}</span>
                        <span>Value: <span className="font-medium text-slate-700">{money(t.value)}</span></span>
                        {t.start_date && <span>Start: {fmtDate(t.start_date)}</span>}
                        {t.expected_close_date && <span>Target: {fmtDate(t.expected_close_date)}</span>}
                        <span>Updated: {fmtDateTime(t.stage_updated_at)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canWrite ? (
                        <select value={t.stage} onChange={(e) => changeStage(t, e.target.value)} disabled={busy}
                          className="px-2 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer">
                          {CRM_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                        </select>
                      ) : (
                        <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">{STAGE_LABEL[t.stage] || t.stage}</span>
                      )}
                      <button onClick={() => setExpandedTask(open ? null : t.id)} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer" title="Details & timeline">
                        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Working ({t.assignees.length}):</span>
                    {t.assignees.length === 0 && <span className="text-xs text-slate-400">Unassigned</span>}
                    {t.assignees.map((a: any) => (
                      <span key={a.employee_id} className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-full text-xs">
                        {a.full_name}{a.department ? <span className="text-slate-400">· {a.department}</span> : null}
                        {canWrite && <button onClick={() => removeAssignee(t.id, a.employee_id)} className="text-slate-400 hover:text-red-600 cursor-pointer" title="Remove from task"><X size={12} /></button>}
                      </span>
                    ))}
                    {canWrite && candidates.length > 0 && (
                      <select value={assignPick[t.id] || ""} onChange={(e) => addAssignee(t.id, e.target.value)} disabled={busy}
                        className="px-2 py-0.5 border border-dashed border-slate-300 rounded-full text-xs bg-white text-slate-600 outline-none cursor-pointer">
                        <option value="">+ Assign employee</option>
                        {candidates.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                      </select>
                    )}
                  </div>

                  {open && (
                    <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
                      {canWrite && (
                        <div className="flex flex-wrap items-center gap-2">
                          {actForm ? (
                            <form onSubmit={submitTaskActivity} className="w-full bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select value={actForm.activity_type} onChange={(e) => setTaskActForm({ ...actForm, activity_type: e.target.value })} className={inputCls}>
                                  {ACTIVITY_OPTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                                </select>
                                <input value={actForm.title} onChange={(e) => setTaskActForm({ ...actForm, title: e.target.value })} className={`${inputCls} sm:col-span-2`} placeholder="What did you do? *" required />
                              </div>
                              <textarea value={actForm.notes} onChange={(e) => setTaskActForm({ ...actForm, notes: e.target.value })} rows={2} className={inputCls} placeholder="Notes / outcome (optional)" />
                              <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setTaskActForm(null)} className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer">Cancel</button>
                                <button type="submit" disabled={busy} className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer">Log Activity</button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <button onClick={() => setTaskActForm({ task_id: t.id, activity_type: "call", title: "", notes: "" })} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={13} /> Log Activity</button>
                              <button onClick={() => deleteTask(t)} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800 font-medium cursor-pointer ml-auto"><Trash2 size={13} /> Delete Task</button>
                            </>
                          )}
                        </div>
                      )}
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Task Timeline ({taskActs.length})</p>
                        {taskActs.length === 0 ? <p className="text-xs text-slate-400">No activity yet.</p> : (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {taskActs.map((a: any) => (
                              <div key={a.id} className="flex items-start gap-2 text-xs bg-white border border-slate-100 rounded-lg px-2.5 py-2">
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium shrink-0">{ACTIVITY_LABEL[a.activity_type] || a.activity_type}</span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-slate-800 break-words">{a.title}{a.notes ? <span className="text-slate-500"> — {a.notes}</span> : null}</p>
                                  <p className="text-[10px] text-slate-400 mt-0.5">{fmtDateTime(a.occurred_at)}{a.employee_name ? ` · ${a.employee_name}` : ""}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Proposals */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><FileText size={15} className="text-blue-600" /> Proposal Documents <span className="text-xs font-normal text-slate-500">({data.proposals.length})</span></p>
            <p className="text-[11px] text-slate-500 mt-0.5">The proposal PDF is stored in the CRM. After the email is sent, the link stays valid for <b>72 hours</b>.</p>
          </div>
          {canWrite && (
            <button onClick={() => { if (showProposalForm) resetProposalForm(); else { setProposalForm(emptyProposalForm); setShowProposalForm(true); } }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer shrink-0">
              {showProposalForm ? <X size={14} /> : <Plus size={14} />} {showProposalForm ? "Cancel" : "New Proposal"}
            </button>
          )}
        </div>

        {showProposalForm && canWrite && (
          <form onSubmit={submitProposal} className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Proposal Title *</label>
                <input required value={proposalForm.title} onChange={(e) => setProposalForm({ ...proposalForm, title: e.target.value })} className={inputCls} placeholder="e.g. Staffing Proposal — 10 positions" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
                <input type="number" min="0" step="0.01" value={proposalForm.amount} onChange={(e) => setProposalForm({ ...proposalForm, amount: e.target.value })} className={inputCls} placeholder="0" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Link to Task (optional — status auto-advances when emailed/signed)</label>
                <select value={proposalForm.task_id} onChange={(e) => setProposalForm({ ...proposalForm, task_id: e.target.value })} className={inputCls}>
                  <option value="">No task linked</option>
                  {data.tasks.filter((t: any) => t.stage !== "project_closed").map((t: any) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Proposal PDF *</label>
                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg p-3 cursor-pointer hover:border-blue-400 transition bg-white">
                  <Upload size={16} className="text-slate-400" />
                  <span className="text-xs text-slate-500 truncate">{proposalFile ? proposalFile.name : (proposalForm.file_name ? `Saved: ${proposalForm.file_name}` : "Choose PDF file")}</span>
                  <input key={fileInputKey} type="file" className="hidden" accept=".pdf,application/pdf" onChange={(e) => setProposalFile(e.target.files?.[0] || null)} />
                </label>
                <p className="text-[11px] text-slate-500 mt-1">PDF only, up to 20 MB. Upload the complete proposal document that should be sent to the client.{proposalForm.file_url ? " Choose a new PDF to replace the current file." : ""}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={resetProposalForm} className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">Cancel</button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">{proposalForm.id ? "Update Draft" : "Save Draft"}</button>
            </div>
          </form>
        )}

        {data.proposals.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-5">No proposals yet.</p>
        ) : (
          <div className="space-y-3">
            {data.proposals.map((p: any) => {
              const status = p.status as string;
              const open = expandedProposal === p.id;
              return (
                <div key={p.id} className="border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 break-words">{p.title}</p>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${STATUS_BADGE[status] || "bg-slate-100 text-slate-700"}`}>{status}</span>
                        {status === "sent" && p.expires_at && <span className="text-[11px] text-blue-700 font-medium flex items-center gap-1"><Clock size={11} /> {remainingText(p.expires_at)}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
                        <span>{p.proposal_number || "—"}</span>
                        <span className="font-medium text-slate-700">{money(p.amount)}</span>
                        {p.task_id && <span>Task: {data.tasks.find((t: any) => t.id === p.task_id)?.title || "—"}</span>}
                        {p.sent_at && <span>Sent: {fmtDateTime(p.sent_at)}</span>}
                        {p.expires_at && <span>Valid till: {fmtDateTime(p.expires_at)}</span>}
                        {p.sent_to && <span>To: {p.sent_to}</span>}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canWrite && status === "draft" && (
                        <>
                          <button onClick={() => editProposal(p)} className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"><Pencil size={12} /> Edit</button>
                          <button onClick={() => openSend(p)} className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"><Send size={12} /> Send Email</button>
                          <button onClick={() => deleteProposal(p)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer" title="Delete draft"><Trash2 size={14} /></button>
                        </>
                      )}
                      {canWrite && (status === "sent" || status === "expired") && (
                        <>
                          <button onClick={() => openSend(p)} className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"><Send size={12} /> {status === "expired" ? "Resend" : "Resend Email"}</button>
                          <input value={signedBy[p.id] || ""} onChange={(e) => setSignedBy({ ...signedBy, [p.id]: e.target.value })} placeholder="Signed by (name)" className="px-2 py-1.5 border border-slate-300 rounded-lg text-xs w-32 outline-none focus:ring-2 focus:ring-blue-500" />
                          <button onClick={() => setProposalStatus(p, "signed")} className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 cursor-pointer"><CheckCircle2 size={12} /> Mark Signed</button>
                          <button onClick={() => setProposalStatus(p, "rejected")} className="px-2 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer">Declined</button>
                        </>
                      )}
                      {p.public_url && status !== "draft" && (
                        <>
                          <button onClick={() => copyProposalLink(p)} className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer" title="Copy public link"><Copy size={14} /></button>
                          <a href={p.public_url} target="_blank" rel="noreferrer" className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg" title="Open public proposal"><ExternalLink size={14} /></a>
                          {copiedId === p.id && <span className="text-[10px] text-green-600 font-medium">Copied!</span>}
                        </>
                      )}
                      <button onClick={() => setExpandedProposal(open ? null : p.id)} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer" title="View letter">{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
                    </div>
                  </div>

                  {sendFor === p.id && (
                    <form onSubmit={submitSend} className="mt-3 pt-3 border-t border-slate-200 bg-white rounded-lg p-3 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">To (client email) *</label>
                          <input required type="email" value={sendForm.to} onChange={(e) => setSendForm({ ...sendForm, to: e.target.value })} className={inputCls} placeholder="client@company.com" />
                          {data.contacts.filter((c) => c.email).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {data.contacts.filter((c) => c.email).map((c) => (
                                <button type="button" key={c.id} onClick={() => setSendForm({ ...sendForm, to: c.email })} className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded cursor-pointer">{c.name} ({c.email})</button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                          <input value={sendForm.subject} onChange={(e) => setSendForm({ ...sendForm, subject: e.target.value })} className={inputCls} />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Message (optional)</label>
                        <textarea value={sendForm.message} onChange={(e) => setSendForm({ ...sendForm, message: e.target.value })} rows={2} className={inputCls} placeholder="Short covering note..." />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500 flex items-center gap-1"><Clock size={11} /> Link valid for 72 hours after sending.</p>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setSendFor(null)} className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer">Cancel</button>
                          <button type="submit" disabled={busy} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"><Mail size={12} /> Send Email</button>
                        </div>
                      </div>
                    </form>
                  )}

                  {open && (
                    <div className="mt-3 pt-3 border-t border-slate-200 bg-white rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">{String(p.content || "").trim() ? "Letter Preview" : "Proposal Document"}</p>
                        {p.public_url && status !== "draft" && <a href={p.public_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 hover:underline">Open public view</a>}
                      </div>
                      {String(p.content || "").trim() && (
                        <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed mb-2">{p.content}</p>
                      )}
                      {p.file_url ? (
                        <a href={p.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 px-3 py-2 rounded-lg hover:bg-blue-100"><FileText size={14} /> View Proposal PDF{p.file_name ? ` — ${p.file_name}` : ""}</a>
                      ) : (!String(p.content || "").trim() && <p className="text-sm text-slate-500">No document attached.</p>)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Financial status */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><Wallet size={15} className="text-blue-600" /> Financial Status / Payment</p>
          {canWrite && (
            <button onClick={() => { if (showPaymentForm) closePaymentForm(); else { setEditingPaymentId(null); setPaymentForm({ ...emptyPaymentForm, payment_date: istToday() }); setShowPaymentForm(true); } }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer">
              {showPaymentForm ? <X size={14} /> : <Plus size={14} />} {showPaymentForm ? "Cancel" : "Add Payment"}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <p className="text-[11px] text-slate-500 font-medium">Contract / Project Value</p>
            <p className="text-lg font-bold text-slate-900 mt-0.5">{money(fin.contract_value)}</p>
            <p className="text-[10px] text-slate-400">Tasks {money(fin.tasks_value)} · Agreements {money(fin.agreements_value)}</p>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-xl p-3">
            <p className="text-[11px] text-green-700 font-medium">Payment Received</p>
            <p className="text-lg font-bold text-green-700 mt-0.5">{money(fin.received)}</p>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <p className="text-[11px] text-amber-700 font-medium">Payment Pending</p>
            <p className="text-lg font-bold text-amber-700 mt-0.5">{money(fin.pending)}</p>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <p className="text-[11px] text-blue-700 font-medium">Invoiced</p>
            <p className="text-lg font-bold text-blue-700 mt-0.5">{money(fin.invoiced)}</p>
          </div>
        </div>

        {showPaymentForm && canWrite && (
          <form onSubmit={submitPayment} className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-3 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
            {editingPaymentId && <p className="col-span-full text-[11px] font-semibold text-blue-700">Editing payment — update the details and click Update Payment.</p>}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input required type="number" min="0.01" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input type="date" value={paymentForm.payment_date} onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
              <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })} className={inputCls}>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select value={paymentForm.status} onChange={(e) => setPaymentForm({ ...paymentForm, status: e.target.value })} className={inputCls}>
                <option value="completed">Received</option>
                <option value="pending">Pending</option>
                {editingPaymentId && <option value="failed">Failed</option>}
              </select>
            </div>
            <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">{editingPaymentId ? "Update Payment" : "Save Payment"}</button>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Payments ({fin.payments?.length || 0})</p>
            {(fin.payments || []).length === 0 ? <p className="text-xs text-slate-400">No payments recorded yet.</p> : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {fin.payments.map((p: any) => (
                  <div key={`${p.source}-${p.id}`} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{money(p.amount)}</p>
                      <p className="text-slate-500">{fmtDate(p.date)}{p.method ? ` · ${String(p.method).replace(/_/g, " ")}` : ""}{p.source === "receipt" ? " · receipt" : ""}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_BADGE[p.status] || "bg-slate-100 text-slate-700"}`}>{p.status}</span>
                      {canWrite && p.source === "sales_payment" && (
                        <>
                          <button onClick={() => openEditPayment(p)} className="p-1 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer" title="Edit payment"><Pencil size={12} /></button>
                          <button onClick={() => deletePayment(p)} className="p-1 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer" title="Remove payment"><Trash2 size={12} /></button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Invoices & Agreements</p>
            {(fin.invoices || []).length === 0 && (fin.agreements || []).length === 0 ? <p className="text-xs text-slate-400">No invoices or agreements yet.</p> : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {(fin.invoices || []).map((i: any) => (
                  <div key={i.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 text-xs">
                    <div><p className="font-semibold text-slate-900">{i.invoice_number}</p><p className="text-slate-500">{fmtDate(i.invoice_date)}{i.due_date ? ` · due ${fmtDate(i.due_date)}` : ""}</p></div>
                    <div className="text-right"><p className="font-medium">{money(i.total)}</p><span className="text-slate-500 capitalize">{i.status}</span></div>
                  </div>
                ))}
                {(fin.agreements || []).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 text-xs">
                    <div><p className="font-semibold text-slate-900">{a.agreement_type || "Agreement"}</p><p className="text-slate-500">{a.start_date ? fmtDate(a.start_date) : ""}{a.end_date ? ` — ${fmtDate(a.end_date)}` : ""}</p></div>
                    <div className="text-right"><p className="font-medium">{money(a.value)}</p><span className="text-slate-500 capitalize">{a.status}</span></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent company activity */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-1.5"><Activity size={15} className="text-blue-600" /> Recent Activity <span className="text-xs font-normal text-slate-500">({data.activities.length})</span></p>
        {data.activities.length === 0 ? <p className="text-sm text-slate-500 text-center py-4">No activity recorded yet.</p> : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {data.activities.map((a: any) => (
              <div key={a.id} className="flex items-start gap-2 text-xs bg-slate-50 rounded-lg px-3 py-2">
                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium shrink-0">{ACTIVITY_LABEL[a.activity_type] || a.activity_type}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-slate-800 break-words">{a.title}{a.notes ? <span className="text-slate-500"> — {a.notes}</span> : null}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{fmtDateTime(a.occurred_at)}{a.employee_name ? ` · ${a.employee_name}` : ""}{a.task_title ? ` · ${a.task_title}` : ""}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
