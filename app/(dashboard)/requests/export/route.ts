import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestsToCsv, statusesForFilter, type HelpFilter, type HelpRequestRow } from "@/lib/help/shared";

// "Download as a spreadsheet" for the Infinity Tours tab (approvers) and the
// Support inbox (support). Read through the signed-in session, so the file
// holds exactly what RLS lets this person see on that tab.

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Please sign in.", { status: 401 });

  const tab = request.nextUrl.searchParams.get("tab");
  const filterParam = request.nextUrl.searchParams.get("filter");
  const filter: HelpFilter = filterParam === "open" || filterParam === "finished" ? filterParam : "all";

  const { data: role } = await supabase.rpc("help_my_role");
  const allowed = (tab === "team" && role === "gatekeeper") || (tab === "support" && role === "support");
  if (!allowed) return new NextResponse("Not available.", { status: 403 });

  let query = supabase.from("help_requests").select("*").order("created_at", { ascending: false }).limit(5000);
  query = tab === "team" ? query.eq("internal", false) : query.eq("route", "support");
  const statuses = statusesForFilter(filter);
  if (statuses) query = query.in("status", statuses);
  const { data, error } = await query;
  if (error) return new NextResponse("Requests could not be loaded.", { status: 500 });

  const csv = requestsToCsv((data ?? []) as HelpRequestRow[], request.nextUrl.origin);
  const day = new Date().toISOString().slice(0, 10);
  const name = `infinity-requests-${tab === "team" ? "team" : "support"}-${day}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
