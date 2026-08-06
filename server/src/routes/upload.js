import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { authMiddleware } from "../middleware.js";

const uploadDir = path.resolve(process.env.UPLOAD_DIR || "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "text/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const requested = String(req.body.name || "");
    if (/^[a-zA-Z0-9._-]{1,120}$/.test(requested)) return cb(null, requested);
    const ext = path.extname(file.originalname).slice(0, 10);
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(new Error("File type not allowed"));
    cb(null, true);
  },
});

const router = Router();

router.post("/", authMiddleware, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const url = `/api/upload/${req.file.filename}`;
  res.status(201).json({
    url,
    file_name: req.file.originalname,
    file_type: req.file.mimetype,
    size: req.file.size,
  });
});

router.get("/:name", (req, res, next) => {
  if (req.query.token) req.headers.authorization = `Bearer ${String(req.query.token)}`;
  next();
}, authMiddleware, (req, res) => {
  const name = String(req.params.name || "");
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(name)) return res.status(400).json({ error: "Invalid file name" });
  const filePath = path.join(uploadDir, name);
  res.sendFile(filePath, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: "File not found" });
  });
});

router.delete("/:name", authMiddleware, (req, res) => {
  const name = String(req.params.name || "");
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(name)) return res.status(400).json({ error: "Invalid file name" });
  const filePath = path.join(uploadDir, name);
  fs.unlink(filePath, (err) => {
    if (err) return res.status(404).json({ error: "File not found" });
    res.json({ ok: true });
  });
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "File is too large (max 20 MB)" });
  }
  if (err) return res.status(400).json({ error: err.message || "Upload failed" });
  next();
});

export default router;
