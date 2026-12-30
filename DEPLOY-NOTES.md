# YYJCPL CRM — DevOps Handover Notes

> **READ FIRST — most important points**
> 1. Extract this ZIP **at the project root** so it overwrites `app.js`, `dist/`, `server/`, `mysql/` **directly**. Do **NOT** extract into a subfolder (e.g. `crm-app-new/yyjcpl-crm-mysql/`) — that silently deploys nothing.
> 2. The ZIP uses Linux-safe forward-slash paths. Extract with `unzip`, not a Windows-style tool.
> 3. The ZIP does **NOT** contain a `.env`. Your existing production `.env` must stay untouched.
> 4. After extracting, you **must** run `pm2 restart crm-api`. Without it the old code stays in memory.

## 1. What changed in this build

### Per-employee weekly off (latest)
- **HRMS → Settings → Weekly Off (new panel):** HR/Owner can choose **Sunday only** or **Saturday + Sunday** for any active employee — including IT Department employees. Defaults stay department-based: **IT = Saturday + Sunday**, **all others = Sunday only**.
- **Effective from the date saved onward:** a change applies starting today (IST); earlier attendance, Day Register and past summaries are **not** rewritten. “Applies From” shows the date of the custom setting, or “Department default” if never changed.
- **IT flexible timing is unchanged** and stays department-based (not tied to this setting).
- **Settings cleanup:** removed the line under Grace Period about late marking applying to non-IT employees only. The “Weekly off & leave policy (fixed)” info box stays.
- **New table:** `employee_weekly_off` (`employee_id`, `effective_from`, `off_days`, `updated_by`, `updated_at`) — additive and idempotent, does not alter/drop existing tables.
- **Audit Trail:** each weekly-off change is logged under **Weekly off** with employee, new pattern and effective date.
- **Where it shows:** My Attendance header and Employees → Edit now display the employee’s actual weekly off.

**Deploy steps for this build:**
1. Extract `yyjcpl-crm-mysql.zip` at the project root (`/home/ubuntu/crm-app-new`) with `unzip -o`.
2. No new npm dependencies for this build (skip `npm install` unless you haven’t installed the previous build’s SES package).
3. Run the catch-up migration once: `mysql -u <user> -p <db> < mysql/fix-crm-audit.sql` (it also includes `employee_weekly_off`, so the separate `employee-weekly-off.sql` is optional).
4. `pm2 restart crm-api` and `pm2 flush crm-api`. Hard-refresh the browser (Ctrl+Shift+R).
5. Open HRMS → Settings → Weekly Off to verify the list loads; check CRM Tracker and Audit Trail.

### Fixed deployment issues from the previous build (latest)
- **`crm_tasks` table missing / “CRM Tracker tables are missing”:** the CRM Tracker tables are now created automatically on server start (`server/src/ensure-schema.js`) and by `mysql/fix-crm-audit.sql`. The `crm_tasks` / `crm_proposals` definitions no longer use a foreign key to the existing `clients` table — on production that FK could fail on a collation mismatch and leave `crm_tasks` uncreated.
- **Audit `record_id` “Data too long”:** `audit_logs.record_id` was `char(36)` while some records use `<employee_id>:<month>` (44 chars). It is widened to `varchar(255)` automatically on server start and by `mysql/fix-crm-audit.sql`; the audit writer also safely caps the value at 255 chars.
- **Self-healing on boot:** `ensureSchema()` runs `create table if not exists` for the CRM Tracker tables (`crm_tasks`, `crm_task_assignees`, `crm_task_activities`, `crm_proposals`, `crm_work_sessions`), `employee_weekly_off`, `leave_policy`, `leave_entitlements`, and widens `audit_logs.record_id`. It never drops or alters existing data. If the DB user lacks DDL permission the error is only logged and the server still starts — in that case run `mysql/fix-crm-audit.sql` manually.

