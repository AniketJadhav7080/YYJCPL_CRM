import { Router } from "express";
import { randomUUID } from "crypto";
import { query } from "../db.js";
import { authMiddleware } from "../middleware.js";

const router = Router();
router.use(authMiddleware);

const HR_ROLES = new Set(["super_admin", "director", "hr_manager"]);
const isHr = (u) => HR_ROLES.has(u.role);
const PAID_LEAVE = new Set(["paid", "medical", "casual", "holiday", "sick", "earned"]);
const LEAVE_TYPES = ["paid", "unpaid", "holiday"];
const BALANCE_TYPES = ["paid"];
const DEFAULT_POLICY = {
  paid_leave_per_month: 1,
  it_paid_leave_per_month: 0,
  standard_weekly_off: "0",
  it_weekly_off: "0,6",
};

// ---------------------------------------------------------------------------
// Date / time helpers (all attendance is anchored to India time)
// ---------------------------------------------------------------------------
function istParts(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  let hour = get("hour");
  if (hour === "24") hour = "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const time = `${hour}:${get("minute")}:${get("second")}`;
  return { date, time, datetime: `${date} ${time}` };
}
const nowIst = () => istParts();

function todayStr() { return nowIst().date; }
function monthOf(dateStr) { return String(dateStr).slice(0, 7); }
function daysInMonth(month) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
function dayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function minutesOf(t) {
  if (!t) return null;
  const [h, m] = String(t).split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  return h * 60 + (m || 0);
}
function isValidTime(t) {
  const m = String(t).match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return false;
  const h = Number(m[1]), mi = Number(m[2]), s = m[3] === undefined ? 0 : Number(m[3]);
  return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 && s >= 0 && s <= 59;
}
function parseIstDateTime(dt) {
  if (!dt) return null;
  return new Date(String(dt).replace(" ", "T") + "+05:30");
}
function eachDate(from, to) {
  const out = [];
  const cur = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cur <= end) { out.push(cur.toISOString().slice(0, 10)); cur.setUTCDate(cur.getUTCDate() + 1); }
  return out;
}
function fyStartYear(dateStr, startMonth) {
  const [y, m] = String(dateStr).split("-").map(Number);
  return m >= startMonth ? y : y - 1;
}
function fyLabel(dateStr, startMonth) {
  const sy = fyStartYear(dateStr, startMonth);
  return `${sy}-${String((sy + 1) % 100).padStart(2, "0")}`;
}
function normalizeLeaveType(t) {
  const v = String(t || "").toLowerCase().trim();
  if (["paid", "medical", "casual", "sick", "earned", "half_day"].includes(v)) return "paid";
  if (v === "unpaid" || v === "lwp") return "unpaid";
  if (v === "holiday") return "holiday";
  return "unpaid";
}
function isItDepartment(dept) {
  const v = String(dept || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!v) return false;
  return v === "it" || v === "it_team" || v === "it team" || v === "it department"
    || v.startsWith("it ") || v.startsWith("it_") || v.includes("information technology");
}
function parseOffDays(value, fallback) {
  const days = String(value ?? fallback).split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  const fb = String(fallback).split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n));
  return days.length ? [...new Set(days)] : [...new Set(fb)];
}

// ---------------------------------------------------------------------------
// Shared data helpers
// ---------------------------------------------------------------------------
async function getSettings() {
  const rows = await query("select * from attendance_settings where id = 'default' limit 1");
  if (rows.length) return rows[0];
  return {
    office_start: "10:00:00", office_end: "19:00:00", grace_minutes: 5,
    half_day_enabled: false, overtime_enabled: false, weekly_off: "0,6",
    medical_leave_days: 12, casual_leave_days: 12, financial_year_start_month: 4,
    monthly_lock_enabled: true,
  };
}
async function getPolicy() {
  try {
    const rows = await query("select * from leave_policy where id = 'default' limit 1");
    const r = rows[0] || {};
    return {
      paid_leave_per_month: r.paid_leave_per_month != null ? Number(r.paid_leave_per_month) : DEFAULT_POLICY.paid_leave_per_month,
      it_paid_leave_per_month: r.it_paid_leave_per_month != null ? Number(r.it_paid_leave_per_month) : DEFAULT_POLICY.it_paid_leave_per_month,
      standard_weekly_off: r.standard_weekly_off != null ? String(r.standard_weekly_off) : DEFAULT_POLICY.standard_weekly_off,
      it_weekly_off: r.it_weekly_off != null ? String(r.it_weekly_off) : DEFAULT_POLICY.it_weekly_off,
    };
  } catch (e) {
    if (e?.code !== "ER_NO_SUCH_TABLE") console.error("[leave policy]", e.message);
    return { ...DEFAULT_POLICY };
  }
}
function defaultOffDaysForEmployee(emp, policy) {
  const it = isItDepartment(emp?.department);
  return parseOffDays(it ? policy.it_weekly_off : policy.standard_weekly_off, it ? "0,6" : "0");
}
const WEEKLY_OFF_CHOICES = { "0": "Sunday only", "0,6": "Saturday + Sunday" };
const WEEK_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function normalizeWeeklyOffDays(value) {
  const days = String(value ?? "").split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (!days.length) return null;
  return [...new Set(days)].sort((a, b) => a - b).join(",");
}
function weeklyOffLabel(days) {
  const key = Array.isArray(days) ? [...days].sort((a, b) => a - b).join(",") : String(days || "");
  if (WEEKLY_OFF_CHOICES[key]) return WEEKLY_OFF_CHOICES[key];
  return key ? key.split(",").map((d) => WEEK_DAY_NAMES[Number(d)] || d).join(" + ") : "None";
}
function offDaysKey(days) {
  return [...days].sort((a, b) => a - b).join(",");
}
// Effective-dated per-employee weekly-off overrides. Each row applies from its
// effective_from date onward, so past months keep the old pattern.
async function loadWeeklyOffOverrides() {
  try {
    const rows = await query("select employee_id, effective_from, off_days from employee_weekly_off order by effective_from asc");
    const map = new Map();
    for (const r of rows) {
      const id = r.employee_id;
      const eff = String(r.effective_from).slice(0, 10);
      if (!map.has(id)) map.set(id, []);
      map.get(id).push({ effective_from: eff, off_days: normalizeWeeklyOffDays(r.off_days) || "0" });
    }
    return map;
  } catch (e) {
    if (e?.code !== "ER_NO_SUCH_TABLE") console.error("[weekly off]", e.message);
    return new Map();
  }
}
function weeklyOffOverrideAt(overrides, employeeId, dateStr) {
  const list = overrides?.get(employeeId);
  if (!list || !list.length) return null;
  const date = String(dateStr || "").slice(0, 10);
  let found = null;
  for (const row of list) {
    if (row.effective_from <= date) found = row;
    else break;
  }
  return found;
}
function offDaysOn(emp, policy, dateStr, overrides) {
  const custom = weeklyOffOverrideAt(overrides, emp?.id, dateStr);
  if (custom) {
    const fallback = offDaysKey(defaultOffDaysForEmployee(emp, policy)) || "0";
    return parseOffDays(custom.off_days, fallback);
  }
  return defaultOffDaysForEmployee(emp, policy);
}
function weeklyOffInfo(emp, policy, dateStr, overrides) {
  const custom = weeklyOffOverrideAt(overrides, emp?.id, dateStr);
  const offs = offDaysOn(emp, policy, dateStr, overrides);
  return {
    weekly_off_days: offDaysKey(offs),
    weekly_off_label: weeklyOffLabel(offs),
    weekly_off_custom: !!custom,
    weekly_off_effective_from: custom?.effective_from || null,
    default_weekly_off_days: offDaysKey(defaultOffDaysForEmployee(emp, policy)),
    default_weekly_off_label: weeklyOffLabel(defaultOffDaysForEmployee(emp, policy)),
  };
}
async function holidaysIn(from, to) {
  return query("select holiday_date, name from holidays where holiday_date between ? and ?", [from, to]);
}
function isOffDate(dateStr, offs, holidaySet) {
  if (offs.includes(dayOfWeek(dateStr))) return true;
  if (holidaySet?.has(dateStr)) return true;
  return false;
}
async function resolveEntitlement(emp, month, policy) {
  const def = isItDepartment(emp?.department)
    ? Number(policy.it_paid_leave_per_month) || 0
    : Number(policy.paid_leave_per_month) || 0;
  try {
    const rows = await query(
      "select paid_days, note from leave_entitlements where employee_id = ? and period_month = ? limit 1",
      [emp.id, month]
    );
    if (rows.length) {
      return { entitled: Math.max(0, Number(rows[0].paid_days) || 0), is_override: true, note: rows[0].note || null, default_days: def };
    }
  } catch (e) {
    if (e?.code !== "ER_NO_SUCH_TABLE") console.error("[leave entitlement]", e.message);
  }
  return { entitled: def, is_override: false, note: null, default_days: def };
}
async function leaveMonthAllocation(from, to, emp, policy) {
  const overrides = await loadWeeklyOffOverrides();
  const holidays = await holidaysIn(from, to);
  const hset = new Set(holidays.map((h) => h.holiday_date));
  const map = new Map();
  for (const d of eachDate(from, to)) {
    if (isOffDate(d, offDaysOn(emp, policy, d, overrides), hset)) continue;
    const m = monthOf(d);
    map.set(m, (map.get(m) || 0) + 1);
  }
  return [...map.entries()].map(([month, days]) => ({ month, days }));
}
async function paidLeaveDatesInMonth(employeeId, emp, month, policy, status, excludeLeaveId) {
  const from = `${month}-01`;
  const to = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const rows = await query(
    "select id, leave_type, from_date, to_date from employee_leaves where employee_id = ? and status = ? and from_date <= ? and to_date >= ?",
    [employeeId, status, to, from]
  );
  const overrides = await loadWeeklyOffOverrides();
  const hset = new Set((await holidaysIn(from, to)).map((h) => h.holiday_date));
  const dates = new Set();
  for (const r of rows) {
    if (excludeLeaveId && r.id === excludeLeaveId) continue;
    const type = normalizeLeaveType(r.leave_type);
    if (type !== "paid") continue; // paid quota only; holiday / LWP do not consume it
    const lvFrom = String(r.from_date).slice(0, 10);
    const lvTo = String(r.to_date).slice(0, 10);
    for (const d of eachDate(lvFrom < from ? from : lvFrom, lvTo > to ? to : lvTo)) {
      if (monthOf(d) !== month) continue;
      if (isOffDate(d, offDaysOn(emp, policy, d, overrides), hset)) continue;
      dates.add(d);
    }
  }
  return dates.size;
}
async function syncBalanceRow(employeeId, month, entitled, used) {
  try {
    await query(
      "insert into leave_balances (id, employee_id, leave_type, leave_year, entitled, used) values (?,?,?,?,?,?) on duplicate key update entitled=values(entitled), used=values(used)",
      [randomUUID(), employeeId, "paid", month, entitled, used]
    );
  } catch (e) { console.error("[leave balance sync]", e.message); }
}
async function getMonthlyBalance(emp, month, policy, opts = {}) {
  const ent = await resolveEntitlement(emp, month, policy);
  const used = await paidLeaveDatesInMonth(emp.id, emp, month, policy, "approved", opts.excludeLeaveId);
  const reserved = await paidLeaveDatesInMonth(emp.id, emp, month, policy, "pending", opts.excludeLeaveId);
  const remaining = Math.max(0, ent.entitled - used);
  const available = Math.max(0, ent.entitled - used - reserved);
  if (!opts.skipSync) await syncBalanceRow(emp.id, month, ent.entitled, used);
  return {
    leave_type: "paid", leave_year: month, period_month: month,
    entitled: ent.entitled, used, remaining, reserved, available,
    is_override: ent.is_override, default_days: ent.default_days, note: ent.note,
  };
}
async function ownEmployee(user) {
  if (!user) return null;
  const rows = await query(
    "select * from employees where user_id = ? or lower(trim(email)) = lower(trim(?)) limit 1",
    [user.id, user.email]
  );
  return rows[0] || null;
}
async function employeeById(id) {
  const rows = await query("select * from employees where id = ? limit 1", [id]);
  return rows[0] || null;
}
async function isTeamLeaderOf(user, employee) {
  if (!employee?.team_leader_id) return false;
  const own = await ownEmployee(user);
  return !!own && own.id === employee.team_leader_id;
}
// Authorise against the leader stored on the request itself. This keeps a
// request reviewable even if HR later changes the employee's Team Leader.
async function isAssignedLeader(user, leaderId) {
  if (!leaderId) return false;
  const own = await ownEmployee(user);
  return !!own && own.id === String(leaderId);
}
async function periodFor(month) {
  const rows = await query("select * from attendance_periods where period_month = ? limit 1", [month]);
  return rows[0] || { period_month: month, status: "open" };
}
async function assertOpen(month) {
  const p = await periodFor(month);
  if (p.status === "closed") {
    const err = new Error("This month's attendance is closed. Ask HR to reopen it.");
    err.status = 423;
    throw err;
  }
}
async function assertMonthsOpen(from, to) {
  const months = new Set(eachDate(from, to).map(monthOf));
  for (const m of months) await assertOpen(m);
}
const isDuplicateKey = (e) => !!e && (e.code === "ER_DUP_ENTRY" || e.errno === 1062);

