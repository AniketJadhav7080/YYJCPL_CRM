import { Router } from "express";
import { randomUUID } from "crypto";
import { query } from "../db.js";
import { getColumns, jsonify } from "../columns.js";
import { authMiddleware, requireTable, isSuperAdmin } from "../middleware.js";
import { DEPARTMENTS, DEPT_SCOPED_TABLES, CLIENT_READ_TABLES } from "../config.js";

const JSON_COLS = new Set(["skills", "skills_required", "items"]);

function toSqlValue(col, value) {
  if (value === null || value === undefined) return null;
  if (JSON_COLS.has(col) && typeof value !== "string") return JSON.stringify(value);
  return value;
}

function branchConstraint(user, cols) {
  if (isSuperAdmin(user)) return null;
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

      const branch = branchConstraint(req.user, cols);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      if (branch) {
        where.push(branch.where);
        params.push(...branch.params);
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

      const selectRaw = req.query.select ? String(req.query.select) : "*";
      const select = selectRaw === "*"
        ? "*"
        : selectRaw.split(",").map((s) => s.trim()).filter((s) => cols.includes(s)).join(", ") || "*";

      for (const [key, value] of Object.entries(req.query)) {
        if (["select", "order", "dir", "limit", "offset", "search", "search_fields"].includes(key)) continue;

        const gteMatch = key.match(/^(.+)__gte$/);
        const lteMatch = key.match(/^(.+)__lte$/);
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

        if (!cols.includes(key)) continue;
        const strVal = String(value);
        if (strVal.includes(",")) {
          where.push(`\`${key}\` in (${strVal.split(",").map(() => "?").join(",")})`);
          strVal.split(",").forEach((v) => params.push(v));
        } else {
          where.push(`\`${key}\` = ?`);
          params.push(value);
        }
      }

      if (req.query.search && req.query.search_fields) {
        const fields = String(req.query.search_fields).split(",").map((s) => s.trim()).filter((s) => cols.includes(s));
        if (fields.length) {
          const term = `%${String(req.query.search).toLowerCase()}%`;
          where.push(`(${fields.map((f) => `lower(\`${f}\`) like ?`).join(" or ")})`);
          fields.forEach(() => params.push(term));
        }
      }

      const whereSql = where.length ? ` where ${where.join(" and ")}` : "";

      const countRows = await query(`select count(*) as c from \`${table}\`${whereSql}`, params);
      const total = countRows[0].c;

      const orderCol = cols.includes(String(req.query.order || "")) ? String(req.query.order) : (cols.includes("created_at") ? "created_at" : null);
      const dir = String(req.query.dir || "desc").toUpperCase() === "ASC" ? "ASC" : "DESC";
      const limit = Math.min(Number(req.query.limit) || 1000, 1000);
      const offset = Math.max(Number(req.query.offset) || 0, 0);

      const orderSql = orderCol ? ` order by \`${orderCol}\` ${dir}` : "";
      const rows = await query(
        `select ${select} from \`${table}\`${whereSql}${orderSql} limit ${limit} offset ${offset}`,
        params
      );
      res.json({ data: rows.map(jsonify), total });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const cols = await getColumns(table);
      if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
      const branch = branchConstraint(req.user, cols);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      const extra = branch ? ` and ${branch.where}` : "";
      const params = [req.params.id, ...(branch ? branch.params : [])];
      let clientScope = "";
      if (req.user.role === "client" && CLIENT_READ_TABLES.has(table)) {
        if (!req.user.client_id) return res.status(404).json({ error: "Not found" });
        clientScope = " and `client_id` = ?";
        params.push(req.user.client_id);
      }
      const rows = await query(`select * from \`${table}\` where id = ?${extra}${clientScope} limit 1`, params);
      if (!rows.length) return res.status(404).json({ error: "Not found" });
      res.json({ data: jsonify(rows[0]) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post("/", async (req, res) => {
    try {
      const cols = await getColumns(table);
      const body = req.body || {};
      const data = { ...body };
      const deptScoped = DEPT_SCOPED_TABLES.has(table);

      if (deptScoped && data.department !== undefined && data.department !== null && data.department !== "" && !DEPARTMENTS.includes(data.department)) {
        return res.status(400).json({ error: "Invalid department" });
      }
      if (deptScoped && !data.department) {
        return res.status(400).json({ error: "Department is required" });
      }

      if (cols.includes("branch_id") && !isSuperAdmin(req.user)) {
        if (!req.user.branch_id) return res.status(403).json({ error: "Your account has no branch assigned. Contact admin." });
        data.branch_id = req.user.branch_id;
      }
      if (cols.includes("branch_id") && isSuperAdmin(req.user) && !data.branch_id) {
        const main = await query("select id from branches where is_main = 1 limit 1");
        if (!main.length) return res.status(400).json({ error: "Branch is required" });
        data.branch_id = main[0].id;
      }

      if (!data.id) data.id = randomUUID();
      if (!cols.includes("id")) delete data.id;

      const insertCols = Object.keys(data).filter((k) => cols.includes(k));
      if (!insertCols.length) return res.status(400).json({ error: "No valid fields" });

      const values = insertCols.map((k) => toSqlValue(k, data[k]));
      const sql = `insert into \`${table}\` (${insertCols.map((c) => `\`${c}\``).join(", ")}) values (${insertCols.map(() => "?").join(", ")})`;
      await query(sql, values);
      res.status(201).json({ data: { ...data, id: data.id } });
    } catch (err) {
      res.status(500).json({ error: err.message });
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
          return res.status(403).json({ error: "Only the Super Admin can change roles" });
        }
      }

      if (deptScoped && body.department !== undefined && body.department !== null && body.department !== "" && !DEPARTMENTS.includes(body.department)) {
        return res.status(400).json({ error: "Invalid department" });
      }
      if (deptScoped && body.department === "") {
        return res.status(400).json({ error: "Department cannot be empty" });
      }
      if (!isSuperAdmin(req.user)) {
        delete body.branch_id;
      }

      const updateCols = Object.keys(body).filter((k) => k !== "id" && cols.includes(k));
      if (!updateCols.length) return res.status(400).json({ error: "No valid fields" });

      const branch = branchConstraint(req.user, cols);
      if (branch?.error) return res.status(403).json({ error: branch.error });

      let deptScope = null;
      if (deptScoped && cols.includes("department") && req.query.department && DEPARTMENTS.includes(String(req.query.department))) {
        deptScope = { where: "`department` = ?", params: [String(req.query.department)] };
      }

      const values = updateCols.map((k) => toSqlValue(k, body[k]));
      values.push(req.params.id);
      if (branch) values.push(...branch.params);
      if (deptScope) values.push(...deptScope.params);
      const sql = `update \`${table}\` set ${updateCols.map((c) => `\`${c}\` = ?`).join(", ")} where id = ?${branch ? ` and ${branch.where}` : ""}${deptScope ? ` and ${deptScope.where}` : ""}`;
      const result = await query(sql, values);
      if (!result.affectedRows) return res.status(404).json({ error: "Not found" });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete("/:id", async (req, res) => {
    try {
      const cols = await getColumns(table);
      if (!cols.includes("id")) return res.status(404).json({ error: "Not found" });
      const branch = branchConstraint(req.user, cols);
      if (branch?.error) return res.status(403).json({ error: branch.error });
      const params = [req.params.id];
      if (branch) params.push(...branch.params);
      let deptScope = null;
      if (DEPT_SCOPED_TABLES.has(table) && cols.includes("department") && req.query.department && DEPARTMENTS.includes(String(req.query.department))) {
        deptScope = { where: "`department` = ?", params: [String(req.query.department)] };
      }
      if (deptScope) params.push(...deptScope.params);
      const sql = `delete from \`${table}\` where id = ?${branch ? ` and ${branch.where}` : ""}${deptScope ? ` and ${deptScope.where}` : ""}`;
      const result = await query(sql, params);
      if (!result.affectedRows) return res.status(404).json({ error: "Not found" });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