### CRM Tracker fixes — PDF proposals, payment edit/delete, English labels (previous build)
- **Proposal PDF upload (PDF-only):** the typed “Proposal Letter” box is removed. A **Proposal PDF** upload is now required (PDF only, up to 20 MB) when saving or editing a proposal draft. The uploaded PDF is linked in the email, on the client’s public proposal page (“View / Download Proposal PDF”), and in the CRM proposal list. Older proposals that already have typed text stay visible as before; editing an old draft now requires uploading a PDF.
- **Financial Status / Payment — Edit & Remove:** payments added from CRM Tracker now show **Edit** (pencil) and **Remove** (trash, with confirmation) buttons. Amount, date, method and status (Received / Pending / Failed) can be corrected; each change or removal is written to the company’s Recent Activity. Since these are the same `sales_payments` rows, corrections also reflect in Accounts. Receipts from Accounts remain read-only in CRM.
- **English labels:** all Hinglish strings in CRM Tracker are replaced with English — “Task source”, “Assign Employees”, the 72-hour PDF note, and “Proposal Documents”.
- **Email setup banner removed:** the amber banner that exposed server `.env` / SMTP details on each company tracker is no longer shown to users. If email settings are missing, the error only appears on the red message line when someone actually clicks **Send Email**.
- **No database migration** is needed for this build (uses existing `crm_proposals`, `sales_payments` tables). No schema changes.
- **Proposal email still needs server `.env` settings** — **AWS SES API** (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SES_REGION`, `AWS_SES_FROM_EMAIL`, optional `AWS_SESSION_TOKEN`), **or** `RESEND_API_KEY` + `MAIL_FROM`, **or** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` — plus `PUBLIC_APP_URL=https://crm.tuktuk.live`. Run `npm install --omit=dev` in **both** the project root and `server/` (installs `@aws-sdk/client-sesv2` for SES and `nodemailer` for SMTP). After adding the settings: `pm2 restart crm-api`.

### AWS SES API for proposal email (latest)
- **New mail provider (first configured one wins):** 1) **AWS SES API** via `@aws-sdk/client-sesv2` using IAM keys — `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SES_REGION` (or `AWS_REGION`), `AWS_SES_FROM_EMAIL` (or `MAIL_FROM`), optional `AWS_SESSION_TOKEN`; 2) Resend (`RESEND_API_KEY`); 3) SMTP (`SMTP_*`).
- **AWS requirements:** the IAM user needs `ses:SendEmail` permission (e.g. `AmazonSESFullAccess` or a narrow policy allowing `ses:SendEmail` on the verified identity); `AWS_SES_FROM_EMAIL` must be on a **verified SES identity/domain** (e.g. `support@yyjcpl.com` once `yyjcpl.com` is verified); the SES account must be **out of sandbox** to email real clients; `AWS_SES_REGION` must match where the identity is verified (e.g. `ap-south-1`).
- **Production `server/.env` block:**
  ```
  AWS_ACCESS_KEY_ID=...
  AWS_SECRET_ACCESS_KEY=...
  AWS_SES_REGION=ap-south-1
  AWS_SES_FROM_EMAIL=YYJCPL <support@yyjcpl.com>
  PUBLIC_APP_URL=https://crm.tuktuk.live
  ```
- **Deploy steps for this build:** extract `yyjcpl-crm-mysql.zip` at the project root, run `npm install --omit=dev` in both the project root and `server/`, `pm2 restart crm-api`. No DB migration needed. If sending fails, the red message on Send Email now names the AWS error (e.g. "Email address is not verified", "not authorized to perform ses:SendEmail", sandbox error).

### Monthly Paid Leave policy (previous build)
- **Old 12 Medical + 12 Casual per financial year is replaced by month-wise “Paid Leave”.** Leave type in the UI is now **Paid Leave** or **Unpaid Leave (LWP)**. Legacy medical/casual rows are treated as Paid Leave automatically (no data migration needed).
- **Defaults:** **IT Department** = 0 paid leaves/month, **Saturday + Sunday off**, and **flexible timing** (worked hours are recorded, but no late/early penalty and no fixed 10:00–19:00 shift). **All other employees** = 1 paid leave/month and **Sunday off only (Saturday is a working day)**.
- **HR/Owner can set each employee’s monthly quota individually:** HRMS → **Settings → Monthly Paid Leave Entitlements**. Pick the month, enter any quota (0, 1, 2 …), optional note, Save. “Default” rows follow the department default; custom rows show **Custom** and can be reset with the reset button. Each change is audited.
- **Month-wise reset:** entitlement is per calendar month (`YYYY-MM`). Unused days lapse at month end — **no carry-forward**. A leave spanning two months is checked against each month’s separate quota.
- **Visible on the employee profile:** HRMS → **Employees → Edit** shows the selected month’s entitlement, used and remaining, plus the employee’s weekly-off/flexible-timing policy. Employees see their own monthly entitlement/used/remaining under **My Attendance → Monthly Paid Leave**, and in **Leaves → Monthly Paid Leave** (with a month picker). Pending paid leave is shown as reserved days.
- **Approvals:** Team Leader → HR flow is unchanged. Paid leave approval is blocked if the employee would exceed that month’s quota; Unpaid (LWP) leave does not consume paid quota.
- **New tables:** `leave_policy` (defaults) and `leave_entitlements` (per-employee/month overrides). Monthly balances also sync into existing `leave_balances` (`leave_type='paid'`, `leave_year='YYYY-MM'`).