async function audit(user, module, action, recordId, oldValue, newValue, reason) {
  try {
    await query(
      "insert into audit_logs (id, user_id, module, action, record_id, old_value, new_value, reason) values (?,?,?,?,?,?,?,?)",
      [randomUUID(), user?.id || null, module, action, recordId ? String(recordId).slice(0, 255) : null,
       oldValue == null ? null : JSON.stringify(oldValue),
       newValue == null ? null : JSON.stringify(newValue), reason || null]
    );
  } catch (e) { console.error("[audit]", e.message); }
}
async function notifyProfile(profileId, title, message) {
  if (!profileId) return;
  try {
    // In-app notifications are delivered immediately; there is no external
    // provider to wait for. Mark them sent so the Notification Center does not
    // show every HRMS alert as "pending".
    await query(
      "insert into notifications (id, user_id, channel, type, title, message, status, sent_at) values (?,?,?,?,?,?,?,?)",
      [randomUUID(), profileId, "in_app", "attendance", title, message, "sent", nowIst().datetime]
    );
  } catch (e) { console.error("[notify]", e.message); }
}
// HR/admin alerts are stored once as a shared row (user_id = null) instead of
// one copy per HR login. The Notification Center would otherwise show the same
// alert three times to an admin who can see every HR notification.
async function notifyHr(title, message) {
  try {
    await query(
      "insert into notifications (id, user_id, channel, type, title, message, status, sent_at) values (?,?,?,?,?,?,?,?)",
      [randomUUID(), null, "in_app", "attendance", title, message, "sent", nowIst().datetime]
    );
  } catch (e) { console.error("[notify]", e.message); }
}
const leaveTypeLabel = (type) => {
  const t = normalizeLeaveType(type);
  if (t === "paid") return "Paid Leave";
  if (t === "holiday") return "Holiday";
  return "Unpaid Leave (LWP)";
};
const prettyDate = (value) => {
  const raw = String(value || "").slice(0, 10);
  const [y, m, d] = raw.split("-").map(Number);
  if (!y || !m || !d) return raw;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  });
};
const prettyRange = (from, to) => prettyDate(from) === prettyDate(to) ? prettyDate(from) : `${prettyDate(from)} to ${prettyDate(to)}`;
const leaveSummary = (emp, type, from, to) => `${emp?.full_name || "Employee"}'s ${leaveTypeLabel(type)} (${prettyRange(from, to)})`;

