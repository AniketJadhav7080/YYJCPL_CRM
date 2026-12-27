import { Router } from "express";
import { randomUUID, randomBytes } from "crypto";
import { query } from "../db.js";
import { authMiddleware } from "../middleware.js";
import { getColumns } from "../columns.js";
import { sendMail, emailConfigured } from "../mailer.js";

const router = Router();

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
export const TASK_STAGES = [
  { key: "task_lead", label: "Task Lead" },
  { key: "follow_up", label: "Follow Up" },
  { key: "proposal_sent", label: "Proposal Sent" },
  { key: "proposal_signed", label: "Proposal Signed" },
  { key: "project_start", label: "Project Start" },
  { key: "project_mid", label: "Project Mid" },
  { key: "project_closed", label: "Project Closed" },
];
const STAGE_KEYS = TASK_STAGES.map((s) => s.key);
const STAGE_LABEL = Object.fromEntries(TASK_STAGES.map((s) => [s.key, s.label]));
const stageIndex = (s) => STAGE_KEYS.indexOf(String(s || ""));

const SOURCE_TYPES = ["lead", "referral", "website", "cold_call", "inbound", "existing_client", "other"];
const ACTIVITY_TYPES = new Set([
  "call", "meeting", "follow_up", "note", "task_assigned", "proposal_sent", "proposal_signed",
  "proposal_rejected", "project_start", "project_mid", "project_closed", "payment", "email", "other",
  ...STAGE_KEYS,
]);

// Read access matches the Clients module so every role that can open a company
// can see its tracker. Writes are limited to sales/admin/PA.
const CRM_READ_ROLES = new Set([
  "super_admin", "director", "hr_manager", "recruiter", "sales_executive",
  "personal_assistant", "operational_executive", "accountant", "franchise_owner",
]);
const CRM_WRITE_ROLES = new Set([
  "super_admin", "director", "hr_manager", "sales_executive", "operational_executive", "personal_assistant",
]);
const REPORT_ROLES = new Set(["super_admin", "director", "hr_manager", "operational_executive"]);
const PROPOSAL_VALID_HOURS = 72;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function istNow(offsetMs = 0) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date(Date.now() + offsetMs));
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  let hour = get("hour");
  if (hour === "24") hour = "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const time = `${hour}:${get("minute")}:${get("second")}`;
  return { date, time, datetime: `${date} ${time}`, minutes: Number(hour) * 60 + Number(get("minute")) };
}
const todayStr = () => istNow().date;
const isDateStr = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v, max = 20000) => (v == null ? null : String(v).slice(0, max));
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());
const isPdfUrl = (url) => /\.pdf$/i.test(String(url || "").split("?")[0]);

function fail(res, e, fallback = "Something went wrong. Please try again.") {
  console.error("[crm]", e);
  const missing = e?.code === "ER_NO_SUCH_TABLE";
  res.status(e?.status || 500).json({
    error: missing ? "CRM Tracker tables are missing on this database. Run mysql/crm-tracker.sql." : (e?.expose ? e.message : fallback),
    code: e?.code || e?.errno || null,
    detail: String(e?.sqlMessage || e?.message || "").slice(0, 300) || null,
  });
}
function httpError(message, status = 400, code = null) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  err.code = code;
  return err;
}

async function ownEmployeeId(user) {
  if (!user) return null;
  const rows = await query(
    "select id from employees where user_id = ? or lower(trim(email)) = lower(trim(?)) limit 1",
    [user.id, user.email || ""]
  );
  return rows.length ? rows[0].id : null;
}

async function logActivity({ taskId = null, clientId = null, employeeId = null, actorUserId = null, type = "note", title = null, notes = null, occurredAt = null, silentMissing = false }) {
  try {
    const at = occurredAt || istNow().datetime;
    await query(
      "insert into crm_task_activities (id, task_id, client_id, employee_id, actor_user_id, activity_type, title, notes, occurred_at) values (?,?,?,?,?,?,?,?,?)",
      [randomUUID(), taskId, clientId, employeeId, actorUserId, ACTIVITY_TYPES.has(type) ? type : "other", str(title, 500), str(notes, 5000), at]
    );
  } catch (e) {
    if (silentMissing && e?.code === "ER_NO_SUCH_TABLE") return;
    console.error("[crm activity]", e.message);
    if (!silentMissing) throw e;
  }
}

