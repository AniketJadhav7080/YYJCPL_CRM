import { Router } from "express";
import { randomUUID } from "crypto";
import { query } from "../db.js";
import { getColumns, jsonify } from "../columns.js";
import { authMiddleware, requireTable, isSuperAdmin } from "../middleware.js";
import { DEPARTMENTS, DEPT_SCOPED_TABLES, CLIENT_READ_TABLES, HR_GLOBAL_TABLES, GLOBAL_VIEW_ROLES, GLOBAL_VIEW_TABLES } from "../config.js";

const SELF_TABLES = new Set(["employee_attendance", "employee_leaves"]);
const ATTENDANCE_ADMIN_ROLES = new Set(["super_admin", "director", "hr_manager"]);
const SALARY_VISIBLE_ROLES = new Set(["super_admin", "director", "hr_manager", "accountant"]);

// Documents are personal: regular staff only see/edit/delete files attached to
// their own employee record (plus legacy files they uploaded before the
// employee link existed). HR and the Owner see every document and may attach
// files to any employee or branch.
const DOCUMENT_ADMIN_ROLES = new Set(["super_admin", "hr_manager"]);

// Accounts HR must never touch, even though it has the same user-management
// actions as the Owner everywhere else.
const PROTECTED_PROFILE_ROLES = ["super_admin", "director", "franchise_owner"];

// Department ids are slugs (management, hr, ... or a custom one added by HR).
const isDepartmentValue = (v) => typeof v === "string" && /^[a-z0-9_-]{1,64}$/i.test(v);

async function documentSelfScope(user, cols, table) {
  if (table !== "documents" || !cols.includes("uploaded_by")) return null;
  if (DOCUMENT_ADMIN_ROLES.has(user.role)) return null;
  if (cols.includes("employee_id")) {
    const empId = await ownEmployeeId(user);
    if (empId) {
      return { where: "(`employee_id` = ? or (`employee_id` is null and `uploaded_by` = ?))", params: [empId, user.id] };
    }
  }
  return { where: "`uploaded_by` = ?", params: [user.id] };
}

async function ownEmployeeId(user) {
  const rows = await query(
    "select id from employees where user_id = ? or lower(trim(email)) = lower(trim(?)) limit 1",
    [user.id, user.email]
  );
  return rows.length ? rows[0].id : null;
}

async function selfScope(user) {
  if (ATTENDANCE_ADMIN_ROLES.has(user.role)) return null;
  const empId = await ownEmployeeId(user);
  return empId ?? null;
}

const JSON_COLS = new Set(["skills", "skills_required", "items"]);

function toSqlValue(col, value) {
  if (value === null || value === undefined) return null;
  if (JSON_COLS.has(col) && typeof value !== "string") return JSON.stringify(value);
  return value;
}

const HRMS_TABLES = new Set(["employees", "employee_attendance", "employee_leaves", "payroll"]);

// IST timestamp for CRM activity rows (client_followups added from the Clients
// page are reflected in the CRM employee report).
function crudIstNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  let hour = get("hour");
  if (hour === "24") hour = "00";
  return `${get("year")}-${get("month")}-${get("day")} ${hour}:${get("minute")}:${get("second")}`;
}

// See ALL branches + departments for these tables (same visibility as Owner/HR).
function isGlobalView(user, table) {
  return GLOBAL_VIEW_ROLES.has(user.role) && GLOBAL_VIEW_TABLES.has(table);
}

function deptConstraint(user, cols, table, reqDept) {
  // Documents are filtered per employee (or per client), never by department.
  if (table === "documents") return null;
  if (!DEPT_SCOPED_TABLES.has(table) || !cols.includes("department")) return null;
  if (isGlobalView(user, table)) return null;
  const hrGlobal = user.role === "hr_manager" && HR_GLOBAL_TABLES.has(table);
  const isGlobal = isSuperAdmin(user) || user.role === "director" || user.role === "accountant" || hrGlobal;
  const locked = !!user.department_id;
  if (reqDept) {
    if (locked && reqDept !== user.department_id && !isGlobal) {
      return { error: "You do not have access to this department" };
    }
    return { where: "`department` = ?", params: [reqDept] };
  }
  if (locked && !isGlobal) {
    return { where: "`department` = ?", params: [user.department_id] };
  }
  return null;
}

