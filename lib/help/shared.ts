// Help and Requests (December 2026): labels, rules and small pure helpers shared
// by the Help panel, the Requests inbox, the server actions and the CSV export.
// Nothing here touches the browser or the database, so it is safe to import
// anywhere and is covered by the unit tests in lib/help/__tests__.
//
// The database is the real gate (supabase/migrations/20261215_help_requests.sql).
// The checks here only decide what the screens offer and keep obviously bad
// input from making a round trip.

export type HelpKind = "bug" | "wrong" | "change" | "question" | "idea";
export type HelpStatus = "new" | "looking" | "planned" | "building" | "done" | "not_doing" | "duplicate";
export type HelpRole = "staff" | "gatekeeper" | "support";
export type HelpRoute = "team" | "support";

export interface HelpRequestRow {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_email: string;
  sender_role: HelpRole;
  organization: string;
  kind: HelpKind;
  body: string;
  page_path: string;
  page_query: string | null;
  page_title: string | null;
  section: string | null;
  quote: string | null;
  context: Record<string, string | number | boolean | null>;
  route: HelpRoute;
  internal: boolean;
  status: HelpStatus;
  response: string | null;
  answered_by: string | null;
  answered_by_name: string | null;
  answered_at: string | null;
  forwarded_by: string | null;
  forwarded_by_name: string | null;
  forwarded_at: string | null;
  crm_request_id: string | null;
  crm_portal_user_id: string | null;
  crm_synced_at: string | null;
  crm_error: string | null;
  created_at: string;
  updated_at: string;
}

export const HELP_KINDS: { id: HelpKind; label: string; hint: string; placeholder: string }[] = [
  {
    id: "bug",
    label: "Bug",
    hint: "Something is broken or shows an error",
    placeholder: "What were you trying to do, and what happened instead? Include any error message you saw.",
  },
  {
    id: "wrong",
    label: "Something's wrong",
    hint: "Numbers, wording or behavior look off",
    placeholder: "What looks off, and what did you expect to see?",
  },
  {
    id: "change",
    label: "Change request",
    hint: "Something you would like to work differently",
    placeholder: "What would you like changed, and how would it help?",
  },
  {
    id: "question",
    label: "Question",
    hint: "How do I...? Where is...?",
    placeholder: "What would you like to know?",
  },
  {
    id: "idea",
    label: "Idea",
    hint: "Something new that would help",
    placeholder: "What is the idea, and who would it help?",
  },
];

export const DEFAULT_PLACEHOLDER = "Pick a kind above, then tell us what is going on.";

export function kindLabel(kind: string): string {
  return HELP_KINDS.find(k => k.id === kind)?.label ?? kind;
}

export function isHelpKind(v: unknown): v is HelpKind {
  return typeof v === "string" && HELP_KINDS.some(k => k.id === v);
}

export const HELP_STATUSES: { id: HelpStatus; label: string; finished: boolean }[] = [
  { id: "new", label: "New", finished: false },
  { id: "looking", label: "Looking into it", finished: false },
  { id: "planned", label: "Planned", finished: false },
  { id: "building", label: "Being built", finished: false },
  { id: "done", label: "Done", finished: true },
  { id: "not_doing", label: "Not doing", finished: true },
  { id: "duplicate", label: "Already asked", finished: true },
];

export function statusLabel(status: string): string {
  return HELP_STATUSES.find(s => s.id === status)?.label ?? status;
}

export function isHelpStatus(v: unknown): v is HelpStatus {
  return typeof v === "string" && HELP_STATUSES.some(s => s.id === v);
}

export const OPEN_STATUSES = HELP_STATUSES.filter(s => !s.finished).map(s => s.id);
export const FINISHED_STATUSES = HELP_STATUSES.filter(s => s.finished).map(s => s.id);

export type HelpFilter = "open" | "finished" | "all";

export function statusesForFilter(filter: HelpFilter): HelpStatus[] | null {
  if (filter === "open") return OPEN_STATUSES;
  if (filter === "finished") return FINISHED_STATUSES;
  return null;
}

export const ROLE_LABELS: Record<HelpRole, string> = {
  staff: "Team member",
  gatekeeper: "Approver",
  support: "Support",
};

export function locationLabel(row: Pick<HelpRequestRow, "route" | "internal">): string {
  if (row.internal) return "Internal note";
  return row.route === "support" ? "With support" : "With the Infinity team";
}

// Who will see a request, from the sender's point of view. Approver names come
// from the database (help_gatekeeper_names), so the line stays right when the
// list of approvers changes.
export function whereItGoes(role: HelpRole, gatekeeperNames: string[]): string {
  if (role === "support") return "Saved as an internal note. Only support and you can see it.";
  if (role === "gatekeeper") return "Goes straight to AI Leverage support.";
  const firsts = gatekeeperNames.map(n => n.trim().split(/\s+/)[0]).filter(Boolean);
  if (firsts.length === 0) return "Goes to your team's approvers first. They can answer it or pass it to support.";
  return `Goes to ${joinNames(firsts)} first. They can answer it or pass it to support.`;
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// Mirrors public.help_is_page_path(): one leading slash (never "//host"), no
// backslashes, spaces or control characters. Anything that passes can be
// turned back into a same-site link safely.
export function isSafePagePath(p: unknown): p is string {
  if (typeof p !== "string") return false;
  if (p.length < 1 || p.length > 2000) return false;
  if (p[0] !== "/" || p.startsWith("//")) return false;
  return !/[\\\s\x00-\x1f\x7f]/.test(p);
}

export function isSafeQuery(q: unknown): q is string {
  if (typeof q !== "string") return false;
  if (q.length > 2000 || q[0] !== "?") return false;
  return !/[\s\x00-\x1f\x7f]/.test(q);
}

// The link that reopens the exact page a request came from, or null when the
// stored address is not one we would link to.
export function pageHref(path: string | null | undefined, query: string | null | undefined): string | null {
  if (!isSafePagePath(path)) return null;
  return query && isSafeQuery(query) ? path + query : path;
}

// Collapse whitespace and cut to a maximum length, at a word break when one is
// near, with "..." added when anything was cut.
export function clip(text: string | null | undefined, max: number): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const room = Math.max(0, max - 3);
  const cut = t.slice(0, room);
  const space = cut.lastIndexOf(" ");
  return (space > room * 0.6 ? cut.slice(0, space) : cut).trimEnd() + "...";
}

