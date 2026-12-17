// Help and Requests: how a request is written into the AI Leverage CRM, and how
// the CRM's answer is read back. Pure functions (no network, no database) so
// they are unit tested; lib/help/crm.ts does the actual calls.
//
// The CRM side is the public portal API in DemingSeth/CRM:
//   POST /api/portal/<token>/request   files a request (kind bug|change|question,
//                                      title <= 200, details <= 4000)
//   GET  /api/portal/<token>/requests  lists that portal's requests with status
//                                      and response
// A request filed through an approver's link lands straight in the CRM's "new"
// queue, which is where the triage task picks it up.

import { clip, kindLabel, pageHref, ROLE_LABELS, type HelpRequestRow, type HelpStatus } from "./shared";

export const CRM_PORTAL_PREFIX = "https://crm.aileverageautomation.com/portal/";
export const CRM_PROJECTS_URL = "https://crm.aileverageautomation.com/projects";

const MAX_TITLE = 200;
const MAX_DETAILS = 4000;

// The submit and list endpoints for a stored portal link, or null when the
// link is not a CRM portal link we recognize. The token is never logged.
export function crmEndpoints(portalUrl: string | null | undefined): { submit: string; list: string } | null {
  if (typeof portalUrl !== "string" || !portalUrl.startsWith(CRM_PORTAL_PREFIX)) return null;
  const token = portalUrl.slice(CRM_PORTAL_PREFIX.length).replace(/\/+$/, "");
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(token)) return null;
  const base = `https://crm.aileverageautomation.com/api/portal/${token}`;
  return { submit: `${base}/request`, list: `${base}/requests` };
}

export function crmKind(kind: string): "bug" | "change" | "question" {
  if (kind === "bug" || kind === "wrong") return "bug";
  if (kind === "question") return "question";
  return "change";
}

export function crmUrgency(kind: string): "whenever" | "soon" {
  return kind === "idea" ? "whenever" : "soon";
}

export function crmTitle(row: Pick<HelpRequestRow, "kind" | "body">): string {
  const prefix = `${kindLabel(row.kind)}: `;
  return prefix + clip(row.body, MAX_TITLE - prefix.length);
}

const SHORTENED = "[Shortened here. The full text is in the tour app.]";

export function crmDetails(row: HelpRequestRow, origin: string): string {
  const ctx = row.context ?? {};
  const href = pageHref(row.page_path, row.page_query);
  const lines: string[] = ["Sent from the Infinity tour app Help button"];
  const page = [row.page_title, href ? origin + href : row.page_path].filter(Boolean).join(" ");
  lines.push(`Page: ${page}`);
  lines.push(`Section: ${row.section ?? "The whole page"}`);
  if (row.quote) {
    const label = ctx.quote_source === "selected" ? "Selected" : "Pointing at";
    lines.push(`${label}: "${clip(row.quote, 500)}"`);
  }
  lines.push(`Sent by: ${row.sender_name} (${row.sender_email}), ${ROLE_LABELS[row.sender_role] ?? row.sender_role}`);
  if (row.forwarded_by_name) lines.push(`Sent to support by: ${row.forwarded_by_name}`);
  const version = [ctx.app_version, ctx.code_version ? `(${ctx.code_version})` : null, ctx.environment ? `, ${ctx.environment}` : null]
    .filter(Boolean).join(" ").replace(" ,", ",");
  if (version) lines.push(`Version: ${version}`);
  const screen = [ctx.screen ? `screen ${ctx.screen}` : null, ctx.viewport ? `window ${ctx.viewport}` : null].filter(Boolean).join(", ");
  if (screen) lines.push(`Screen: ${screen}`);
  if (ctx.browser) lines.push(`Browser: ${ctx.browser}`);
  lines.push(`Tour app request: ${row.id}`);
  const footer = lines.join("\n");

  const body = row.body.trim();
  const room = MAX_DETAILS - footer.length - 2;
  if (body.length <= room) return `${body}\n\n${footer}`;
  const keep = Math.max(0, room - SHORTENED.length - 2);
  return `${body.slice(0, keep).trimEnd()}\n${SHORTENED}\n\n${footer}`.slice(0, MAX_DETAILS);
}

// CRM status to the app's friendly statuses.
const CRM_STATUS: Record<string, HelpStatus> = {
  awaiting_client: "new",
  client_declined: "not_doing",
  new: "new",
  acknowledged: "looking",
  in_scope: "building",
  change_order: "planned",
  new_project: "planned",
  answered: "done",
  declined: "not_doing",
  completed: "done",
};

export function appStatusFromCrm(crmStatus: unknown): HelpStatus | null {
  return typeof crmStatus === "string" ? CRM_STATUS[crmStatus] ?? null : null;
}

export interface CrmListedRequest {
  id: string;
  status: string;
  response: string | null;
  updatedAt: string | null;
}

export interface CrmUpdate {
  status: HelpStatus;
  response: string | null;
  answered_by_name: string | null;
  answered_at: string | null;
}

export const CRM_ANSWER_NAME = "AI Leverage support";

// What a local row should become given the CRM's copy, or null when nothing
// changed (or the CRM status is one we do not know).
export function crmUpdateFor(
  row: Pick<HelpRequestRow, "status" | "response" | "answered_by_name" | "answered_at">,
  crm: CrmListedRequest,
): CrmUpdate | null {
  const status = appStatusFromCrm(crm.status);
  if (!status) return null;
  const response = typeof crm.response === "string" && crm.response.trim() ? crm.response.trim().slice(0, 10000) : null;
  if (status === row.status && response === row.response) return null;
  return {
    status,
    response,
    answered_by_name: response ? CRM_ANSWER_NAME : row.answered_by_name,
    answered_at: response ? crm.updatedAt ?? new Date().toISOString() : row.answered_at,
  };
}