function branchConstraint(user, cols, table, readOnly = false) {
  if (isGlobalView(user, table)) return null;
  if (isSuperAdmin(user) || user.role === "accountant" || user.role === "director") return null;
  if (user.role === "hr_manager" && (HRMS_TABLES.has(table) || HR_GLOBAL_TABLES.has(table) || table === "profiles")) return null;
  if (user.role === "operational_executive" && HRMS_TABLES.has(table)) return null;
  // Employee records are the name/photo lookup source for attendance, payroll
  // and the header avatar. Let any signed-in staff member read them regardless
  // of branch (read-only); writes still require the HR/admin roles.
  if (table === "employees" && readOnly && user.role !== "client") return null;
  // Employee documents are scoped by employee (see documentSelfScope), not by
  // branch. Branch filtering would hide a staff member's own files whenever HR
  // uploaded them from another branch.
  if (table === "documents" && user.role !== "client") return null;
  // Attendance/leave rows are already restricted to the signed-in employee for
  // staff (see SELF_TABLES/selfScope). Filtering them by branch hides rows that
  // were created by punch-in / manual mark, because those inserts do not carry
  // a branch_id. HR/Director are global anyway, so no branch filter is needed.
  if (SELF_TABLES.has(table)) return null;
  if (!cols.includes("branch_id")) return null;
  if (!user.branch_id) return { error: "Your account has no branch assigned. Contact admin." };
  return { where: "`branch_id` = ?", params: [user.branch_id] };
}

