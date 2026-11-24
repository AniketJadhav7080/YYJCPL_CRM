import { query } from "./db.js";

const columnCache = new Map();
const CACHE_TTL = 300_000;

export async function getColumns(table) {
  const cached = columnCache.get(table);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.cols;
  const rows = await query(
    `select column_name, data_type, is_nullable, column_default
     from information_schema.columns
     where table_schema = database() and table_name = ?
     order by ordinal_position`,
    [table]
  );
  const cols = rows.map((r) => r.COLUMN_NAME || r.column_name);
  columnCache.set(table, { cols, ts: Date.now() });
  return cols;
}

export function jsonify(row) {
  const out = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (v === undefined || v === null) { out[k] = null; continue; }
    if (typeof v === "object") { out[k] = v; continue; }
    if (k === "skills" || k === "skills_required" || k === "items") {
      try { out[k] = JSON.parse(v); } catch { out[k] = v; }
    } else {
      out[k] = v;
    }
  }
  return out;
}
