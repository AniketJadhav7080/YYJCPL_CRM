// Outbound email for CRM proposals.
//
// Two providers are supported so production can use whichever it already has:
//   1. Resend HTTP API  -> set RESEND_API_KEY (and optional MAIL_FROM)
//   2. SMTP via nodemailer -> set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
//      (optional SMTP_SECURE=true/false, SMTP_FROM / MAIL_FROM)
//
// If neither is configured we throw a 503 with a clear message; the proposal
// stays as a draft so it can be sent after the server .env is updated.

function fromAddress() {
  return process.env.MAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@yyjcpl.local";
}

function mailConfigured() {
  return !!(process.env.RESEND_API_KEY || (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS));
}

export async function sendMail({ to, subject, text, html }) {
  if (process.env.RESEND_API_KEY) {
    const from = fromAddress();
    let res;
    try {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, text, html }),
      });
    } catch (e) {
      const err = new Error(`Could not reach the email service: ${e.message}`);
      err.status = 502;
      err.code = "EMAIL_NETWORK";
      throw err;
    }
    let body = null;
    try { body = await res.json(); } catch { /* ignore */ }
    if (!res.ok) {
      const err = new Error(body?.message || body?.error || `Email service rejected the message (${res.status})`);
      err.status = 502;
      err.code = "EMAIL_SEND_FAILED";
      throw err;
    }
    return { provider: "resend", id: body?.id || null };
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    let nodemailer;
    try {
      nodemailer = (await import("nodemailer")).default;
    } catch {
      const err = new Error("Email library is not installed on the server. Run: npm install --omit=dev (or npm install nodemailer) and restart crm-api.");
      err.status = 503;
      err.code = "EMAIL_LIBRARY_MISSING";
      throw err;
    }
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE ? /^(1|true|yes)$/i.test(process.env.SMTP_SECURE) : port === 465;
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    try {
      const info = await transport.sendMail({ from: fromAddress(), to, subject, text, html });
      return { provider: "smtp", id: info?.messageId || null };
    } catch (e) {
      const err = new Error(`SMTP could not send the email: ${e.message}`);
      err.status = 502;
      err.code = "SMTP_SEND_FAILED";
      throw err;
    }
  }

  const err = new Error(
    "Email is not configured on the server. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (or RESEND_API_KEY) to server/.env and restart crm-api."
  );
  err.status = 503;
  err.code = "EMAIL_NOT_CONFIGURED";
  throw err;
}

export function emailConfigured() {
  return mailConfigured();
}
