import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const EXPORTABLE_TABLES = [
  "clients", "candidates", "requirements", "pipeline", "placements",
  "franchises", "employees", "leads", "transactions", "invoices",
  "notifications",
] as const;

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
  const table = searchParams.get("table");
  const format = searchParams.get("format") || "csv";

  if (!table || !EXPORTABLE_TABLES.includes(table as any)) {
    return NextResponse.json({ error: "Invalid table" }, { status: 400 });
  }

  let data: any[] = [];
  try {
    const result = await supabase.from(table).select("*").limit(10000);
    if (result.error) throw new Error(result.error.message);
    data = result.data || [];
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch data" }, { status: 500 });
  }

  const columns = data.length > 0 ? Object.keys(data[0]) : [];

  if (format === "json") {
    return NextResponse.json(data);
  }

  if (format === "xlsx") {
    let ExcelJS: any;
    try {
      ExcelJS = await import("exceljs");
    } catch {
      return NextResponse.json({ error: "Excel export library unavailable" }, { status: 500 });
    }
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(table);
      if (columns.length > 0) {
        sheet.addRow(columns).font = { bold: true };
        data.forEach((row: any) => {
          sheet.addRow(columns.map((c) => {
            const val = row[c];
            if (val && typeof val === "object" && val instanceof Date) return val.toISOString();
            if (val && typeof val === "object") return JSON.stringify(val);
            return val ?? "";
          }));
        });
        sheet.columns = columns.map((c) => ({ header: c, key: c, width: 20 }));
      }
      const buffer = await workbook.xlsx.writeBuffer();
      return new NextResponse(buffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${table}-export.xlsx"`,
        },
      });
    } catch (err: any) {
      return NextResponse.json({ error: err.message || "Failed to generate Excel file" }, { status: 500 });
    }
  }

  // Default: CSV
  const header = columns.join(",");
  const rows = data.map((row: any) =>
    columns.map((c) => {
      const val = row[c];
      if (val === null || val === undefined) return "";
      let str = String(val);
      // CSV injection prevention
      if (/^[=+\-@]/.test(str)) {
        str = `'${str}`;
      }
      return str.includes(",") || str.includes('"') || str.includes("\n")
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    }).join(",")
  );
  const csv = [header, ...rows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${table}-export.csv"`,
    },
  });
}