**Deploy steps for this build (in addition to the usual unzip + restart):**
1. Extract `yyjcpl-crm-mysql.zip` at the project root (`/home/ubuntu/crm-app-new`) with `unzip -o`.
2. If not done yet for the previous build, run `npm install --omit=dev` in both the project root and `server/` (for `nodemailer`).
3. Run the new idempotent migration on the production DB: `mysql -u <user> -p <db> < mysql/monthly-paid-leave.sql` (creates `leave_policy` + `leave_entitlements`; does not alter or drop existing tables).
4. `pm2 restart crm-api` and `pm2 flush crm-api`. Hard-refresh the browser (Ctrl+Shift+R).
5. Open HRMS → Settings to confirm defaults; adjust individual quotas for the current month if needed.

### CRM Tracker + Proposal Letters + Employee CRM Report (previous build)
- **Company click → CRM Tracker (default tab):** opening any company in **Clients** now shows the 360° tracker first:
  - **Task kiske through aaya (source):** lead / referral / website / cold call / inbound / existing client / other + reference person or campaign.
  - **7-step flow:** Task Lead → Follow Up → Proposal Sent → Proposal Signed → Project Start → Project Mid → Project Closed, with reached steps ticked and their timestamp.
  - **Assigned employees & count:** every task lists who is working on it, how many employees are working, and lets sales/admin add or remove employees.
  - **Financial status:** contract/project value (tasks + agreements), payment received, payment pending, invoiced; payment list merged from Sales Payments + Receipts; invoices and agreements listed. **Add Payment** writes into `sales_payments` so Accounts sees it too.
  - **Activity timeline:** every stage change, follow-up, activity, proposal and payment for that company.
- **CRM Tracker page (new sidebar item):** company cards with current stage, active/total tasks and search; opens the same 360° tracker. Visible to the same roles that can read Clients; edits limited to Owner, Director, HR Manager, Sales Executive, Operational Executive and Personal Assistant.
- **Proposal letters inside CRM:** draft a letter (title, amount, optional task link, letter body, optional PDF/DOC/image attachment), save as draft, edit, then **Send Email** from CRM. The email contains the letter + a public link. The link is valid for **72 hours** after sending; after that it shows “This proposal link has expired … valid for 72 hours”. Resending restarts the 72 hours. Sent proposals stay visible in CRM with a live countdown and cannot be edited or deleted. **Mark Signed** stores the signer name and auto-advances the linked task to **Proposal Signed** (sending auto-advances it to **Proposal Sent**).
- **Email configuration required:** proposal emails are sent through SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, optional `SMTP_SECURE`) **or** Resend (`RESEND_API_KEY`). Set these in `server/.env`; without them the Send button returns a clear “Email is not configured” message and the proposal stays a draft. Set `PUBLIC_APP_URL=https://crm.tuktuk.live` so emailed links point at the CRM domain.
- **Client follow-ups count as CRM activity:** adding a follow-up from the Clients page now records who did it and shows in the company timeline and the employee report.
- **Full-day employee CRM report (HR/Owner/Director/Operational Executive):** CRM Tracker → **Employee Report** for any date shows each employee’s attendance/office time, approved leave, **CRM time inside 10:00–19:00 IST** (tracked by the open-CRM heartbeat every minute while the tab is visible), activities performed (with time, company, task), assigned tasks, and a full-day drill-down; export to CSV.
- **Permissions:** read (company list/summary) = roles that can read Clients; write = super_admin, director, hr_manager, sales_executive, operational_executive, personal_assistant; employee report = super_admin, director, hr_manager, operational_executive; CRM heartbeat = all signed-in staff.

**Deploy steps for this build (in addition to the usual unzip + restart):**
1. Extract `yyjcpl-crm-mysql.zip` at the project root (`/home/ubuntu/crm-app-new`) with `unzip -o`.
2. On the server run `npm install --omit=dev` in **both** the project root and `server/` (new dependency `nodemailer`). The API refuses SMTP sending with a clear message until this is done.
3. Run the new idempotent migration on the production DB: `mysql -u <user> -p <db> < mysql/crm-tracker.sql` (adds `crm_tasks`, `crm_task_assignees`, `crm_task_activities`, `crm_proposals`, `crm_work_sessions`; does not touch existing tables).
4. Add email settings (`SMTP_*`/`MAIL_FROM` or `RESEND_API_KEY`, and `PUBLIC_APP_URL`) to `server/.env`.
5. `pm2 restart crm-api` and `pm2 flush crm-api`. Hard-refresh the browser (Ctrl+Shift+R).

