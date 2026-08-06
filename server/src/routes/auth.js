import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { query } from "../db.js";
import { signToken, authMiddleware } from "../middleware.js";
import { ROLES } from "../config.js";

const router = Router();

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
      loginAttempts.set(lockKey, { count: (cur?.count || 0) + 1, first: cur?.first || Date.now() });
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      const cur = loginAttempts.get(lockKey);
      loginAttempts.set(lockKey, { count: (cur?.count || 0) + 1, first: cur?.first || Date.now() });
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
        phone: user.phone,
        avatar_url: user.avatar_url,
        client_id: user.client_id,
        branch_id: user.branch_id,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/me", authMiddleware, (req, res) => {
  res.json({ user: req.user });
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
    const client_id = req.body.client_id ? String(req.body.client_id) : null;
    const branch_id = req.body.branch_id ? String(req.body.branch_id) : null;

    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "A valid email is required" });
    if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
    if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
    if (role === "client" && !client_id) return res.status(400).json({ error: "Company is required for the Client role" });
    if (role === "super_admin" && req.user.role !== "super_admin") {
      return res.status(403).json({ error: "Only the Super Admin can create Super Admin accounts" });
    }
    if (role === "director" && !["super_admin", "director"].includes(req.user.role)) {
      return res.status(403).json({ error: "Only the Super Admin or a Director can create Director accounts" });
    }

    let assignBranch = null;
    if (role === "super_admin") {
      assignBranch = null;
    } else if (req.user.role === "super_admin") {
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
      "insert into profiles (id, full_name, email, password_hash, role, phone, client_id, branch_id) values (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, full_name || email, email, hash, role, phone, client_id, assignBranch]
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/users/:id", authMiddleware, async (req, res) => {
  try {
    if (!["super_admin", "director"].includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to delete users" });
    }
    const id = req.params.id;
    if (id === req.user.id) return res.status(400).json({ error: "You cannot delete your own account" });
    if (req.user.role !== "super_admin") {
      const rows = await query("select branch_id from profiles where id = ?", [id]);
      if (!rows.length) return res.status(404).json({ error: "User not found" });
      if (rows[0].branch_id !== req.user.branch_id) {
        return res.status(403).json({ error: "You can only manage users in your own branch" });
      }
    }
    const result = await query("delete from profiles where id = ?", [id]);
    if (!result.affectedRows) return res.status(404).json({ error: "User not found" });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
