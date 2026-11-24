# YYJCPL CRM

Internal CRM admin panel for YYJCPL. React (Vite) frontend with a Supabase-style client shim, backed by an Express API + MySQL (XAMPP MariaDB / Hostinger compatible).

## Structure

```
src/                 React SPA (Vite + TypeScript + Tailwind)
  lib/supabase/      Supabase-compatible client shim -> Express API
  pages/dashboard/   Module pages (Clients, Candidates, HRMS, Sales, Accounts, ...)
server/              Express 5 API
  src/routes/        auth, crud (generic per-table), upload
  src/config.js      TABLES / roles / department scoping
mysql/               schema.sql (base) + branches-departments.sql (run after)
dist/                Production build, served by the Express server
```

## Setup

1. Import `mysql/schema.sql`, then `mysql/branches-departments.sql` into a MySQL database.
2. Create `server/.env` (see `.env.example`):
   - `PORT=3000`, `DB_*` credentials, `JWT_SECRET`, `UPLOAD_DIR=uploads`, `CORS_ORIGIN=http://localhost:5173`
3. Install and run:

```bash
npm install            # frontend deps
npm install --prefix server

npm run dev            # Vite dev server on :5173 (proxies /api -> :3000)
npm --prefix server run dev   # or: node server/src/index.js
```

4. Production: `npm run build` produces `dist/` which the Express server serves alongside the API on `:3000`.

## Scripts

- `npm run build` — TypeScript check + Vite production build
- `npm run lint` — ESLint (flat config, `eslint.config.mjs`)
- `npm run dev` — Vite dev server

## Notes

- `VITE_API_URL` (frontend `.env`) can stay empty: the API and SPA share one origin in production, and dev uses the Vite proxy.
- Department-scoped tables are filtered by `department` (active department in the sidebar) plus the user's `branch_id`.
- File uploads are stored on disk under `UPLOAD_DIR`; new files get unguessable
  UUID-prefixed names and are served publicly at `/api/upload/:name` (required
  so `<img>` tags can load them — filenames cannot be listed or guessed).
  Deleting a file removes every stored copy and requires an HR/admin role.