### HR controls + live board drill-down (previous)
- **HR can manage breaks like staff:** in HRMS → **My Attendance**, HR/Owner see **Start Break / End Break** even when the day was pre-marked by HR with a check-out time. Ending the break deducts the break minutes from worked time.
- **HR can manage anyone's break:** HRMS → **Attendance → Live Board** now has a **On break / Off break** action for each employee in a card drill-down (today only).
- **Delete attendance (HR/Owner):** a **Delete** action is available in **Day Register** rows and in the Live Board card drill-down. It asks for confirmation, respects a closed month, and is written to the Audit Trail. Use it when an employee checked in but is actually on leave, then record the leave normally.
- **Clickable Live Board cards:** every summary card (Total, In office, On break, Checked out, Leave, Not marked, Missing check-out) opens the list of employees in that group, with their times, break duration and actions.
- **HR gets Owner-level user actions:** in User Management, HR can now **Change Role**, reset **Password**, **Deactivate/Activate** and **Delete** users for every branch, and change department/branch. HR can never modify, assign or delete Owner / Director / Franchise-Owner accounts.
- **Audit Trail fixed on production:** the endpoint no longer binds a placeholder for `LIMIT` (some production MySQL/MariaDB builds reject it with `ER_WRONG_ARGUMENTS: Incorrect arguments to mysqld_stmt_execute`). The validated integer is inlined instead. The page still shows the SQL code/message under the banner if any future DB error occurs.

### Duplicate attendance fix (latest)
- **No more `ER_DUP_ENTRY 1062` on attendance:** Check In, HR **Mark Attendance**, and **Correction approval** now use an idempotent `INSERT … ON DUPLICATE KEY UPDATE` against `uq_emp_att (employee_id, attendance_date)`. A double-click, two tabs, or two HR users acting at the same time now returns a clear `409` (“You have already checked in today.”) instead of a `500`.
- The unique key stays as is; no data cleanup is required.

### Live server fixes (latest)
- **Attendance History no longer empty for staff:** attendance/leave list reads are no longer filtered by `branch_id`. Punch-in and manual-mark rows are saved without a branch, so the branch filter hid an employee's own history. Staff are still restricted to their own employee record; HR/Owner still see everyone.
- **Audit Trail loads on production:** the audit endpoint no longer performs a `profiles` JOIN (which fails on hosts where `audit_logs` and `profiles` have different collations). User names are fetched separately; if the name lookup fails the rows still load. If the `audit_logs` table is missing, the page now says which migration to run.
- **Break duration is visible:** My Attendance shows a live **Break** card and an “On break for Xm Ys” badge that counts up every second, plus a **Break** column in Attendance History. The HR **Live Board** also shows the running break duration for anyone currently on break.

### Client-requested changes #2
- **Create User — HR/Owner can add options themselves:** the Role, Department and Branch dropdowns each have a **+ Add** control. A new role is created by entering a name and choosing a **base role**; its permissions match that base role. No developer/code change is needed. New departments and branches are saved immediately and available in the same form.
- **Leave Records — Edit / Delete for HR + Owner:** each row now has **Edit** and **Delete** actions. Editing can change type, dates, reason and status; approving/rejecting or changing the dates automatically refunds or re-applies the leave balance. Deleting an approved paid leave returns the days to the employee's balance. Every edit/delete is written to the audit log.
- **Document Center — categories, document types, branch documents, type search (HR + Owner):**
  - Upload starts with a **Category** dropdown: **Employee** or **Branch**, and HR/Owner can add more categories.
  - Choosing **Employee** lists all employees; choosing **Branch** lists all branches.
  - Document types can be added under a category (Employee → Aadhaar Card, PAN Card, …; Branch → GST Certificate, Rent Agreement, …).
  - The search box searches **document type + title + category**, so typing `Aadhaar` lists every employee's Aadhaar Card and `PAN` lists every PAN Card. Filters for employee and category are also available.
  - Regular staff can still upload only to their own employee record; the cross-employee admin view is now limited to **HR Manager + Owner** (Director and Operational Executive no longer get it).

### Advanced Attendance module (previous build)

- **Employee self-service:** Check In / Check Out / Break, today's status, own monthly summary, leave balance, attendance history, and missed-punch correction requests.
- **HR / Owner attendance console:**
  - **Live Board** – who is in office, on break, checked out, on leave, or not marked (auto-refreshes every 30s). It also has a **Missing check-out** tile and a per-row badge for anyone who punched in but has no check-out after office hours.
  - **Day Register** – every active employee for a date, with synthesized Leave / Weekly-off / Holiday / Absent statuses even when no row exists. It has employee search, department filter, status filter (present / absent / leave / holiday / off / late / early / missing check-out), a filtered count, and an **Exception** column.
  - **Manual / bulk marking** – mark Present/Absent/Holiday for one employee or all active employees across a date range. Leave is recorded only through the Leaves module so balances and auditing stay correct.
  - **Monthly summary & close** – present / paid leave / LWP / absent / late / early / payable days, **attendance %**, **missing check-out days**, and automatic **pattern flags** (`Frequent late arrival` at 3+ late, `Frequent early departure` at 3+ early, `N missing check-out(s)`); close (lock) a month and reopen with a mandatory audited reason.
  - **Corrections queue** – Team Leader → HR approval; final approval writes the corrected times into attendance.
