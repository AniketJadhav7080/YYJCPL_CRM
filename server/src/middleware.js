import jwt from "jsonwebtoken";
import { query } from "./db.js";
import { TABLES, CLIENT_READ_TABLES } from "./config.js";

export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
}

export async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
  const rows = await query(
    "select id, email, full_name, role, role_label, phone, avatar_url, is_active, client_id, branch_id, department_id from profiles where id = ?",
    [payload.id]
  );
  if (!rows.length) return res.status(401).json({ error: "Account not found" });
  const user = rows[0];
  if (!user.is_active) return res.status(401).json({ error: "Account is deactivated" });
  req.user = user;
  next();
}

export function isSuperAdmin(user) {
  return user.role === "super_admin";
}

export function requireTable(table) {
  return (req, res, next) => {
    const conf = TABLES[table];
    if (!conf) return res.status(404).json({ error: "Unknown resource" });
    if (table === "profiles" && (req.method === "POST" || req.method === "DELETE")) {
      return res.status(403).json({ error: "Use the user management API for this operation" });
    }
    if (req.method !== "GET" && conf.readOnly) {
      return res.status(403).json({ error: "Read only" });
    }
    if (req.method !== "GET" && conf.write && !conf.write.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to modify this module" });
    }
    if (req.user.role === "client") {
      if (!CLIENT_READ_TABLES.has(table)) {
        return res.status(403).json({ error: "You do not have permission for this module" });
      }
      if (req.method !== "GET") {
        return res.status(403).json({ error: "You do not have permission to modify this module" });
      }
      req.tableConf = conf;
      return next();
    }
    if (!conf.roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission for this module" });
    }
    req.tableConf = conf;
    next();
  };
}
