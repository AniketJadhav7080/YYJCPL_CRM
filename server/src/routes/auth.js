import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { query } from "../db.js";
import { signToken, authMiddleware } from "../middleware.js";
import { ROLES, DEPARTMENTS, DEPARTMENT_LABELS, ROLE_DEPARTMENTS } from "../config.js";

const router = Router();

// Custom roles are a label over an existing base role: permissions always come
// from the base role, so adding a role needs no code change.
const slugify = (s) => String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50);

async function departmentExists(id) {
  if (!id) return false;
  if (DEPARTMENTS.includes(id)) return true;
  const rows = await query("select id from org_departments where id = ? limit 1", [id]).catch(() => []);
  return rows.length > 0;
}

async function departmentLabelFor(id) {
  if (!id) return null;
  if (DEPARTMENT_LABELS[id]) return DEPARTMENT_LABELS[id];
  const rows = await query("select label from org_departments where id = ? limit 1", [id]).catch(() => []);
  return rows[0]?.label || null;
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of loginAttempts) {
    if (now - rec.first > LOGIN_LOCK_MS) loginAttempts.delete(key);
  }
}, 30 * 60 * 1000).unref();

router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!email || !password) return res.status(400).json({ error: "Email and password are required" });

    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const lockKey = `${email}|${ip}`;
    const rec = loginAttempts.get(lockKey);
    if (rec && rec.count >= MAX_LOGIN_ATTEMPTS && Date.now() - rec.first < LOGIN_LOCK_MS) {
      return res.status(429).json({ error: "Too many login attempts. Please try again in 15 minutes." });
    }

    const rows = await query("select * from profiles where email = ?", [email]);
    if (!rows.length) {
      const cur = loginAttempts.get(lockKey);
      const expired = !cur || Date.now() - cur.first >= LOGIN_LOCK_MS;
      loginAttempts.set(lockKey, expired ? { count: 1, first: Date.now() } : { count: cur.count + 1, first: cur.first });
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      const cur = loginAttempts.get(lockKey);
      const expired = !cur || Date.now() - cur.first >= LOGIN_LOCK_MS;
      loginAttempts.set(lockKey, expired ? { count: 1, first: Date.now() } : { count: cur.count + 1, first: cur.first });
      return res.status(401).json({ error: "Invalid email or password" });
    }
    if (!user.is_active) return res.status(403).json({ error: "Account is deactivated. Contact admin." });

    loginAttempts.delete(lockKey);

    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        role_label: user.role_label || null,
        phone: user.phone,
        avatar_url: user.avatar_url,
        client_id: user.client_id,
        branch_id: user.branch_id,
        department_id: user.department_id,
      },
    });
  } catch (err) {
    console.error("[Auth]", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

router.get("/me", authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

router.post("/ensure-employee", authMiddleware, async (req, res) => {
  try {
    const userName = req.user.full_name || req.user.email;
    const existing = await query(
      "select id, full_name from employees where user_id = ? or lower(trim(email)) = lower(trim(?)) limit 1",
      [req.user.id, req.user.email]
    );
    if (existing.length) {
      const row = existing[0];
      const storedName = row.full_name;
      if ((!storedName || storedName === "Unnamed") && userName) {
        await query("update employees set full_name = ? where id = ?", [userName, row.id]).catch(() => {});
        return res.json({ employee_id: row.id, full_name: userName });
      }
      return res.json({ employee_id: row.id, full_name: storedName || userName });
    }

    const empId = randomUUID();
    const cols = ["id", "user_id", "full_name", "email"];
    const vals = [empId, req.user.id, userName, req.user.email];
    const empColNames = await query(
      "select column_name from information_schema.columns where table_schema = database() and table_name = 'employees'"
    ).then((rows) => rows.map((r) => r.COLUMN_NAME || r.column_name)).catch(() => []);
    if (empColNames.includes("phone") && req.user.phone) { cols.push("phone"); vals.push(req.user.phone); }
    if (empColNames.includes("branch_id") && req.user.branch_id) { cols.push("branch_id"); vals.push(req.user.branch_id); }
    if (empColNames.includes("department") && req.user.department_id) { cols.push("department"); vals.push(await departmentLabelFor(req.user.department_id)); }
    await query(
      `insert into employees (${cols.map((c) => `\`${c}\``).join(", ")}) values (${cols.map(() => "?").join(", ")})`,
      vals
    );
    res.json({ employee_id: empId, full_name: userName });
  } catch (err) {
    console.error("[Auth ensure-employee]", err);
    res.status(500).json({ error: "Could not create employee record" });
  }
});

router.post("/create-user", authMiddleware, async (req, res) => {
  try {
    if (!["super_admin", "director", "hr_manager"].includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to create users" });
    }
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const full_name = String(req.body.full_name || "").trim();
    const phone = String(req.body.phone || "").trim();
    const role = String(req.body.role || "recruiter");
    const role_label = String(req.body.role_label || "").trim() || null;
    const client_id = req.body.client_id ? String(req.body.client_id) : null;
    const branch_id = req.body.branch_id ? String(req.body.branch_id) : null;
    const requestedDept = req.body.department_id ? String(req.body.department_id) : null;
    const validDept = requestedDept ? await departmentExists(requestedDept) : false;
    // Owners/directors are global. Everyone else gets the selected department,
    // or the role's default (e.g. Personal Assistance -> Operations).
    const department_id = (role === "super_admin" || role === "director" || role === "vendor")
      ? null
      : (validDept ? requestedDept : (ROLE_DEPARTMENTS[role] || null));

    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "A valid email is required" });
    if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
    if (password.length > 72) return res.status(400).json({ error: "Password is too long" });
    if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
    if ((role === "client" || role === "vendor") && !client_id) return res.status(400).json({ error: "Company is required for this role" });
    if (role === "super_admin" && req.user.role !== "super_admin") {
      return res.status(403).json({ error: "Only the Super Admin can create Super Admin accounts" });
    }
    if (role === "director" && !["super_admin", "director"].includes(req.user.role)) {
      return res.status(403).json({ error: "Only the Super Admin or a Director can create Director accounts" });
    }
    if (role === "franchise_owner" && !["super_admin", "director"].includes(req.user.role)) {
      return res.status(403).json({ error: "Only the Super Admin or a Director can create Franchise Owner accounts" });
    }
    if (requestedDept && !validDept) {
      return res.status(400).json({ error: "Invalid department" });
    }
    if (branch_id) {
      const b = await query("select id from branches where id = ? limit 1", [branch_id]);
      if (!b.length) return res.status(400).json({ error: "Selected branch does not exist" });
    }
    if (client_id) {
      const c = await query("select id from clients where id = ? limit 1", [client_id]);
      if (!c.length) return res.status(400).json({ error: "Selected company does not exist" });
    }

    let assignBranch = null;
    if (role === "super_admin" || role === "director" || role === "vendor") {
      assignBranch = null;
    } else if (["super_admin", "director", "hr_manager"].includes(req.user.role)) {
      if (!branch_id) return res.status(400).json({ error: "Branch is required for this role" });
      assignBranch = branch_id;
    } else {
      if (!req.user.branch_id) return res.status(403).json({ error: "Your account has no branch assigned. Contact admin." });
      assignBranch = req.user.branch_id;
    }

    const existing = await query("select id from profiles where email = ?", [email]);
    if (existing.length) return res.status(409).json({ error: "Email already registered" });

    const hash = await bcrypt.hash(password, 10);
    const id = randomUUID();
    await query(
      "insert into profiles (id, full_name, email, password_hash, role, role_label, phone, client_id, branch_id, department_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, full_name || email, email, hash, role, role_label, phone, client_id, assignBranch, department_id]
    );
    // Auto-link an employee record so staff can mark attendance/leave on day one.
    // Skipped for clients and vendors (not staff).
    if (!["client", "vendor"].includes(role)) {
      const empCols = await query(
        "select column_name from information_schema.columns where table_schema = database() and table_name = 'employees'"
      ).then((rows) => rows.map((r) => r.COLUMN_NAME || r.column_name)).catch(() => []);
      if (empCols.includes("user_id") && empCols.includes("email")) {
        const linked = await query(
          "select id, user_id, photo_url from employees where user_id = ? or lower(trim(email)) = lower(trim(?)) limit 1",
          [id, email]
        );
        if (linked.length && !linked[0].user_id) {
          await query("update employees set user_id = ? where id = ?", [id, linked[0].id]);
          // Carry the existing employee photo onto the new profile so the
          // account shows its picture from the first login.
          if (linked[0].photo_url) {
            await query("update profiles set avatar_url = ? where id = ?", [linked[0].photo_url, id]);
          }
        } else if (!linked.length) {
          const empId = randomUUID();
          const empColsToSet = ["id", "user_id", "full_name", "email"];
          const empVals = [empId, id, full_name || email, email];
          if (empCols.includes("phone")) { empColsToSet.push("phone"); empVals.push(phone || null); }
          if (empCols.includes("branch_id") && assignBranch) { empColsToSet.push("branch_id"); empVals.push(assignBranch); }
          if (empCols.includes("department") && department_id) { empColsToSet.push("department"); empVals.push(await departmentLabelFor(department_id)); }
          await query(
            `insert into employees (${empColsToSet.map((c) => `\`${c}\``).join(", ")}) values (${empColsToSet.map(() => "?").join(", ")})`,
            empVals
          );
        }
      }
    }
    res.status(201).json({ ok: true, id });
  } catch (err) {
    console.error("[Auth]", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

router.delete("/users/:id", authMiddleware, async (req, res) => {
  try {
    if (!["super_admin", "director", "hr_manager"].includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to delete users" });
    }
    const id = req.params.id;
    if (id === req.user.id) return res.status(400).json({ error: "You cannot delete your own account" });
    const target = await query("select branch_id, role from profiles where id = ?", [id]);
    if (!target.length) return res.status(404).json({ error: "User not found" });
    if (target[0].role === "super_admin" && req.user.role !== "super_admin") {
      return res.status(403).json({ error: "Only the Super Admin can delete Super Admin accounts" });
    }
    if (target[0].role === "director" && req.user.role !== "super_admin") {
      return res.status(403).json({ error: "Only the Super Admin can delete Director accounts" });
    }
    if (target[0].role === "franchise_owner" && req.user.role === "hr_manager") {
      return res.status(403).json({ error: "Only the Owner can delete Franchise-Owner accounts" });
    }
    if (!["super_admin", "hr_manager"].includes(req.user.role)) {
      const rows = [target[0]];
      if (!rows.length) return res.status(404).json({ error: "User not found" });
      if (!rows[0].branch_id || !req.user.branch_id || rows[0].branch_id !== req.user.branch_id) {
        return res.status(403).json({ error: "You can only manage users in your own branch" });
      }
    }
    const result = await query("delete from profiles where id = ?", [id]);
    if (!result.affectedRows) return res.status(404).json({ error: "User not found" });
    res.json({ ok: true });
  } catch (err) {
    console.error("[Auth]", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

router.post("/change-password", authMiddleware, async (req, res) => {
  try {
    const { user_id, new_password, current_password } = req.body;
    if (!user_id) return res.status(400).json({ error: "user_id is required" });
    if (!new_password || new_password.length < 6) return res.status(400).json({ error: "New password must be at least 6 characters" });
    if (new_password.length > 72) return res.status(400).json({ error: "New password is too long" });

    const isSelf = user_id === req.user.id;
    const isAdmin = ["super_admin", "director", "hr_manager"].includes(req.user.role);

    if (!isSelf && !isAdmin) return res.status(403).json({ error: "You do not have permission to change other users' passwords" });

    const rows = await query("select id, role, password_hash from profiles where id = ?", [user_id]);
    if (!rows.length) return res.status(404).json({ error: "User not found" });

    if (!isSelf) {
      const targetRole = rows[0].role;
      if (req.user.role === "hr_manager" && ["super_admin", "director"].includes(targetRole)) {
        return res.status(403).json({ error: "You do not have permission to reset this user's password" });
      }
      if (req.user.role === "director" && targetRole === "super_admin") {
        return res.status(403).json({ error: "Only the Super Admin can reset Super Admin passwords" });
      }
    }

    if (isSelf) {
      if (!current_password) return res.status(400).json({ error: "Current password is required" });
      const ok = await bcrypt.compare(current_password, rows[0].password_hash);
      if (!ok) return res.status(401).json({ error: "Current password is incorrect" });
    }

    const hash = await bcrypt.hash(new_password, 10);
    await query("update profiles set password_hash = ? where id = ?", [hash, user_id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("[Auth]", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// ---------------------------------------------------------------------------
// HR/Owner-managed dropdown options (roles, departments, branches)
// ---------------------------------------------------------------------------
const OPTION_ADMIN_ROLES = new Set(["super_admin", "director", "hr_manager"]);

router.get("/options", authMiddleware, async (req, res) => {
  try {
    const [roles, departments, branches] = await Promise.all([
      query("select id, label, base_role from custom_roles order by label").catch(() => []),
      query("select id, label from org_departments order by label").catch(() => []),
      query("select id, name from branches order by name").catch(() => []),
    ]);
    res.json({ roles, departments, branches });
  } catch (err) {
    console.error("[Auth options]", err);
    res.status(500).json({ error: "Could not load options" });
  }
});

router.post("/options/role", authMiddleware, async (req, res) => {
  try {
    if (!OPTION_ADMIN_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to add roles" });
    const label = String(req.body.label || "").trim();
    const base_role = String(req.body.base_role || "").trim();
    if (!label) return res.status(400).json({ error: "Role name is required" });
    if (label.length > 120) return res.status(400).json({ error: "Role name is too long" });
    if (!ROLES.includes(base_role)) return res.status(400).json({ error: "Choose a valid base role" });
    if (["super_admin", "director"].includes(base_role) && req.user.role !== "super_admin") {
      return res.status(403).json({ error: "Only the Owner can create a role based on Owner/Director" });
    }
    const existing = await query("select id from custom_roles where lower(label) = lower(?) limit 1", [label]);
    if (existing.length) return res.status(409).json({ error: "That role already exists" });
    const id = `custom_${slugify(label) || randomUUID().slice(0, 8)}`;
    await query("insert into custom_roles (id, label, base_role) values (?, ?, ?)", [id, label, base_role]);
    res.status(201).json({ ok: true, role: { id, label, base_role } });
  } catch (err) {
    console.error("[Auth add role]", err);
    res.status(500).json({ error: "Could not add role" });
  }
});

router.post("/options/department", authMiddleware, async (req, res) => {
  try {
    if (!OPTION_ADMIN_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to add departments" });
    const label = String(req.body.label || "").trim();
    if (!label) return res.status(400).json({ error: "Department name is required" });
    if (label.length > 150) return res.status(400).json({ error: "Department name is too long" });
    const existing = await query("select id from org_departments where lower(label) = lower(?) limit 1", [label]);
    if (existing.length) return res.status(409).json({ error: "That department already exists" });
    const id = slugify(label) || `dept_${randomUUID().slice(0, 8)}`;
    const dupId = await query("select id from org_departments where id = ? limit 1", [id]);
    const finalId = dupId.length ? `${id}_${randomUUID().slice(0, 6)}` : id;
    await query("insert into org_departments (id, label) values (?, ?)", [finalId, label]);
    res.status(201).json({ ok: true, department: { id: finalId, label } });
  } catch (err) {
    console.error("[Auth add department]", err);
    res.status(500).json({ error: "Could not add department" });
  }
});

router.post("/options/branch", authMiddleware, async (req, res) => {
  try {
    if (!OPTION_ADMIN_ROLES.has(req.user.role)) return res.status(403).json({ error: "You do not have permission to add branches" });
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Branch name is required" });
    if (name.length > 100) return res.status(400).json({ error: "Branch name is too long" });
    const existing = await query("select id from branches where lower(name) = lower(?) limit 1", [name]);
    if (existing.length) return res.status(409).json({ error: "That branch already exists" });
    const id = randomUUID();
    await query("insert into branches (id, name) values (?, ?)", [id, name]);
    res.status(201).json({ ok: true, branch: { id, name } });
  } catch (err) {
    console.error("[Auth add branch]", err);
    res.status(500).json({ error: "Could not add branch" });
  }
});

export default router;