- **Leaves:** Team Leader → HR approval chain; if the employee has no team leader it goes straight to HR. Leave requests cannot be cancelled from Leave Records; HR uses **Reject** in the approval queue instead. *(Superseded by the Monthly Paid Leave policy at the top of this file: 12 Medical + 12 Casual per year is no longer used.)*
- **Holidays:** HR-managed calendar (add/delete). Weekly offs are configured in Settings (Sat + Sun by default; Saturday can be made working later).
- **Reports:** Daily register, monthly summary, department comparison, late/early, leave & LWP, **missing check-outs**, audit log. Each report exports to **CSV** and **Excel** and prints. Missing check-outs only flags a punched-in day after office hours on the current day, or for any earlier date, so people still working are not flagged.
- **Dashboard analytics (HR / Owner / Director):** the HR dashboard now shows **Late Today**, **Early Departures**, **Pending Actions** (pending leaves + corrections + missing check-outs), and **Attendance This Month** cards alongside Present/Absent/Leave; the late and early cards open an employee drill-down. A **Monthly Analytics** panel shows attendance %, present/paid-leave/LWP/late/missing check-out totals and a per-department table, and a **Headcount** panel shows total/active/inactive plus department breakdown. Total Employees shows active/inactive in its subtitle.
- **Payroll (manual):** payroll amounts are entered by HR/Accounts in **HRMS → Payroll** using Add/Edit per employee. Attendance days (present / paid leave / LWP / payable) are shown for reference only and are **never** used to calculate or deduct salary automatically. The table shows attendance %, missing check-outs and pattern flags, and can be exported to **CSV** or **Excel** for payroll. The old automatic draft generation is no longer exposed in the UI; any generation endpoint call now creates rows with zero amounts. A future update can add attendance-days-based generation.
- **Audit trail** for settings changes, manual marks, corrections, leave approvals, month close/reopen, report exports, and manual payroll create/update. The Audit tab shows **who did it**, filters by user as well as module/action, and shows a readable **Details** sentence (leave dates/type, correction times, month close/reopen, payroll month/amount) instead of raw record UUIDs. The Reports → **Audit log** uses the same human-readable columns (Date, User, Module, Action, Details, Reason) and no technical IDs. The action filter only lists actions relevant to the selected module and hides break start/end noise.
- **Notification Center:** in-app alerts are marked **Sent** immediately. HR/admin alerts are stored as one shared row, so the same event no longer appears three times. Leave and correction messages include the employee's name, leave type, and readable dates so HR/admin can tell whose event it was.
- **Automatic attendance alerts:** when HR opens the dashboard / live board / register after office hours on a working day, if anyone has no attendance marked or has not checked out, HR gets one in-app alert naming the employees. The same title is not repeated within 20 hours, so the Notification Center stays readable. (There is no cron/scheduler in this build; alerts are generated when HR loads those screens.)
- Management/ownership roles (Owner, Director, Franchise Owner) do not see the **My Attendance** tab; HR and staff still do.
- **Departments** now use the company organisation list everywhere (sidebar switcher, Create User, Change Role, Employees): Management & Ownership, Human Resources (HR), Sales & Marketing, Finance & Accounts, IT, Operations & Administration, External Entity. Personal Assistance and Operational Executive both belong to **Operations & Administration**. Legacy `it_services` / `staffing` / `consulting` values are migrated to the new ids by `mysql/attendance-advanced.sql`.
- **Policy enforced:** single 10:00–19:00 shift with a 5-minute grace period; **no half-day and no overtime**. Legacy `half_day` rows are converted to `absent`.
- Team Leader is an optional field on the employee record (`employees.team_leader_id`); it does not create a new login role.
- **Attendance and leave writes are API-only.** Generic table writes to `employee_attendance` and `employee_leaves` are disabled, so punch rules, approvals, balances, month locks and audit logging cannot be bypassed. All attendance/leave changes must go through `/api/attendance/*`.

### Frontend (`src/` → built into `dist/`)
- **Client form/list:** added Services, Coordinator Name, Coordinator Contact, Assign Person.
- **Requirement form/list:** added Ticket No., Opening Date, Services, Additional Service, Assign Person.
- **Role visibility**
  - Requirements module now available to: `sales_executive`, `operational_executive`, `franchise_owner` (plus existing owner/director/HR/recruiter).
  - Requirements module removed from `personal_assistant`.
  - Clients module removed from `personal_assistant` sidebar/routes.
  - Fixed duplicate "Franchise Owner" option: role `director` is now labelled **Director**.
