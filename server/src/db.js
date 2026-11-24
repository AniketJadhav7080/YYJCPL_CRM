import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env explicitly so the pool sees the same values as index.js
// regardless of the process working directory (root vs server/).
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "yyjcpl_crm",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  // Hostinger's shared MySQL kills idle connections quickly. Keepalive probes
  // keep pooled connections alive; the retry below covers the race where a
  // connection dies between checkout and first use after a long idle.
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  typeCast: (field, next) => {
    if (field.type === "TINY" && field.length === 1) return field.string() === "1";
    return next();
  },
});

function isDeadConnection(err) {
  const code = err && err.code;
  if (code === "PROTOCOL_CONNECTION_LOST" || code === "ECONNRESET" || code === "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR") return true;
  const msg = String((err && err.message) || "");
  return msg.includes("gone away") || msg.includes("Lost connection");
}

export async function query(sql, params) {
  try {
    const [rows] = await pool.execute(sql, params);
    return rows;
  } catch (err) {
    // One retry: the dead connection is discarded by the pool, so the retry
    // transparently gets a fresh one instead of failing the user's request.
    if (isDeadConnection(err)) {
      const [rows] = await pool.execute(sql, params);
      return rows;
    }
    throw err;
  }
}
