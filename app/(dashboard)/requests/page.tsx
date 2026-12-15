import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncWithCrm } from "@/lib/help/crm";
import { siteOrigin } from "@/lib/help/server";
import { statusesForFilter, type HelpFilter, type HelpRequestRow, type HelpRole } from "@/lib/help/shared";
import RequestsClient, { type RequestsTab } from "./RequestsClient";

// Requests inbox (December 2026).
//   My requests     : everyone (what I sent).
//   Infinity Tours  : approvers (every Infinity request except support's notes).
//   Support inbox   : support (everything routed to support).
// Reads go through the signed-in session, so RLS decides what is visible. The
// service role is used only to bring support-routed rows up to date with the
// AI Leverage CRM, and only for rows this person can already see.

export const dynamic = "force-dynamic";

const SYNC_COLUMNS =
  "id, route, internal, status, response, answered_by_name, answered_at, crm_request_id, crm_portal_user_id, crm_synced_at";

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; filter?: string | string[] }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: roleData } = await supabase.rpc("help_my_role");
  const role = (roleData as HelpRole | null) ?? null;
  if (!role) redirect("/dashboard");

  const tabs: RequestsTab[] = ["mine"];
  if (role === "gatekeeper") tabs.push("team");
  if (role === "support") tabs.push("support");

  const tab = (typeof sp.tab === "string" && (tabs as string[]).includes(sp.tab) ? sp.tab : "mine") as RequestsTab;
  const filter: HelpFilter = sp.filter === "finished" || sp.filter === "all" ? sp.filter : "open";

  // CRM first, so the list below shows the latest status and answers.
  let crmSyncNote: string | null = null;
  const { data: supportRows } = await supabase
    .from("help_requests")
    .select(SYNC_COLUMNS)
    .eq("route", "support")
    .eq("internal", false)
    .order("created_at", { ascending: false })
    .limit(100);
  if (supportRows && supportRows.length > 0) {
    try {
      await syncWithCrm(createAdminClient(), supportRows as Parameters<typeof syncWithCrm>[1], await siteOrigin());
    } catch (err) {
      console.error(`help_requests_crm_sync_skipped reason=${err instanceof Error ? err.message : "unknown"}`);
      if (role === "support") crmSyncNote = "Could not check the CRM for updates just now.";
    }
  }

  let query = supabase.from("help_requests").select("*").order("created_at", { ascending: false }).limit(200);
  if (tab === "mine") query = query.eq("sender_id", user.id);
  else if (tab === "team") query = query.eq("internal", false);
  else query = query.eq("route", "support");
  const statuses = statusesForFilter(filter);
  if (statuses) query = query.in("status", statuses);
  const { data: rows, error } = await query;

  // New-request counts for the tab labels.
  const counts: Partial<Record<RequestsTab, number>> = {};
  if (tabs.includes("team")) {
    const { count } = await supabase.from("help_requests").select("id", { count: "exact", head: true })
      .eq("route", "team").eq("internal", false).eq("status", "new");
    counts.team = count ?? 0;
  }
  if (tabs.includes("support")) {
    const { count } = await supabase.from("help_requests").select("id", { count: "exact", head: true })
      .eq("route", "support").eq("status", "new");
    counts.support = count ?? 0;
  }

  return (
    <RequestsClient
      role={role}
      viewerId={user.id}
      tabs={tabs}
      tab={tab}
      filter={filter}
      counts={counts}
      rows={(rows ?? []) as HelpRequestRow[]}
      loadError={error ? "Requests could not be loaded. Please refresh." : null}
      crmSyncNote={crmSyncNote}
    />
  );
}