// A punched-in day without a check-out is an exception. For the current day it
// only becomes an exception after office hours, so employees are not flagged
// while they are still working.
function attendanceException(a, settings, day = todayStr()) {
  if (!a) return null;
  const hasIn = !!(a.punch_in_at || a.check_in);
  const hasOut = !!(a.punch_out_at || a.check_out);
  if (!hasIn || hasOut) return null;
  const date = String(a.attendance_date || "").slice(0, 10);
  if (date < day) return "missed_checkout";
  if (date > day) return null;
  const end = minutesOf(settings.office_end) ?? 1140;
  const now = minutesOf(nowIst().time);
  return now != null && now >= end ? "missed_checkout" : null;
}
function namesList(names, max = 6) {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length <= max) return unique.join(", ");
  return `${unique.slice(0, max).join(", ")} and ${unique.length - max} more`;
}
// In-app alerts are generated when HR opens the dashboard/live board. One alert
// per title per day is enough; this keeps the Notification Center readable.
async function notifyHrDaily(title, message) {
  try {
    const rows = await query(
      "select id from notifications where channel='in_app' and title=? and created_at >= date_sub(now(), interval 20 hour) limit 1",
      [title]
    );
    if (rows.length) return false;
    await notifyHr(title, message);
    return true;
  } catch (e) { console.error("[notify daily]", e.message); return false; }
}
async function sendAttendanceAlerts(day, settings, employees, attRows, leaveSet, policy) {
  if (day !== todayStr()) return;
  const holidays = await holidaysIn(day, day);
  if (holidays.length) return;
  const now = minutesOf(nowIst().time);
  const end = minutesOf(settings.office_end) ?? 1140;
  if (now == null || now < end) return;
  const dow = dayOfWeek(day);
  const overrides = await loadWeeklyOffOverrides();
  const workingEmployees = employees.filter((e) => !offDaysOn(e, policy, day, overrides).includes(dow));
  if (!workingEmployees.length) return;
  const byEmp = new Map(attRows.map((a) => [a.employee_id, a]));
  const notMarked = workingEmployees
    .filter((e) => !byEmp.has(e.id) && !leaveSet.has(e.id))
    .map((e) => e.full_name);
  const missingOut = workingEmployees
    .filter((e) => attendanceException(byEmp.get(e.id), settings, day) === "missed_checkout")
    .map((e) => e.full_name);
  if (notMarked.length) {
    await notifyHrDaily(
      "Attendance not marked",
      `${notMarked.length} employee${notMarked.length === 1 ? " has" : "s have"} no attendance marked for ${prettyDate(day)}: ${namesList(notMarked)}.`
    );
  }
  if (missingOut.length) {
    await notifyHrDaily(
      "Missing check-out",
      `${missingOut.length} employee${missingOut.length === 1 ? " has" : "s have"} not checked out for ${prettyDate(day)}: ${namesList(missingOut)}.`
    );
  }
}
function computeTimes(row, settings, flexible = false) {
  const start = minutesOf(settings.office_start) ?? 600;
  let end = minutesOf(settings.office_end) ?? 1140;
  let inMin = minutesOf(row.check_in);
  let outMin = minutesOf(row.check_out);
  const grace = Number(settings.grace_minutes) || 0;
  if (end <= start) end += 1440;
  if (inMin != null && outMin != null && outMin < inMin) outMin += 1440;
  let worked = null;
  if (inMin != null && outMin != null) {
    worked = Math.max(0, outMin - inMin - (Number(row.break_minutes) || 0));
  }
  // IT team has flexible timing: worked hours are still recorded, but there is
  // no fixed 10:00-19:00 shift so late / early minutes are always zero.
  if (flexible) return { worked_minutes: worked, late_minutes: 0, early_minutes: 0 };
  const late = inMin == null ? 0 : Math.max(0, inMin - (start + grace));
  const early = outMin == null ? 0 : Math.max(0, end - outMin);
  return { worked_minutes: worked, late_minutes: late, early_minutes: early };
}
async function workingDaysBetween(from, to, settings, emp) {
  if (!from || !to || to < from) return 0;
  const holidays = await holidaysIn(from, to);
  const policy = await getPolicy();
  const alloc = await leaveMonthAllocation(from, to, emp, policy);
  return alloc.reduce((sum, a) => sum + a.days, 0);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
router.get("/settings", async (req, res) => {
  try {
    const settings = await getSettings();
    res.json({ data: { ...settings, policy: await getPolicy() } });
  } catch (e) { console.error("[attendance settings]", e); res.status(500).json({ error: "Could not load settings" }); }
});

router.patch("/settings", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can change attendance settings" });
    const before = await getSettings();
    const b = req.body || {};
    const allowed = ["office_start", "office_end", "grace_minutes", "half_day_enabled", "overtime_enabled",
      "weekly_off", "medical_leave_days", "casual_leave_days", "financial_year_start_month", "monthly_lock_enabled"];
    const data = {};
    for (const k of allowed) if (b[k] !== undefined) data[k] = b[k];
    if (data.grace_minutes !== undefined) data.grace_minutes = Math.max(0, Number(data.grace_minutes) || 0);
    if (data.financial_year_start_month !== undefined) data.financial_year_start_month = Math.min(12, Math.max(1, Number(data.financial_year_start_month) || 4));
    if (data.medical_leave_days !== undefined) data.medical_leave_days = Math.max(0, Number(data.medical_leave_days) || 0);
    if (data.casual_leave_days !== undefined) data.casual_leave_days = Math.max(0, Number(data.casual_leave_days) || 0);
    if (data.office_start !== undefined && !isValidTime(data.office_start)) {
      return res.status(400).json({ error: "Office start must be a valid time (HH:MM)" });
    }
    if (data.office_end !== undefined && !isValidTime(data.office_end)) {
      return res.status(400).json({ error: "Office end must be a valid time (HH:MM)" });
    }
    if (data.weekly_off !== undefined) {
      const days = String(data.weekly_off).split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
      data.weekly_off = [...new Set(days)].sort().join(",");
    }
    // Company policy: half-day and overtime are permanently disabled.
    if (data.half_day_enabled !== undefined) data.half_day_enabled = 0;
    if (data.overtime_enabled !== undefined) data.overtime_enabled = 0;
    if (!Object.keys(data).length) return res.status(400).json({ error: "No settings to update" });
    const cols = Object.keys(data);
    await query("insert ignore into attendance_settings (id) values ('default')");
    await query(
      `update attendance_settings set ${cols.map((c) => `\`${c}\` = ?`).join(", ")}, updated_by = ? where id = 'default'`,
      [...cols.map((c) => data[c]), req.user.id]
    );
    const after = await getSettings();
    await audit(req.user, "attendance_settings", "update", "default", before, after);
    res.json({ data: { ...after, policy: await getPolicy() } });
  } catch (e) { console.error("[attendance settings]", e); res.status(500).json({ error: "Could not save settings" }); }
});

// ---------------------------------------------------------------------------
// Punch in / out / break
// ---------------------------------------------------------------------------
router.get("/today", async (req, res) => {
  try {
    const settings = await getSettings();
    const emp = await ownEmployee(req.user);
    const today = todayStr();
    const rows = emp ? await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, today]) : [];
    const holidays = await holidaysIn(today, today);
    const policy = await getPolicy();
    const overrides = await loadWeeklyOffOverrides();
    const offs = offDaysOn(emp, policy, today, overrides);
    res.json({
      data: {
        settings,
        employee: emp,
        today,
        attendance: rows[0] || null,
        is_holiday: holidays.length > 0,
        holiday: holidays[0] || null,
        is_weekly_off: offs.includes(dayOfWeek(today)),
        weekly_off_days: offDaysKey(offs),
        weekly_off_label: weeklyOffLabel(offs),
        is_flexible_time: isItDepartment(emp?.department),
        policy,
      },
    });
  } catch (e) { console.error("[attendance today]", e); res.status(500).json({ error: "Could not load today's attendance" }); }
});

router.post("/punch-in", async (req, res) => {
  try {
    const settings = await getSettings();
    const emp = await ownEmployee(req.user);
    if (!emp) return res.status(400).json({ error: "No employee record is linked to your login. Contact HR." });
    const now = nowIst();
    await assertOpen(monthOf(now.date));
    const holidays = await holidaysIn(now.date, now.date);
    const policy = await getPolicy();
    const overrides = await loadWeeklyOffOverrides();
    if (offDaysOn(emp, policy, now.date, overrides).includes(dayOfWeek(now.date)) || holidays.length) {
      return res.status(400).json({ error: "Today is your weekly off or a holiday. Contact HR if you are working." });
    }
    const flexible = isItDepartment(emp.department);
    const existing = await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, now.date]);
    const t = computeTimes({ check_in: now.time, check_out: null }, settings, flexible);
    if (existing.length) {
      const row = existing[0];
      if (row.locked) return res.status(423).json({ error: "This month's attendance is closed. Ask HR to reopen it." });
      if (row.punch_in_at || row.check_in) return res.status(409).json({ error: "You have already checked in today." });
      if (row.status === "leave" || row.status === "holiday") return res.status(409).json({ error: `Today is already marked as ${row.status}.` });
      await query(
        "update employee_attendance set status='present', source='punch', check_in=?, punch_in_at=?, late_minutes=? where id=?",
        [now.time, now.datetime, t.late_minutes, row.id]
      );
      const updated = await query("select * from employee_attendance where id = ?", [row.id]);
      await audit(req.user, "employee_attendance", "punch_in", row.id, row, updated[0]);
      return res.json({ data: updated[0] });
    }
    const id = randomUUID();
    // If two check-in requests arrive at the same moment, both pass the read
    // above and the second insert would hit uq_emp_att. ON DUPLICATE KEY keeps
    // the existing row, then the loser re-reads it and behaves like the normal
    // "already checked in" path instead of returning a 500.
    await query(
      "insert into employee_attendance (id, employee_id, attendance_date, status, check_in, punch_in_at, late_minutes, source, created_by) values (?,?,?,?,?,?,?,?,?) on duplicate key update id = id",
      [id, emp.id, now.date, "present", now.time, now.datetime, t.late_minutes, "punch", req.user.id]
    );
    // Only this request's own row proves the insert won the race. Checking the
    // generated id is reliable across MySQL/MariaDB, where ON DUPLICATE KEY
    // affectedRows differs for no-op updates.
    const created = (await query("select * from employee_attendance where id = ?", [id]))[0];
    if (!created) {
      const again = await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, now.date]);
      const row = again[0];
      if (!row) return res.status(409).json({ error: "Attendance was just updated by someone else. Please refresh." });
      if (row.locked) return res.status(423).json({ error: "This month's attendance is closed. Ask HR to reopen it." });
      if (row.punch_in_at || row.check_in) return res.status(409).json({ error: "You have already checked in today." });
      if (row.status === "leave" || row.status === "holiday") return res.status(409).json({ error: `Today is already marked as ${row.status}.` });
      await query(
        "update employee_attendance set status='present', source='punch', check_in=?, punch_in_at=?, late_minutes=? where id=?",
        [now.time, now.datetime, t.late_minutes, row.id]
      );
      const updated = await query("select * from employee_attendance where id = ?", [row.id]);
      await audit(req.user, "employee_attendance", "punch_in", row.id, row, updated[0]);
      return res.json({ data: updated[0] });
    }
    await audit(req.user, "employee_attendance", "punch_in", id, null, created);
    res.status(201).json({ data: created });
  } catch (e) {
    if (isDuplicateKey(e)) return res.status(409).json({ error: "You have already checked in today." });
    console.error("[punch-in]", e);
    res.status(e.status || 500).json({ error: e.status ? e.message : "Could not check in" });
  }
});

router.post("/punch-out", async (req, res) => {
  try {
    const settings = await getSettings();
    const emp = await ownEmployee(req.user);
    if (!emp) return res.status(400).json({ error: "No employee record is linked to your login. Contact HR." });
    const now = nowIst();
    const todayRows = await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, now.date]);
    let row = todayRows[0];
    if (!row || (!row.punch_in_at && !row.check_in)) {
      // Overnight shift: fall back to the most recent open punch from a prior day.
      const open = await query(
        "select * from employee_attendance where employee_id = ? and (punch_in_at is not null or check_in is not null) and punch_out_at is null and check_out is null order by attendance_date desc limit 1",
        [emp.id]
      );
      row = open[0] || null;
    }
    if (!row) return res.status(400).json({ error: "You have not checked in today." });
    await assertOpen(monthOf(row.attendance_date));
    if (row.locked) return res.status(423).json({ error: "This month's attendance is closed. Ask HR to reopen it." });
    if (row.punch_out_at || row.check_out) return res.status(409).json({ error: "You have already checked out today." });
    let breakMinutes = Number(row.break_minutes) || 0;
    if (row.break_started_at) {
      const started = parseIstDateTime(row.break_started_at);
      const diff = started ? Math.max(0, Math.round((Date.now() - started.getTime()) / 60000)) : 0;
      breakMinutes += diff;
    }
    const calc = computeTimes({ check_in: row.check_in, check_out: now.time, break_minutes: breakMinutes }, settings, isItDepartment(emp.department));
    await query(
      "update employee_attendance set check_out=?, punch_out_at=?, break_started_at=null, break_minutes=?, worked_minutes=?, late_minutes=?, early_minutes=? where id=?",
      [now.time, now.datetime, breakMinutes, calc.worked_minutes, calc.late_minutes, calc.early_minutes, row.id]
    );
    const updated = await query("select * from employee_attendance where id = ?", [row.id]);
    await audit(req.user, "employee_attendance", "punch_out", row.id, row, updated[0]);
    res.json({ data: updated[0] });
  } catch (e) { console.error("[punch-out]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not check out" }); }
});

router.post("/break-start", async (req, res) => {
  try {
    const emp = await ownEmployee(req.user);
    if (!emp) return res.status(400).json({ error: "No employee record is linked to your login." });
    const now = nowIst();
    await assertOpen(monthOf(now.date));
    const rows = await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, now.date]);
    if (!rows.length || (!rows[0].punch_in_at && !rows[0].check_in)) return res.status(400).json({ error: "Check in first." });
    if (rows[0].locked) return res.status(423).json({ error: "This month's attendance is closed. Ask HR to reopen it." });
    // HR/Owner attendance is often pre-marked for the full day, so check_out is
    // already filled in. They still need to record breaks; the break minutes are
    // subtracted from worked time when the break ends.
    if ((rows[0].punch_out_at || rows[0].check_out) && !isHr(req.user)) {
      return res.status(400).json({ error: "You have already checked out." });
    }
    if (rows[0].break_started_at) return res.status(409).json({ error: "Break already started." });
    await query("update employee_attendance set break_started_at = ? where id = ?", [now.datetime, rows[0].id]);
    const updated = await query("select * from employee_attendance where id = ?", [rows[0].id]);
    await audit(req.user, "employee_attendance", "break_start", rows[0].id, rows[0], updated[0]);
    res.json({ data: updated[0] });
  } catch (e) { console.error("[break-start]", e); res.status(500).json({ error: "Could not start break" }); }
});

router.post("/break-end", async (req, res) => {
  try {
    const emp = await ownEmployee(req.user);
    if (!emp) return res.status(400).json({ error: "No employee record is linked to your login." });
    const now = nowIst();
    const todayRows = await query("select * from employee_attendance where employee_id = ? and attendance_date = ? limit 1", [emp.id, now.date]);
    let row = todayRows[0]?.break_started_at ? todayRows[0] : null;
    if (!row) {
      const open = await query(
        "select * from employee_attendance where employee_id = ? and break_started_at is not null order by attendance_date desc limit 1",
        [emp.id]
      );
      row = open[0] || null;
    }
    if (!row) return res.status(400).json({ error: "No break is running." });
    await assertOpen(monthOf(row.attendance_date));
    if (row.locked) return res.status(423).json({ error: "This month's attendance is closed. Ask HR to reopen it." });
    const started = parseIstDateTime(row.break_started_at);
    const diff = started ? Math.max(0, Math.round((Date.now() - started.getTime()) / 60000)) : 0;
    const total = (Number(row.break_minutes) || 0) + diff;
    // If the day was pre-marked with a check-out (common for HR/Owner), rework
    // the worked minutes so the break is actually deducted.
    let workedMinutes = row.worked_minutes;
    if (row.check_in && row.check_out) {
      const settings = await getSettings();
      workedMinutes = computeTimes({ check_in: row.check_in, check_out: row.check_out, break_minutes: total }, settings).worked_minutes;
    }
    await query("update employee_attendance set break_started_at = null, break_minutes = ?, worked_minutes = ? where id = ?", [total, workedMinutes, row.id]);
    const updated = await query("select * from employee_attendance where id = ?", [row.id]);
    await audit(req.user, "employee_attendance", "break_end", row.id, row, updated[0]);
    res.json({ data: updated[0] });
  } catch (e) { console.error("[break-end]", e); res.status(500).json({ error: "Could not end break" }); }
});

// ---------------------------------------------------------------------------
// HR/Owner attendance controls (break any employee, delete a record)
// ---------------------------------------------------------------------------
async function attendanceRecord(id, res) {
  const rows = await query("select * from employee_attendance where id = ? limit 1", [id]);
  if (!rows.length) {
    res.status(404).json({ error: "Attendance record not found" });
    return null;
  }
  const row = rows[0];
  const date = String(row.attendance_date).slice(0, 10);
  if (date !== todayStr()) {
    res.status(400).json({ error: "Breaks can only be recorded for today." });
    return null;
  }
  await assertOpen(monthOf(date));
  if (row.locked) {
    res.status(423).json({ error: "This month's attendance is closed. Reopen it first." });
    return null;
  }
  return row;
}

router.post("/records/:id/break-start", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can manage breaks for employees" });
    const row = await attendanceRecord(req.params.id, res);
    if (!row) return;
    if (!row.punch_in_at && !row.check_in) return res.status(400).json({ error: "This employee has not checked in." });
    if (row.punch_out_at || row.check_out) return res.status(400).json({ error: "This employee has already checked out." });
    if (row.break_started_at) return res.status(409).json({ error: "Break already started." });
    await query("update employee_attendance set break_started_at = ? where id = ?", [nowIst().datetime, row.id]);
    const updated = await query("select * from employee_attendance where id = ?", [row.id]);
    await audit(req.user, "employee_attendance", "break_start", row.id, row, updated[0]);
    res.json({ data: updated[0] });
  } catch (e) { console.error("[admin break-start]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not start break" }); }
});

router.post("/records/:id/break-end", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can manage breaks for employees" });
    const row = await attendanceRecord(req.params.id, res);
    if (!row) return;
    if (!row.break_started_at) return res.status(400).json({ error: "No break is running." });
    const started = parseIstDateTime(row.break_started_at);
    const diff = started ? Math.max(0, Math.round((Date.now() - started.getTime()) / 60000)) : 0;
    const total = (Number(row.break_minutes) || 0) + diff;
    let workedMinutes = row.worked_minutes;
    if (row.check_in && row.check_out) {
      const settings = await getSettings();
      workedMinutes = computeTimes({ check_in: row.check_in, check_out: row.check_out, break_minutes: total }, settings).worked_minutes;
    }
    await query("update employee_attendance set break_started_at = null, break_minutes = ?, worked_minutes = ? where id = ?", [total, workedMinutes, row.id]);
    const updated = await query("select * from employee_attendance where id = ?", [row.id]);
    await audit(req.user, "employee_attendance", "break_end", row.id, row, updated[0]);
    res.json({ data: updated[0] });
  } catch (e) { console.error("[admin break-end]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not end break" }); }
});

router.delete("/records/:id", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can delete attendance" });
    const rows = await query("select * from employee_attendance where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Attendance record not found" });
    const row = rows[0];
    const date = String(row.attendance_date).slice(0, 10);
    await assertOpen(monthOf(date));
    if (row.locked) return res.status(423).json({ error: "This month's attendance is closed. Reopen it first." });
    await query("delete from employee_attendance where id = ?", [row.id]);
    await audit(req.user, "employee_attendance", "delete", row.id, row, null, String(req.body?.reason || "").trim() || null);
    res.json({ ok: true });
  } catch (e) { console.error("[delete attendance]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not delete attendance" }); }
});

// ---------------------------------------------------------------------------
// Live board
// ---------------------------------------------------------------------------
router.get("/live", async (req, res) => {
  try {
    const date = String(req.query.date || todayStr());
    const settings = await getSettings();
    const own = await ownEmployee(req.user);
    let employees;
    if (isHr(req.user)) {
      employees = await query("select id, full_name, department, designation, photo_url, team_leader_id from employees where status = 'active' order by full_name");
    } else if (own) {
      employees = await query("select id, full_name, department, designation, photo_url, team_leader_id from employees where status='active' and team_leader_id = ? order by full_name", [own.id]);
    } else {
      return res.status(403).json({ error: "No employee record linked to your login." });
    }
    const att = await query("select * from employee_attendance where attendance_date = ?", [date]);
    const leaves = await query("select employee_id from employee_leaves where status='approved' and from_date <= ? and to_date >= ?", [date, date]);
    const leaveSet = new Set(leaves.map((l) => l.employee_id));
    const map = new Map(att.map((a) => [a.employee_id, a]));
    const holidays = await holidaysIn(date, date);
    const policy = await getPolicy();
    const overrides = await loadWeeklyOffOverrides();
    const dow = dayOfWeek(date);
    const rows = employees.map((e) => {
      const a = map.get(e.id);
      const isOff = offDaysOn(e, policy, date, overrides).includes(dow);
      let state = "absent";
      if (a) {
        if (a.status === "leave") state = "leave";
        else if (a.status === "holiday") state = "holiday";
        else if ((a.punch_in_at || a.check_in) && !(a.punch_out_at || a.check_out) && a.break_started_at) state = "break";
        else if ((a.punch_in_at || a.check_in) && !(a.punch_out_at || a.check_out)) state = "in";
        else if (a.punch_out_at || a.check_out) state = "out";
        else if (a.status === "present") state = "present";
      } else if (leaveSet.has(e.id)) state = "leave";
      else if (isOff) state = "off";
      return { ...e, attendance: a || null, state, is_weekly_off: isOff, exception: attendanceException(a, settings, date) };
    });
    if (isHr(req.user)) {
      // Automatic HR alerts for absent/unmarked staff and missed check-outs.
      await sendAttendanceAlerts(date, settings, employees, att, leaveSet, policy);
    }
    res.json({
      data: {
        date, settings, rows,
        holiday: holidays[0] || null,
        is_weekly_off: employees.length > 0 && employees.every((e) => offDaysOn(e, policy, date, overrides).includes(dow)),
        summary: {
          total: rows.length,
          in: rows.filter((r) => r.state === "in").length,
          break: rows.filter((r) => r.state === "break").length,
          out: rows.filter((r) => r.state === "out" || r.state === "present").length,
          leave: rows.filter((r) => r.state === "leave").length,
          absent: rows.filter((r) => r.state === "absent").length,
          off: rows.filter((r) => r.state === "off").length,
          missing_checkout: rows.filter((r) => r.exception === "missed_checkout").length,
        },
      },
    });
  } catch (e) { console.error("[attendance live]", e); res.status(500).json({ error: "Could not load live attendance" }); }
});

// ---------------------------------------------------------------------------
// Dashboard cards / monthly analytics
// ---------------------------------------------------------------------------
router.get("/dashboard-summary", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view attendance analytics" });
    const day = String(req.query.date || todayStr());
    const month = String(req.query.month || monthOf(day));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return res.status(400).json({ error: "Invalid date" });
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const settings = await getSettings();
    const policy = await getPolicy();

    const employees = await query("select id, full_name, department from employees where status='active' order by full_name");
    const activeIds = new Set(employees.map((e) => e.id));
    const headcount = await query(
      `select coalesce(nullif(trim(department),''),'Unassigned') department,
              count(*) total,
              sum(case when status = 'active' then 1 else 0 end) active_count,
              sum(case when status = 'active' then 0 else 1 end) inactive_count
         from employees
        group by coalesce(nullif(trim(department),''),'Unassigned')
        order by department`
    );

    const att = await query("select * from employee_attendance where attendance_date = ?", [day]);
    const leaves = await query(
      "select employee_id from employee_leaves where status='approved' and from_date <= ? and to_date >= ?",
      [day, day]
    );
    const leaveSet = new Set(leaves.map((l) => l.employee_id));
    const holidays = await holidaysIn(day, day);
    const dow = dayOfWeek(day);
    const overrides = await loadWeeklyOffOverrides();
    const isOff = (employees.length > 0 && employees.every((e) => offDaysOn(e, policy, day, overrides).includes(dow))) || holidays.length > 0;
    const activeAtt = att.filter((a) => activeIds.has(a.employee_id));
    const activeMap = new Map(employees.map((e) => [e.id, e]));
    const presentSet = new Set(activeAtt.filter((a) => a.status === "present").map((a) => a.employee_id));
    const leaveToday = new Set(activeAtt.filter((a) => a.status === "leave").map((a) => a.employee_id));
    for (const id of leaveSet) if (activeIds.has(id)) leaveToday.add(id);
    const markedIds = new Set(activeAtt.map((a) => a.employee_id));
    const notMarked = holidays.length ? 0 : employees.filter((e) =>
      !offDaysOn(e, policy, day, overrides).includes(dow) && !markedIds.has(e.id) && !leaveSet.has(e.id)
    ).length;
    const late = activeAtt.filter((a) => !isItDepartment(activeMap.get(a.employee_id)?.department) && Number(a.late_minutes) > 0).length;
    const early = activeAtt.filter((a) => !isItDepartment(activeMap.get(a.employee_id)?.department) && Number(a.early_minutes) > 0).length;
    const missingCheckout = activeAtt.filter((a) => attendanceException(a, settings, day) === "missed_checkout").length;

    const pendingLeaves = (await query("select count(*) c from employee_leaves where status='pending'"))[0].c;
    const pendingCorrections = (await query("select count(*) c from attendance_corrections where status in ('pending','team_leader_approved')"))[0].c;

    const summary = await monthSummary(month, null, settings);
    const monthly = summary.reduce((acc, r) => {
      acc.working_days += Number(r.working_days) || 0;
      acc.present_days += Number(r.present_days) || 0;
      acc.leave_days += Number(r.leave_days) || 0;
      acc.lwp_days += Number(r.lwp_days) || 0;
      acc.absent_days += Number(r.absent_days) || 0;
      acc.late_count += Number(r.late_count) || 0;
      acc.early_count += Number(r.early_count) || 0;
      acc.missing_checkout_days += Number(r.missing_checkout_days) || 0;
      return acc;
    }, { working_days: 0, present_days: 0, leave_days: 0, lwp_days: 0, absent_days: 0, late_count: 0, early_count: 0, missing_checkout_days: 0 });
    monthly.attendance_percent = monthly.working_days
      ? Math.round(((monthly.present_days + monthly.leave_days) / monthly.working_days) * 1000) / 10
      : 0;

    const deptMap = new Map();
    for (const r of summary) {
      const key = r.department || "Unassigned";
      if (!deptMap.has(key)) deptMap.set(key, {
        department: key, employees: 0, working_days: 0, present_days: 0, leave_days: 0,
        lwp_days: 0, absent_days: 0, late_count: 0, early_count: 0, missing_checkout_days: 0,
      });
      const d = deptMap.get(key);
      d.employees += 1;
      d.working_days += Number(r.working_days) || 0;
      d.present_days += Number(r.present_days) || 0;
      d.leave_days += Number(r.leave_days) || 0;
      d.lwp_days += Number(r.lwp_days) || 0;
      d.absent_days += Number(r.absent_days) || 0;
      d.late_count += Number(r.late_count) || 0;
      d.early_count += Number(r.early_count) || 0;
      d.missing_checkout_days += Number(r.missing_checkout_days) || 0;
    }
    const departments = [...deptMap.values()].map((d) => ({
      ...d,
      attendance_percent: d.working_days
        ? Math.round(((d.present_days + d.leave_days) / d.working_days) * 1000) / 10
        : 0,
    })).sort((a, b) => a.department.localeCompare(b.department));

    await sendAttendanceAlerts(day, settings, employees, att, leaveSet, policy);

    res.json({
      data: {
        date: day,
        month,
        headcount: {
          total: headcount.reduce((s, r) => s + Number(r.total), 0),
          active: headcount.reduce((s, r) => s + Number(r.active_count), 0),
          inactive: headcount.reduce((s, r) => s + Number(r.inactive_count), 0),
          departments: headcount.map((r) => ({
            department: r.department,
            total: Number(r.total),
            active: Number(r.active_count),
            inactive: Number(r.inactive_count),
          })),
        },
        today: {
          present: presentSet.size,
          late,
          early,
          on_leave: leaveToday.size,
          not_marked: notMarked,
          missing_checkout: missingCheckout,
          is_off: isOff,
        },
        pending: {
          leaves: Number(pendingLeaves) || 0,
          corrections: Number(pendingCorrections) || 0,
          missing_checkout: missingCheckout,
          total: (Number(pendingLeaves) || 0) + (Number(pendingCorrections) || 0) + missingCheckout,
        },
        monthly: { month, ...monthly, departments },
      },
    });
  } catch (e) { console.error("[dashboard summary]", e); res.status(500).json({ error: "Could not load dashboard analytics" }); }
});

// ---------------------------------------------------------------------------
// Corrections (missed punch)
// ---------------------------------------------------------------------------
router.post("/corrections", async (req, res) => {
  try {
    const settings = await getSettings();
    const emp = await ownEmployee(req.user);
    if (!emp) return res.status(400).json({ error: "No employee record is linked to your login." });
    const b = req.body || {};
    const date = String(b.attendance_date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "A valid date is required" });
    if (date > todayStr()) return res.status(400).json({ error: "You cannot request a correction for a future date" });
    if (!b.reason || !String(b.reason).trim()) return res.status(400).json({ error: "Please give a reason" });
    if (!b.requested_check_in && !b.requested_check_out) return res.status(400).json({ error: "Enter the corrected check-in or check-out time" });
    await assertOpen(monthOf(date));
    const duplicate = await query("select id from attendance_corrections where employee_id=? and attendance_date=? and status in ('pending','team_leader_approved') limit 1", [emp.id, date]);
    if (duplicate.length) return res.status(409).json({ error: "A correction request for this date is already pending." });
    const id = randomUUID();
    await query(
      "insert into attendance_corrections (id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, status, team_leader_id, requested_by) values (?,?,?,?,?,?,?,?,?)",
      [id, emp.id, date, b.requested_check_in || null, b.requested_check_out || null, String(b.reason).trim(), "pending", emp.team_leader_id || null, req.user.id]
    );
    await audit(req.user, "attendance_corrections", "create", id, null, b, b.reason);
    if (emp.team_leader_id) {
      const leader = await employeeById(emp.team_leader_id);
      await notifyProfile(leader?.user_id, "Attendance correction request", `${emp.full_name} requested a correction for ${date}.`);
    } else {
      await notifyHr("Attendance correction request", `${emp.full_name} requested a correction for ${date}.`);
    }
    const rows = await query("select * from attendance_corrections where id = ?", [id]);
    res.status(201).json({ data: rows[0] });
  } catch (e) { console.error("[corrections create]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not submit correction" }); }
});

router.get("/corrections", async (req, res) => {
  try {
    const own = await ownEmployee(req.user);
    let rows;
    if (isHr(req.user)) {
      rows = await query("select * from attendance_corrections order by created_at desc limit 500");
    } else if (own) {
      rows = await query(
        "select * from attendance_corrections where employee_id = ? or team_leader_id = ? order by created_at desc limit 500",
        [own.id, own.id]
      );
    } else {
      rows = [];
    }
    res.json({ data: rows });
  } catch (e) { console.error("[corrections list]", e); res.status(500).json({ error: "Could not load corrections" }); }
});

router.post("/corrections/:id/review", async (req, res) => {
  try {
    const action = String(req.body?.action || "");
    if (!["accept", "reject"].includes(action)) return res.status(400).json({ error: "action must be accept or reject" });
    const rows = await query("select * from attendance_corrections where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Correction not found" });
    const c = rows[0];
    if (["approved", "rejected"].includes(c.status)) return res.status(409).json({ error: "This request is already closed." });
    const settings = await getSettings();
    const emp = await employeeById(c.employee_id);
    const own = await ownEmployee(req.user);
    const hr = isHr(req.user);
    const leader = await isAssignedLeader(req.user, c.team_leader_id) || await isTeamLeaderOf(req.user, emp);
    if (!hr && !leader) return res.status(403).json({ error: "Only the Team Leader or HR can review this request" });
    if (!hr && leader && c.status !== "pending") return res.status(403).json({ error: "HR has already reviewed this request" });
    if (hr && action === "accept" && own && own.id === c.employee_id) {
      return res.status(403).json({ error: "You cannot approve your own correction request" });
    }
    if (hr && action === "accept" && c.status === "pending" && c.team_leader_id && !(await isAssignedLeader(req.user, c.team_leader_id))) {
      return res.status(403).json({ error: "This request is still awaiting Team Leader approval." });
    }

    if (!hr && leader) {
      if (action === "reject") {
        await query("update attendance_corrections set status='rejected', reviewed_by=?, reviewed_at=?, review_note=? where id=?", [req.user.id, nowIst().datetime, req.body?.note || null, c.id]);
        await notifyProfile(emp?.user_id, "Attendance correction rejected", `${emp?.full_name || "Employee"}'s attendance correction for ${prettyDate(c.attendance_date)} was rejected by the Team Leader.`);
        await audit(req.user, "attendance_corrections", "reject", c.id, c, { status: "rejected" }, req.body?.note);
        return res.json({ ok: true, status: "rejected" });
      }
      await query("update attendance_corrections set status='team_leader_approved', reviewed_by=?, reviewed_at=?, review_note=? where id=?", [req.user.id, nowIst().datetime, req.body?.note || null, c.id]);
      await notifyHr("Correction awaiting HR approval", `${emp?.full_name || "Employee"}'s attendance correction for ${prettyDate(c.attendance_date)} was approved by the Team Leader.`);
      await audit(req.user, "attendance_corrections", "team_leader_approve", c.id, c, { status: "team_leader_approved" });
      return res.json({ ok: true, status: "team_leader_approved" });
    }

    if (action === "reject") {
      await query("update attendance_corrections set status='rejected', reviewed_by=?, reviewed_at=?, review_note=? where id=?", [req.user.id, nowIst().datetime, req.body?.note || null, c.id]);
      await notifyProfile(emp?.user_id, "Attendance correction rejected", `${emp?.full_name || "Employee"}'s attendance correction for ${prettyDate(c.attendance_date)} was rejected by HR.`);
      await audit(req.user, "attendance_corrections", "reject", c.id, c, { status: "rejected" }, req.body?.note);
      return res.json({ ok: true, status: "rejected" });
    }

    await assertOpen(monthOf(c.attendance_date));
    const attRows = await query("select * from employee_attendance where employee_id=? and attendance_date=? limit 1", [c.employee_id, c.attendance_date]);
    let before = attRows[0] || null;
    const checkIn = c.requested_check_in || before?.check_in || null;
    const checkOut = c.requested_check_out || before?.check_out || null;
    const punchInAt = checkIn ? `${c.attendance_date} ${checkIn}` : null;
    const punchOutAt = checkOut ? `${c.attendance_date} ${checkOut}` : null;
    const calc = computeTimes({ check_in: checkIn, check_out: checkOut, break_minutes: before?.break_minutes || 0 }, settings, isItDepartment(emp?.department));
    if (before) {
      if (before.locked) return res.status(423).json({ error: "This record is locked. Reopen the month first." });
      await query(
        "update employee_attendance set status='present', check_in=?, check_out=?, punch_in_at=?, punch_out_at=?, worked_minutes=?, late_minutes=?, early_minutes=?, source='correction' where id=?",
        [checkIn, checkOut, punchInAt, punchOutAt, calc.worked_minutes, calc.late_minutes, calc.early_minutes, before.id]
      );
    } else {
      // Same protection as punch-in/mark: if a row appeared concurrently, apply
      // the approved correction to it instead of failing on uq_emp_att.
      await query(
        "insert into employee_attendance (id, employee_id, attendance_date, status, check_in, check_out, punch_in_at, punch_out_at, worked_minutes, late_minutes, early_minutes, source, created_by) values (?,?,?,?,?,?,?,?,?,?,?,?,?) on duplicate key update status=values(status), check_in=values(check_in), check_out=values(check_out), punch_in_at=values(punch_in_at), punch_out_at=values(punch_out_at), worked_minutes=values(worked_minutes), late_minutes=values(late_minutes), early_minutes=values(early_minutes), source='correction'",
        [randomUUID(), c.employee_id, c.attendance_date, "present", checkIn, checkOut, punchInAt, punchOutAt, calc.worked_minutes, calc.late_minutes, calc.early_minutes, "correction", req.user.id]
      );
    }
    await query("update attendance_corrections set status='approved', reviewed_by=?, reviewed_at=?, review_note=? where id=?", [req.user.id, nowIst().datetime, req.body?.note || null, c.id]);
    await notifyProfile(emp?.user_id, "Attendance correction approved", `${emp?.full_name || "Employee"}'s attendance correction for ${prettyDate(c.attendance_date)} was approved.`);
    await audit(req.user, "attendance_corrections", "approve", c.id, c, { status: "approved", check_in: checkIn, check_out: checkOut });
    res.json({ ok: true, status: "approved" });
  } catch (e) {
    if (isDuplicateKey(e)) return res.status(409).json({ error: "Attendance already exists for this date. Refresh and try again." });
    console.error("[corrections review]", e);
    res.status(e.status || 500).json({ error: e.status ? e.message : "Could not review correction" });
  }
});

