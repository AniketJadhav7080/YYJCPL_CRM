import { query } from "./db.js";

const columnCache = new Map();

export async function getColumns(table) {
  if (columnCache.has(table)) return columnCache.get(table);
  const rows = await query(
    `select column_name, data_type, is_nullable, column_default
     from information_schema.columns
     where table_schema = database() and table_name = ?
     order by ordinal_position`,
    [table]
  );
  const cols = rows.map((r) => r.COLUMN_NAME || r.column_name);
  columnCache.set(table, cols);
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
