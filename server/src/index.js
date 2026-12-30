import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import authRouter from "./routes/auth.js";
import uploadRouter from "./routes/upload.js";
import attendanceRouter from "./routes/attendance.js";
import crmRouter from "./routes/crm.js";
import { crudRouter } from "./routes/crud.js";
import { TABLES } from "./config.js";
import { ensureSchema } from "./ensure-schema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
app.set("trust proxy", 1);
const corsOrigins = (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: corsOrigins.length ? corsOrigins : false }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
});
app.use(express.json({ limit: "10mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/attendance", attendanceRouter);
app.use("/api/crm", crmRouter);

for (const table of Object.keys(TABLES)) {
  app.use(`/api/${table}`, crudRouter(table));
}

const distDir = path.resolve(__dirname, "../../dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

const port = Number(process.env.PORT || 3000);
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : "Something went wrong. Please try again." });
});
ensureSchema()
  .catch((e) => console.error("[schema ensure]", e?.message || e))
  .finally(() => {
    app.listen(port, "127.0.0.1", () => {
      console.log(`YYJCPL CRM API listening on http://127.0.0.1:${port}`);
    });
  });
