"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Crosshair, X } from "lucide-react";
import { BRAND } from "@/lib/helpers";
import {
  DEFAULT_PLACEHOLDER, HELP_KINDS, pickDefaultSection, whereItGoes,
  type HelpKind, type HelpRole,
} from "@/lib/help/shared";
import { describeElement, isInsideHelpUi, pageTitle, readSelection, scanSections, sectionAbove } from "@/lib/help/dom";
import type { HelpActionResult, SendHelpInput } from "@/app/(dashboard)/requests/actions";

// Help button and panel (December 2026). A round "Help" button fixed at the
// bottom right of every signed-in page. It records where the person was (page,
// address, section, what they pointed at or highlighted) so a request arrives
// with its context. Who sent it, their role and the app version are worked out
// on the server; routing is decided by the database (help_request_send).
//
// Everything the Help UI draws carries data-help-ui, so it never reads itself
// as part of the page and pointing mode lets its own controls work.

type Quote = { text: string; source: "pointed" | "selected"; heading?: string };
type Outline = { top: number; left: number; width: number; height: number } | null;

const WHOLE_PAGE = "";

export default function HelpWidget({
  role,
  gatekeeperNames,
  send,
}: {
  role: HelpRole;
  gatekeeperNames: string[];
  send: (input: SendHelpInput) => Promise<HelpActionResult<{ id: string; route: string; internal: boolean }>>;
}) {
  const [open, setOpen] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [outline, setOutline] = useState<Outline>(null);

  const [page, setPage] = useState({ path: "/", query: "", title: "" });
  const [sections, setSections] = useState<string[]>([]);
  const [section, setSection] = useState(WHOLE_PAGE);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [kind, setKind] = useState<HelpKind | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Read when the button is first pressed down: some browsers clear the
  // highlight on click.
  const pressedSelection = useRef<Quote | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Page, address and "Which part", read fresh each time the panel opens.
  const readPage = useCallback(() => {
    const found = scanSections();
    setPage({ path: window.location.pathname, query: window.location.search, title: pageTitle() });
    setSections(found.map(s => s.label));
    const idx = pickDefaultSection(found.map(s => s.el.getBoundingClientRect().top), window.innerHeight / 2);
    setSection(idx >= 0 ? found[idx].label : WHOLE_PAGE);
    return found;
  }, []);

  function captureSelection() {
    const sel = readSelection();
    pressedSelection.current = sel
      ? { text: sel.text, source: "selected", heading: sectionAbove(sel.node, scanSections()) }
      : null;
  }

  function openPanel() {
    if (open) { setOpen(false); return; }
    // Keyboard presses have no pointer down, so read the highlight here too.
    if (!pressedSelection.current) captureSelection();
    const found = readPage();
    const sel = pressedSelection.current;
    pressedSelection.current = null;
    if (sel) {
      setQuote(sel);
      if (sel.heading && found.some(s => s.label === sel.heading)) setSection(sel.heading);
    }
    if (sent) resetForm();
    setOpen(true);
  }

  function resetForm() {
    setKind(null);
    setBody("");
    setQuote(null);
    setError(null);
    setSent(false);
  }

  function closePanel() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  // Esc closes the panel; focus moves into it when it opens.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closePanel(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // ---- Pointing mode -----------------------------------------------------------

  function startPointing() {
    setOpen(false);
    setOutline(null);
    setPointing(true);
  }

  const finishPointing = useCallback((el: Element | null) => {
    setPointing(false);
    setOutline(null);
    if (el) {
      const found = scanSections();
      const heading = sectionAbove(el, found);
      setQuote({ text: describeElement(el), source: "pointed", heading });
      if (heading) setSection(heading);
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!pointing) return;
    const root = document.documentElement;
    root.classList.add("help-pointing");

    const target = (x: number, y: number): Element | null => {
      const el = document.elementFromPoint(x, y);
      return el && !isInsideHelpUi(el) ? el : null;
    };
    const onMove = (e: PointerEvent) => {
      const el = target(e.clientX, e.clientY);
      if (!el) { setOutline(null); return; }
      const r = el.getBoundingClientRect();
      setOutline({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    // Stop the page from reacting, in the capture phase, before any of its own
    // handlers run. Touch events are left alone so a tap still produces the
    // click that records the choice.
    const block = (e: Event) => {
      if (isInsideHelpUi(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const onClick = (e: MouseEvent) => {
      if (isInsideHelpUi(e.target)) return;
      block(e);
      finishPointing(target(e.clientX, e.clientY) ?? (e.target instanceof Element ? e.target : null));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setPointing(false);
      setOutline(null);
      setOpen(true);
    };

    const blocked = ["pointerdown", "pointerup", "mousedown", "mouseup", "dblclick", "auxclick", "contextmenu", "submit"];
    window.addEventListener("pointermove", onMove, true);
    blocked.forEach(t => window.addEventListener(t, block, { capture: true }));
    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      root.classList.remove("help-pointing");
      window.removeEventListener("pointermove", onMove, true);
      blocked.forEach(t => window.removeEventListener(t, block, { capture: true }));
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [pointing, finishPointing]);

  // ---- Sending -------------------------------------------------------------------

  async function handleSend() {
    if (sending) return;
    if (!kind) { setError("Pick what kind of request this is."); return; }
    if (body.trim().length < 3) { setError("Please tell us a little more about it."); return; }
    setSending(true);
    setError(null);
    try {
      const res = await send({
        kind,
        body,
        pagePath: page.path,
        pageQuery: page.query || null,
        pageTitle: page.title || null,
        section: section || null,
        quote: quote?.text ?? null,
        context: {
          screen: `${window.screen.width}x${window.screen.height}`,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          ...(quote ? { quote_source: quote.source } : {}),
          ...(quote?.heading ? { quote_heading: quote.heading } : {}),
        },
      });
      if (res.ok) setSent(true);
      else setError(res.error);
    } catch {
      setError("It could not be sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  function sendAnother() {
    resetForm();
    readPage();
  }

  const kindInfo = HELP_KINDS.find(k => k.id === kind);

  return (
    <>
      {!pointing && (
        <button
          ref={buttonRef}
          type="button"
          data-help-ui
          className="help-fab"
          aria-haspopup="dialog"
          aria-expanded={open}
          onPointerDown={captureSelection}
          onClick={openPanel}
          title="Report a problem, ask a question or request a change"
          style={{
            position: "fixed", right: 20, bottom: "calc(20px + env(safe-area-inset-bottom, 0px))", zIndex: 900,
            width: 56, height: 56, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.85)",
            background: BRAND.navy, color: "#fff", fontFamily: "inherit", fontSize: 14, fontWeight: 700,
            cursor: "pointer", boxShadow: "0 4px 14px rgba(11,25,87,0.35)", letterSpacing: 0.2,
          }}
        >
          Help
        </button>
      )}

      {pointing && (
        <>
          <div
            aria-hidden
            style={{
              position: "fixed", pointerEvents: "none", zIndex: 1190, borderRadius: 4,
              outline: `2px solid ${BRAND.blue}`, background: "rgba(87,132,230,0.12)",
              display: outline ? "block" : "none",
              top: outline?.top, left: outline?.left, width: outline?.width, height: outline?.height,
            }}
          />
          <div
            data-help-ui
            role="status"
            className="help-ui"
            style={{
              position: "fixed", top: "calc(12px + env(safe-area-inset-top, 0px))", left: "50%", transform: "translateX(-50%)",
              zIndex: 1200, background: BRAND.navy, color: "#fff", borderRadius: 999, padding: "8px 8px 8px 16px",
              display: "flex", alignItems: "center", gap: 12, fontSize: 13, fontWeight: 600,
              boxShadow: "0 6px 20px rgba(0,0,0,0.25)", maxWidth: "calc(100vw - 24px)",
            }}
          >
            <span>Click the part of the page you mean.</span>
            <button
              type="button"
              onClick={() => { setPointing(false); setOutline(null); setOpen(true); }}
              style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", color: "#fff", borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
            >
              Cancel
            </button>
          </div>
        </>
      )}

      {open && (
        <div
          ref={panelRef}
          data-help-ui
          role="dialog"
          aria-label="Help"
          tabIndex={-1}
          className="help-ui"
          style={{
            position: "fixed", right: 16, bottom: "calc(88px + env(safe-area-inset-bottom, 0px))", zIndex: 1100,
            width: "min(400px, calc(100vw - 32px))", maxHeight: "calc(100vh - 120px)", overflowY: "auto",
            background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)",
            borderRadius: 14, boxShadow: "var(--shadow-lg)", padding: 16, outline: "none", fontSize: 13,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <div style={{ fontFamily: "'Fjalla One', Georgia, sans-serif", fontSize: 18, color: "var(--ink)", letterSpacing: "0.02em" }}>
              Help and requests
            </div>
            <button type="button" onClick={closePanel} aria-label="Close" title="Close (Esc)" style={iconBtn}>
              <X size={16} />
            </button>
          </div>

          {sent ? (
            <div style={{ textAlign: "center", padding: "18px 4px 6px" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", marginBottom: 6 }}>Sent. Thank you.</div>
              <div style={{ color: "var(--muted)", marginBottom: 16 }}>{whereItGoes(role, gatekeeperNames)}</div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                <button type="button" onClick={sendAnother} style={secondaryBtn}>Send another</button>
                <Link href="/requests" onClick={() => setOpen(false)} style={{ ...primaryBtn, textDecoration: "none" }}>See my requests</Link>
              </div>
            </div>
          ) : (
            <>
              <Field label="This page">
                <div style={{ fontWeight: 600, color: "var(--ink)" }}>{page.title || "Untitled page"}</div>
                <div style={{ color: "var(--muted)", fontSize: 12, wordBreak: "break-all" }}>{page.path + page.query}</div>
              </Field>

              <Field label="Which part" htmlFor="help-section">
                <div style={{ display: "flex", gap: 8 }}>
                  <select id="help-section" value={section} onChange={e => setSection(e.target.value)} style={{ ...input, flex: 1, minWidth: 0 }}>
                    <option value={WHOLE_PAGE}>The whole page</option>
                    {sections.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={startPointing} style={{ ...secondaryBtn, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Crosshair size={14} /> Point at it
                  </button>
                </div>
              </Field>

              {quote && (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8, background: "var(--surface-2)", border: "1px solid var(--border-soft)", borderRadius: 8, padding: "8px 10px", marginBottom: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700, color: "var(--ink)" }}>{quote.source === "pointed" ? "Pointing at: " : "Selected: "}</span>
                    <span style={{ color: "var(--text-2)", wordBreak: "break-word" }}>{quote.text}</span>
                  </div>
                  <button type="button" onClick={() => setQuote(null)} aria-label="Clear" title="Clear" style={{ ...iconBtn, width: 22, height: 22 }}>
                    <X size={13} />
                  </button>
                </div>
              )}

              <Field label="What kind">
                <div role="radiogroup" aria-label="What kind" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {HELP_KINDS.map(k => {
                    const on = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        title={k.hint}
                        onClick={() => { setKind(k.id); setError(null); }}
                        style={{
                          borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                          border: `1.5px solid ${on ? BRAND.blue : "var(--border)"}`,
                          background: on ? BRAND.blue : "var(--surface)", color: on ? "#fff" : "var(--text)",
                        }}
                      >
                        {k.label}
                      </button>
                    );
                  })}
                </div>
                {kindInfo && <div style={{ color: "var(--muted)", fontSize: 12, marginTop: 5 }}>{kindInfo.hint}</div>}
              </Field>

              <Field label="Tell us about it" htmlFor="help-body">
                <textarea
                  id="help-body"
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  placeholder={kindInfo?.placeholder ?? DEFAULT_PLACEHOLDER}
                  rows={5}
                  maxLength={10000}
                  style={{ ...input, resize: "vertical", minHeight: 96, lineHeight: 1.45 }}
                />
              </Field>

              <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 12 }}>
                <strong style={{ color: "var(--text-2)" }}>Where it goes: </strong>{whereItGoes(role, gatekeeperNames)}
              </div>

              {error && (
                <div role="alert" style={{ background: "var(--red-bg-soft)", border: "1px solid var(--red-border)", color: "var(--red-text)", borderRadius: 8, padding: "8px 10px", marginBottom: 12 }}>
                  {error}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" onClick={closePanel} style={secondaryBtn}>Cancel</button>
                <button type="button" onClick={handleSend} disabled={sending} style={{ ...primaryBtn, opacity: sending ? 0.7 : 1 }}>
                  {sending ? "Sending..." : "Send"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label htmlFor={htmlFor} style={{ display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, color: "var(--muted-2)", marginBottom: 5 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const input: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", border: "1.5px solid var(--border)", borderRadius: 8, padding: "7px 10px",
  fontSize: 13, fontFamily: "inherit", color: "var(--text)", background: "var(--surface)", outline: "none",
};

const primaryBtn: React.CSSProperties = {
  background: BRAND.blue, color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px",
  fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center",
};

const secondaryBtn: React.CSSProperties = {
  background: "var(--surface-3)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px",
  fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
};

const iconBtn: React.CSSProperties = {
  width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  background: "transparent", border: "none", borderRadius: 6, color: "var(--muted)", cursor: "pointer", padding: 0,
};
