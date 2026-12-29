// Outbound email for CRM proposals.
//
// Three providers are supported; the first fully configured one is used:
//   1. AWS SES API       -> AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
//                           AWS_SES_REGION (or AWS_REGION),
//                           AWS_SES_FROM_EMAIL (or MAIL_FROM).
//                           Optional AWS_SESSION_TOKEN.
//   2. Resend HTTP API   -> RESEND_API_KEY (and optional MAIL_FROM)
//   3. SMTP via nodemailer -> SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
//      (optional SMTP_SECURE=true/false, SMTP_FROM / MAIL_FROM)
//
// If none is configured we throw a 503 with a clear message; the proposal
// stays as a draft so it can be sent after the server .env is updated.

const DEFAULT_FROM = "no-reply@yyjcpl.local";

function sesRegion() {
  return process.env.AWS_SES_REGION || process.env.AWS_REGION || "";
}

function sesFromAddress() {
  return process.env.AWS_SES_FROM_EMAIL || process.env.MAIL_FROM || DEFAULT_FROM;
}

function sesConfigured() {
  return !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    sesRegion() &&
    (process.env.AWS_SES_FROM_EMAIL || process.env.MAIL_FROM)
  );
}

function fromAddress() {
  return process.env.MAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || DEFAULT_FROM;
}

function mailConfigured() {
  return !!(
    sesConfigured() ||
    process.env.RESEND_API_KEY ||
    (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
  );
}

async function sendViaSes({ to, subject, text, html }) {
  let sdk;
  try {
    sdk = await import("@aws-sdk/client-sesv2");
  } catch {
    const err = new Error("AWS SES library is not installed on the server. Run: npm install --omit=dev in server/ and restart crm-api.");
    err.status = 503;
    err.code = "EMAIL_LIBRARY_MISSING";
    throw err;
  }

  const { SESv2Client, SendEmailCommand } = sdk;
  const credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  };
  if (process.env.AWS_SESSION_TOKEN) credentials.sessionToken = process.env.AWS_SESSION_TOKEN;

  const client = new SESv2Client({ region: sesRegion(), credentials });
  try {
    const info = await client.send(
      new SendEmailCommand({
        FromEmailAddress: sesFromAddress(),
        Destination: { ToAddresses: Array.isArray(to) ? to : [to] },
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: text || "", Charset: "UTF-8" },
              ...(html ? { Html: { Data: html, Charset: "UTF-8" } } : {}),
            },
          },
        },
      })
    );
    return { provider: "ses", id: info?.MessageId || null };
  } catch (e) {
    const detail = [e?.name || e?.code, e?.message].filter(Boolean).join(": ");
    const err = new Error(`AWS SES could not send the email: ${detail || "unknown error"}`);
    err.status = 502;
    err.code = "SES_SEND_FAILED";
    throw err;
  } finally {
    try {
      client.destroy();
    } catch {
      /* ignore */
    }
  }
}

export async function sendMail({ to, subject, text, html }) {
  if (sesConfigured()) {
    return sendViaSes({ to, subject, text, html });
  }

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
    "Email is not configured on the server. Add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SES_REGION, AWS_SES_FROM_EMAIL (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM; or RESEND_API_KEY) to server/.env and restart crm-api."
  );
  err.status = 503;
  err.code = "EMAIL_NOT_CONFIGURED";
  throw err;
}

export function emailConfigured() {
  return mailConfigured();
}
