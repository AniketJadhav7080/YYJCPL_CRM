import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { authMiddleware } from "../middleware.js";

const isProd = process.env.NODE_ENV === "production";
// Try multiple possible paths for Hostinger
const possibleDirs = isProd
  ? [
      process.env.UPLOAD_DIR,
      process.env.HOME && path.resolve(process.env.HOME, "yyjcpl_uploads"),
      path.resolve(process.cwd(), "yyjcpl_uploads"),
      path.resolve(process.cwd(), "uploads"),
    ].filter(Boolean)
  : [path.resolve("uploads")];

let uploadDir = "";
for (const dir of possibleDirs) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    // Test write permission
    const testFile = path.join(dir, ".write_test");
    fs.writeFileSync(testFile, "test");
    fs.unlinkSync(testFile);
    uploadDir = dir;
    console.log(`[Upload] Using directory: ${uploadDir}`);
    break;
  } catch (e) {
    console.log(`[Upload] Failed to use ${dir}:`, e.message);
  }
}
if (!uploadDir) {
  uploadDir = path.resolve("uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log(`[Upload] Fallback directory: ${uploadDir}`);
}
// migrate legacy uploads
try {
  const legacyDir = path.resolve("uploads");
  if (legacyDir !== uploadDir && fs.existsSync(legacyDir)) {
    for (const f of fs.readdirSync(legacyDir)) {
      const src = path.join(legacyDir, f);
      const dest = path.join(uploadDir, f);
      if (!fs.existsSync(dest) && fs.statSync(src).isFile()) fs.copyFileSync(src, dest);
    }
  }
} catch (e) {
  console.error("[Upload] Migration error:", e);
}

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

const ALLOWED_EXT = new Set([
  ".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".gif", ".webp",
  ".csv", ".xls", ".xlsx",
]);

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    if (!ALLOWED_EXT.has(ext)) return cb(new Error("File type not allowed"));
    const requested = String(req.body.name || "");
    if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(requested)) {
      const reqExt = path.extname(requested).toLowerCase();
      if (ALLOWED_EXT.has(reqExt)) return cb(null, `${randomUUID()}_${requested}`);
    }
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(new Error("File type not allowed"));
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) return cb(new Error("File type not allowed"));
    cb(null, true);
  },
});

const router = Router();

router.post("/", authMiddleware, (req, res) => {
  console.log("[Upload] Request received, headers:", Object.keys(req.headers));
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      console.error("[Upload] Multer error:", err.code, err.message);
      return res.status(400).json({ error: `Upload error: ${err.code}` });
    } else if (err) {
      console.error("[Upload] Error:", err.message);
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      console.log("[Upload] No file in request");
      return res.status(400).json({ error: "No file uploaded" });
    }
    console.log("[Upload] File received:", req.file.filename, req.file.mimetype, req.file.size);
    const url = `/api/upload/${req.file.filename}`;
    res.status(201).json({
      url,
      file_name: req.file.originalname,
      file_type: req.file.mimetype,
      size: req.file.size,
    });
  });
});

function validName(name) {
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(name) && name !== ".." && !name.startsWith(".");
}

router.get("/:name", (req, res) => {
  const name = String(req.params.name || "");
  console.log("[Upload GET] Serving:", name, "exists:", fs.existsSync(path.join(uploadDir, name)));
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Content-Security-Policy", "sandbox");
  if (!validName(name)) return res.status(400).json({ error: "Invalid file name" });
  const filePath = path.join(uploadDir, name);
  res.sendFile(filePath, (err) => {
    if (!err || res.headersSent) return;
    // fallback to legacy uploads folder
    const legacyPath = path.join(path.resolve("uploads"), name);
    if (legacyPath !== filePath) {
      return res.sendFile(legacyPath, (err2) => {
        if (err2 && !res.headersSent) res.status(404).json({ error: "File not found" });
      });
    }
    res.status(404).json({ error: "File not found" });
  });
});

router.delete("/:name", authMiddleware, (req, res) => {
  const name = String(req.params.name || "");
  if (!["super_admin", "director", "hr_manager"].includes(req.user.role)) {
    return res.status(403).json({ error: "You do not have permission to delete files" });
  }
  if (!validName(name)) return res.status(400).json({ error: "Invalid file name" });
  const filePath = path.join(uploadDir, name);
  const legacyPath = path.join(path.resolve("uploads"), name);
  fs.unlink(filePath, () => {
    if (legacyPath !== filePath) {
      return fs.unlink(legacyPath, () => res.json({ ok: true }));
    }
    return res.json({ ok: true });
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