// ---------------------------------------------------------------------------
// Leave balances / requests / approvals
// ---------------------------------------------------------------------------
router.get("/leave-balances", async (req, res) => {
  try {
    const policy = await getPolicy();
    const raw = String(req.query.month || req.query.year || "");
    const month = /^\d{4}-\d{2}$/.test(raw) ? raw : monthOf(todayStr());
    let empId = req.query.employee_id ? String(req.query.employee_id) : null;
    if (!isHr(req.user)) {
      const own = await ownEmployee(req.user);
      if (!own) return res.status(403).json({ error: "No employee record linked to your login." });
      if (empId && empId !== own.id) return res.status(403).json({ error: "You can only view your own leave balance" });
      empId = own.id;
    }
    if (!empId) return res.status(400).json({ error: "employee_id is required" });
    const emp = await employeeById(empId);
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    const bal = await getMonthlyBalance(emp, month, policy);
    res.json({ data: [bal], month, year: month });
  } catch (e) { console.error("[leave balances]", e); res.status(500).json({ error: "Could not load leave balances" }); }
});

// ---------------------------------------------------------------------------
// Monthly Paid Leave entitlements (HR / Owner). Month-wise, no carry-forward.
// Default: IT Department = 0, everyone else = 1 per month. An override row in
// leave_entitlements replaces the department default for that employee+month.
// ---------------------------------------------------------------------------
router.get("/leave-entitlements", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view paid leave entitlements" });
    const policy = await getPolicy();
    const month = String(req.query.month || monthOf(todayStr()));
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    let employees = await query(
      "select id, full_name, department, designation, photo_url, status from employees where status='active' order by full_name"
    );
    if (req.query.employee_id) employees = employees.filter((e) => e.id === String(req.query.employee_id));
    const overrides = await loadWeeklyOffOverrides();
    const today = todayStr();
    const data = [];
    for (const e of employees) {
      const bal = await getMonthlyBalance(e, month, policy);
      data.push({
        employee_id: e.id, full_name: e.full_name, department: e.department,
        designation: e.designation, photo_url: e.photo_url,
        month, is_it: isItDepartment(e.department), ...bal,
        ...weeklyOffInfo(e, policy, today, overrides),
      });
    }
    res.json({ data, month, policy });
  } catch (e) { console.error("[leave entitlements]", e); res.status(500).json({ error: "Could not load paid leave entitlements" }); }
});

