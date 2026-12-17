// Poison pill: this module uses the service role. It must never reach a client
// bundle. Keep it the first statement.
import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { crmDetails, crmEndpoints, crmKind, crmTitle, crmUpdateFor, crmUrgency, type CrmListedRequest } from "./crmFormat";
import type { HelpRequestRow } from "./shared";

// Help and Requests: the bridge to the AI Leverage CRM (Option A, December
// 2026). Anything that reaches support is filed in the CRM through an
// approver's own portal link, so the CRM's triage task, hour logging and
// retainer billing keep working unchanged. The CRM's status and answer are
// read back so the sender sees them in the app.
//
// Every function here swallows its own failures: the request is already saved
// in the app, and a CRM hiccup is recorded on the row (crm_error) and retried
// the next time someone opens Requests. Portal tokens are never logged.

const TIMEOUT_MS = 10_000;
const LIST_TIMEOUT_MS = 6_000;
const RESYNC_AFTER_MS = 20_000;

async function approverLink(admin: SupabaseClient, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await admin
    .from("help_portal_links")
    .select("url, role")
    .eq("user_id", userId)
    .maybeSingle();
  return data && data.role === "approver" ? (data.url as string) : null;
}

async function recordError(admin: SupabaseClient, id: string, message: string) {
  await admin
    .from("help_requests")
    .update({ crm_error: message.slice(0, 500) })
    .eq("id", id);
}

// File one support-routed request in the CRM. Safe to call more than once:
// a request that already has a CRM id is left alone.
export async function fileRequestInCrm(admin: SupabaseClient, requestId: string, origin: string): Promise<boolean> {
  try {
    const { data: row, error } = await admin
      .from("help_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle<HelpRequestRow>();
    if (error || !row) return false;
    if (row.internal || row.route !== "support" || row.crm_request_id) return true;

    // Filed through the approver who sent it to support: the one who forwarded
    // it, or the sender when an approver sent it themselves.
    const portalUserId = row.forwarded_by ?? (row.sender_role === "gatekeeper" ? row.sender_id : null);
    const endpoints = crmEndpoints(await approverLink(admin, portalUserId));
    if (!endpoints) {
      await recordError(admin, row.id, "No approver portal link to file this with. Check help_portal_links.");
      return false;
    }

    const res = await fetch(endpoints.submit, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: crmKind(row.kind),
        urgency: crmUrgency(row.kind),
        title: crmTitle(row),
        details: crmDetails(row, origin),
        name: row.sender_name,
        email: row.sender_email,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; id?: string; error?: string } | null;
    if (!res.ok || !json?.ok || !json.id) {
      await recordError(admin, row.id, `The CRM did not accept it (${res.status}${json?.error ? `, ${json.error}` : ""}). Will retry.`);
      return false;
    }

    await admin
      .from("help_requests")
      .update({
        crm_request_id: json.id,
        crm_portal_user_id: portalUserId,
        crm_synced_at: new Date().toISOString(),
        crm_error: null,
      })
      .eq("id", row.id)
      .is("crm_request_id", null);
    return true;
  } catch (err) {
    const message = err instanceof Error && err.name === "TimeoutError" ? "The CRM did not answer in time. Will retry." : "Could not reach the CRM. Will retry.";
    console.error(`help_request_crm_file_failed request_id=${requestId} reason=${err instanceof Error ? err.name : "unknown"}`);
    await recordError(admin, requestId, message).catch(() => {});
    return false;
  }
}

type SyncRow = Pick<
  HelpRequestRow,
  "id" | "route" | "internal" | "status" | "response" | "answered_by_name" | "answered_at" | "crm_request_id" | "crm_portal_user_id" | "crm_synced_at"
>;

// Bring the given support-routed rows up to date with the CRM: file any that
// never made it, then read status and answers back. One list call per
// approver link involved (three at most today).
export async function syncWithCrm(admin: SupabaseClient, rows: SyncRow[], origin: string): Promise<boolean> {
  let changed = false;
  const support = rows.filter(r => r.route === "support" && !r.internal);

  // Retry filing, a few at a time so one slow page load cannot snowball.
  for (const r of support.filter(r => !r.crm_request_id).slice(0, 5)) {
    if (await fileRequestInCrm(admin, r.id, origin)) changed = true;
  }

  const now = Date.now();
  const byPortal = new Map<string, SyncRow[]>();
  for (const r of support) {
    if (!r.crm_request_id || !r.crm_portal_user_id) continue;
    if (r.crm_synced_at && now - new Date(r.crm_synced_at).getTime() < RESYNC_AFTER_MS) continue;
    const list = byPortal.get(r.crm_portal_user_id) ?? [];
    list.push(r);
    byPortal.set(r.crm_portal_user_id, list);
  }

  for (const [portalUserId, group] of byPortal) {
    try {
      const endpoints = crmEndpoints(await approverLink(admin, portalUserId));
      if (!endpoints) continue;
      const res = await fetch(endpoints.list, { cache: "no-store", signal: AbortSignal.timeout(LIST_TIMEOUT_MS) });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; requests?: CrmListedRequest[] } | null;
      if (!res.ok || !json?.ok || !Array.isArray(json.requests)) continue;
      const byId = new Map(json.requests.map(r => [r.id, r]));
      const syncedAt = new Date().toISOString();
      for (const r of group) {
        const crm = r.crm_request_id ? byId.get(r.crm_request_id) : undefined;
        const update = crm ? crmUpdateFor(r, crm) : null;
        await admin
          .from("help_requests")
          .update(update ? { ...update, answered_by: null, crm_synced_at: syncedAt, updated_at: syncedAt } : { crm_synced_at: syncedAt })
          .eq("id", r.id)
          .eq("route", "support")
          .eq("internal", false);
        if (update) changed = true;
      }
    } catch (err) {
      console.error(`help_request_crm_sync_failed reason=${err instanceof Error ? err.name : "unknown"}`);
    }
  }
  return changed;
}