- **Caching:** list and dashboard caches are keyed per logged-in user, so switching accounts never shows another user's data.
- **Documents:** each document is linked to an employee (`documents.employee_id`). Staff see only documents attached to their own employee record (plus any older files they uploaded). HR/admin see every employee's documents, can filter by employee, and can assign an existing unassigned document to the correct employee. Uploads by staff are automatically attached to their own employee record.
- **Attendance:** employee names/photos resolve for every row (no raw UUIDs like `873163d8`).
- **Header photo:** refreshed from the API on load, so photos updated after login appear without re-login.

### Backend (`server/src/`)
- `server/src/config.js`
  - Role tables for `clients` and `requirements` updated to match the visibility above.
  - New `GLOBAL_VIEW_ROLES` + `GLOBAL_VIEW_TABLES`: sales, operational executive and franchise owner read **all** clients/requirements across branches and departments (same visibility as Owner/HR).
  - PA keeps read-only on `requirements` (Pipeline needs requirement titles) but cannot add/edit/delete.
- `server/src/routes/crud.js`
  - Branch/department scoping bypass for those global-view roles on `clients` and `requirements`.
  - Global-view roles can create rows without a pre-selected department (defaults like Owner).
  - `documents`: linked to the employee record (`employee_id`). Non-admin staff are scoped to their own employee's documents (plus legacy files they uploaded) on list, view, edit and delete; uploads are stamped with the signed-in user and their own employee id. HR/admin can assign documents to any employee and see all of them.
  - `notifications`: HR sees all notification rows (they are user-targeted, not branch-scoped). In-app notifications are stored as `sent` immediately.
  - `employees`: any signed-in staff member can **read** all employee rows (needed for attendance names/photos and header avatars). Writes still require Owner/Director/HR.

No permission data lives in the DB — all access rules are in `server/src/config.js`, so deploying the code is enough for permissions.

## 2. Database change (run once)

Run **all** migration files below against the production DB, in this order. All are idempotent and safe to re-run. **Do NOT run `mysql/schema.sql`** — it is reference only and would recreate/drop tables on a live DB.

For the monthly paid-leave build, also run `mysql/monthly-paid-leave.sql` **after** `attendance-advanced.sql` (creates `leave_policy` and `leave_entitlements`; additive only).

### 2a. Attendance module — `mysql/attendance-advanced.sql`

Additive only (no database is created). Adds:

| Object | Purpose |
|---|---|
| `attendance_settings` | Single policy row (10:00–19:00, 5-min grace, weekly off `0,6`, 12/12 leave, FY April, monthly lock) |
| `holidays` | HR-managed holiday calendar |
| `leave_balances`, `leave_ledger` | Per-financial-year balances and every deduction |
| `attendance_corrections` | Missed-punch requests + Team Leader/HR review fields |
| `attendance_periods` | Monthly close / reopen state |
| `audit_logs` | Attendance audit trail |
| `employees.team_leader_id` | Optional approver per employee |
| `employee_attendance` | `punch_in_at`, `punch_out_at`, `break_started_at`, `break_minutes`, `worked_minutes`, `late_minutes`, `early_minutes`, `source`, `locked`, `created_by` |
| `employee_leaves` | `days`, `leave_year`, `team_leader_id`, `team_leader_status`, `team_leader_reviewed_by`, `hr_reviewed_by`, `reviewed_at` |
| `payroll` | `present_days`, `leave_days`, `lwp_days`, `payable_days`, `attendance_summary` |
| `documents` | `employee_id` (per-employee document ownership) |

It also adds lookup indexes (`employees.team_leader_id`, leave/correction team-leader queues, `employee_attendance.attendance_date`, `documents.employee_id`), converts any legacy `status = 'half_day'` attendance rows to `absent`, and normalises legacy leave statuses/types (`accepted` → `approved`, `half_day` → `casual`). Existing `in_app` notifications left as `pending` are marked `sent`. Existing documents are linked to employees from the uploader or from the document title where it matches the employee name. The script is idempotent, so re-running it on an existing install is safe and is required to pick up the new indexes/normalisation.

The same script also migrates the old business-vertical departments (`it_services`, `staffing`, `consulting`) to the organisation departments (`management`, `hr`, `sales_marketing`, `finance`, `it`, `operations`, `external`) on `profiles.department_id` and every table with a `department` column, sets each employee's HR-facing department from their role (Personal Assistance → Operations & Administration), and recreates `dashboard_stats` with the new department ids.

### 2b. Client/requirement fields — `mysql/client-requirement-fields.sql`

| Table | Columns |
|---|---|
| `clients` | `services`, `coordinator_name`, `coordinator_contact`, `assigned_person` |
| `requirements` | `ticket_no`, `services`, `additional_service`, `opening_date`, `assigned_person` |

### 2c. Roles / Departments / Document categories + types — `mysql/client-changes-docs-roles-leaves.sql`