router.put("/leave-entitlements", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can change paid leave entitlements" });
    const b = req.body || {};
    const employeeId = String(b.employee_id || "");
    const month = String(b.month || monthOf(todayStr()));
    if (!employeeId) return res.status(400).json({ error: "employee_id is required" });
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const emp = await employeeById(employeeId);
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    const policy = await getPolicy();
    const reset = b.reset === true || b.paid_days === null || b.paid_days === "" || b.paid_days === undefined;
    try {
      if (reset) {
        await query("delete from leave_entitlements where employee_id = ? and period_month = ?", [emp.id, month]);
      } else {
        const days = Number(b.paid_days);
        if (!Number.isFinite(days) || days < 0 || days > 31) {
          return res.status(400).json({ error: "Paid leave days must be between 0 and 31" });
        }
        const rounded = Math.round(days * 100) / 100;
        const note = b.note != null && String(b.note).trim() ? String(b.note).trim().slice(0, 255) : null;
        await query(
          "insert into leave_entitlements (id, employee_id, period_month, paid_days, note, updated_by) values (?,?,?,?,?,?) on duplicate key update paid_days=values(paid_days), note=values(note), updated_by=values(updated_by)",
          [randomUUID(), emp.id, month, rounded, note, req.user.id]
        );
      }
    } catch (e) {
      if (e?.code === "ER_NO_SUCH_TABLE") {
        return res.status(500).json({ error: "Paid leave tables are missing. Run mysql/monthly-paid-leave.sql on the database." });
      }
      throw e;
    }
    const bal = await getMonthlyBalance(emp, month, policy);
    await audit(req.user, "leave_entitlements", "update", `${emp.id}:${month}`, null, {
      employee_id: emp.id, employee_name: emp.full_name, month,
      paid_days: reset ? null : bal.entitled, reset, default_days: bal.default_days,
    }, b.note || null);
    const overrides = await loadWeeklyOffOverrides();
    res.json({
      data: {
        employee_id: emp.id, full_name: emp.full_name, department: emp.department,
        designation: emp.designation, photo_url: emp.photo_url,
        month, is_it: isItDepartment(emp.department), ...bal,
        ...weeklyOffInfo(emp, policy, todayStr(), overrides),
      },
    });
  } catch (e) { console.error("[leave entitlement save]", e); res.status(500).json({ error: "Could not save paid leave entitlement" }); }
});

// ---------------------------------------------------------------------------
// Per-employee weekly off (HR / Owner). Defaults stay department-based (IT =
// Saturday + Sunday, others = Sunday only); a row in employee_weekly_off
// overrides the default from its effective date onward. Past dates keep the
// pattern that applied then. IT flexible timing stays department-based.
// ---------------------------------------------------------------------------
const WEEKLY_OFF_VALUES = new Set(Object.keys(WEEKLY_OFF_CHOICES));

router.get("/weekly-off", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view weekly off settings" });
    const policy = await getPolicy();
    const today = todayStr();
    const employees = await query(
      "select id, full_name, department, designation, photo_url from employees where status='active' order by full_name"
    );
    const overrides = await loadWeeklyOffOverrides();
    const data = employees.map((e) => ({
      employee_id: e.id, full_name: e.full_name, department: e.department,
      designation: e.designation, photo_url: e.photo_url,
      is_it: isItDepartment(e.department),
      ...weeklyOffInfo(e, policy, today, overrides),
    }));
    res.json({ data, today, options: Object.entries(WEEKLY_OFF_CHOICES).map(([value, label]) => ({ value, label })) });
  } catch (e) { console.error("[weekly off list]", e); res.status(500).json({ error: "Could not load weekly off settings" }); }
});

router.put("/weekly-off", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can change weekly off settings" });
    const b = req.body || {};
    const employeeId = String(b.employee_id || "");
    if (!employeeId) return res.status(400).json({ error: "employee_id is required" });
    const offDays = normalizeWeeklyOffDays(b.off_days);
    if (!offDays || !WEEKLY_OFF_VALUES.has(offDays)) {
      return res.status(400).json({ error: "Weekly off must be Sunday only or Saturday + Sunday" });
    }
    const emp = await employeeById(employeeId);
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    const policy = await getPolicy();
    const today = todayStr();
    const before = await loadWeeklyOffOverrides();
    const prevInfo = weeklyOffInfo(emp, policy, today, before);
    try {
      await query(
        "insert into employee_weekly_off (employee_id, effective_from, off_days, updated_by, updated_at) values (?,?,?,?,?) on duplicate key update off_days=values(off_days), updated_by=values(updated_by), updated_at=values(updated_at)",
        [emp.id, today, offDays, req.user.id, nowIst().datetime]
      );
    } catch (e) {
      if (e?.code === "ER_NO_SUCH_TABLE") {
        return res.status(500).json({ error: "Weekly off table is missing. Run mysql/employee-weekly-off.sql on the database." });
      }
      throw e;
    }
    const after = await loadWeeklyOffOverrides();
    const info = weeklyOffInfo(emp, policy, today, after);
    await audit(req.user, "employee_weekly_off", "update", `${emp.id}:${today}`, {
      employee_id: emp.id, employee_name: emp.full_name, weekly_off_days: prevInfo.weekly_off_days, weekly_off_label: prevInfo.weekly_off_label,
    }, {
      employee_id: emp.id, employee_name: emp.full_name, weekly_off_days: info.weekly_off_days, weekly_off_label: info.weekly_off_label, effective_from: today,
    });
    res.json({
      data: {
        employee_id: emp.id, full_name: emp.full_name, department: emp.department,
        designation: emp.designation, photo_url: emp.photo_url,
        is_it: isItDepartment(emp.department), ...info,
      },
    });
  } catch (e) { console.error("[weekly off save]", e); res.status(500).json({ error: "Could not save weekly off setting" }); }
});

router.post("/leaves", async (req, res) => {
  try {
    const settings = await getSettings();
    const b = req.body || {};
    let empId = b.employee_id ? String(b.employee_id) : null;
    const own = await ownEmployee(req.user);
    if (!isHr(req.user)) {
      if (!own) return res.status(400).json({ error: "No employee record is linked to your login." });
      empId = own.id;
    }
    if (!empId) return res.status(400).json({ error: "Select an employee" });
    const emp = await employeeById(empId);
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    const from = String(b.from_date || "");
    const to = String(b.to_date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return res.status(400).json({ error: "Valid from and to dates are required" });
    if (to < from) return res.status(400).json({ error: "End date cannot be before start date" });
    const type = normalizeLeaveType(b.leave_type);
    if (!LEAVE_TYPES.includes(type)) return res.status(400).json({ error: "Invalid leave type" });
    const policy = await getPolicy();
    const alloc = await leaveMonthAllocation(from, to, emp, policy);
    const days = alloc.reduce((sum, a) => sum + a.days, 0);
    if (days <= 0) return res.status(400).json({ error: "The selected dates are only weekly offs/holidays." });
    await assertMonthsOpen(from, to);
    const year = monthOf(from);
    const hrDirect = isHr(req.user) && b.status === "approved";
    const overlap = await query(
      "select id from employee_leaves where employee_id=? and status in ('pending','approved') and from_date <= ? and to_date >= ? limit 1",
      [emp.id, to, from]
    );
    if (overlap.length) return res.status(409).json({ error: "A leave request already exists for these dates." });
    const leader = emp.team_leader_id ? await employeeById(emp.team_leader_id) : null;
    if (type === "paid") {
      for (const a of alloc) {
        const bal = await getMonthlyBalance(emp, a.month, policy);
        if (a.days > bal.available + 1e-9) {
          return res.status(400).json({ error: `Only ${bal.available} Paid Leave day(s) available for ${a.month}.` });
        }
      }
    }
    const id = randomUUID();
    const status = hrDirect ? "approved" : "pending";
    const leaderStatus = hrDirect ? (leader ? "approved" : "not_required") : (leader ? "pending" : "not_required");
    await query(
      "insert into employee_leaves (id, employee_id, leave_type, from_date, to_date, reason, status, days, leave_year, team_leader_id, team_leader_status, approved_by, hr_reviewed_by, reviewed_at) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, emp.id, type, from, to, b.reason || null, status, days, year, emp.team_leader_id || null,
       leaderStatus, hrDirect ? req.user.id : null, hrDirect ? req.user.id : null, hrDirect ? nowIst().datetime : null]
    );
    if (hrDirect) {
      await notifyProfile(emp.user_id, "Leave approved", `${leaveSummary(emp, type, from, to)} was approved by HR.`);
    } else if (leader) {
      await notifyProfile(leader.user_id, "New leave request", `${emp.full_name} applied for ${leaveTypeLabel(type)} (${prettyRange(from, to)}).`);
    } else {
      await notifyHr("New leave request", `${emp.full_name} applied for ${leaveTypeLabel(type)} (${prettyRange(from, to)}).`);
    }
    await audit(req.user, "employee_leaves", "create", id, null, { employee_id: emp.id, type, from, to, days, year, status }, b.reason);
    const rows = await query("select * from employee_leaves where id = ?", [id]);
    if (type === "paid") {
      for (const a of alloc) await getMonthlyBalance(emp, a.month, policy);
    }
    res.status(201).json({ data: rows[0] });
  } catch (e) { console.error("[leave create]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not submit leave request" }); }
});

router.get("/leaves", async (req, res) => {
  try {
    const own = await ownEmployee(req.user);
    let rows;
    if (isHr(req.user)) {
      rows = await query("select * from employee_leaves order by created_at desc limit 500");
    } else if (own) {
      rows = await query("select * from employee_leaves where employee_id = ? or team_leader_id = ? order by created_at desc limit 500", [own.id, own.id]);
    } else rows = [];
    res.json({ data: rows });
  } catch (e) { console.error("[leave list]", e); res.status(500).json({ error: "Could not load leaves" }); }
});

router.post("/leaves/:id/review", async (req, res) => {
  try {
    const action = String(req.body?.action || "");
    if (!["accept", "reject"].includes(action)) return res.status(400).json({ error: "action must be accept or reject" });
    const rows = await query("select * from employee_leaves where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Leave request not found" });
    const lv = rows[0];
    if (["approved", "rejected", "cancelled"].includes(lv.status)) return res.status(409).json({ error: "This leave request is already closed." });
    const emp = await employeeById(lv.employee_id);
    const lvType = normalizeLeaveType(lv.leave_type);
    const settings = await getSettings();
    const own = await ownEmployee(req.user);
    const hr = isHr(req.user);
    const leader = await isAssignedLeader(req.user, lv.team_leader_id) || await isTeamLeaderOf(req.user, emp);
    if (!hr && !leader) return res.status(403).json({ error: "Only the Team Leader or HR can review this request" });

    if (!hr && leader) {
      if (lv.team_leader_status !== "pending") return res.status(403).json({ error: "This request is no longer awaiting Team Leader approval." });
      const status = action === "accept" ? "approved" : "rejected";
      await query(
        "update employee_leaves set team_leader_status=?, team_leader_reviewed_by=?, reviewed_at=? where id=?",
        [status, req.user.id, nowIst().datetime, lv.id]
      );
      if (action === "reject") {
        await query("update employee_leaves set status='rejected' where id=?", [lv.id]);
        await notifyProfile(emp?.user_id, "Leave rejected", `${leaveSummary(emp, lvType, lv.from_date, lv.to_date)} was rejected by the Team Leader.`);
      } else {
        await notifyHr("Leave awaiting HR approval", `${leaveSummary(emp, lvType, lv.from_date, lv.to_date)} was approved by the Team Leader.`);
      }
      await audit(req.user, "employee_leaves", action === "accept" ? "team_leader_approve" : "team_leader_reject", lv.id, lv, { team_leader_status: status }, req.body?.note);
      return res.json({ ok: true, status: action === "accept" ? "team_leader_approved" : "rejected" });
    }

    // HR final decision
    if (action === "reject") {
      await query("update employee_leaves set status='rejected', hr_reviewed_by=?, reviewed_at=? where id=?", [req.user.id, nowIst().datetime, lv.id]);
      await notifyProfile(emp?.user_id, "Leave rejected", `${leaveSummary(emp, lvType, lv.from_date, lv.to_date)} was rejected by HR.`);
      await audit(req.user, "employee_leaves", "reject", lv.id, lv, { status: "rejected" }, req.body?.note);
      return res.json({ ok: true, status: "rejected" });
    }

    if (own && own.id === lv.employee_id) {
      return res.status(403).json({ error: "You cannot approve your own leave request" });
    }
    // If the reviewing HR user is also the assigned Team Leader, they may
    // complete both stages in one action; otherwise wait for the TL.
    const leaderOfRequest = await isAssignedLeader(req.user, lv.team_leader_id);
    if (lv.team_leader_id && lv.team_leader_status === "pending" && !leaderOfRequest) {
      return res.status(403).json({ error: "This request is still awaiting Team Leader approval." });
    }
    await assertMonthsOpen(lv.from_date, lv.to_date);
    if (leaderOfRequest && lv.team_leader_status === "pending") {
      await query(
        "update employee_leaves set team_leader_status='approved', team_leader_reviewed_by=? where id=?",
        [req.user.id, lv.id]
      );
    }

    const policy = await getPolicy();
    const alloc = emp
      ? await leaveMonthAllocation(String(lv.from_date).slice(0, 10), String(lv.to_date).slice(0, 10), emp, policy)
      : [];
    const days = alloc.reduce((sum, a) => sum + a.days, 0);
    const year = monthOf(lv.from_date);
    const type = normalizeLeaveType(lv.leave_type);
    if (type === "paid" && emp) {
      for (const a of alloc) {
        const bal = await getMonthlyBalance(emp, a.month, policy, { excludeLeaveId: lv.id });
        if (a.days > bal.available + 1e-9) {
          return res.status(400).json({ error: `Not enough Paid Leave balance for ${a.month}.` });
        }
      }
    }
    const upd = await query(
      "update employee_leaves set leave_type=?, status='approved', days=?, leave_year=?, hr_reviewed_by=?, reviewed_at=? where id=? and status='pending'",
      [type, days, year, req.user.id, nowIst().datetime, lv.id]
    );
    if (!upd.affectedRows) {
      return res.status(409).json({ error: "This leave request is already closed." });
    }
    await notifyProfile(emp?.user_id, "Leave approved", `${leaveSummary(emp, lvType, lv.from_date, lv.to_date)} was approved by HR.`);
    await audit(req.user, "employee_leaves", "approve", lv.id, lv, { status: "approved", days, year }, req.body?.note);
    if (type === "paid" && emp) {
      for (const a of alloc) await getMonthlyBalance(emp, a.month, policy);
    }
    res.json({ ok: true, status: "approved" });
  } catch (e) { console.error("[leave review]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not review leave request" }); }
});