function publicBase(req) {
  const configured = process.env.PUBLIC_APP_URL || process.env.APP_URL || (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean)[0];
  if (configured) return configured.replace(/\/+$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

function escHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function textToHtml(v) {
  return escHtml(v).replace(/\r\n/g, "\n").split("\n").map((line) => `<p style="margin:0 0 10px;line-height:1.6">${line || "&nbsp;"}</p>`).join("");
}
function money(v) {
  return "Rs. " + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function proposalStatus(p) {
  if (!p) return p;
  let status = p.status;
  if (status === "sent" && p.expires_at && String(p.expires_at) <= istNow().datetime) status = "expired";
  const expiresInMs = p.expires_at ? new Date(String(p.expires_at).replace(" ", "T") + "+05:30").getTime() - Date.now() : null;
  return {
    ...p,
    status,
    expires_in_ms: status === "sent" && expiresInMs != null ? Math.max(0, expiresInMs) : null,
    public_url: p.token ? `/api/crm/public/proposals/${p.token}` : null,
  };
}

async function advanceTaskStage(task, newStage, user, note = null) {
  const curIdx = stageIndex(task.stage);
  const newIdx = stageIndex(newStage);
  if (newIdx < 0 || newIdx <= curIdx) return task;
  const now = istNow().datetime;
  const empId = await ownEmployeeId(user);
  await query(
    "update crm_tasks set stage = ?, stage_updated_at = ?, closed_at = ?, updated_at = ? where id = ?",
    [newStage, now, newStage === "project_closed" ? now : task.closed_at || null, now, task.id]
  );
  await logActivity({
    taskId: task.id, clientId: task.client_id, employeeId: empId, actorUserId: user.id,
    type: newStage, title: `Moved to ${STAGE_LABEL[newStage]}`, notes: note || null, occurredAt: now,
  });
  return { ...task, stage: newStage, stage_updated_at: now, closed_at: newStage === "project_closed" ? now : task.closed_at };
}

// ---------------------------------------------------------------------------
// Public proposal page (no login): the token is a random 48-char secret and
// the link stops working 72 hours after the proposal was emailed.
// ---------------------------------------------------------------------------
router.get("/public/proposals/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "");
    if (!/^[a-f0-9]{24,64}$/i.test(token)) return res.status(404).send("<h1>Proposal not found</h1>");
    const rows = await query("select * from crm_proposals where token = ? limit 1", [token]);
    if (!rows.length) return res.status(404).send("<h1>Proposal not found</h1>");
    const p = rows[0];
    if (p.status === "draft") return res.status(404).send("<h1>Proposal not found</h1>");
    const now = istNow().datetime;
    if (p.status === "expired" || (p.status === "sent" && p.expires_at && String(p.expires_at) <= now)) {
      if (p.status === "sent") {
        await query("update crm_proposals set status = 'expired', updated_at = ? where id = ? and status = 'sent'", [now, p.id]);
      }
      return res.status(410).send(`<!doctype html><html><head><meta charset="utf-8"><title>Proposal expired</title></head><body style="font-family:Segoe UI,Arial,sans-serif;padding:48px;text-align:center;color:#334155"><h1 style="color:#0f172a">This proposal link has expired</h1><p>Proposal links stay valid for ${PROPOSAL_VALID_HOURS} hours after they are emailed. Please contact YYJCPL for a fresh copy.</p></body></html>`);
    }
    const clientRows = await query("select company_name from clients where id = ? limit 1", [p.client_id]);
    const company = clientRows[0]?.company_name || "";
    const badge = p.status === "signed" ? "Accepted / Signed" : p.status === "rejected" ? "Declined" : "Valid for 72 hours after sending";
    const expiryLine = p.status === "sent" && p.expires_at ? `<p style="color:#64748b;font-size:13px">Link valid until ${escHtml(String(p.expires_at).slice(0, 16))} IST</p>` : "";
    const fileLine = p.file_url ? `<p style="margin:22px 0 8px"><a href="${escHtml(p.file_url)}" target="_blank" rel="noopener" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600;font-size:14px">View / Download Proposal PDF</a>${p.file_name ? `<span style="display:block;color:#64748b;font-size:12px;margin-top:8px">${escHtml(p.file_name)}</span>` : ""}</p>` : "";
    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("X-Frame-Options", "DENY");
    res.set("Cache-Control", "no-store");
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(p.title)} - ${escHtml(company)}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a">
<div style="max-width:760px;margin:32px auto;background:#fff;border-radius:16px;box-shadow:0 8px 30px rgba(15,23,42,.08);overflow:hidden">
<div style="height:6px;background:linear-gradient(90deg,#2563eb,#7c3aed)"></div>
<div style="padding:32px 40px">
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
<h1 style="margin:0;font-size:24px">${escHtml(p.title)}</h1>
<span style="background:#eff6ff;color:#1d4ed8;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600">${escHtml(badge)}</span>
</div>
<p style="color:#64748b;margin:8px 0 20px">${escHtml(company)}${p.proposal_number ? ` &middot; ${escHtml(p.proposal_number)}` : ""}${Number(p.amount) > 0 ? ` &middot; ${escHtml(money(p.amount))}` : ""}</p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 20px">
${String(p.content || "").trim() ? `<div style="font-size:15px;color:#334155">${textToHtml(p.content)}</div>` : `<p style="font-size:15px;color:#334155;margin:0">${p.file_url ? "Please find the proposal document using the button below." : "Please see the attached proposal document."}</p>`}
${fileLine}${expiryLine}
</div></div></body></html>`);
  } catch (e) {
    console.error("[crm public proposal]", e);
    res.status(500).send("<h1>Could not load proposal</h1>");
  }
});

// ---------------------------------------------------------------------------
// Everything below requires a signed-in staff account.
// ---------------------------------------------------------------------------
router.use(authMiddleware);

router.get("/config", (req, res) => {
  res.json({
    email_configured: emailConfigured(),
    proposal_valid_hours: PROPOSAL_VALID_HOURS,
    stages: TASK_STAGES,
    source_types: SOURCE_TYPES,
    can_write: CRM_WRITE_ROLES.has(req.user.role),
    can_report: REPORT_ROLES.has(req.user.role),
  });
});

// Lightweight "I am using the CRM" heartbeat for the full-day employee report.
router.post("/heartbeat", async (req, res) => {
  try {
    const sid = String(req.body?.session_id || "");
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) return res.status(400).json({ error: "Invalid session id" });
    const own = await ownEmployeeId(req.user);
    const now = istNow();
    try {
      await query(
        "insert into crm_work_sessions (id, user_id, employee_id, work_date, started_at, last_seen_at) values (?,?,?,?,?,?) on duplicate key update last_seen_at = values(last_seen_at)",
        [sid, req.user.id, own || null, now.date, now.datetime, now.datetime]
      );
      res.json({ ok: true });
    } catch (e) {
      if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ ok: false, missing: true });
      throw e;
    }
  } catch (e) { fail(res, e); }
});

// Company list with active-task counts (for the CRM Tracker page).
router.get("/companies", async (req, res) => {
  try {
    if (!CRM_READ_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to view CRM Tracker" });
    const clients = await query("select id, company_name, industry, city, state, status, assigned_person, coordinator_name, coordinator_contact from clients order by company_name asc");
    let tasks = [];
    try { tasks = await query("select id, client_id, stage from crm_tasks"); } catch (e) { if (e?.code !== "ER_NO_SUCH_TABLE") throw e; }
    const stats = new Map();
    tasks.forEach((t) => {
      const s = stats.get(t.client_id) || { total: 0, active: 0, stage: null, max_idx: -1 };
      s.total++;
      if (t.stage !== "project_closed") s.active++;
      const idx = stageIndex(t.stage);
      if (idx > s.max_idx) { s.max_idx = idx; s.stage = t.stage; }
      stats.set(t.client_id, s);
    });
    res.json({
      data: clients.map((c) => ({ ...c, task_count: stats.get(c.id)?.total || 0, active_tasks: stats.get(c.id)?.active || 0, current_stage: stats.get(c.id)?.stage || null })),
    });
  } catch (e) { fail(res, e); }
});

// ---------------------------------------------------------------------------
// Company 360: tasks, assignees, stage progress, proposals, financials.
// ---------------------------------------------------------------------------
router.get("/clients/:id/summary", async (req, res) => {
  try {
    if (!CRM_READ_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to view CRM Tracker" });
    const clientId = req.params.id;
    const clients = await query("select * from clients where id = ? limit 1", [clientId]);
    if (!clients.length) return res.status(404).json({ error: "Company not found" });
    const client = clients[0];

    const tasks = await query("select * from crm_tasks where client_id = ? order by created_at desc", [clientId]);
    const taskIds = tasks.map((t) => t.id);
    let assignees = [];
    if (taskIds.length) {
      assignees = await query(
        `select * from crm_task_assignees where task_id in (${taskIds.map(() => "?").join(",")}) order by assigned_at asc`,
        taskIds
      );
    }
    const employees = await query("select id, user_id, full_name, department, designation, status, photo_url from employees order by full_name asc");
    const empMap = new Map(employees.map((e) => [e.id, e]));

    const assigneesByTask = new Map();
    assignees.forEach((a) => {
      const e = empMap.get(a.employee_id);
      const list = assigneesByTask.get(a.task_id) || [];
      list.push({
        employee_id: a.employee_id,
        full_name: e?.full_name || "Unknown employee",
        department: e?.department || null,
        designation: e?.designation || null,
        assigned_at: a.assigned_at,
      });
      assigneesByTask.set(a.task_id, list);
    });

    let proposals = [];
    let activities = [];
    try {
      proposals = (await query("select * from crm_proposals where client_id = ? order by created_at desc", [clientId])).map(proposalStatus);
      activities = await query("select * from crm_task_activities where client_id = ? order by occurred_at desc, created_at desc limit 200", [clientId]);
    } catch (e) {
      if (e?.code !== "ER_NO_SUCH_TABLE") throw e;
    }
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const activitiesWithNames = activities.map((a) => ({
      ...a,
      employee_name: a.employee_id ? (empMap.get(a.employee_id)?.full_name || null) : null,
      task_title: a.task_id ? (taskMap.get(a.task_id)?.title || null) : null,
    }));

    // Stage progress across all tasks of this company.
    const stageProgress = TASK_STAGES.map((s) => {
      const idx = stageIndex(s.key);
      const acts = activities.filter((a) => a.activity_type === s.key);
      const informedTask = tasks.find((t) => stageIndex(t.stage) >= idx);
      let reachedAt = null;
      if (informedTask) {
        const times = acts.map((a) => a.occurred_at).filter(Boolean).sort();
        reachedAt = times[0] || (idx === 0 ? informedTask.created_at : informedTask.stage_updated_at) || null;
      }
      return { key: s.key, label: s.label, reached: !!informedTask, reached_at: reachedAt };
    });

    // Financial status: project values + agreements vs received payments/receipts.
    const agreements = await query("select * from client_agreements where client_id = ? order by created_at desc", [clientId]);
    const payments = await query("select * from sales_payments where client_id = ? order by payment_date desc, created_at desc", [clientId]);
    const receipts = await query("select * from receipts where client_id = ? order by receipt_date desc", [clientId]);
    const invoices = await query("select * from invoices where client_id = ? order by invoice_date desc", [clientId]);
    const contacts = await query("select id, name, designation, email, phone, is_primary from client_contacts where client_id = ? order by is_primary desc, created_at asc", [clientId]);

    const sum = (arr, fn) => arr.reduce((a, r) => a + num(fn(r)), 0);
    const tasksValue = sum(tasks, (t) => t.value);
    const agreementsValue = sum(agreements.filter((a) => a.status !== "cancelled"), (a) => a.value);
    const contractValue = tasksValue + agreementsValue;
    const paymentsReceived = sum(payments.filter((p) => p.status === "completed"), (p) => p.amount);
    const receiptsReceived = sum(receipts, (r) => r.amount);
    const received = paymentsReceived + receiptsReceived;
    const invoiced = sum(invoices.filter((i) => String(i.status || "").toLowerCase() !== "cancelled"), (i) => i.total);
    const paymentsPending = sum(payments.filter((p) => p.status === "pending"), (p) => p.amount);
    const pending = Math.max(0, contractValue - received) + paymentsPending;

    const paymentRows = [
      ...payments.map((p) => ({ id: p.id, source: "sales_payment", amount: p.amount, date: p.payment_date, method: p.method, status: p.status, created_at: p.created_at })),
      ...receipts.map((r) => ({ id: r.id, source: "receipt", amount: r.amount, date: r.receipt_date, method: r.method, status: "completed", reference: r.reference, created_at: r.created_at })),
    ].sort((a, b) => String(b.date || b.created_at || "").localeCompare(String(a.date || a.created_at || "")));

    const activeTaskAssignees = new Set();
    tasks.filter((t) => t.stage !== "project_closed").forEach((t) => (assigneesByTask.get(t.id) || []).forEach((a) => activeTaskAssignees.add(a.employee_id)));

    res.json({
      client,
      tasks: tasks.map((t) => ({
        ...t,
        assignees: assigneesByTask.get(t.id) || [],
        stage_label: STAGE_LABEL[t.stage] || t.stage,
        stage_index: stageIndex(t.stage),
      })),
      stage_progress: stageProgress,
      active_workers: [...activeTaskAssignees].map((id) => empMap.get(id)).filter(Boolean).map((e) => ({ id: e.id, full_name: e.full_name, department: e.department })),
      proposals,
      activities: activitiesWithNames,
      financials: {
        contract_value: contractValue,
        tasks_value: tasksValue,
        agreements_value: agreementsValue,
        invoiced,
        received,
        pending,
        agreements,
        payments: paymentRows,
        invoices,
      },
      contacts,
      employees: employees.filter((e) => String(e.status || "active").toLowerCase() !== "inactive").map((e) => ({ id: e.id, full_name: e.full_name, department: e.department, designation: e.designation })),
      can_write: CRM_WRITE_ROLES.has(req.user.role),
      email_configured: emailConfigured(),
    });
  } catch (e) { fail(res, e); }
});

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------
router.post("/clients/:id/tasks", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const clientId = req.params.id;
    const clients = await query("select id, branch_id, department from clients where id = ? limit 1", [clientId]);
    if (!clients.length) return res.status(404).json({ error: "Company not found" });
    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) return res.status(400).json({ error: "Task title is required" });
    const sourceType = SOURCE_TYPES.includes(body.source_type) ? body.source_type : "other";
    const id = randomUUID();
    const now = istNow().datetime;
    const empId = await ownEmployeeId(req.user);
    const stage = "task_lead";
    await query(
      `insert into crm_tasks (id, client_id, title, description, source_type, source_detail, stage, value, start_date, expected_close_date, stage_updated_at, created_by, branch_id, department, created_at, updated_at)
       values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id, clientId, title, str(body.description, 5000) || null, sourceType, str(body.source_detail, 500) || null,
        stage, num(body.value), isDateStr(body.start_date) ? body.start_date : null,
        isDateStr(body.expected_close_date) ? body.expected_close_date : null,
        now, req.user.id, req.user.branch_id || clients[0].branch_id || null,
        req.user.department_id || clients[0].department || "sales_marketing", now, now,
      ]
    );
    const assigneeIds = [...new Set((Array.isArray(body.assignee_ids) ? body.assignee_ids : []).map(String).filter(Boolean))];
    if (assigneeIds.length) {
      const valid = await query(`select id from employees where id in (${assigneeIds.map(() => "?").join(",")})`, assigneeIds);
      for (const e of valid) {
        await query(
          "insert ignore into crm_task_assignees (id, task_id, employee_id, assigned_by, assigned_at) values (?,?,?,?,?)",
          [randomUUID(), id, e.id, req.user.id, now]
        );
      }
    }
    const sourceLabel = sourceType === "lead" ? "Lead" : sourceType.replace(/_/g, " ");
    await logActivity({
      taskId: id, clientId, employeeId: empId, actorUserId: req.user.id, type: "task_lead",
      title: `Task created: ${title}`,
      notes: `Through: ${sourceLabel}${body.source_detail ? ` (${String(body.source_detail).slice(0, 200)})` : ""}${assigneeIds.length ? ` · Assigned to ${assigneeIds.length} employee(s)` : ""}`,
      occurredAt: now,
    });
    res.status(201).json({ ok: true, id, stage });
  } catch (e) { fail(res, e); }
});