| Object | Purpose |
|---|---|
| `custom_roles` | Roles added by HR/Owner: label + base role (permissions come from the base role) |
| `org_departments` | Extra departments added by HR/Owner (seeded with the existing list) |
| `profiles.role_label` | The custom role label shown on the account |
| `document_categories` | Employee / Branch categories (seeded) plus custom ones |
| `document_types` | Types under each category (seeded with Aadhaar, PAN, GST Certificate, etc.) |
| `documents.document_type` | Links a document to its type (searched by the Document Center) |
| `documents.branch_id` | Links a Branch-category document to a branch |

Run them, e.g.:

```bash
mysql -u <user> -p <database_name> < mysql/attendance-advanced.sql
mysql -u <user> -p <database_name> < mysql/client-requirement-fields.sql
mysql -u <user> -p <database_name> < mysql/client-changes-docs-roles-leaves.sql
```

## 3. Deploy steps (Linux server)

```bash
# 1. Extract at the project ROOT (overwrite in place). Example:
cd /home/ubuntu/crm-app-new
unzip -o ~/yyjcpl-crm-mysql.zip -d /home/ubuntu/crm-app-new

# 2. Confirm the new files landed at the ROOT (not in a subfolder):
ls -1 /home/ubuntu/crm-app-new            # expect: app.js  dist  server  mysql  package.json ...
ls -lt /home/ubuntu/crm-app-new/dist/assets | head -3   # expect index-*.js dated today

# 3. Confirm your real .env is still there (the ZIP does not ship one):
ls -l /home/ubuntu/crm-app-new/.env

# 4. Run the DB migrations (only these files):
mysql -u <user> -p <database_name> < mysql/attendance-advanced.sql
mysql -u <user> -p <database_name> < mysql/client-requirement-fields.sql
mysql -u <user> -p <database_name> < mysql/client-changes-docs-roles-leaves.sql

# 5. Restart the API (REQUIRED - new columns + new code only load after restart):
pm2 restart crm-api
pm2 logs crm-api --lines 40 --nostream
```

Node dependencies (`package.json`) did not change for this build, so `npm install` is not required.

## 4. If the site still shows old behaviour after the above

The Node API serves the frontend from `<project_root>/dist` (see `server/src/index.js`). So:

- If `dist/` is not at `<project_root>/dist`, the app cannot find the frontend. Check step 2 above.
- If the website is served by a **separate web server** (Apache/Hostinger — the build ships a `dist/.htaccess` and `CORS_ORIGIN=https://crm.tuktuk.live`), then that host's copy of `dist/` must **also** be updated. Deploying only the API server will not change the UI.

Quick server-side check:
```bash
grep -c GLOBAL_VIEW_ROLES /home/ubuntu/crm-app-new/server/src/config.js   # must be >= 1
grep -c DOCUMENT_ADMIN_ROLES /home/ubuntu/crm-app-new/server/src/routes/crud.js   # must be >= 1
grep -c 'Manual marking + day register' /home/ubuntu/crm-app-new/server/src/routes/attendance.js   # must be >= 1
test -f /home/ubuntu/crm-app-new/server/src/routes/attendance.js && echo attendance-route-ok
```
`DOCUMENT_ADMIN_ROLES` and `server/src/routes/attendance.js` only exist in this build. If either prints `0` / is missing, the extraction landed in the wrong folder or `pm2 restart crm-api` was not run.

If Clients/Requirements still look empty, check whether the rows exist in the database at all (this separates a scoping bug from an empty DB):
```bash
mysql -u <user> -p <database_name> -e "select count(*) as clients from clients; select count(*) as requirements from requirements;"
```
Non-zero counts + empty UI ⇒ old API code still in memory (`pm2 restart crm-api`) or the frontend `dist/` was not replaced.

## 5. Smoke test after deploy