// ---------------------------------------------------------------------------
// HR/Owner leave corrections (edit / delete). Balances and the ledger are
// adjusted so approved days are refunded or re-applied correctly.
// ---------------------------------------------------------------------------
const LEAVE_MANAGE_ROLES = new Set(["super_admin", "hr_manager"]);

router.patch("/leaves/:id", async (req, res) => {
  try {
    if (!LEAVE_MANAGE_ROLES.has(req.user.role)) return res.status(403).json({ error: "Only HR or the Owner can edit leave records" });
    const rows = await query("select * from employee_leaves where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Leave record not found" });
    const lv = rows[0];
    const settings = await getSettings();
    const b = req.body || {};

    const from = String(b.from_date ?? lv.from_date).slice(0, 10);
    const to = String(b.to_date ?? lv.to_date).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return res.status(400).json({ error: "Valid from and to dates are required" });
    if (to < from) return res.status(400).json({ error: "End date cannot be before start date" });
    const type = normalizeLeaveType(b.leave_type ?? lv.leave_type);
    if (!LEAVE_TYPES.includes(type)) return res.status(400).json({ error: "Invalid leave type" });
    const status = String(b.status ?? lv.status);
    if (!["pending", "approved", "rejected"].includes(status)) return res.status(400).json({ error: "Invalid status" });
    const emp = await employeeById(lv.employee_id);
    const policy = await getPolicy();
    const alloc = emp ? await leaveMonthAllocation(from, to, emp, policy) : [];
    const days = alloc.reduce((sum, a) => sum + a.days, 0);
    if (days <= 0) return res.status(400).json({ error: "The selected dates are only weekly offs/holidays." });
    await assertMonthsOpen(from, to);
    const year = monthOf(from);

    if (["pending", "approved"].includes(status)) {
      const overlap = await query(
        "select id from employee_leaves where id <> ? and employee_id=? and status in ('pending','approved') and from_date <= ? and to_date >= ? limit 1",
        [lv.id, lv.employee_id, to, from]
      );
      if (overlap.length) return res.status(409).json({ error: "Another leave request already covers these dates." });
    }

    if (status === "approved" && type === "paid" && emp) {
      for (const a of alloc) {
        const bal = await getMonthlyBalance(emp, a.month, policy, { excludeLeaveId: lv.id });
        if (a.days > bal.available + 1e-9) {
          return res.status(400).json({ error: `Not enough Paid Leave balance for ${a.month}.` });
        }
      }
    }

    await query(
      "update employee_leaves set leave_type=?, from_date=?, to_date=?, reason=?, status=?, days=?, leave_year=?, hr_reviewed_by=?, reviewed_at=? where id=?",
      [
        type, from, to,
        b.reason !== undefined ? (b.reason || null) : lv.reason,
        status, days, year,
        status === "approved" ? req.user.id : lv.hr_reviewed_by,
        status === "approved" ? nowIst().datetime : lv.reviewed_at,
        lv.id,
      ]
    );
    await notifyProfile(emp?.user_id, "Leave updated", `${leaveSummary(emp, type, from, to)} was updated by HR.`);
    await audit(req.user, "employee_leaves", "update", lv.id, lv, { leave_type: type, from_date: from, to_date: to, status, days, year }, b.reason);
    if (type === "paid" && emp) {
      for (const a of alloc) await getMonthlyBalance(emp, a.month, policy);
    }
    const updated = await query("select * from employee_leaves where id = ?", [lv.id]);
    res.json({ ok: true, data: updated[0] });
  } catch (e) { console.error("[leave update]", e); res.status(e.status || 500).json({ error: e.status ? e.message : "Could not update leave record" }); }
});

router.delete("/leaves/:id", async (req, res) => {
  try {
    if (!LEAVE_MANAGE_ROLES.has(req.user.role)) return res.status(403).json({ error: "Only HR or the Owner can delete leave records" });
    const rows = await query("select * from employee_leaves where id = ? limit 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Leave record not found" });
    const lv = rows[0];
    const type = normalizeLeaveType(lv.leave_type);
    await query("delete from employee_leaves where id = ?", [lv.id]);
    const emp = await employeeById(lv.employee_id);
    if (type === "paid" && emp) {
      const policy = await getPolicy();
      const month = monthOf(lv.from_date);
      await getMonthlyBalance(emp, month, policy);
    }
    await notifyProfile(emp?.user_id, "Leave record removed", `${leaveSummary(emp, type, lv.from_date, lv.to_date)} was removed by HR.`);
    await audit(req.user, "employee_leaves", "delete", lv.id, lv, null, req.body?.reason);
    res.json({ ok: true });
  } catch (e) { console.error("[leave delete]", e); res.status(500).json({ error: "Could not delete leave record" }); }
});

// ---------------------------------------------------------------------------
// Monthly periods (lock / reopen)
// ---------------------------------------------------------------------------
router.get("/periods", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view attendance periods" });
    const rows = await query("select * from attendance_periods order by period_month desc limit 24");
    res.json({ data: rows });
  } catch (e) { console.error("[periods]", e); res.status(500).json({ error: "Could not load periods" }); }
});

router.post("/periods/:month/close", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can close a month" });
    const month = String(req.params.month);
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    if (month > monthOf(todayStr())) return res.status(400).json({ error: "You cannot close a future month." });
    const settings = await getSettings();
    if (!settings.monthly_lock_enabled) return res.status(400).json({ error: "Monthly locking is disabled in Settings." });
    const [yy, mm] = month.split("-").map(Number);
    const start = `${month}-01`;
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const end = `${month}-${String(last).padStart(2, "0")}`;
    await query(
      "insert into attendance_periods (id, period_month, status, closed_by, closed_at) values (?,?, 'closed', ?, ?) on duplicate key update status='closed', closed_by=values(closed_by), closed_at=values(closed_at), reopened_by=null, reopened_at=null, reopen_reason=null",
      [randomUUID(), month, req.user.id, nowIst().datetime]
    );
    await query("update employee_attendance set locked=1 where attendance_date between ? and ?", [start, end]);
    await audit(req.user, "attendance_periods", "close", month, null, { status: "closed" });
    res.json({ ok: true, status: "closed" });
  } catch (e) { console.error("[close month]", e); res.status(500).json({ error: "Could not close the month" }); }
});

router.post("/periods/:month/reopen", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can reopen a month" });
    const month = String(req.params.month);
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const reason = String(req.body?.reason || "").trim();
    if (!reason) return res.status(400).json({ error: "A reason is required to reopen a month" });
    const current = await periodFor(month);
    if (current.status !== "closed") return res.status(400).json({ error: "This month is not closed." });
    await query(
      "insert into attendance_periods (id, period_month, status, reopened_by, reopened_at, reopen_reason) values (?,?, 'open', ?, ?, ?) on duplicate key update status='open', reopened_by=values(reopened_by), reopened_at=values(reopened_at), reopen_reason=values(reopen_reason)",
      [randomUUID(), month, req.user.id, nowIst().datetime, reason]
    );
    const [yy, mm] = month.split("-").map(Number);
    const start = `${month}-01`;
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const end = `${month}-${String(last).padStart(2, "0")}`;
    await query("update employee_attendance set locked=0 where attendance_date between ? and ?", [start, end]);
    await audit(req.user, "attendance_periods", "reopen", month, null, { status: "open" }, reason);
    res.json({ ok: true, status: "open" });
  } catch (e) { console.error("[reopen month]", e); res.status(500).json({ error: "Could not reopen the month" }); }
});

// ---------------------------------------------------------------------------
// Manual marking + day register (HR)
// ---------------------------------------------------------------------------
router.get("/register", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view the register" });
    const date = String(req.query.date || todayStr());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Invalid date" });
    const settings = await getSettings();
    const policy = await getPolicy();
    const dow = dayOfWeek(date);
    const holidays = await holidaysIn(date, date);
    const employees = await query(
      "select id, full_name, department, designation, photo_url from employees where status='active' order by full_name"
    );
    const overrides = await loadWeeklyOffOverrides();
    const isWeeklyOff = employees.length > 0 && employees.every((e) => offDaysOn(e, policy, date, overrides).includes(dow));
    const att = await query("select * from employee_attendance where attendance_date = ?", [date]);
    const leaves = await query(
      "select employee_id from employee_leaves where status='approved' and from_date <= ? and to_date >= ?",
      [date, date]
    );
    const leaveSet = new Set(leaves.map((l) => l.employee_id));
    const map = new Map(att.map((a) => [a.employee_id, a]));
    const rows = employees.map((e) => {
      const a = map.get(e.id);
      if (a) return { ...a, employee_name: e.full_name, department: e.department, designation: e.designation, photo_url: e.photo_url, marked: true, exception: attendanceException(a, settings, date) };
      const onLeave = leaveSet.has(e.id);
      const off = offDaysOn(e, policy, date, overrides).includes(dow) || holidays.length > 0;
      return {
        id: `synthetic-${e.id}`,
        employee_id: e.id,
        attendance_date: date,
        status: onLeave ? "leave" : off ? "off" : "absent",
        check_in: null, check_out: null, worked_minutes: null,
        late_minutes: 0, early_minutes: 0,
        source: onLeave ? "leave" : null,
        remark: onLeave ? "Approved leave" : null,
        employee_name: e.full_name, department: e.department, designation: e.designation, photo_url: e.photo_url,
        marked: false,
        synthetic: true,
        exception: null,
      };
    });
    await sendAttendanceAlerts(date, settings, employees, att, leaveSet, policy);
    res.json({
      data: {
        date, rows, settings,
        holiday: holidays[0] || null,
        is_weekly_off: isWeeklyOff,
      },
    });
  } catch (e) { console.error("[register]", e); res.status(500).json({ error: "Could not load register" }); }
});

router.post("/mark", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can mark attendance" });
    const settings = await getSettings();
    const b = req.body || {};
    const from = String(b.from_date || b.attendance_date || "");
    const to = String(b.to_date || from);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return res.status(400).json({ error: "Valid from and to dates are required" });
    if (to < from) return res.status(400).json({ error: "End date cannot be before start date" });
    const status = String(b.status || "present");
    if (!["present", "absent", "holiday"].includes(status)) return res.status(400).json({ error: "Invalid status. Use the Leaves module to record leave." });
    const today = todayStr();
    if (to > today) return res.status(400).json({ error: "Attendance can only be marked up to today" });
    const ids = Array.isArray(b.employee_ids) ? b.employee_ids.map(String).filter(Boolean) : [];
    if (!ids.length) return res.status(400).json({ error: "Select at least one employee" });
    const existingEmployees = await query(
      `select id, department from employees where id in (${ids.map(() => "?").join(",")})`,
      ids
    );
    const validIds = new Set(existingEmployees.map((r) => r.id));
    const deptById = new Map(existingEmployees.map((r) => [r.id, r.department]));
    if (!validIds.size) return res.status(400).json({ error: "No valid employees selected" });

    if (b.check_in && !isValidTime(b.check_in)) {
      return res.status(400).json({ error: "Check-in must be a valid time (HH:MM)" });
    }
    if (b.check_out && !isValidTime(b.check_out)) {
      return res.status(400).json({ error: "Check-out must be a valid time (HH:MM)" });
    }
    const months = new Set(eachDate(from, to).map(monthOf));
    for (const m of months) await assertOpen(m);

    const checkIn = status === "present" ? (b.check_in || null) : null;
    const checkOut = status === "present" ? (b.check_out || null) : null;
    const calcFixed = computeTimes({ check_in: checkIn, check_out: checkOut, break_minutes: 0 }, settings, false);
    const calcFlexible = computeTimes({ check_in: checkIn, check_out: checkOut, break_minutes: 0 }, settings, true);

    let created = 0, updated = 0, locked = 0, skipped = 0;
    for (const date of eachDate(from, to)) {
      const existing = await query(
        "select * from employee_attendance where attendance_date = ?",
        [date]
      );
      const byEmp = new Map(existing.map((r) => [r.employee_id, r]));
      for (const empId of validIds) {
        const row = byEmp.get(empId);
        const calc = isItDepartment(deptById.get(empId)) ? calcFlexible : calcFixed;
        const punchInAt = status === "present" && checkIn ? `${date} ${checkIn}` : null;
        const punchOutAt = status === "present" && checkOut ? `${date} ${checkOut}` : null;
        if (row) {
          if (row.locked) { locked++; continue; }
          await query(
            "update employee_attendance set status=?, check_in=?, check_out=?, punch_in_at=?, punch_out_at=?, worked_minutes=?, late_minutes=?, early_minutes=?, remark=?, source='manual' where id=?",
            [status, checkIn, checkOut, punchInAt, punchOutAt, calc.worked_minutes, calc.late_minutes, calc.early_minutes, b.remark || null, row.id]
          );
          updated++;
        } else {
          // Upsert: a concurrent mark/check-in may have created this row after
          // the map above was read. Update it instead of failing on uq_emp_att.
          const ins = await query(
            "insert into employee_attendance (id, employee_id, attendance_date, status, check_in, check_out, punch_in_at, punch_out_at, worked_minutes, late_minutes, early_minutes, remark, source, created_by) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?) on duplicate key update status=values(status), check_in=values(check_in), check_out=values(check_out), punch_in_at=values(punch_in_at), punch_out_at=values(punch_out_at), worked_minutes=values(worked_minutes), late_minutes=values(late_minutes), early_minutes=values(early_minutes), remark=values(remark), source='manual'",
            [randomUUID(), empId, date, status, checkIn, checkOut, punchInAt, punchOutAt, calc.worked_minutes, calc.late_minutes, calc.early_minutes, b.remark || null, "manual", req.user.id]
          );
          if (ins.affectedRows === 1) created++; else updated++;
        }
      }
    }
    const total = eachDate(from, to).length * validIds.size;
    skipped = Math.max(0, total - created - updated - locked);
    await audit(req.user, "employee_attendance", "manual_mark", null, null,
      { from, to, status, employees: validIds.size, created, updated, locked }, b.remark);
    res.json({ ok: true, from, to, created, updated, locked, skipped });
  } catch (e) {
    if (isDuplicateKey(e)) return res.status(409).json({ error: "Attendance already exists for one of these dates. Refresh and try again." });
    console.error("[mark attendance]", e);
    res.status(e.status || 500).json({ error: e.status ? e.message : "Could not mark attendance" });
  }
});