export function crudRouter(table) {
  const router = Router();
  router.use(authMiddleware, requireTable(table));

  router.use((req, res, next) => {
    const origJson = res.json;
    res.json = function (payload) {
      if (table === "profiles" && payload && Array.isArray(payload.data)) {
        payload.data = payload.data.map((row) => {
          const { password_hash: _password_hash, ...rest } = row;
          return rest;
        });
      }
      if (table === "profiles" && payload && payload.data && !Array.isArray(payload.data)) {
        const { password_hash: _password_hash, ...rest } = payload.data;
        payload.data = rest;
      }
      return origJson.call(this, payload);
    };
    next();
  });

  router.get("/", async (req, res) => {
    try {
      const cols = await getColumns(table);
      const where = [];
      const params = [];

      const branch = branchConstraint(req.user, cols, table, true);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      if (branch) {
        where.push(branch.where);
        params.push(...branch.params);
      }

      const dept = deptConstraint(req.user, cols, table, req.query.department ? String(req.query.department) : null);
      if (dept?.error) return res.status(403).json({ error: dept.error });
      if (dept) {
        where.push(dept.where);
        params.push(...dept.params);
      }

      const clientScope = req.user.role === "client" && CLIENT_READ_TABLES.has(table) && cols.includes("client_id");
      if (clientScope) {
        if (req.user.client_id) {
          where.push("`client_id` = ?");
          params.push(req.user.client_id);
        } else {
          where.push("1 = 0");
        }
      }
      if (req.user.role === "client" && table === "notifications" && cols.includes("user_id")) {
        where.push("(`user_id` = ? or `user_id` is null)");
        params.push(req.user.id);
      }

      // HR sees all branches' staff + clients, but never Owner / Director /
      // Franchise-Owner logins (privacy + they can't act on those rows anyway).
      if (table === "profiles" && req.user.role === "hr_manager") {
        where.push("`role` not in ('super_admin', 'director', 'franchise_owner')");
      }

      // Employees = staff who can mark attendance. Rows linked to a client
      // login (by user_id or email) are clients, not employees — exclude them
      // from the list and from counts (e.g. dashboard TOTAL EMPLOYEES).
      if (table === "employees" && cols.includes("user_id") && cols.includes("email")) {
        where.push("(`user_id` is null or `user_id` not in (select `id` from `profiles` where `role` = 'client'))");
        where.push("(`email` is null or `email` = '' or lower(trim(`email`)) not in (select lower(trim(`email`)) from `profiles` where `role` = 'client' and `email` is not null))");
      }

      const selectRaw = req.query.select ? String(req.query.select) : "*";
      const select = selectRaw === "*"
        ? "*"
        : selectRaw.split(",").map((s) => s.trim()).filter((s) => cols.includes(s)).join(", ") || "*";

      for (const [key, value] of Object.entries(req.query)) {
        if (["select", "order", "dir", "limit", "offset", "search", "search_fields", "department"].includes(key)) continue;

        const gteMatch = key.match(/^(.+)__gte$/);
        const lteMatch = key.match(/^(.+)__lte$/);
        const gtMatch = key.match(/^(.+)__gt$/);
        const ltMatch = key.match(/^(.+)__lt$/);
        if (gteMatch && cols.includes(gteMatch[1])) {
          where.push(`\`${gteMatch[1]}\` >= ?`);
          params.push(value);
          continue;
        }
        if (lteMatch && cols.includes(lteMatch[1])) {
          where.push(`\`${lteMatch[1]}\` <= ?`);
          params.push(value);
          continue;
        }
        if (gtMatch && cols.includes(gtMatch[1])) {
          where.push(`\`${gtMatch[1]}\` > ?`);
          params.push(value);
          continue;
        }
        if (ltMatch && cols.includes(ltMatch[1])) {
          where.push(`\`${ltMatch[1]}\` < ?`);
          params.push(value);
          continue;
        }

        if (!cols.includes(key)) continue;
        const strVal = String(value);
        if (/^(true|false)$/i.test(strVal)) {
          where.push(`\`${key}\` = ?`);
          params.push(/^true$/i.test(strVal) ? 1 : 0);
        } else if (strVal.includes(",")) {
          where.push(`\`${key}\` in (${strVal.split(",").map(() => "?").join(",")})`);
          strVal.split(",").forEach((v) => params.push(v));
        } else {
          where.push(`\`${key}\` = ?`);
          params.push(value);
        }
      }

      if (req.query.search && req.query.search_fields) {
        const fields = String(req.query.search_fields).split(",").map((s) => s.trim()).filter((s) => cols.includes(s));
        const terms = String(req.query.search).split(/\s+/).map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 10);
        if (fields.length && terms.length) {
          const esc = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
          const groups = terms.map(() => `(${fields.map((f) => `lower(\`${f}\`) like ? escape '\\\\'`).join(" or ")})`);
          where.push(`(${groups.join(" and ")})`);
          terms.forEach((term) => fields.forEach(() => params.push(`%${esc(term)}%`)));
        }
      }

      if (SELF_TABLES.has(table) && cols.includes("employee_id") && !ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
        const ownId = await selfScope(req.user);
        if (ownId) {
          where.push("`employee_id` = ?");
          params.push(ownId);
        } else {
          where.push("1 = 0");
        }
      }

      const docScope = await documentSelfScope(req.user, cols, table);
      if (docScope) {
        where.push(docScope.where);
        params.push(...docScope.params);
      }

      const whereSql = where.length ? ` where ${where.join(" and ")}` : "";

      const countRows = await query(`select count(*) as c from \`${table}\`${whereSql}`, params);
      const total = countRows[0].c;

      const orderCol = cols.includes(String(req.query.order || "")) ? String(req.query.order) : (cols.includes("created_at") ? "created_at" : null);
      const dir = String(req.query.dir || "desc").toUpperCase() === "ASC" ? "ASC" : "DESC";
      const limit = Math.min(Math.max(Number(req.query.limit) || 1000, 1), 1000);
      const offset = Math.max(Number(req.query.offset) || 0, 0);

      const orderSql = orderCol ? ` order by \`${orderCol}\` ${dir}` : "";
      const rows = await query(
        `select ${select} from \`${table}\`${whereSql}${orderSql} limit ${limit} offset ${offset}`,
        params
      );
      const mapped = rows.map(jsonify);
      if (table === "employees" && !SALARY_VISIBLE_ROLES.has(req.user.role)) {
        mapped.forEach((row) => { delete row.monthly_salary; });
      }
      res.json({ data: mapped, total });
    } catch (err) {
      console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const cols = await getColumns(table);
      if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
      const branch = branchConstraint(req.user, cols, table, true);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      const extra = branch ? ` and ${branch.where}` : "";
      const params = [req.params.id, ...(branch ? branch.params : [])];
      const deptCheck = deptConstraint(req.user, cols, table, req.query.department ? String(req.query.department) : null);
      if (deptCheck?.error) return res.status(403).json({ error: deptCheck.error });
      const deptExtra = deptCheck ? ` and ${deptCheck.where}` : "";
      params.push(...(deptCheck ? deptCheck.params : []));
      let clientScope = "";
      if (req.user.role === "client" && CLIENT_READ_TABLES.has(table)) {
        if (table === "notifications" && cols.includes("user_id")) {
          clientScope = " and (`user_id` = ? or `user_id` is null)";
          params.push(req.user.id);
        } else if (cols.includes("client_id")) {
          if (!req.user.client_id) return res.status(404).json({ error: "Not found" });
          clientScope = " and `client_id` = ?";
          params.push(req.user.client_id);
        }
      }
      let selfScopeSql = "";
      if (SELF_TABLES.has(table) && cols.includes("employee_id") && !ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
        const ownId = await selfScope(req.user);
        if (ownId) {
          selfScopeSql = " and `employee_id` = ?";
          params.push(ownId);
        } else {
          selfScopeSql = " and 1 = 0";
        }
      }
      let roleExtra = "";
      if (table === "profiles" && req.user.role === "hr_manager") {
        roleExtra = " and `role` not in ('super_admin', 'director', 'franchise_owner')";
      }
      let docScopeSql = "";
      const docScope = await documentSelfScope(req.user, cols, table);
      if (docScope) {
        docScopeSql = ` and ${docScope.where}`;
        params.push(...docScope.params);
      }
      const rows = await query(`select * from \`${table}\` where id = ?${extra}${deptExtra}${clientScope}${selfScopeSql}${roleExtra}${docScopeSql} limit 1`, params);
      if (!rows.length) return res.status(404).json({ error: "Not found" });
      const row = jsonify(rows[0]);
      if (table === "employees" && !SALARY_VISIBLE_ROLES.has(req.user.role)) {
        delete row.monthly_salary;
      }
      res.json({ data: row });
    } catch (err) {
      console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  router.post("/", async (req, res) => {
    try {
      const cols = await getColumns(table);
      const bodyList = Array.isArray(req.body) ? req.body : [req.body || {}];
      if (!bodyList.length) return res.status(400).json({ error: "No data provided" });
      if (bodyList.length > 100) return res.status(400).json({ error: "Too many records in one request (max 100)" });
      const deptScoped = DEPT_SCOPED_TABLES.has(table);
      const out = [];
      for (const raw of bodyList) {
        const data = { ...raw };

        if (deptScoped && data.department !== undefined && data.department !== null && data.department !== "" && !isDepartmentValue(data.department)) {
          return res.status(400).json({ error: "Invalid department" });
        }
        if (deptScoped && !data.department) {
          const hrGlobal = req.user.role === "hr_manager" && HR_GLOBAL_TABLES.has(table);
          if (isSuperAdmin(req.user) || req.user.role === "accountant" || isGlobalView(req.user, table) || hrGlobal) {
            data.department = req.user.department_id || DEPARTMENTS[0];
          } else {
            return res.status(400).json({ error: "Department is required" });
          }
        }

        if (cols.includes("branch_id") && table !== "documents" && !isSuperAdmin(req.user) && req.user.role !== "director" && !(req.user.role === "hr_manager" && HRMS_TABLES.has(table))) {
          if (!req.user.branch_id) return res.status(403).json({ error: "Your account has no branch assigned. Contact admin." });
          data.branch_id = req.user.branch_id;
        }
        if (cols.includes("branch_id") && table !== "documents" && (isSuperAdmin(req.user) || req.user.role === "director" || (req.user.role === "hr_manager" && HRMS_TABLES.has(table))) && !data.branch_id) {
          if ((table === "employee_attendance" || table === "employee_leaves") && data.employee_id) {
            const empRows = await query("select branch_id from employees where id = ?", [data.employee_id]);
            if (empRows.length && empRows[0].branch_id) data.branch_id = empRows[0].branch_id;
            else {
              const main = await query("select id from branches where is_main = 1 limit 1");
              if (!main.length) return res.status(400).json({ error: "Branch is required" });
              data.branch_id = main[0].id;
            }
          } else {
            const main = await query("select id from branches where is_main = 1 limit 1");
            if (!main.length) return res.status(400).json({ error: "Branch is required" });
            data.branch_id = main[0].id;
          }
        }

        if (SELF_TABLES.has(table) && cols.includes("employee_id") && !ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
          const ownId = await selfScope(req.user);
          if (!ownId) return res.status(403).json({ error: "No employee record linked to your account. Contact admin." });
          data.employee_id = ownId;
        }

        // Never trust a client-supplied uploader: stamp documents with the
        // signed-in user so ownership filtering stays accurate.
        if (table === "documents") {
          if (cols.includes("uploaded_by")) data.uploaded_by = req.user.id;
          // Regular staff can only attach a document to their own employee
          // record. HR/owner may choose any employee or branch.
          if (!DOCUMENT_ADMIN_ROLES.has(req.user.role)) {
            const ownId = await ownEmployeeId(req.user);
            if (ownId) data.employee_id = ownId;
            if (cols.includes("branch_id")) data.branch_id = null;
          }
        }

        // Attribute client follow-ups to the signed-in user so the CRM
        // employee report can show who performed the follow-up.
        if (table === "client_followups" && cols.includes("done_by") && !data.done_by) {
          data.done_by = req.user.id;
        }

        if (!data.id) data.id = randomUUID();
        if (!cols.includes("id")) delete data.id;

        const insertCols = Object.keys(data).filter((k) => cols.includes(k));
        if (!insertCols.length) return res.status(400).json({ error: "No valid fields" });

        const values = insertCols.map((k) => toSqlValue(k, data[k]));
        const sql = `insert into \`${table}\` (${insertCols.map((c) => `\`${c}\``).join(", ")}) values (${insertCols.map(() => "?").join(", ")})`;
        await query(sql, values);
        out.push({ ...data, id: data.id });

        // Mirror a client follow-up into the CRM activity timeline (used by the
        // company tracker and the full-day employee report). Never let a
        // not-yet-run crm-tracker.sql migration break follow-ups.
        if (table === "client_followups") {
          try {
            const empId = await ownEmployeeId(req.user);
            await query(
              "insert into crm_task_activities (id, task_id, client_id, employee_id, actor_user_id, activity_type, title, notes, occurred_at) values (?,?,?,?,?,?,?,?,?)",
              [randomUUID(), data.task_id || null, data.client_id || null, empId || null, req.user.id, "follow_up", "Client follow-up", String(data.notes || "Follow-up added").slice(0, 500), crudIstNow()]
            );
          } catch (e) {
            if (e?.code !== "ER_NO_SUCH_TABLE") console.error("[CRUD client_followups activity]", e.message);
          }
        }
      }
      res.status(201).json({ data: bodyList.length === 1 ? out[0] : out, count: out.length });
    } catch (err) {
      console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  router.patch("/:id", async (req, res) => {
    try {
      const cols = await getColumns(table);
      if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
      const body = { ...(req.body || {}) };
      const deptScoped = DEPT_SCOPED_TABLES.has(table);

      if (table === "profiles") {
        delete body.password_hash;
        if (body.role !== undefined && !isSuperAdmin(req.user)) {
          if (req.user.role !== "hr_manager") {
            return res.status(403).json({ error: "Only the Super Admin can change roles" });
          }
          if (PROTECTED_PROFILE_ROLES.includes(body.role)) {
            return res.status(403).json({ error: "HR cannot assign Owner, Director or Franchise-Owner roles" });
          }
        }
        if (req.user.role === "hr_manager") {
          const target = await query("select role from profiles where id = ?", [req.params.id]);
          if (!target.length) return res.status(404).json({ error: "Not found" });
          if (PROTECTED_PROFILE_ROLES.includes(target[0].role)) {
            return res.status(403).json({ error: "HR cannot modify Owner, Director or Franchise-Owner accounts" });
          }
        }
        const sensitive = ["email", "client_id"];
        if (sensitive.some((k) => body[k] !== undefined) && !isSuperAdmin(req.user)) {
          return res.status(403).json({ error: "Only the Super Admin can change account linkage" });
        }
        if (body.department_id !== undefined && !isSuperAdmin(req.user) && !["director", "hr_manager"].includes(req.user.role)) {
          return res.status(403).json({ error: "Only the Super Admin can change the department" });
        }
        if (req.params.id === req.user.id) {
          const selfEditable = ["full_name", "phone", "avatar_url"];
          for (const k of Object.keys(body)) {
            if (!selfEditable.includes(k)) delete body[k];
          }
        } else if (body.is_active !== undefined && !["super_admin", "director", "hr_manager"].includes(req.user.role)) {
          return res.status(403).json({ error: "Only admins can activate or deactivate users" });
        }
      }

      if (table === "employees" && body.team_leader_id && String(body.team_leader_id) === String(req.params.id)) {
        return res.status(400).json({ error: "An employee cannot be their own Team Leader" });
      }
      if (deptScoped && body.department !== undefined && body.department !== null && body.department !== "" && !isDepartmentValue(body.department)) {
        return res.status(400).json({ error: "Invalid department" });
      }
      if (deptScoped && body.department === "") {
        return res.status(400).json({ error: "Department cannot be empty" });
      }
      if (!isSuperAdmin(req.user) && req.user.role !== "director" && !(table === "documents" && DOCUMENT_ADMIN_ROLES.has(req.user.role))) {
        // HR manages users across all branches, same as the Owner.
        if (req.user.role !== "hr_manager" || (table !== "profiles" && table !== "employees")) {
          delete body.branch_id;
        }
      }
      // Only HR/owner can move a document to a different employee or change its
      // uploader; regular staff may edit only their own file metadata.
      if (table === "documents" && !DOCUMENT_ADMIN_ROLES.has(req.user.role)) {
        delete body.employee_id;
        delete body.branch_id;
        delete body.uploaded_by;
      }

      const updateCols = Object.keys(body).filter((k) => k !== "id" && cols.includes(k));
      if (!updateCols.length) return res.status(400).json({ error: "No valid fields" });

      const branch = branchConstraint(req.user, cols, table);
      if (branch?.error) return res.status(403).json({ error: branch.error });

      let deptScope = null;
      const deptCheck = deptConstraint(req.user, cols, table, req.query.department ? String(req.query.department) : null);
      if (deptCheck?.error) return res.status(403).json({ error: deptCheck.error });
      if (deptCheck) deptScope = deptCheck;

      const values = updateCols.map((k) => toSqlValue(k, body[k]));
      values.push(req.params.id);
      if (branch) values.push(...branch.params);
      if (deptScope) values.push(...deptScope.params);
      let selfScopeSql = "";
      if (SELF_TABLES.has(table) && cols.includes("employee_id") && !ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
        const ownId = await selfScope(req.user);
        if (ownId) {
          selfScopeSql = " and `employee_id` = ?";
          values.push(ownId);
        } else {
          selfScopeSql = " and 1 = 0";
        }
      }
      const docScope = await documentSelfScope(req.user, cols, table);
      if (docScope) {
        selfScopeSql += ` and ${docScope.where}`;
        values.push(...docScope.params);
      }
      const sql = `update \`${table}\` set ${updateCols.map((c) => `\`${c}\` = ?`).join(", ")} where id = ?${branch ? ` and ${branch.where}` : ""}${deptScope ? ` and ${deptScope.where}` : ""}${selfScopeSql}`;
      const result = await query(sql, values);
      if (!result.affectedRows) return res.status(404).json({ error: "Not found" });
      res.json({ ok: true });
    } catch (err) {
      console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  router.delete("/:id", async (req, res) => {
    try {
      const cols = await getColumns(table);
      if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
      const branch = branchConstraint(req.user, cols, table);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      const params = [req.params.id];
      if (branch) params.push(...branch.params);
      let deptScope = null;
      const deptCheckDel = deptConstraint(req.user, cols, table, req.query.department ? String(req.query.department) : null);
      if (deptCheckDel?.error) return res.status(403).json({ error: deptCheckDel.error });
      if (deptCheckDel) deptScope = deptCheckDel;
      if (deptScope) params.push(...deptScope.params);
      let selfScopeSql = "";
      if (SELF_TABLES.has(table) && cols.includes("employee_id") && !ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
        const ownId = await selfScope(req.user);
        if (ownId) {
          selfScopeSql = " and `employee_id` = ?";
          params.push(ownId);
        } else {
          selfScopeSql = " and 1 = 0";
        }
      }
      const docScope = await documentSelfScope(req.user, cols, table);
      if (docScope) {
        selfScopeSql += ` and ${docScope.where}`;
        params.push(...docScope.params);
      }
      const sql = `delete from \`${table}\` where id = ?${branch ? ` and ${branch.where}` : ""}${deptScope ? ` and ${deptScope.where}` : ""}${selfScopeSql}`;
      const result = await query(sql, params);
      if (!result.affectedRows) return res.status(404).json({ error: "Not found" });
      res.json({ ok: true });
    } catch (err) {
      console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  });

  if (SELF_TABLES.has(table)) {
    router.post("/:id/approve", async (req, res) => {
      try {
        if (!ATTENDANCE_ADMIN_ROLES.has(req.user.role)) {
          return res.status(403).json({ error: "Only HR or Owner can approve/reject requests" });
        }
        const { action } = req.body;
        if (!["accept", "reject"].includes(action)) {
          return res.status(400).json({ error: "action must be 'accept' or 'reject'" });
        }
        const status = action === "accept" ? (table === "employee_leaves" ? "approved" : table === "employee_attendance" ? "present" : "accepted") : "rejected";
        const cols = await getColumns(table);
        if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
        if (!cols.includes("status") || !cols.includes("approved_by")) return res.status(500).json({ error: "Approval not supported for this module" });
        const branch = branchConstraint(req.user, cols, table);
        let whereClause = "where id = ?";
        const params = [status, req.user.id, req.params.id];
        if (branch) {
          whereClause += ` and ${branch.where}`;
          params.push(...branch.params);
        }
        const sql = `update \`${table}\` set \`status\` = ?, \`approved_by\` = ? ${whereClause}`;
        const result = await query(sql, params);
        if (!result.affectedRows) return res.status(404).json({ error: "Not found" });
        res.json({ ok: true, status });
      } catch (err) {
        console.error(`[CRUD ${table}]`, err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
      }
    });
  }

  return router;
}