router.patch("/tasks/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from crm_tasks where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Task not found" });
    const task = rows[0];
    const body = req.body || {};
    const sets = [];
    const params = [];
    const now = istNow().datetime;
    const fieldMap = { title: 500, description: 5000, source_detail: 500 };
    for (const [k, max] of Object.entries(fieldMap)) {
      if (body[k] !== undefined) {
        const val = str(body[k], max);
        if (k === "title" && !String(val || "").trim()) return res.status(400).json({ error: "Task title is required" });
        sets.push(`\`${k}\` = ?`);
        params.push(val || null);
      }
    }
    if (body.source_type !== undefined) {
      if (!SOURCE_TYPES.includes(body.source_type)) return res.status(400).json({ error: "Invalid source type" });
      sets.push("`source_type` = ?"); params.push(body.source_type);
    }
    if (body.value !== undefined) { sets.push("`value` = ?"); params.push(num(body.value)); }
    if (body.start_date !== undefined) { sets.push("`start_date` = ?"); params.push(isDateStr(body.start_date) ? body.start_date : null); }
    if (body.expected_close_date !== undefined) { sets.push("`expected_close_date` = ?"); params.push(isDateStr(body.expected_close_date) ? body.expected_close_date : null); }

    let stageChangedTo = null;
    if (body.stage !== undefined) {
      if (!STAGE_KEYS.includes(body.stage)) return res.status(400).json({ error: "Invalid stage" });
      if (body.stage !== task.stage) {
        stageChangedTo = body.stage;
        sets.push("`stage` = ?", "`stage_updated_at` = ?", "`closed_at` = ?");
        params.push(body.stage, now, body.stage === "project_closed" ? now : null);
      }
    }
    if (!sets.length) return res.status(400).json({ error: "No changes provided" });
    sets.push("`updated_at` = ?");
    params.push(now, task.id);
    await query(`update crm_tasks set ${sets.join(", ")} where id = ?`, params);

    const empId = await ownEmployeeId(req.user);
    if (stageChangedTo) {
      await logActivity({
        taskId: task.id, clientId: task.client_id, employeeId: empId, actorUserId: req.user.id,
        type: stageChangedTo, title: `Moved to ${STAGE_LABEL[stageChangedTo]}`,
        notes: body.stage_note ? str(body.stage_note, 1000) : null, occurredAt: now,
      });
    }
    if (body.stage_note && !stageChangedTo) {
      await logActivity({
        taskId: task.id, clientId: task.client_id, employeeId: empId, actorUserId: req.user.id,
        type: "note", title: "Task updated", notes: str(body.stage_note, 1000), occurredAt: now,
      });
    }
    res.json({ ok: true, stage: stageChangedTo || task.stage });
  } catch (e) { fail(res, e); }
});