// ---------------------------------------------------------------------------
// Monthly calculation / summary
// ---------------------------------------------------------------------------
async function monthSummary(month, employeeId, settings) {
  const last = daysInMonth(month);
  const from = `${month}-01`;
  const to = `${month}-${String(last).padStart(2, "0")}`;
  const today = todayStr();
  const end = month === monthOf(today) ? today : (month > monthOf(today) ? null : to);
  if (!end) return [];
  const holidays = await holidaysIn(from, to);
  const hset = new Set(holidays.map((h) => h.holiday_date));
  const params = [from, to, to, from];
  let empFilter = "";
  if (employeeId) { empFilter = " and id = ?"; params.push(employeeId); }
  const employees = await query(
    `select id, full_name, department, designation, monthly_salary, photo_url, joining_date
       from employees
      where (status = 'active'
             or id in (select distinct employee_id from employee_attendance where attendance_date between ? and ?)
             or id in (select distinct employee_id from employee_leaves where status = 'approved' and from_date <= ? and to_date >= ?))
        ${empFilter}
      order by full_name`,
    params
  );
  const att = await query("select * from employee_attendance where attendance_date between ? and ?", [from, to]);
  const leaves = await query("select * from employee_leaves where status='approved' and from_date <= ? and to_date >= ?", [to, from]);
  const period = await periodFor(month);
  const policy = await getPolicy();
  const dayOf = (v) => String(v).slice(0, 10);
  const out = [];
  const overrides = await loadWeeklyOffOverrides();
  for (const e of employees) {
    const join = e.joining_date ? dayOf(e.joining_date) : null;
    const start = join && join > from ? join : from;
    const workingDates = start > end ? [] : eachDate(start, end).filter((d) => !offDaysOn(e, policy, d, overrides).includes(dayOfWeek(d)) && !hset.has(d));
    const workingSet = new Set(workingDates);
    const rows = att.filter((a) => a.employee_id === e.id);
    const presentDates = new Set(rows.filter((r) => r.status === "present").map((r) => dayOf(r.attendance_date)).filter((d) => workingSet.has(d)));
    const leaveStatusDates = new Set(rows.filter((r) => r.status === "leave").map((r) => dayOf(r.attendance_date)).filter((d) => workingSet.has(d)));
    const paidLeaveDates = new Set();
    const lwpDates = new Set();
    for (const lv of leaves.filter((l) => l.employee_id === e.id)) {
      const type = normalizeLeaveType(lv.leave_type);
      for (const d of eachDate(lv.from_date, lv.to_date)) {
        if (d < from || d > end || !workingSet.has(d)) continue;
        if (PAID_LEAVE.has(type)) paidLeaveDates.add(d);
        else lwpDates.add(d);
      }
    }
    for (const d of leaveStatusDates) paidLeaveDates.add(d);
    for (const d of presentDates) { paidLeaveDates.delete(d); lwpDates.delete(d); }
    for (const d of paidLeaveDates) lwpDates.delete(d);
    const presentDays = presentDates.size;
    const paidLeave = paidLeaveDates.size;
    const lwp = lwpDates.size;
    const isIt = isItDepartment(e.department);
    const lateCount = isIt ? 0 : rows.filter((r) => workingSet.has(dayOf(r.attendance_date)) && Number(r.late_minutes) > 0).length;
    const earlyCount = isIt ? 0 : rows.filter((r) => workingSet.has(dayOf(r.attendance_date)) && Number(r.early_minutes) > 0).length;
    const missingCheckoutDays = rows.filter((r) =>
      workingSet.has(dayOf(r.attendance_date)) &&
      (r.punch_in_at || r.check_in) &&
      !(r.punch_out_at || r.check_out)
    ).length;
    const workedMinutes = rows.filter((r) => workingSet.has(dayOf(r.attendance_date))).reduce((s, r) => s + (Number(r.worked_minutes) || 0), 0);
    const absent = Math.max(0, workingDates.length - presentDays - paidLeave - lwp);
    const payable = presentDays + paidLeave;
    const attendancePercent = workingDates.length
      ? Math.round(((presentDays + paidLeave) / workingDates.length) * 1000) / 10
      : 0;
    const flags = [];
    if (lateCount >= 3) flags.push("Frequent late arrival");
    if (earlyCount >= 3) flags.push("Frequent early departure");
    if (missingCheckoutDays > 0) flags.push(`${missingCheckoutDays} missing check-out${missingCheckoutDays === 1 ? "" : "s"}`);
    const ent = await resolveEntitlement(e, month, policy);
    const paidEntitled = Number(ent.entitled) || 0;
    out.push({
      employee_id: e.id, employee_name: e.full_name, department: e.department, designation: e.designation,
      photo_url: e.photo_url, monthly_salary: e.monthly_salary,
      working_days: workingDates.length, present_days: presentDays, leave_days: paidLeave,
      lwp_days: lwp, absent_days: absent, late_count: lateCount, early_count: earlyCount,
      worked_minutes: workedMinutes, payable_days: payable, attendance_percent: attendancePercent,
      missing_checkout_days: missingCheckoutDays, flags,
      paid_leave_entitled: paidEntitled,
      paid_leave_used: paidLeave,
      paid_leave_remaining: Math.max(0, paidEntitled - paidLeave),
      is_it: isItDepartment(e.department),
      period_status: period.status,
    });
  }
  return out;
}

router.get("/monthly-summary", async (req, res) => {
  try {
    const settings = await getSettings();
    const month = String(req.query.month || monthOf(todayStr()));
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    let empId = req.query.employee_id ? String(req.query.employee_id) : null;
    if (!isHr(req.user)) {
      const own = await ownEmployee(req.user);
      if (!own) return res.status(403).json({ error: "No employee record linked to your login." });
      if (empId && empId !== own.id && !(await isTeamLeaderOf(req.user, await employeeById(empId)))) {
        return res.status(403).json({ error: "You can only view your own or your team's summary" });
      }
      empId = empId || own.id;
    }
    const rows = await monthSummary(month, empId, settings);
    if (!isHr(req.user)) rows.forEach((r) => { delete r.monthly_salary; });
    res.json({ data: rows, month, period: await periodFor(month), settings });
  } catch (e) { console.error("[monthly summary]", e); res.status(500).json({ error: "Could not build monthly summary" }); }
});

// ---------------------------------------------------------------------------
// Pending approvals
// ---------------------------------------------------------------------------
router.get("/pending-approvals", async (req, res) => {
  try {
    const own = await ownEmployee(req.user);
    let leaves, corrections;
    if (isHr(req.user)) {
      leaves = await query(
        "select * from employee_leaves where status='pending' and (team_leader_id is null or team_leader_id = '' or team_leader_status in ('approved','not_required') or team_leader_id = ?) order by created_at desc limit 200",
        [own?.id || ""]
      );
      corrections = await query(
        "select * from attendance_corrections where status='team_leader_approved' or (status='pending' and (team_leader_id is null or team_leader_id = '' or team_leader_id = ?)) order by created_at desc limit 200",
        [own?.id || ""]
      );
    } else if (own) {
      leaves = await query("select * from employee_leaves where team_leader_id=? and team_leader_status='pending' and status='pending' order by created_at desc limit 200", [own.id]);
      corrections = await query("select * from attendance_corrections where team_leader_id=? and status='pending' order by created_at desc limit 200", [own.id]);
    } else { leaves = []; corrections = []; }
    res.json({ data: { leaves, corrections } });
  } catch (e) { console.error("[pending approvals]", e); res.status(500).json({ error: "Could not load approvals" }); }
});

// ---------------------------------------------------------------------------
// Reports + CSV export
// ---------------------------------------------------------------------------
const AUDIT_MODULE_LABELS = {
  employee_attendance: "Attendance",
  employee_leaves: "Leave",
  leave_entitlements: "Paid leave entitlement",
  employee_weekly_off: "Weekly off",
  attendance_corrections: "Attendance correction",
  attendance_periods: "Month lock / reopen",
  attendance_settings: "Attendance settings",
  attendance_reports: "Report export",
  payroll: "Payroll",
};
const AUDIT_ACTION_LABELS = {
  punch_in: "Punch in", punch_out: "Punch out", break_start: "Break start", break_end: "Break end",
  manual_mark: "Manual attendance", team_leader_approve: "Team Leader approved",
  team_leader_reject: "Team Leader rejected", create: "Created", approve: "Approved",
  reject: "Rejected", cancel: "Cancelled", close: "Month closed", reopen: "Month reopened",
  update: "Settings updated", export: "Report exported",
  generate_from_attendance: "Payroll draft generated", manual_create: "Payroll created", manual_update: "Payroll updated",
};
const auditJson = (v) => {
  if (!v) return {};
  try {
    const parsed = typeof v === "string" ? JSON.parse(v) : v;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
};
const auditTime = (v) => (v ? String(v).slice(0, 5) : "");
const auditRange = (from, to) => (from && to && from !== to ? `${from} → ${to}` : String(from || to || ""));
function auditDetails(row) {
  const oldV = auditJson(row.old_value);
  const newV = auditJson(row.new_value);
  const d = { ...oldV, ...newV };
  switch (row.module) {
    case "employee_attendance": {
      if (row.action === "manual_mark") {
        const range = auditRange(d.from, d.to);
        const counts = [`${d.employees ?? 0} employee(s)`, `${d.created ?? 0} created`, `${d.updated ?? 0} updated`];
        if (d.locked) counts.push(`${d.locked} locked`);
        return `Manual ${String(d.status || "attendance").replace(/_/g, " ")}${range ? ` · ${range}` : ""} · ${counts.join(", ")}`;
      }
      const date = d.attendance_date || "";
      const status = String(d.status || "").replace(/_/g, " ");
      const times = [d.check_in ? `in ${auditTime(d.check_in)}` : "", d.check_out ? `out ${auditTime(d.check_out)}` : ""].filter(Boolean).join(", ");
      return `Attendance${date ? ` ${date}` : ""}${status ? ` · ${status}` : ""}${times ? ` · ${times}` : ""}`;
    }
    case "employee_leaves": {
      const type = d.type || d.leave_type;
      const range = auditRange(d.from || d.from_date, d.to || d.to_date);
      return [type ? `${String(type).replace(/_/g, " ")} leave` : "Leave", range, d.days ? `${d.days} day(s)` : "", String(d.status || "").replace(/_/g, " ")].filter(Boolean).join(" · ");
    }
    case "attendance_corrections": {
      const times = [d.requested_check_in ? `in ${auditTime(d.requested_check_in)}` : "", d.requested_check_out ? `out ${auditTime(d.requested_check_out)}` : ""].filter(Boolean).join(", ");
      return [d.attendance_date ? `Correction for ${d.attendance_date}` : "Correction", times, String(d.status || "").replace(/_/g, " ")].filter(Boolean).join(" · ");
    }
    case "attendance_periods":
      return `Attendance month ${row.record_id || d.period_month || "—"} ${row.action === "close" ? "closed (rows locked)" : "reopened (rows unlocked)"}`;
    case "attendance_settings": {
      const before = auditJson(row.old_value);
      const after = auditJson(row.new_value);
      const start = before.office_start || after.office_start;
      const end = before.office_end || after.office_end;
      const grace = after.grace_minutes ?? before.grace_minutes;
      return start ? `Office hours ${auditTime(start)}–${auditTime(end)}${grace != null ? ` · ${grace}-minute grace` : ""}` : "Attendance settings updated";
    }
    case "employee_weekly_off": {
      const before = auditJson(row.old_value);
      const label = d.weekly_off_label || before.weekly_off_label || "";
      const name = d.employee_name || before.employee_name || "";
      return `${name ? `${name} · ` : ""}Weekly off ${label}${d.effective_from ? ` · effective ${d.effective_from}` : ""}`;
    }
    case "attendance_reports": {
      const params = d.params || {};
      return `${String(d.type || "Attendance").replace(/_/g, " ")} report${params.month || params.date ? ` · ${params.month || params.date}` : ""} exported as CSV`;
    }
    case "payroll": {
      const counts = [d.created != null ? `${d.created} created` : "", d.updated != null ? `${d.updated} updated` : ""].filter(Boolean).join(", ");
      return `Payroll${d.month ? ` for ${d.month}` : ""}${counts ? ` · ${counts}` : ""}${d.net_salary != null ? ` · ₹${Number(d.net_salary).toLocaleString("en-IN")}` : ""}`;
    }
    default:
      return `${AUDIT_MODULE_LABELS[row.module] || row.module} ${String(AUDIT_ACTION_LABELS[row.action] || row.action).toLowerCase()}`;
  }
}

async function buildReport(type, q, _user) {
  const settings = await getSettings();
  const month = String(q.month || monthOf(todayStr()));
  const date = String(q.date || todayStr());
  if (type === "daily") {
    const employees = await query("select id, full_name, department, designation from employees where status='active' order by full_name");
    const att = await query("select * from employee_attendance where attendance_date = ?", [date]);
    const leaves = await query("select employee_id from employee_leaves where status='approved' and from_date <= ? and to_date >= ?", [date, date]);
    const leaveSet = new Set(leaves.map((l) => l.employee_id));
    const map = new Map(att.map((a) => [a.employee_id, a]));
    const holiday = (await holidaysIn(date, date))[0] || null;
    const policy = await getPolicy();
    const overrides = await loadWeeklyOffOverrides();
    const dow = dayOfWeek(date);
    return employees.map((e) => {
      const a = map.get(e.id);
      const weeklyOff = offDaysOn(e, policy, date, overrides).includes(dow);
      let status = "absent";
      if (a) status = a.status;
      else if (leaveSet.has(e.id)) status = "leave";
      else if (holiday) status = "holiday";
      else if (weeklyOff) status = "weekly_off";
      return {
        date, employee: e.full_name, department: e.department || "", designation: e.designation || "",
        status, check_in: a?.check_in || "", check_out: a?.check_out || "",
        worked_minutes: a?.worked_minutes ?? "", late_minutes: a?.late_minutes || 0, early_minutes: a?.early_minutes || 0,
        source: a?.source || "", remark: a?.remark || "",
      };
    });
  }
  if (type === "monthly") {
    const rows = await monthSummary(month, null, settings);
    return rows.map((r) => ({
      month, employee: r.employee_name, department: r.department || "", working_days: r.working_days,
      present_days: r.present_days, leave_days: r.leave_days, lwp_days: r.lwp_days, absent_days: r.absent_days,
      late_count: r.late_count, early_count: r.early_count, missing_checkout_days: r.missing_checkout_days,
      payable_days: r.payable_days, attendance_percent: r.attendance_percent,
      worked_hours: Math.round((r.worked_minutes / 60) * 10) / 10,
      flags: (r.flags || []).join("; "),
    }));
  }
  if (type === "department") {
    const rows = await monthSummary(month, null, settings);
    const map = new Map();
    for (const r of rows) {
      const key = r.department || "Unassigned";
      if (!map.has(key)) map.set(key, { department: key, employees: 0, working_days: 0, present_days: 0, leave_days: 0, lwp_days: 0, absent_days: 0, late_count: 0, early_count: 0, missing_checkout_days: 0, payable_days: 0 });
      const d = map.get(key);
      d.employees++; d.working_days += r.working_days; d.present_days += r.present_days;
      d.leave_days += r.leave_days; d.lwp_days += r.lwp_days; d.absent_days += r.absent_days;
      d.late_count += r.late_count; d.early_count += r.early_count;
      d.missing_checkout_days += r.missing_checkout_days;
      d.payable_days += r.payable_days;
    }
    return [...map.values()]
      .map((d) => ({
        ...d,
        attendance_percent: d.working_days
          ? Math.round(((d.present_days + d.leave_days) / d.working_days) * 1000) / 10
          : 0,
      }))
      .sort((a, b) => a.department.localeCompare(b.department));
  }
  if (type === "missing") {
    const last = daysInMonth(month);
    const rows = await query(
      `select a.attendance_date, e.full_name as employee, e.department, a.check_in, a.check_out, a.late_minutes, a.early_minutes, a.source, a.remark
       from employee_attendance a join employees e on e.id = a.employee_id
       where a.attendance_date between ? and ?
         and (a.punch_in_at is not null or a.check_in is not null)
         and a.punch_out_at is null and a.check_out is null
       order by a.attendance_date desc, e.full_name`,
      [`${month}-01`, `${month}-${String(last).padStart(2, "0")}`]
    );
    // Do not flag employees who are still working today before office hours end.
    const now = minutesOf(nowIst().time);
    const end = minutesOf(settings.office_end) ?? 1140;
    const today = todayStr();
    return rows.filter((r) => String(r.attendance_date).slice(0, 10) < today || (now != null && now >= end));
  }
  if (type === "late") {
    const last = daysInMonth(month);
    const rows = await query(
      `select a.attendance_date, e.full_name as employee, e.department, a.check_in, a.check_out, a.late_minutes, a.early_minutes, a.source, a.remark
       from employee_attendance a join employees e on e.id = a.employee_id
       where a.attendance_date between ? and ? and (a.late_minutes > 0 or a.early_minutes > 0)
       order by a.attendance_date desc, e.full_name`,
      [`${month}-01`, `${month}-${String(last).padStart(2, "0")}`]
    );
    // IT team has flexible timing, so it never appears in late/early reports.
    return rows.filter((r) => !isItDepartment(r.department));
  }
  if (type === "leave") {
    const last = daysInMonth(month);
    const rows = await query(
      `select l.from_date, l.to_date, e.full_name as employee, e.department, l.leave_type, l.days, l.status, l.reason
       from employee_leaves l join employees e on e.id = l.employee_id
       where l.from_date <= ? and l.to_date >= ? and l.status in ('pending', 'approved') order by l.from_date desc`,
      [`${month}-${String(last).padStart(2, "0")}`, `${month}-01`]
    );
    return rows.map((r) => ({ ...r, leave_type: leaveTypeLabel(r.leave_type) }));
  }
  if (type === "audit") {
    const last = daysInMonth(month);
    const rows = await query(
      `select a.*, p.full_name as user_name
       from audit_logs a left join profiles p on p.id = a.user_id
       where a.created_at between ? and ? order by a.created_at desc limit 1000`,
      [`${month}-01 00:00:00`, `${month}-${String(last).padStart(2, "0")} 23:59:59`]
    );
    return rows.map((a) => ({
      created_at: a.created_at,
      user: a.user_name || "System",
      module: AUDIT_MODULE_LABELS[a.module] || String(a.module || "").replace(/_/g, " "),
      action: AUDIT_ACTION_LABELS[a.action] || String(a.action || "").replace(/_/g, " "),
      details: auditDetails(a),
      reason: a.reason || "",
    }));
  }
  return [];
}

const REPORT_TITLES = {
  daily: "Daily attendance register", monthly: "Monthly employee summary", department: "Department comparison",
  late: "Late and early departures", leave: "Leave and LWP report", missing: "Missing check-outs", audit: "Audit log",
};

function csvEscape(v) {
  let s = v == null ? "" : String(v);
  // Neutralise spreadsheet formula injection (=, +, -, @, tab, CR).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return [headers.join(","), ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(","))].join("\r\n");
}

router.get("/reports", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view attendance reports" });
    const type = String(req.query.type || "daily");
    const rows = await buildReport(type, req.query, req.user);
    res.json({ data: rows, type, title: REPORT_TITLES[type] || type });
  } catch (e) { console.error("[reports]", e); res.status(500).json({ error: "Could not build report" }); }
});

