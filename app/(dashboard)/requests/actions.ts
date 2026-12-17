"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fileRequestInCrm } from "@/lib/help/crm";
import { serverContext, siteOrigin } from "@/lib/help/server";
import { isHelpKind, isHelpStatus, isSafePagePath, isSafeQuery, sanitizeClientContext } from "@/lib/help/shared";

// Help and Requests server actions. Each one runs the database function on the
// signed-in person's own session, so the database decides who they are and
// what they may do (help_request_send / help_request_answer re-check
// everything). The service role is used only afterwards, to file a request
// that reached support in the AI Leverage CRM.

export type HelpActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export interface SendHelpInput {
  kind: string;
  body: string;
  pagePath: string;
  pageQuery: string | null;
  pageTitle: string | null;
  section: string | null;
  quote: string | null;
  context: unknown;
}

function text(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

// The request is already saved when this runs, so a CRM failure never fails
// the send: it is recorded on the row and retried when Requests is opened.
async function fileQuietly(requestId: string) {
  try {
    await fileRequestInCrm(createAdminClient(), requestId, await siteOrigin());
  } catch (err) {
    console.error(`help_request_crm_file_skipped request_id=${requestId} reason=${err instanceof Error ? err.message : "unknown"}`);
  }
}

export async function sendHelpRequest(
  input: SendHelpInput,
): Promise<HelpActionResult<{ id: string; route: string; internal: boolean }>> {
  if (!input || !isHelpKind(input.kind)) return { ok: false, error: "Pick what kind of request this is." };
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length < 3) return { ok: false, error: "Please tell us a little more about it." };
  if (body.length > 10000) return { ok: false, error: "That is a lot of text. Please keep it under 10,000 characters." };
  if (!isSafePagePath(input.pagePath)) return { ok: false, error: "The page address was not recognized." };
  const pageQuery = input.pageQuery && isSafeQuery(input.pageQuery) ? input.pageQuery : null;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again, then send it." };

  const context = { ...sanitizeClientContext(input.context), ...(await serverContext()) };

  const { data, error } = await supabase.rpc("help_request_send", {
    p_kind: input.kind,
    p_body: body,
    p_page_path: input.pagePath,
    p_page_query: pageQuery,
    p_page_title: text(input.pageTitle, 300),
    p_section: text(input.section, 300),
    p_quote: text(input.quote, 1000),
    p_context: context,
  });
  if (error) return { ok: false, error: error.message || "It could not be sent. Please try again." };

  const row = (Array.isArray(data) ? data[0] : data) as { id: string; route: string; internal: boolean } | undefined;
  if (!row?.id) return { ok: false, error: "It could not be sent. Please try again." };

  if (row.route === "support" && !row.internal) await fileQuietly(row.id);

  return { ok: true, data: { id: row.id, route: row.route, internal: row.internal } };
}

export async function answerHelpRequest(id: string, status: string, response: string): Promise<HelpActionResult> {
  if (typeof id !== "string" || !id) return { ok: false, error: "That request could not be found." };
  if (!isHelpStatus(status)) return { ok: false, error: "Pick a status." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("help_request_answer", {
    p_id: id,
    p_status: status,
    p_response: typeof response === "string" ? response : "",
    p_forward: false,
  });
  if (error) return { ok: false, error: error.message || "It could not be saved. Please try again." };
  return { ok: true, data: undefined };
}

export async function forwardHelpRequest(id: string): Promise<HelpActionResult> {
  if (typeof id !== "string" || !id) return { ok: false, error: "That request could not be found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("help_request_answer", {
    p_id: id,
    p_status: null,
    p_response: null,
    p_forward: true,
  });
  if (error) return { ok: false, error: error.message || "It could not be sent to support. Please try again." };
  await fileQuietly(id);
  return { ok: true, data: undefined };
}