router.delete("/tasks/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select id, client_id, title from crm_tasks where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Task not found" });
    await query("delete from crm_tasks where id = ?", [req.params.id]);
    const empId = await ownEmployeeId(req.user);
    await logActivity({ clientId: rows[0].client_id, employeeId: empId, actorUserId: req.user.id, type: "note", title: `Task deleted: ${rows[0].title}` });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

router.post("/tasks/:id/assignees", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from crm_tasks where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Task not found" });
    const task = rows[0];
    const ids = [...new Set((Array.isArray(req.body?.employee_ids) ? req.body.employee_ids : [req.body?.employee_id]).map(String).filter(Boolean))];
    if (!ids.length) return res.status(400).json({ error: "Select at least one employee" });
    const valid = await query(`select id, full_name from employees where id in (${ids.map(() => "?").join(",")})`, ids);
    if (!valid.length) return res.status(400).json({ error: "Employee not found" });
    const now = istNow().datetime;
    const added = [];
    for (const e of valid) {
      const r = await query(
        "insert ignore into crm_task_assignees (id, task_id, employee_id, assigned_by, assigned_at) values (?,?,?,?,?)",
        [randomUUID(), task.id, e.id, req.user.id, now]
      );
      if (r.affectedRows) added.push(e);
    }
    if (added.length) {
      const empId = await ownEmployeeId(req.user);
      await logActivity({
        taskId: task.id, clientId: task.client_id, employeeId: empId, actorUserId: req.user.id, type: "task_assigned",
        title: `Assigned to ${added.map((e) => e.full_name).join(", ")}`, notes: `Task: ${task.title}`, occurredAt: now,
      });
    }
    res.json({ ok: true, added: added.length });
  } catch (e) { fail(res, e); }
});