1. **sales_executive** / **operational_executive** / **franchise_owner** → Clients and Requirements menus visible → ALL records visible (not just their branch).
2. **personal_assistant** → no Clients/Requirements menu; Pipeline still shows requirement titles.
3. Users page → Role dropdown shows a single "Franchise Owner" plus "Director".
4. Client → edit → Services / Coordinator / Assign Person save and reload.
5. Requirement → edit → Ticket No. / Opening Date / Services / Additional Service / Assign Person save and reload.
6. A user with an HRMS photo shows their picture in the top-right header after re-login (and after HRMS photo changes).
7. HRMS → Attendance → names and photos appear for every employee — **no UUID fragments** in the Name column.
8. Log in as a normal staff member → Documents → only documents attached to their own employee profile are listed. **Owner/HR** see all documents and can filter/assign by employee or branch; Director/Operational Executive no longer get the cross-employee admin view.
9. **HRMS → Employees** → edit an employee → **Team Leader** dropdown lists active staff and saves.
10. **HRMS → My Attendance** (staff) → Check In records the current IST time; break start/end and Check Out update worked minutes.
11. **HRMS → Holidays** → add a date → it appears in the calendar → delete it.
12. **HRMS → Leave** (staff) → apply for 2 casual days → as the assigned Team Leader the request appears in the Approval Queue → approve → it moves to HR → HR approves → the employee's Casual balance drops by the working days in the range. HR cannot approve before the Team Leader (unless HR is also the assigned Team Leader). There is no Cancel action in Leave Records; HR rejects a request instead.
13. **HRMS → Attendance → Day Register** → all active employees are listed, including Leave/Off/Absent rows that have no attendance record → mark Present for an employee → the row appears with the manual source; try marking a date in a closed month → it must be rejected.
14. **HRMS → Attendance → Monthly & Close** → close the current month → rows become locked → reopen with a reason → rows unlock and the reason is visible in Audit.
15. **HRMS → Reports** → run Daily/Monthly/Missing check-outs → **Export CSV** and **Export Excel** each download a file; **Print** opens a printable view.
16. **HRMS → Payroll** → choose a month → use **Add** / **Edit** for each employee → enter Basic, Allowances, Deductions and Net Salary manually → Save → the row shows Draft/Paid/On hold and the amount. Nothing is calculated automatically. Use the **CSV** / **Excel** buttons to export the month including attendance days and flags.
16a. **Dashboard** (Owner / HR / Director) → Late Today and Early Departures cards open the employee list for the date; Monthly Analytics and Headcount panels render; Pending Actions counts pending leaves, corrections and missing check-outs.
16b. **Live Board** and **Day Register** → a person punched in with no check-out shows **Missing check-out** after office hours; the register search / department / status filters narrow the list.
17. Verify there is **no Half Day option anywhere** in the HRMS UI and no Overtime setting is enabled.
18. **HRMS → Audit** → each row shows the **user** who did it; the user filter narrows the list; action options change with the selected module.
19. **HRMS → Reports → Audit log** → only readable columns (Date, User, Module, Action, Details, Reason); no UUIDs.
20. **Notification Center** → as HR, all notifications are visible and status shows **Sent** (not Pending) for in-app rows.
21. Log in as **Owner** → the **My Attendance** tab is not shown; Director and Franchise Owner behave the same. HR/staff still see it.
22. **HRMS → Employees → edit** → Department is a dropdown containing the organisation list; legacy values are shown as “(current)” until changed.
23. **Users → Add User (as HR)** → **+ Add role** → enter a name (e.g. “Branch Manager”) + choose a base role → add → the role appears in the dropdown with its base role in brackets. Create the account → the Users list shows the custom label. Repeat for **+ Add department** and **+ Add branch**; the new values save and stay selected.
24. **HRMS → Leave → Leave Records** → Edit an approved record (change dates/status) → the employee's Casual/Medical balance updates; Delete an approved record → confirm → days are refunded and the row disappears. Check **HRMS → Audit** for the edit/delete entries.
25. **Documents (as HR/Owner)** → Upload Document → Category **Employee** → pick an employee → Type **Aadhaar Card** → upload. Repeat with Category **Branch** → pick a branch → Type **GST Certificate**. Use **+ Add type** and **+ Add category** to create your own.
26. **Documents search** → type `Aadhaar` → every employee's Aadhaar Card is listed; type `PAN` → every PAN Card is listed. The Employee / Category filters also narrow the list. As a normal staff member, Documents shows only their own files.
27. **HRMS → My Attendance (staff)** → the month's rows now appear in **Attendance History**, including rows created by Check In; the **Break** column shows completed break time.
28. **HRMS → My Attendance** → start a break → the **Break** card and “On break for …” badge count up every second → end the break → the card shows the completed duration.
29. **HRMS → Audit** → the Audit Trail loads with entries and user names (no “Could not load audit logs”).
30. **HRMS → Attendance → Live Board (as HR)** → any employee currently on break shows the running “On break Xm Ys” duration.
31. **Double Check In** → click Check In twice quickly (or in two tabs) → one attendance row, first request succeeds, the second shows “You have already checked in today.” — no 500 error.
32. **HR → My Attendance** → Start Break / End Break are visible even if HR was marked present manually for the full day; the Break card shows the running and completed duration.
33. **HR → Attendance → Live Board** → click **Total** (or any card) → a list opens with exactly the employees counted in that card; each employee row has On break / Off break and Delete.
34. **HR → Attendance → Day Register** → a present row has **Delete**; confirm → the row is removed and the Audit Trail records the deletion.
35. **HR → User Management** → Change Role / Password / Deactivate / Delete work for HR, but Owner/Director/Franchise-Owner rows show no actions for HR.