router.get("/reports/export", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can export attendance reports" });
    const type = String(req.query.type || "daily");
    const rows = await buildReport(type, req.query, req.user);
    const csv = toCsv(rows);
    const name = `${type}-attendance-${req.query.month || req.query.date || todayStr()}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.send("\uFEFF" + csv);
    await audit(req.user, "attendance_reports", "export", null, null, { type, params: req.query });
  } catch (e) { console.error("[report export]", e); res.status(500).json({ error: "Could not export report" }); }
});

// ---------------------------------------------------------------------------
// Payroll bridge (summary only, no automatic salary deduction)
// ---------------------------------------------------------------------------
router.get("/payroll-summary", async (req, res) => {
  try {
    if (!isHr(req.user) && req.user.role !== "accountant") return res.status(403).json({ error: "Only HR, Owner or Accounts can view payroll" });
    const month = String(req.query.month || monthOf(todayStr()));
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const settings = await getSettings();
    const rows = await monthSummary(month, null, settings);
    const existing = await query("select * from payroll where year=? and month=?", [Number(month.slice(0, 4)), Number(month.slice(5, 7))]);
    const map = new Map(existing.map((p) => [p.employee_id, p]));
    const data = rows.map((r) => ({ ...r, payroll: map.get(r.employee_id) || null }));
    res.json({ data, month });
  } catch (e) { console.error("[payroll summary]", e); res.status(500).json({ error: "Could not build payroll summary" }); }
});

// Manual payroll entry. Payroll rows are created/updated only when HR or
// Accounts explicitly saves the amounts. Attendance days are copied in as
// reference; salary figures are never calculated automatically.
router.post("/payroll/save", async (req, res) => {
  try {
    if (!isHr(req.user) && req.user.role !== "accountant") {
      return res.status(403).json({ error: "Only HR, Owner or Accounts can save payroll" });
    }
    const b = req.body || {};
    const employeeId = String(b.employee_id || "");
    const month = String(b.month || monthOf(todayStr()));
    if (!employeeId) return res.status(400).json({ error: "Employee is required" });
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const emp = await query("select id, full_name, monthly_salary from employees where id = ? limit 1", [employeeId]);
    if (!emp.length) return res.status(404).json({ error: "Employee not found" });

    const amount = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
    };
    const basic = amount(b.basic);
    const allowances = amount(b.allowances);
    const deductions = amount(b.deductions);
    const net = b.net_salary === "" || b.net_salary == null
      ? Math.max(0, basic + allowances - deductions)
      : amount(b.net_salary);
    const status = ["generated", "paid", "on_hold"].includes(String(b.status))
      ? String(b.status)
      : "generated";

    const year = Number(month.slice(0, 4));
    const monthNum = Number(month.slice(5, 7));
    const settings = await getSettings();
    const summary = (await monthSummary(month, employeeId, settings))[0] || null;
    const existing = await query(
      "select * from payroll where employee_id = ? and year = ? and month = ? limit 1",
      [employeeId, year, monthNum]
    );

    const payload = {
      basic, allowances, deductions, net_salary: net, status,
      present_days: summary?.present_days ?? null,
      leave_days: summary?.leave_days ?? null,
      lwp_days: summary?.lwp_days ?? null,
      payable_days: summary?.payable_days ?? null,
      attendance_summary: summary ? JSON.stringify(summary) : null,
    };

    let id;
    if (existing.length) {
      id = existing[0].id;
      await query(
        "update payroll set basic=?, allowances=?, deductions=?, net_salary=?, status=?, present_days=?, leave_days=?, lwp_days=?, payable_days=?, attendance_summary=? where id=?",
        [payload.basic, payload.allowances, payload.deductions, payload.net_salary, payload.status,
         payload.present_days, payload.leave_days, payload.lwp_days, payload.payable_days,
         payload.attendance_summary, id]
      );
      await audit(req.user, "payroll", "manual_update", id, existing[0], { ...payload, employee_id: employeeId, month }, b.reason);
    } else {
      id = randomUUID();
      await query(
        "insert into payroll (id, employee_id, month, year, basic, allowances, deductions, net_salary, status, present_days, leave_days, lwp_days, payable_days, attendance_summary) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [id, employeeId, monthNum, year, payload.basic, payload.allowances, payload.deductions,
         payload.net_salary, payload.status, payload.present_days, payload.leave_days,
         payload.lwp_days, payload.payable_days, payload.attendance_summary]
      );
      await audit(req.user, "payroll", "manual_create", id, null, { ...payload, employee_id: employeeId, month }, b.reason);
    }
    res.json({ ok: true, id, month, employee_id: employeeId });
  } catch (e) { console.error("[payroll save]", e); res.status(500).json({ error: "Could not save payroll" }); }
});

router.post("/payroll/generate", async (req, res) => {
  try {
    if (!isHr(req.user) && req.user.role !== "accountant") return res.status(403).json({ error: "Only HR, Owner or Accounts can generate payroll" });
    const month = String(req.body?.month || monthOf(todayStr()));
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month" });
    const period = await periodFor(month);
    if (period.status !== "closed") {
      return res.status(400).json({ error: "Close the attendance month before generating payroll drafts." });
    }
    const settings = await getSettings();
    const rows = await monthSummary(month, null, settings);
    const year = Number(month.slice(0, 4));
    const monthNum = Number(month.slice(5, 7));
    let created = 0, updated = 0;
    for (const r of rows) {
      const existing = await query("select id from payroll where employee_id=? and year=? and month=?", [r.employee_id, year, monthNum]);
      if (existing.length) {
        await query(
          "update payroll set present_days=?, leave_days=?, lwp_days=?, payable_days=?, attendance_summary=? where id=?",
          [r.present_days, r.leave_days, r.lwp_days, r.payable_days, JSON.stringify(r), existing[0].id]
        );
        updated++;
      } else {
        await query(
          "insert into payroll (id, employee_id, month, year, basic, allowances, deductions, net_salary, status, present_days, leave_days, lwp_days, payable_days, attendance_summary) values (?,?,?,?,0,0,0,0, 'generated', ?,?,?,?,?)",
          [randomUUID(), r.employee_id, monthNum, year, r.present_days, r.leave_days, r.lwp_days, r.payable_days, JSON.stringify(r)]
        );
        created++;
      }
    }
    await audit(req.user, "payroll", "generate_from_attendance", null, null, { month, created, updated });
    res.json({ ok: true, month, created, updated, employees: created + updated });
  } catch (e) { console.error("[payroll generate]", e); res.status(500).json({ error: "Could not generate payroll drafts" }); }
});

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------
router.get("/audit-logs", async (req, res) => {
  try {
    if (!isHr(req.user)) return res.status(403).json({ error: "Only HR or Owner can view audit logs" });
    // Integer only (validated + clamped), inlined into the SQL. Some production
    // MySQL/MariaDB builds reject a bound parameter in LIMIT with
    // "ER_WRONG_ARGUMENTS: Incorrect arguments to mysqld_stmt_execute".
    const limit = Math.floor(Math.min(Math.max(Number(req.query.limit) || 200, 1), 1000));
    // Do not join profiles here: audit_logs is created with utf8mb4_unicode_ci
    // while an older profiles table may use the server default collation. A
    // cross-collation join fails with "Illegal mix of collations" on some hosts.
    // Fetch the names separately instead.
    let rows;
    try {
      rows = await query(`select * from audit_logs order by created_at desc limit ${limit}`);
    } catch (orderErr) {
      // Older/partial audit tables may miss created_at. Still show the rows.
      console.error("[audit logs order]", orderErr);
      rows = await query(`select * from audit_logs limit ${limit}`);
    }
    const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
    const names = new Map();
    try {
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const profiles = await query(
          `select id, full_name from profiles where id in (${chunk.map(() => "?").join(",")})`,
          chunk
        );
        profiles.forEach((p) => names.set(p.id, p.full_name));
      }
    } catch (nameErr) {
      // Names are cosmetic; never fail the whole audit page because of them.
      console.error("[audit log names]", nameErr.message);
    }
    res.json({ data: rows.map((r) => ({ ...r, user_name: names.get(r.user_id) || null })) });
  } catch (e) {
    console.error("[audit logs]", e);
    const missing = e?.code === "ER_NO_SUCH_TABLE";
    res.status(500).json({
      error: missing
        ? "Audit table is missing on this database. Run mysql/attendance-advanced.sql."
        : "Could not load audit logs",
      // Diagnostics for HR only: the UI shows this so an on-site admin can tell
      // us exactly which SQL error the production database is hitting.
      code: e?.code || e?.errno || null,
      detail: String(e?.sqlMessage || e?.message || "").slice(0, 300) || null,
    });
  }
});

export default router;