// "Which part" default: the last section that starts at or above the middle of
// the screen. -1 means none does, so the default is "The whole page".
export function pickDefaultSection(tops: number[], middle: number): number {
  let pick = -1;
  tops.forEach((top, i) => {
    if (top <= middle) pick = i;
  });
  return pick;
}

// Context the page may supply. Everything else (who, role, version, browser,
// environment) is added on the server.
export const CLIENT_CONTEXT_KEYS = ["screen", "viewport", "quote_source", "quote_heading"] as const;
export const SERVER_CONTEXT_KEYS = ["app_version", "code_version", "environment", "browser"] as const;

export type ClientContext = Partial<Record<(typeof CLIENT_CONTEXT_KEYS)[number], string>>;

export function sanitizeClientContext(input: unknown): ClientContext {
  const out: ClientContext = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  const src = input as Record<string, unknown>;
  const size = /^\d{1,5}x\d{1,5}$/;
  if (typeof src.screen === "string" && size.test(src.screen)) out.screen = src.screen;
  if (typeof src.viewport === "string" && size.test(src.viewport)) out.viewport = src.viewport;
  if (src.quote_source === "pointed" || src.quote_source === "selected") out.quote_source = src.quote_source;
  if (typeof src.quote_heading === "string" && src.quote_heading.trim()) out.quote_heading = clip(src.quote_heading, 200);
  return out;
}

// Short browser description from a user agent: "Chrome 131 on macOS".
export function describeBrowser(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s) return "Unknown browser";
  let name = "Unknown browser";
  let m: RegExpMatchArray | null;
  if ((m = s.match(/Edg(?:e|A|iOS)?\/(\d+)/))) name = `Edge ${m[1]}`;
  else if ((m = s.match(/SamsungBrowser\/(\d+)/))) name = `Samsung Internet ${m[1]}`;
  else if ((m = s.match(/(?:OPR|Opera)\/(\d+)/))) name = `Opera ${m[1]}`;
  else if ((m = s.match(/(?:Firefox|FxiOS)\/(\d+)/))) name = `Firefox ${m[1]}`;
  else if ((m = s.match(/(?:Chrome|CriOS)\/(\d+)/))) name = `Chrome ${m[1]}`;
  else if ((m = s.match(/Version\/(\d+)(?:\.\d+)*.*Safari/))) name = `Safari ${m[1]}`;
  else if (/Safari/.test(s)) name = "Safari";

  let os = "";
  if (/iPhone|iPod/.test(s)) os = "iPhone";
  else if (/iPad/.test(s)) os = "iPad";
  else if (/Android/.test(s)) os = "Android";
  else if (/CrOS/.test(s)) os = "ChromeOS";
  else if (/Mac OS X|Macintosh/.test(s)) os = "macOS";
  else if (/Windows/.test(s)) os = "Windows";
  else if (/Linux/.test(s)) os = "Linux";

  return clip(os ? `${name} on ${os}` : name, 120);
}

// "live" for production, "staging" for preview deploys (which point at the
// staging database), "local" otherwise.
export function environmentName(vercelEnv: string | undefined): string {
  if (vercelEnv === "production") return "live";
  if (vercelEnv === "preview") return "staging";
  return "local";
}

// Dates are shown in Infinity's time zone on both server and browser, so a
// server render and the browser agree.
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---- CSV ---------------------------------------------------------------------

// One CSV cell. Quoted when needed; a leading = + - @ (or tab / carriage
// return) is neutralized so a spreadsheet never runs request text as a formula.
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const CSV_COLUMNS = [
  "Created", "Kind", "Status", "Where", "From", "Email", "Role", "Organization",
  "Page title", "Page link", "Section", "Quoted text", "Request",
  "Answer", "Answered by", "Answered at", "Forwarded by", "Forwarded at",
  "Version", "Code version", "Environment", "Screen", "Browser", "ID",
] as const;

export function requestsToCsv(rows: HelpRequestRow[], origin: string): string {
  const lines = [CSV_COLUMNS.map(csvCell).join(",")];
  for (const r of rows) {
    const href = pageHref(r.page_path, r.page_query);
    const ctx = r.context ?? {};
    lines.push([
      formatWhen(r.created_at), kindLabel(r.kind), statusLabel(r.status), locationLabel(r),
      r.sender_name, r.sender_email, ROLE_LABELS[r.sender_role] ?? r.sender_role, r.organization,
      r.page_title, href ? origin + href : "", r.section ?? "The whole page", r.quote, r.body,
      r.response, r.answered_by_name, formatWhen(r.answered_at), r.forwarded_by_name, formatWhen(r.forwarded_at),
      ctx.app_version, ctx.code_version, ctx.environment, ctx.screen, ctx.browser, r.id,
    ].map(csvCell).join(","));
  }
  // Leading byte order mark so Excel reads the file as UTF-8.
  return "﻿" + lines.join("\r\n") + "\r\n";
}
