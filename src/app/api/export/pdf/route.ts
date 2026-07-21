import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import PDFDocument from "pdfkit";

const ALLOWED_ROLES = ["super_admin", "director", "hr_manager", "recruiter", "accountant"];

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Role check
  let profileRole: string | null = null;
  try {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (error) throw new Error(error.message);
    profileRole = profile?.role || null;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to verify permissions" }, { status: 500 });
  }
  if (!profileRole || !ALLOWED_ROLES.includes(profileRole)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const report = searchParams.get("report") || "full";

  let statsQueryFailed = false;
  let stats: any = null;
  try {
    const result = await supabase.from("dashboard_stats").select("*").single();
    if (result.error) statsQueryFailed = true;
    else stats = result.data;
  } catch {
    statsQueryFailed = true;
  }

  let placementsQueryFailed = false;
  let placements: any[] | null = null;
  try {
    const result = await supabase.from("placements").select("id, created_at, candidate:candidates(full_name), client:clients(company_name)").order("created_at", { ascending: false }).limit(20);
    if (result.error) placementsQueryFailed = true;
    else placements = result.data;
  } catch {
    placementsQueryFailed = true;
  }

  let candidatesQueryFailed = false;
  let candidates: any[] | null = null;
  try {
    const result = await supabase.from("candidates").select("*").order("created_at", { ascending: false }).limit(20);
    if (result.error) candidatesQueryFailed = true;
    else candidates = result.data;
  } catch {
    candidatesQueryFailed = true;
  }

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const buffers: Buffer[] = [];

  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  return new Promise<NextResponse>((resolve) => {
    doc.on("end", () => {
      const pdf = Buffer.concat(buffers);
      resolve(new NextResponse(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${report}-report.pdf"`,
        },
      }));
    });

    // Header
    doc.fontSize(22).font("Helvetica-Bold").text("YYJCPL CRM Report", { align: "center" });
    doc.fontSize(10).font("Helvetica").text(`Generated: ${new Date().toLocaleString("en-IN")}`, { align: "center" });
    doc.moveDown(1.5);

    // Summary Stats
    doc.fontSize(14).font("Helvetica-Bold").text("Summary");
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica");
    if (statsQueryFailed) {
      doc.text("Data unavailable for summary statistics", { continued: false });
    } else {
      const statsData = stats as Record<string, any> || {};
      const summaryRows = [
        ["Total Clients", String(statsData.total_clients || 0)],
        ["Active Requirements", String(statsData.active_requirements || 0)],
        ["Candidates Available", String(statsData.candidates_available || 0)],
        ["Placements This Month", String(statsData.placements_this_month || 0)],
        ["Total Revenue", `₹${Number(statsData.revenue_total || 0).toLocaleString("en-IN")}`],
        ["Pending Payments", `₹${Number(statsData.pending_payments || 0).toLocaleString("en-IN")}`],
      ];
      summaryRows.forEach(([label, value]) => {
        doc.text(`${label}: ${value}`, { continued: false });
      });
    }
    doc.moveDown(1);

    if (report === "full" || report === "placements") {
      doc.fontSize(14).font("Helvetica-Bold").text("Recent Placements");
      doc.moveDown(0.5);
      doc.fontSize(9).font("Helvetica");
      if (placementsQueryFailed) {
        doc.text("Data unavailable for placements", { continued: false });
      } else {
        (placements || []).slice(0, 15).forEach((p: any) => {
          const cName = p.candidate?.full_name || p.candidate?.name || "N/A";
          const clName = p.client?.company_name || "N/A";
          doc.text(`  • ${cName} → ${clName} (${new Date(p.created_at).toLocaleDateString()})`);
        });
      }
      doc.moveDown(1);
    }

    if (report === "full" || report === "candidates") {
      doc.fontSize(14).font("Helvetica-Bold").text("Recent Candidates");
      doc.moveDown(0.5);
      doc.fontSize(9).font("Helvetica");
      if (candidatesQueryFailed) {
        doc.text("Data unavailable for candidates", { continued: false });
      } else {
        (candidates || []).slice(0, 15).forEach((c: any) => {
          doc.text(`  • ${c.full_name || c.name || "N/A"} — ${c.skills || "N/A"} (${new Date(c.created_at).toLocaleDateString()})`);
        });
      }
      doc.moveDown(1);
    }

    // Footer
    doc.fontSize(8).font("Helvetica").text("YO YO JOB CARE PRIVATE LIMITED", { align: "center" });
    doc.text("Confidential — For internal use only", { align: "center" });

    doc.end();
  }).catch((err: any) => {
    console.error("PDF generation error:", err);
    return NextResponse.json({ error: "PDF generation failed" }, { status: 500 });
  });
}
