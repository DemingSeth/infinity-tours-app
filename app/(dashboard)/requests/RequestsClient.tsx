"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { BRAND } from "@/lib/helpers";
import {
  HELP_STATUSES, ROLE_LABELS, formatWhen, kindLabel, locationLabel, pageHref, statusLabel,
  type HelpFilter, type HelpRequestRow, type HelpRole, type HelpStatus,
} from "@/lib/help/shared";
import { CRM_PROJECTS_URL } from "@/lib/help/crmFormat";
import { answerHelpRequest, forwardHelpRequest } from "./actions";

export type RequestsTab = "mine" | "team" | "support";

const TAB_LABELS: Record<RequestsTab, string> = {
  mine: "My requests",
  team: "Infinity Tours",
  support: "Support inbox",
};

const FILTERS: { id: HelpFilter; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "finished", label: "Finished" },
  { id: "all", label: "All" },
];

const STATUS_TINT: Record<HelpStatus, { bg: string; fg: string }> = {
  new: { bg: "var(--sky-bg)", fg: "var(--sky-text)" },
  looking: { bg: "var(--amber-bg)", fg: "var(--amber-text)" },
  planned: { bg: "var(--indigo-bg)", fg: "var(--indigo-text)" },
  building: { bg: "var(--purple-bg)", fg: "var(--purple-text)" },
  done: { bg: "var(--green-bg)", fg: "var(--green-text)" },
  not_doing: { bg: "var(--surface-3)", fg: "var(--muted)" },
  duplicate: { bg: "var(--surface-3)", fg: "var(--muted)" },
};

function hrefFor(tab: RequestsTab, filter: HelpFilter) {
  const p = new URLSearchParams();
  if (tab !== "mine") p.set("tab", tab);
  if (filter !== "open") p.set("filter", filter);
  const q = p.toString();
  return q ? `/requests?${q}` : "/requests";
}