router.delete("/tasks/:id/assignees/:employeeId", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select id, client_id, title from crm_tasks where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Task not found" });
    const r = await query("delete from crm_task_assignees where task_id = ? and employee_id = ?", [req.params.id, req.params.employeeId]);
    if (!r.affectedRows) return res.status(404).json({ error: "Assignee not found" });
    const empId = await ownEmployeeId(req.user);
    await logActivity({ taskId: rows[0].id, clientId: rows[0].client_id, employeeId: empId, actorUserId: req.user.id, type: "note", title: "Employee removed from task", notes: `Task: ${rows[0].title}` });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

router.post("/tasks/:id/activities", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from crm_tasks where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Task not found" });
    const task = rows[0];
    const type = String(req.body?.activity_type || "note");
    if (!ACTIVITY_TYPES.has(type) || STAGE_KEYS.includes(type)) return res.status(400).json({ error: "Invalid activity type" });
    const title = String(req.body?.title || "").trim();
    if (!title) return res.status(400).json({ error: "Activity title is required" });
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      taskId: task.id, clientId: task.client_id, employeeId: empId, actorUserId: req.user.id,
      type, title: str(title, 500), notes: str(req.body?.notes, 5000),
    });
    res.status(201).json({ ok: true });
  } catch (e) { fail(res, e); }
});

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------
router.post("/clients/:id/proposals", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const clientId = req.params.id;
    const clients = await query("select id, company_name from clients where id = ? limit 1", [clientId]);
    if (!clients.length) return res.status(404).json({ error: "Company not found" });
    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) return res.status(400).json({ error: "Proposal title is required" });
    const fileUrl = str(body.file_url, 1000) || null;
    if (!fileUrl) return res.status(400).json({ error: "Upload the proposal PDF" });
    if (!isPdfUrl(fileUrl)) return res.status(400).json({ error: "Proposal document must be a PDF file" });
    let taskId = body.task_id ? String(body.task_id) : null;
    if (taskId) {
      const t = await query("select id from crm_tasks where id = ? and client_id = ? limit 1", [taskId, clientId]);
      if (!t.length) taskId = null;
    }
    const id = randomUUID();
    const token = randomBytes(24).toString("hex");
    const now = istNow().datetime;
    const countRows = await query("select count(*) as c from crm_proposals where client_id = ?", [clientId]);
    const proposalNumber = str(body.proposal_number, 100) || `PROP-${String(Number(countRows[0]?.c || 0) + 1).padStart(3, "0")}`;
    await query(
      `insert into crm_proposals (id, client_id, task_id, proposal_number, title, content, amount, file_url, file_name, status, token, created_by, created_at, updated_at)
       values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, clientId, taskId, proposalNumber, title, null, num(body.amount), fileUrl, str(body.file_name, 300) || null, "draft", token, req.user.id, now, now]
    );
    const empId = await ownEmployeeId(req.user);
    await logActivity({ taskId, clientId, employeeId: empId, actorUserId: req.user.id, type: "note", title: `Proposal drafted: ${title}`, notes: proposalNumber, occurredAt: now });
    res.status(201).json({ ok: true, id, proposal_number: proposalNumber });
  } catch (e) { fail(res, e); }
});

router.patch("/proposals/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from crm_proposals where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Proposal not found" });
    const p = rows[0];
    if (p.status !== "draft") return res.status(400).json({ error: "Only draft proposals can be edited. Sent proposals are kept as-is for the 72-hour record." });
    const body = req.body || {};
    const sets = [];
    const params = [];
    for (const [k, max] of Object.entries({ title: 500, proposal_number: 100, content: 60000, file_name: 300 })) {
      if (body[k] !== undefined) {
        if (k === "title" && !String(body[k] || "").trim()) return res.status(400).json({ error: "Proposal title is required" });
        sets.push(`\`${k}\` = ?`);
        params.push(str(body[k], max) || null);
      }
    }
    if (body.file_url !== undefined) {
      const fileUrl = str(body.file_url, 1000) || null;
      if (!fileUrl) return res.status(400).json({ error: "Upload the proposal PDF" });
      if (!isPdfUrl(fileUrl)) return res.status(400).json({ error: "Proposal document must be a PDF file" });
      sets.push("`file_url` = ?");
      params.push(fileUrl);
    }
    if (body.amount !== undefined) { sets.push("`amount` = ?"); params.push(num(body.amount)); }
    if (body.task_id !== undefined) { sets.push("`task_id` = ?"); params.push(body.task_id ? String(body.task_id) : null); }
    if (!sets.length) return res.status(400).json({ error: "No changes provided" });
    sets.push("`updated_at` = ?");
    params.push(istNow().datetime, p.id);
    await query(`update crm_proposals set ${sets.join(", ")} where id = ?`, params);
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

