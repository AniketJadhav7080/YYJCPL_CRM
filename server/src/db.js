import "dotenv/config";
import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "yyjcpl_crm",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  typeCast: (field, next) => {
    if (field.type === "TINY" && field.length === 1) return field.string() === "1";
    return next();
  },
});

export async function query(sql, params) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}