export default function RequestsClient({
  role, viewerId, tabs, tab, filter, counts, rows, loadError, crmSyncNote,
}: {
  role: HelpRole;
  viewerId: string;
  tabs: RequestsTab[];
  tab: RequestsTab;
  filter: HelpFilter;
  counts: Partial<Record<RequestsTab, number>>;
  rows: HelpRequestRow[];
  loadError: string | null;
  crmSyncNote: string | null;
}) {
  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontFamily: "'Fjalla One', Georgia, sans-serif", fontSize: 26, fontWeight: 400, color: "var(--ink)", margin: 0, letterSpacing: -0.5 }}>
            Requests
          </h1>
          <p style={{ color: "var(--muted)", fontSize: 13, margin: "4px 0 0" }}>
            Bugs, questions and change requests sent with the Help button.
          </p>
        </div>
        {(tab === "team" || tab === "support") && (
          <a
            href={`/requests/export?tab=${tab}&filter=${filter}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: BRAND.blue, textDecoration: "none" }}
          >
            <Download size={14} /> Download as a spreadsheet
          </a>
        )}
      </div>

      {/* Tabs */}
      <div role="tablist" style={{ display: "flex", gap: 1, borderBottom: "2px solid var(--surface-3)", marginBottom: 14, overflowX: "auto" }}>
        {tabs.map(t => {
          const on = t === tab;
          const n = counts[t] ?? 0;
          return (
            <Link
              key={t}
              role="tab"
              aria-selected={on}
              href={hrefFor(t, filter)}
              style={{
                display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", fontSize: 13, fontWeight: 600,
                textDecoration: "none", whiteSpace: "nowrap", marginBottom: -2,
                color: on ? "var(--ink)" : "var(--muted-2)",
                borderBottom: on ? "2px solid var(--ink)" : "2px solid transparent",
              }}
            >
              {TAB_LABELS[t]}
              {n > 0 && (
                <span style={{ background: "#f97316", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 700, padding: "1px 7px", lineHeight: 1.5 }}>
                  {n} new
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {FILTERS.map(f => {
          const on = f.id === filter;
          return (
            <Link
              key={f.id}
              href={hrefFor(tab, f.id)}
              style={{
                borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 600, textDecoration: "none",
                border: `1.5px solid ${on ? BRAND.blue : "var(--border)"}`,
                background: on ? BRAND.blue : "var(--surface)", color: on ? "#fff" : "var(--text)",
              }}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {loadError && <Notice tone="red">{loadError}</Notice>}
      {crmSyncNote && <Notice tone="amber">{crmSyncNote}</Notice>}

      {rows.length === 0 && !loadError ? (
        <div style={{ background: "var(--surface-2)", border: "2px dashed var(--border)", borderRadius: 12, padding: "36px 20px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
          {filter === "open" ? "Nothing open here." : "Nothing here yet."}
          {tab === "mine" && <> Use the <strong>Help</strong> button at the bottom right of any page to send one.</>}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {rows.map(r => <RequestCard key={r.id} row={r} role={role} viewerId={viewerId} tab={tab} />)}
        </div>
      )}
    </div>
  );
}

function RequestCard({ row, role, viewerId, tab }: { row: HelpRequestRow; role: HelpRole; viewerId: string; tab: RequestsTab }) {
  const href = pageHref(row.page_path, row.page_query);
  const ctx = row.context ?? {};
  const tint = STATUS_TINT[row.status] ?? STATUS_TINT.new;

  // Mirrors help_request_answer(): approvers answer team requests until they
  // are forwarded; support answers its own internal notes; everything else
  // that reached support is answered in the CRM.
  const canAnswer =
    (role === "gatekeeper" && row.route === "team" && !row.internal) ||
    (role === "support" && row.internal);
  const canForward = role === "gatekeeper" && row.route === "team" && !row.internal;
  const isCrmRow = row.route === "support" && !row.internal;

  const meta = [
    ctx.app_version ? `Version ${ctx.app_version}${ctx.code_version ? ` (${ctx.code_version})` : ""}` : null,
    ctx.screen ? `Screen ${ctx.screen}` : null,
    ctx.browser ? String(ctx.browser) : null,
    ctx.environment ? String(ctx.environment) : null,
  ].filter(Boolean).join(" · ");

  return (
    <article style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 12, padding: 16, boxShadow: "var(--shadow)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        <Pill bg="var(--surface-3)" fg="var(--ink)">{kindLabel(row.kind)}</Pill>
        <Pill bg={tint.bg} fg={tint.fg}>{statusLabel(row.status)}</Pill>
        <Pill bg={row.internal ? "var(--rose-bg)" : "var(--surface-2)"} fg={row.internal ? "var(--rose-text)" : "var(--text-2)"}>{locationLabel(row)}</Pill>
        <span style={{ marginLeft: "auto", color: "var(--muted-2)", fontSize: 12 }}>{formatWhen(row.created_at)}</span>
      </div>

      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
        {row.sender_id === viewerId && tab === "mine" ? "You sent this" : <>From <strong style={{ color: "var(--text)" }}>{row.sender_name}</strong>, {ROLE_LABELS[row.sender_role] ?? row.sender_role}</>}
        {tab === "support" && <> · {row.organization}</>}
      </div>

      <div style={{ fontSize: 13, marginBottom: 6 }}>
        <span style={{ color: "var(--muted)" }}>Page: </span>
        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{row.page_title || row.page_path}</span>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8, color: BRAND.blue, fontSize: 12, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 3 }}>
            Open this page <ExternalLink size={12} />
          </a>
        )}
      </div>
      <div style={{ fontSize: 13, marginBottom: 8 }}>
        <span style={{ color: "var(--muted)" }}>Section: </span>{row.section ?? "The whole page"}
      </div>

      {row.quote && (
        <blockquote style={{ margin: "0 0 10px", padding: "6px 10px", borderLeft: `3px solid ${BRAND.blue}`, background: "var(--surface-2)", borderRadius: 4, fontSize: 13, color: "var(--text-2)", wordBreak: "break-word" }}>
          <span style={{ fontWeight: 700 }}>{ctx.quote_source === "selected" ? "Selected: " : "Pointing at: "}</span>{row.quote}
        </blockquote>
      )}

      <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 14, color: "var(--text)", lineHeight: 1.5, marginBottom: 10 }}>{row.body}</div>

      {meta && <div style={{ fontSize: 11, color: "var(--muted-2)", marginBottom: 8 }}>{meta}</div>}

      {row.forwarded_by_name && (
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
          Sent to support by {row.forwarded_by_name}{row.forwarded_at ? `, ${formatWhen(row.forwarded_at)}` : ""}
        </div>
      )}

      {isCrmRow && role === "support" && (
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
          {row.crm_request_id ? (
            <>Filed in the CRM. Answer it there; the answer shows here for the sender. <a href={CRM_PROJECTS_URL} target="_blank" rel="noopener noreferrer" style={{ color: BRAND.blue, fontWeight: 600, textDecoration: "none" }}>Open the CRM</a></>
          ) : (
            <span style={{ color: "var(--amber-text)" }}>Not in the CRM yet. {row.crm_error ?? "It will be filed the next time this page loads."}</span>
          )}
        </div>
      )}

      {canAnswer ? (
        <AnswerForm row={row} canForward={canForward} />
      ) : row.response ? (
        <div style={{ background: "var(--green-bg-soft)", border: "1px solid var(--green-border)", borderRadius: 8, padding: "10px 12px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--green-text)", marginBottom: 4 }}>
            Answer from {row.answered_by_name ?? "the team"}{row.answered_at ? `, ${formatWhen(row.answered_at)}` : ""}
          </div>
          <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 13, color: "var(--text)" }}>{row.response}</div>
        </div>
      ) : null}
    </article>
  );
}

function AnswerForm({ row, canForward }: { row: HelpRequestRow; canForward: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<HelpStatus>(row.status);
  const [response, setResponse] = useState(row.response ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startRefresh] = useTransition();

  const dirty = status !== row.status || response.trim() !== (row.response ?? "");

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await answerHelpRequest(row.id, status, response);
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return; }
    setMsg({ ok: true, text: "Saved." });
    startRefresh(() => router.refresh());
  }

  async function forward() {
    if (!window.confirm("Send this request to AI Leverage support? After that, only support can change it.")) return;
    setBusy(true);
    setMsg(null);
    const res = await forwardHelpRequest(row.id);
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return; }
    startRefresh(() => router.refresh());
  }

  return (
    <div style={{ borderTop: "1px solid var(--border-soft)", paddingTop: 10, marginTop: 4 }}>
      {row.answered_by_name && row.answered_at && (
        <div style={{ fontSize: 11, color: "var(--muted-2)", marginBottom: 6 }}>Last answered by {row.answered_by_name}, {formatWhen(row.answered_at)}</div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
        <label htmlFor={`status-${row.id}`} style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>Status</label>
        <select
          id={`status-${row.id}`}
          value={status}
          onChange={e => setStatus(e.target.value as HelpStatus)}
          style={{ border: "1.5px solid var(--border)", borderRadius: 8, padding: "5px 8px", fontSize: 12, fontFamily: "inherit", color: "var(--text)", background: "var(--surface)" }}
        >
          {HELP_STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <textarea
        aria-label="Answer"
        value={response}
        onChange={e => setResponse(e.target.value)}
        placeholder="Write an answer the sender will see."
        rows={3}
        maxLength={10000}
        style={{ width: "100%", boxSizing: "border-box", border: "1.5px solid var(--border)", borderRadius: 8, padding: "7px 10px", fontSize: 13, fontFamily: "inherit", color: "var(--text)", background: "var(--surface)", resize: "vertical", lineHeight: 1.45 }}
      />
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={save} disabled={busy || !dirty} style={{ background: BRAND.blue, color: "#fff", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: 13, fontWeight: 700, cursor: busy || !dirty ? "default" : "pointer", opacity: busy || !dirty ? 0.6 : 1, fontFamily: "inherit" }}>
          Save
        </button>
        {canForward && (
          <button type="button" onClick={forward} disabled={busy} style={{ background: "var(--surface-3)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Send to support
          </button>
        )}
        {msg && <span role={msg.ok ? "status" : "alert"} style={{ fontSize: 12, color: msg.ok ? "var(--green-text)" : "var(--red-text)" }}>{msg.text}</span>}
      </div>
    </div>
  );
}

function Pill({ bg, fg, children }: { bg: string; fg: string; children: React.ReactNode }) {
  return (
    <span style={{ background: bg, color: fg, borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

function Notice({ tone, children }: { tone: "red" | "amber"; children: React.ReactNode }) {
  return (
    <div role="alert" style={{ background: `var(--${tone}-bg-soft)`, border: `1px solid var(--${tone}-border)`, color: `var(--${tone}-text)`, borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 12 }}>
      {children}
    </div>
  );
}