router.delete("/proposals/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select id, status from crm_proposals where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Proposal not found" });
    if (rows[0].status !== "draft") return res.status(400).json({ error: "Sent proposals cannot be deleted (72-hour record)." });
    await query("delete from crm_proposals where id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

router.post("/proposals/:id/send", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from crm_proposals where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Proposal not found" });
    const p = rows[0];
    const to = String(req.body?.to || p.sent_to || "").trim();
    if (!emailOk(to)) return res.status(400).json({ error: "Enter a valid recipient email address" });
    if (!String(p.content || "").trim() && !p.file_url) return res.status(400).json({ error: "This proposal has no letter content or file" });
    const clients = await query("select company_name from clients where id = ? limit 1", [p.client_id]);
    const company = clients[0]?.company_name || "";
    const base = publicBase(req);
    const token = p.token || randomBytes(24).toString("hex");
    const link = `${base}/api/crm/public/proposals/${token}`;
    const subject = String(req.body?.subject || "").trim() || `Proposal: ${p.title}${company ? ` — ${company}` : ""}`;
    const note = String(req.body?.message || "").trim();
    const sender = req.user.full_name || req.user.email || "YYJCPL";
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;color:#0f172a;max-width:680px;margin:0 auto">
      <p style="color:#475569;font-size:14px">Hello,</p>
      ${note ? `<p style="font-size:14px;line-height:1.6">${textToHtml(note)}</p>` : ""}
      <div style="border:1px solid #e2e8f0;border-radius:12px;padding:20px 24px;margin:16px 0">
        <h2 style="margin:0 0 4px;font-size:20px">${escHtml(p.title)}</h2>
        <p style="color:#64748b;font-size:13px;margin:0 0 14px">${escHtml(company)}${p.proposal_number ? ` &middot; ${escHtml(p.proposal_number)}` : ""}${Number(p.amount) > 0 ? ` &middot; ${escHtml(money(p.amount))}` : ""}</p>
        ${p.file_url ? `<p style="font-size:14px;color:#334155;margin:0 0 12px">Please find the proposal PDF using the link below.</p>` : ""}
        ${String(p.content || "").trim() ? `<div style="font-size:14px;color:#334155">${textToHtml(p.content)}</div>` : ""}
        ${!p.file_url && !String(p.content || "").trim() ? `<p style="font-size:14px;color:#334155">Please see the attached proposal document.</p>` : ""}
        ${p.file_url ? `<p style="margin-top:12px"><a href="${escHtml(p.file_url.startsWith("http") ? p.file_url : base + p.file_url)}" style="color:#2563eb;font-weight:600">View / Download Proposal PDF${p.file_name ? ` (${escHtml(p.file_name)})` : ""}</a></p>` : ""}
        <p style="margin-top:18px"><a href="${escHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px">View proposal online</a></p>
        <p style="color:#64748b;font-size:12px;margin-top:12px">This online link stays valid for ${PROPOSAL_VALID_HOURS} hours after sending.</p>
      </div>
      <p style="color:#475569;font-size:14px">Regards,<br>${escHtml(sender)}<br>YYJCPL</p>
    </div>`;
    const bodyText = String(p.content || "").trim() || (p.file_url ? "Please find the proposal PDF using the link below." : "Please see the attached proposal document.");
    const pdfTextLine = p.file_url ? `Proposal PDF: ${p.file_url.startsWith("http") ? p.file_url : base + p.file_url}\n\n` : "";
    const text = `${note ? note + "\n\n" : ""}${p.title}\n${company}${p.proposal_number ? ` · ${p.proposal_number}` : ""}${Number(p.amount) > 0 ? ` · ${money(p.amount)}` : ""}\n\n${bodyText}\n\n${pdfTextLine}View online (valid ${PROPOSAL_VALID_HOURS} hours): ${link}\n\nRegards,\n${sender}\nYYJCPL`;

    try {
      await sendMail({ to, subject, text, html });
    } catch (e) {
      return res.status(e.status || 502).json({ error: e.message, code: e.code || "EMAIL_SEND_FAILED" });
    }

    const sentAt = istNow().datetime;
    const expiresAt = istNow(PROPOSAL_VALID_HOURS * 3600 * 1000).datetime;
    await query(
      "update crm_proposals set status = 'sent', token = ?, sent_to = ?, sent_at = ?, expires_at = ?, signed_at = null, signed_by = null, updated_at = ? where id = ?",
      [token, to, sentAt, expiresAt, sentAt, p.id]
    );
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      taskId: p.task_id, clientId: p.client_id, employeeId: empId, actorUserId: req.user.id, type: "proposal_sent",
      title: `Proposal sent: ${p.title}`, notes: `To ${to} · ${p.proposal_number || ""} · valid for ${PROPOSAL_VALID_HOURS}h`, occurredAt: sentAt,
    });
    if (p.task_id) {
      const trows = await query("select * from crm_tasks where id = ? limit 1", [p.task_id]);
      if (trows.length) await advanceTaskStage(trows[0], "proposal_sent", req.user, `Proposal emailed to ${to}`);
    }
    res.json({ ok: true, sent_to: to, sent_at: sentAt, expires_at: expiresAt, public_url: `/api/crm/public/proposals/${token}` });
  } catch (e) { fail(res, e); }
});

router.post("/proposals/:id/status", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const status = String(req.body?.status || "");
    if (!["signed", "rejected"].includes(status)) return res.status(400).json({ error: "Status must be signed or rejected" });
    const rows = await query("select * from crm_proposals where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Proposal not found" });
    const p = rows[0];
    if (p.status === "draft") return res.status(400).json({ error: "Send the proposal before marking it signed or rejected" });
    const now = istNow().datetime;
    if (status === "signed") {
      await query("update crm_proposals set status = 'signed', signed_at = ?, signed_by = ?, updated_at = ? where id = ?", [now, str(req.body?.signed_by, 200) || null, now, p.id]);
    } else {
      await query("update crm_proposals set status = 'rejected', updated_at = ? where id = ?", [now, p.id]);
    }
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      taskId: p.task_id, clientId: p.client_id, employeeId: empId, actorUserId: req.user.id,
      type: status === "signed" ? "proposal_signed" : "proposal_rejected",
      title: status === "signed" ? `Proposal signed: ${p.title}` : `Proposal declined: ${p.title}`,
      notes: req.body?.signed_by ? `Signed by ${String(req.body.signed_by).slice(0, 200)}` : null, occurredAt: now,
    });
    if (status === "signed" && p.task_id) {
      const trows = await query("select * from crm_tasks where id = ? limit 1", [p.task_id]);
      if (trows.length) await advanceTaskStage(trows[0], "proposal_signed", req.user, `Proposal signed${req.body?.signed_by ? ` by ${req.body.signed_by}` : ""}`);
    }
    res.json({ ok: true, status });
  } catch (e) { fail(res, e); }
});

// ---------------------------------------------------------------------------
// Payments recorded against a company (stored in the existing sales_payments
// table so the Accounts module sees them too).
// ---------------------------------------------------------------------------
router.post("/clients/:id/payments", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const clientId = req.params.id;
    const clients = await query("select id, branch_id, department from clients where id = ? limit 1", [clientId]);
    if (!clients.length) return res.status(404).json({ error: "Company not found" });
    const body = req.body || {};
    const amount = num(body.amount);
    if (!(amount > 0)) return res.status(400).json({ error: "Enter a payment amount greater than 0" });
    const cols = await getColumns("sales_payments");
    if (!cols.length) return res.status(500).json({ error: "Payments table not found" });
    const data = {
      id: randomUUID(),
      client_id: clientId,
      amount,
      payment_date: isDateStr(body.payment_date) ? body.payment_date : todayStr(),
      method: str(body.method, 100) || null,
      status: ["pending", "completed", "failed"].includes(body.status) ? body.status : "completed",
    };
    if (cols.includes("department")) data.department = req.user.department_id || clients[0].department || "sales_marketing";
    if (cols.includes("branch_id")) data.branch_id = req.user.branch_id || clients[0].branch_id || null;
    const keys = Object.keys(data).filter((k) => cols.includes(k));
    await query(`insert into sales_payments (${keys.map((k) => `\`${k}\``).join(", ")}) values (${keys.map(() => "?").join(", ")})`, keys.map((k) => data[k]));
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      clientId, employeeId: empId, actorUserId: req.user.id, type: "payment",
      title: `Payment recorded: ${money(amount)}`, notes: `${data.status}${data.method ? ` · ${data.method}` : ""} · ${data.payment_date}`,
    });
    res.status(201).json({ ok: true, id: data.id });
  } catch (e) { fail(res, e); }
});

// Edit a payment recorded from CRM (same sales_payments row Accounts reads).
router.patch("/payments/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from sales_payments where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Payment not found" });
    const cur = rows[0];
    const body = req.body || {};
    const sets = [];
    const params = [];
    if (body.amount !== undefined) {
      const amount = num(body.amount);
      if (!(amount > 0)) return res.status(400).json({ error: "Enter a payment amount greater than 0" });
      sets.push("`amount` = ?"); params.push(amount);
    }
    if (body.payment_date !== undefined) {
      if (!isDateStr(body.payment_date)) return res.status(400).json({ error: "Enter a valid payment date" });
      sets.push("`payment_date` = ?"); params.push(body.payment_date);
    }
    if (body.method !== undefined) { sets.push("`method` = ?"); params.push(str(body.method, 100) || null); }
    if (body.status !== undefined) {
      if (!["pending", "completed", "failed"].includes(body.status)) return res.status(400).json({ error: "Invalid payment status" });
      sets.push("`status` = ?"); params.push(body.status);
    }
    if (!sets.length) return res.status(400).json({ error: "No changes provided" });
    await query(`update sales_payments set ${sets.join(", ")} where id = ?`, [...params, cur.id]);
    const nextAmount = body.amount !== undefined ? num(body.amount) : num(cur.amount);
    const nextStatus = body.status !== undefined ? body.status : cur.status;
    const nextDate = body.payment_date !== undefined ? body.payment_date : String(cur.payment_date || "").slice(0, 10);
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      clientId: cur.client_id || null, employeeId: empId, actorUserId: req.user.id, type: "payment",
      title: `Payment updated: ${money(nextAmount)}`,
      notes: `Was ${money(cur.amount)} · ${cur.status} · ${String(cur.payment_date || "").slice(0, 10)} → Now ${nextStatus} · ${nextDate}`,
    });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

// Delete a payment recorded from CRM.
router.delete("/payments/:id", async (req, res) => {
  try {
    if (!CRM_WRITE_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to modify CRM Tracker" });
    const rows = await query("select * from sales_payments where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Payment not found" });
    const cur = rows[0];
    await query("delete from sales_payments where id = ?", [cur.id]);
    const empId = await ownEmployeeId(req.user);
    await logActivity({
      clientId: cur.client_id || null, employeeId: empId, actorUserId: req.user.id, type: "payment",
      title: `Payment removed: ${money(cur.amount)}`,
      notes: `${cur.status}${cur.method ? ` · ${cur.method}` : ""} · ${String(cur.payment_date || "").slice(0, 10)}`,
    });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

// ---------------------------------------------------------------------------
// Full-day employee report (CRM 10:00-19:00 time + activities performed)
// ---------------------------------------------------------------------------
router.get("/report/employees", async (req, res) => {
  try {
    if (!REPORT_ROLES.has(req.user.role)) return res.status(403).json({ error: "Only HR/Owner can view the employee CRM report" });
    const date = isDateStr(req.query.date) ? String(req.query.date) : todayStr();
    const now = istNow();
    const nextDate = (() => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();

    const allEmployees = await query("select id, user_id, full_name, email, department, designation, status, photo_url from employees order by full_name asc");
    // Exclude client logins (same rule as the Employees module).
    const clientProfiles = await query("select id, email from profiles where role = 'client'");
    const clientUserIds = new Set(clientProfiles.map((p) => p.id));
    const clientEmails = new Set(clientProfiles.map((p) => String(p.email || "").trim().toLowerCase()).filter(Boolean));
    const employees = allEmployees.filter((e) =>
      !clientUserIds.has(e.user_id) && !(e.email && clientEmails.has(String(e.email).trim().toLowerCase()))
    );

    const empByUser = new Map();
    employees.forEach((e) => { if (e.user_id) empByUser.set(e.user_id, e.id); });

    let attendance = [], leaves = [], activities = [], sessions = [];
    try {
      attendance = await query("select * from employee_attendance where attendance_date = ?", [date]);
      leaves = await query("select * from employee_leaves where status = 'approved' and from_date <= ? and to_date >= ?", [date, date]);
      activities = await query("select * from crm_task_activities where occurred_at >= ? and occurred_at < ? order by occurred_at asc", [`${date} 00:00:00`, `${nextDate} 00:00:00`]);
      sessions = await query("select * from crm_work_sessions where work_date = ? order by started_at asc", [date]);
    } catch (e) {
      if (e?.code !== "ER_NO_SUCH_TABLE") throw e;
    }

    let clients = [], tasks = [], assignees = [];
    try {
      clients = await query("select id, company_name from clients");
      tasks = await query("select id, client_id, title, stage from crm_tasks");
      assignees = await query("select * from crm_task_assignees");
    } catch (e) { if (e?.code !== "ER_NO_SUCH_TABLE") throw e; }
    const clientName = new Map(clients.map((c) => [c.id, c.company_name]));
    const taskMap = new Map(tasks.map((t) => [t.id, t]));

    const attByEmp = new Map(attendance.map((a) => [a.employee_id, a]));
    const leaveByEmp = new Map(leaves.map((l) => [l.employee_id, l]));

    // CRM time inside the 10:00-19:00 window. Each heartbeat covers the minute
    // it was sent in; sessions are clamped to the window and to "now" for today.
    const WIN_START = 10 * 60, WIN_END = 19 * 60;
    const timeToMin = (t) => {
      const [h, m] = String(t || "").split(":").map(Number);
      return Number.isFinite(h) ? h * 60 + (m || 0) : null;
    };
    const crmMinutesByEmp = new Map();
    for (const s of sessions) {
      const empId = s.employee_id || (s.user_id ? empByUser.get(s.user_id) : null);
      if (!empId) continue;
      const startRaw = timeToMin(String(s.started_at || "").slice(11, 19));
      const endRaw = timeToMin(String(s.last_seen_at || "").slice(11, 19));
      if (startRaw == null || endRaw == null) continue;
      let a = Math.max(startRaw, WIN_START);
      let b = Math.min(endRaw + 1, WIN_END); // +1 min for the last heartbeat interval
      if (date === now.date) b = Math.min(b, now.minutes);
      if (date > now.date) { a = 0; b = 0; }
      if (b > a) crmMinutesByEmp.set(empId, (crmMinutesByEmp.get(empId) || 0) + (b - a));
    }

    const activitiesByEmp = new Map();
    for (const a of activities) {
      const empId = a.employee_id || (a.actor_user_id ? empByUser.get(a.actor_user_id) : null);
      if (!empId) continue;
      const list = activitiesByEmp.get(empId) || [];
      list.push({
        id: a.id, activity_type: a.activity_type, title: a.title, notes: a.notes, occurred_at: a.occurred_at,
        client_id: a.client_id, company_name: a.client_id ? (clientName.get(a.client_id) || null) : null,
        task_id: a.task_id, task_title: a.task_id ? (taskMap.get(a.task_id)?.title || null) : null,
      });
      activitiesByEmp.set(empId, list);
    }

    const tasksByEmp = new Map();
    for (const a of assignees) {
      const t = taskMap.get(a.task_id);
      if (!t) continue;
      const list = tasksByEmp.get(a.employee_id) || [];
      list.push({ id: t.id, title: t.title, stage: t.stage, stage_label: STAGE_LABEL[t.stage] || t.stage, company_name: clientName.get(t.client_id) || null });
      tasksByEmp.set(a.employee_id, list);
    }

    const rows = employees.map((e) => {
      const a = attByEmp.get(e.id) || null;
      const lv = leaveByEmp.get(e.id) || null;
      const acts = activitiesByEmp.get(e.id) || [];
      let status = "not_marked";
      if (a) status = a.status || (a.check_in || a.punch_in_at ? "present" : "not_marked");
      else if (lv) status = "leave";
      const firstAct = acts.length ? acts[0].occurred_at : null;
      const lastAct = acts.length ? acts[acts.length - 1].occurred_at : null;
      const spanMinutes = firstAct && lastAct ? Math.max(0, timeToMin(String(lastAct).slice(11, 19)) - timeToMin(String(firstAct).slice(11, 19))) : 0;
      return {
        employee_id: e.id,
        full_name: e.full_name,
        department: e.department,
        designation: e.designation,
        status,
        attendance: a ? {
          status: a.status, check_in: a.check_in, check_out: a.check_out,
          punch_in_at: a.punch_in_at, punch_out_at: a.punch_out_at,
          worked_minutes: a.worked_minutes, break_minutes: a.break_minutes, late_minutes: a.late_minutes, source: a.source,
        } : null,
        leave: lv ? { leave_type: lv.leave_type, from_date: lv.from_date, to_date: lv.to_date, reason: lv.reason } : null,
        crm_minutes: Math.round(crmMinutesByEmp.get(e.id) || 0),
        first_activity_at: firstAct,
        last_activity_at: lastAct,
        activity_span_minutes: spanMinutes,
        activities: acts,
        tasks: tasksByEmp.get(e.id) || [],
      };
    });

    const presentCount = rows.filter((r) => r.attendance && (r.attendance.check_in || r.attendance.punch_in_at || ["present", "late", "half_day"].includes(String(r.attendance.status || "").toLowerCase()))).length;
    res.json({
      date,
      generated_at: now.datetime,
      window: { start: "10:00", end: "19:00" },
      totals: {
        employees: rows.length,
        present: presentCount,
        on_leave: rows.filter((r) => r.status === "leave").length,
        not_marked: rows.filter((r) => r.status === "not_marked").length,
        crm_minutes: rows.reduce((s, r) => s + r.crm_minutes, 0),
        activities: rows.reduce((s, r) => s + r.activities.length, 0),
      },
      data: rows,
    });
  } catch (e) { fail(res, e); }
});

export default router;
