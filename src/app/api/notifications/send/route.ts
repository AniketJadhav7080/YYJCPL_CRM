import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

async function sendWhatsApp(to: string, message: string) {
  const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
  const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_WHATSAPP_FROM) {
    return { success: false, error: "WhatsApp not configured" };
  }
  const accountSid = TWILIO_ACCOUNT_SID;
  const authToken = TWILIO_AUTH_TOKEN;
  const body = new URLSearchParams({
    From: `whatsapp:${TWILIO_WHATSAPP_FROM}`,
    Body: message,
    To: `whatsapp:${to}`,
  });
  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      }
    );
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { success: false, error: `Twilio returned non-JSON: ${text.slice(0, 200)}` };
    }
    return res.ok ? { success: true, sid: data.sid } : { success: false, error: data.message };
  } catch (err: any) {
    return { success: false, error: err.message || "WhatsApp send failed" };
  }
}

async function sendSMS(to: string, message: string) {
  const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
  const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
  const TWILIO_SMS_FROM = process.env.TWILIO_SMS_FROM;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_SMS_FROM) {
    return { success: false, error: "SMS not configured" };
  }
  const accountSid = TWILIO_ACCOUNT_SID;
  const authToken = TWILIO_AUTH_TOKEN;
  const body = new URLSearchParams({
    From: TWILIO_SMS_FROM,
    Body: message,
    To: to,
  });
  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      }
    );
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { success: false, error: `Twilio returned non-JSON: ${text.slice(0, 200)}` };
    }
    return res.ok ? { success: true, sid: data.sid } : { success: false, error: data.message };
  } catch (err: any) {
    return { success: false, error: err.message || "SMS send failed" };
  }
}

async function sendEmail(to: string, subject: string, message: string) {
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) {
    return { success: false, error: "Email not configured" };
  }
  const from = process.env.NOTIFICATION_EMAIL_FROM || "YYJCPL <notifications@yyjcpl.com>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        text: message,
      }),
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { success: false, error: `Resend returned non-JSON: ${text.slice(0, 200)}` };
    }
    return res.ok ? { success: true, id: data.id } : { success: false, error: data.message };
  } catch (err: any) {
    return { success: false, error: err.message || "Email send failed" };
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let notification_id: string;
  try {
    const body = await request.json();
    notification_id = body.notification_id;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!notification_id) return NextResponse.json({ error: "Missing notification_id" }, { status: 400 });

  let notification: any;
  try {
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("id", notification_id)
      .single();
    if (error) throw new Error(error.message);
    notification = data;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch notification" }, { status: 500 });
  }

  if (!notification) return NextResponse.json({ error: "Notification not found" }, { status: 404 });

  // Skip if already sent
  if (notification.status === "sent") {
    return NextResponse.json({ success: true, message: "Already sent" });
  }

  const targetUserId = notification.user_id;
  const message = (notification.message || notification.title || "").slice(0, 4096);

  // Broadcast: send to all active users if no specific user selected
  if (!targetUserId) {
    const { data: allUsers } = await supabase.from("profiles").select("id, phone, email").eq("is_active", true);
    if (!allUsers || allUsers.length === 0) {
      return NextResponse.json({ success: false, error: "No active users found" }, { status: 400 });
    }
    const results = await Promise.all(allUsers.map(async (profile) => {
      switch (notification.channel) {
        case "whatsapp":
          return profile.phone ? sendWhatsApp(profile.phone, message) : { success: false, error: "No phone" };
        case "email":
          return profile.email ? sendEmail(profile.email, notification.title || "Notification", message) : { success: false, error: "No email" };
        case "sms":
          return profile.phone ? sendSMS(profile.phone, message) : { success: false, error: "No phone" };
        default:
          return { success: false, error: `Unknown channel: ${notification.channel}` };
      }
    }));
    const successCount = results.filter((r) => r.success).length;
    await supabase.from("notifications").update({ status: successCount > 0 ? "sent" : "failed", sent_at: new Date().toISOString() }).eq("id", notification_id);
    return NextResponse.json({ success: successCount > 0, sent: successCount, total: allUsers.length });
  }

  // Single user
  let phone: string | null = null;
  let email: string | null = null;
  try {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("phone, email")
      .eq("id", targetUserId)
      .single();
    if (error) throw new Error(error.message);
    phone = profile?.phone || null;
    email = profile?.email || null;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch profile" }, { status: 500 });
  }

  let result: { success: boolean; error?: string };

  switch (notification.channel) {
    case "whatsapp": {
      if (!phone) { result = { success: false, error: "No phone number for user" }; break; }
      result = await sendWhatsApp(phone, message);
      break;
    }
    case "email": {
      if (!email) { result = { success: false, error: "No email for user" }; break; }
      result = await sendEmail(email, notification.title || "Notification", message);
      break;
    }
    case "sms": {
      if (!phone) { result = { success: false, error: "No phone number for user" }; break; }
      result = await sendSMS(phone, message);
      break;
    }
    default:
      result = { success: false, error: `Unknown channel: ${notification.channel}` };
  }

  try {
    await supabase.from("notifications").update({ status: result.success ? "sent" : "failed", sent_at: result.success ? new Date().toISOString() : null }).eq("id", notification_id);
  } catch (err: any) {
    console.error("Failed to update notification status:", err.message);
  }

  return NextResponse.json(result);
}
