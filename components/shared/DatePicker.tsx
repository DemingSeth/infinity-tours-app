"use client";

// ─── Date fields (December 2026, Linda) ──────────────────────────────────────
// Every date in the app is picked here: type it ("4/14/27", "Apr 14", "April
// 14th, 2027") or open the calendar and click it.
//
// DatePicker is one date. DateRangePicker is two (Depart / Return), like an
// airline ticket: click the first date, then the last, and the days between
// fill in. Values are ISO "YYYY-MM-DD" strings ("" when blank), the same as a
// DATE column.
//
// The calendar floats above the page (a portal with fixed position), so it is
// never cut off by a scrolling modal or form.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BRAND } from "@/lib/helpers";
import { daysBetween, formatShortDate, formatTourDates, fromISODate, monthGrid, parseTypedDate, toISODate } from "@/lib/dateInput";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_WIDTH = 272;

type Tone = "light" | "dark";

const boxStyle = (tone: Tone): React.CSSProperties => tone === "dark"
  ? { display: "flex", alignItems: "center", border: "1.5px solid rgba(255,255,255,.4)", borderRadius: 6, background: "rgba(255,255,255,.15)", minWidth: 0 }
  : { display: "flex", alignItems: "center", border: "1.5px solid var(--border)", borderRadius: 8, background: "var(--surface)", minWidth: 0, width: "100%", boxSizing: "border-box" };

const textStyle = (tone: Tone): React.CSSProperties => ({
  flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", boxShadow: "none",
  fontSize: tone === "dark" ? 12 : 13, fontFamily: "inherit", color: tone === "dark" ? "#fff" : "var(--text)",
  padding: tone === "dark" ? "3px 6px" : "7px 11px",
});

const iconBtn: React.CSSProperties = { background: "none", border: "none", cursor: "pointer", padding: 2, display: "flex", alignItems: "center" };

// ─── Floating calendar shell ─────────────────────────────────────────────────

function useFloatingPosition(anchor: React.RefObject<HTMLElement | null>, pop: React.RefObject<HTMLElement | null>, open: boolean) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current, p = pop.current;
      if (!a) return;
      const r = a.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = p?.offsetWidth ?? MONTH_WIDTH, h = p?.offsetHeight ?? 340;
      const left = Math.max(8, Math.min(r.left, vw - 8 - w));
      // Below the field, or above it when there is no room below.
      let top = r.bottom + 6;
      if (top + h > vh - 8 && r.top - 6 - h >= 8) top = r.top - 6 - h;
      if (top + h > vh - 8) top = Math.max(8, vh - 8 - h);
      setPos({ top, left });
    };
    place();
    // A second pass once the calendar has its real size.
    const raf = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, pop]);
  return pos;
}

// Closes on a tap or click outside both the field and the calendar.
function useOutsideClose(refs: React.RefObject<HTMLElement | null>[], open: boolean, onClose: () => void) {
  const cb = useRef(onClose);
  useEffect(() => { cb.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const handler = (e: PointerEvent) => {
      const t = e.target as Node;
      if (refs.some(r => r.current?.contains(t))) return;
      cb.current();
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

function Popover({ popRef, pos, children, label }: {
  popRef: React.RefObject<HTMLDivElement | null>; pos: { top: number; left: number } | null; children: React.ReactNode; label: string;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={label}
      className="date-cal"
      // Keep focus in the text field while clicking days, so a click does not
      // count as leaving the field.
      onMouseDown={e => e.preventDefault()}
      style={{
        position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, visibility: pos ? "visible" : "hidden",
        zIndex: 2000, background: "var(--surface)", color: "var(--text)", borderRadius: 12,
        boxShadow: "0 8px 32px rgba(0,0,0,.18)", border: "1.5px solid var(--border)", padding: 12,
        maxWidth: "calc(100vw - 16px)", boxSizing: "border-box",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

// ─── One month of days ───────────────────────────────────────────────────────

interface DayState { selected: boolean; rangeStart: boolean; rangeEnd: boolean; inRange: boolean }

function Month({ year, month, dayState, onPick, onHover, prev, next }: {
  year: number; month: number;
  dayState: (iso: string) => DayState;
  onPick: (iso: string) => void;
  onHover?: (iso: string | null) => void;
  prev?: () => void; next?: () => void;
}) {
  const todayIso = toISODate(new Date());
  const navBtn: React.CSSProperties = { ...iconBtn, padding: 4, borderRadius: 6, color: "var(--ink)" };
  return (
    <div className="date-cal-month" style={{ width: MONTH_WIDTH - 24, maxWidth: "100%" }} onMouseLeave={() => onHover?.(null)}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6, minHeight: 28 }}>
        {prev ? <button type="button" aria-label="Previous month" className="date-cal-nav" onClick={prev} style={navBtn}><ChevronLeft size={16} /></button> : <span style={{ width: 24 }} />}
        <span style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 14, color: "var(--ink)" }}>
          {MONTH_NAMES[month]} {year}
        </span>
        {next ? <button type="button" aria-label="Next month" className="date-cal-nav" onClick={next} style={navBtn}><ChevronRight size={16} /></button> : <span style={{ width: 24 }} />}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 2 }}>
        {WEEKDAYS.map(w => (
          <div key={w} style={{ fontSize: 10, fontWeight: 700, color: "var(--muted-2)", textAlign: "center", padding: "2px 0 4px", textTransform: "uppercase", letterSpacing: 0.5 }}>{w}</div>
        ))}
        {monthGrid(year, month).map(d => {
          const iso = toISODate(d);
          if (d.getMonth() !== month) return <div key={iso} />;
          const s = dayState(iso);
          const edge = s.selected || s.rangeStart || s.rangeEnd;
          // The band behind a range: full width between the ends, half width
          // at each end so the ends read as the caps of one bar.
          const band = s.inRange || (s.rangeStart && !s.rangeEnd) || (s.rangeEnd && !s.rangeStart);
          const bandStyle: React.CSSProperties | undefined = band ? {
            background: "rgba(87,132,230,.18)",
            marginLeft: s.rangeStart ? "50%" : 0,
            marginRight: s.rangeEnd ? "50%" : 0,
          } : undefined;
          return (
            <div key={iso} style={{ position: "relative", display: "flex", justifyContent: "center" }}>
              {bandStyle && <div aria-hidden style={{ position: "absolute", inset: "2px 0", ...bandStyle }} />}
              <button
                type="button"
                className="date-cal-day"
                aria-label={formatShortDate(iso)}
                aria-pressed={edge}
                onClick={() => onPick(iso)}
                onMouseEnter={() => onHover?.(iso)}
                style={{
                  position: "relative", width: 34, height: 32, borderRadius: 8, border: "none", cursor: "pointer",
                  fontFamily: "inherit", fontSize: 13, fontWeight: edge ? 700 : 500,
                  background: edge ? BRAND.navy : "transparent",
                  color: edge ? "#fff" : "var(--text)",
                  boxShadow: iso === todayIso && !edge ? `inset 0 0 0 1.5px ${BRAND.blue}` : "none",
                }}
              >
                {d.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const footerBtn = (primary: boolean): React.CSSProperties => ({
  background: primary ? BRAND.navy : "transparent", color: primary ? "#fff" : "var(--muted)",
  border: primary ? "none" : "1.5px solid var(--border)", borderRadius: 7, padding: "5px 14px",
  fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
});

// ─── DatePicker: one date ────────────────────────────────────────────────────

export function DatePicker({
  value, onChange, placeholder = "Pick a date", ariaLabel, autoFocus, tone = "light", refDate, allowClear = true,
  onEnter, onEscape, style,
}: {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  tone?: Tone;
  // A date with no year typed ("Apr 14") lands near this one (else today), and
  // the calendar opens on its month when the field is blank.
  refDate?: string | null;
  allowClear?: boolean;
  // Enter in the field, after the typed date is read. For inline editors that
  // save on Enter.
  onEnter?: (iso: string) => void;
  onEscape?: () => void;
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(formatShortDate(value));
  const anchor = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const seed = () => fromISODate(value) ?? fromISODate(refDate) ?? new Date();
  const [view, setView] = useState(() => ({ y: seed().getFullYear(), m: seed().getMonth() }));
  const pos = useFloatingPosition(anchor, pop, open);

  // Show the new date when the value changes from outside.
  const [shown, setShown] = useState(value);
  if (shown !== value) { setShown(value); setText(formatShortDate(value)); }

  // Read the typed text. Returns the date now in the field.
  function commit(): string {
    const parsed = parseTypedDate(text, fromISODate(refDate) ?? new Date());
    if (parsed === null || (parsed === "" && !allowClear)) { setText(formatShortDate(value)); return value; }
    setText(formatShortDate(parsed));
    if (parsed !== value) onChange(parsed);
    return parsed;
  }

  function openCal() {
    const d = seed();
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setOpen(true);
  }

  useOutsideClose([anchor, pop], open, () => { commit(); setOpen(false); });

  function pick(iso: string) {
    setText(formatShortDate(iso));
    onChange(iso);
    setOpen(false);
  }

  const step = (n: number) => setView(v => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const dark = tone === "dark";

  return (
    <div ref={anchor} className="date-picker" style={{ position: "relative", minWidth: 0, ...(dark ? {} : { width: "100%" }), ...style }}>
      <div className={dark ? undefined : "date-picker-box"} style={boxStyle(tone)}>
        <input
          className="date-picker-input"
          value={text}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder}
          autoFocus={autoFocus}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") { e.preventDefault(); const v = commit(); setOpen(false); onEnter?.(v); }
            else if (e.key === "Escape") { setText(formatShortDate(value)); if (open) setOpen(false); else onEscape?.(); }
            else if (e.key === "ArrowDown" && !open) { e.preventDefault(); openCal(); }
          }}
          onBlur={() => { if (!open) commit(); }}
          style={{ ...textStyle(tone), ...(dark ? { width: 104 } : {}) }}
        />
        <span style={{ display: "inline-flex", alignItems: "center", gap: 2, flexShrink: 0, paddingRight: dark ? 4 : 8 }}>
          {allowClear && !dark && (text || value) && (
            <button type="button" title="Clear date" className="date-picker-btn" onClick={() => { setText(""); onChange(""); setOpen(false); }}
              style={{ ...iconBtn, color: "var(--muted-2)" }}>
              <X size={13} />
            </button>
          )}
          <button type="button" title="Pick from calendar" aria-label="Open calendar" className="date-picker-btn"
            onClick={() => (open ? setOpen(false) : openCal())}
            style={{ ...iconBtn, color: dark ? "#fff" : open ? "var(--ink)" : "var(--muted-2)" }}>
            <CalendarDays size={14} />
          </button>
        </span>
      </div>
      {open && (
        <Popover popRef={pop} pos={pos} label="Choose a date">
          <Month
            year={view.y} month={view.m}
            dayState={iso => ({ selected: iso === value, rangeStart: false, rangeEnd: false, inRange: false })}
            onPick={pick}
            prev={() => step(-1)} next={() => step(1)}
          />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid var(--surface-3)", marginTop: 8, paddingTop: 8 }}>
            <button type="button" className="date-cal-foot" style={footerBtn(false)} onClick={() => pick(toISODate(new Date()))}>Today</button>
            {allowClear && value && (
              <button type="button" className="date-cal-foot" style={footerBtn(false)} onClick={() => { setText(""); onChange(""); setOpen(false); }}>Clear</button>
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}

// ─── DateRangePicker: first and last date ────────────────────────────────────

export function DateRangePicker({
  start, end, onChange, startLabel = "Depart", endLabel = "Return", compact = false, allowClear = true, ariaLabel = "Dates",
}: {
  start: string;
  end: string;
  onChange: (range: { start: string; end: string }) => void;
  startLabel?: string;
  endLabel?: string;
  // One line with the labels as placeholders (for filter bars). Otherwise each
  // half shows its label above the date, like an airline ticket.
  compact?: boolean;
  allowClear?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<"start" | "end">("start");
  const [hover, setHover] = useState<string | null>(null);
  const [startText, setStartText] = useState(formatShortDate(start));
  const [endText, setEndText] = useState(formatShortDate(end));
  const [twoMonths, setTwoMonths] = useState(true);
  const anchor = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  const seed = () => fromISODate(start) ?? fromISODate(end) ?? new Date();
  const [view, setView] = useState(() => ({ y: seed().getFullYear(), m: seed().getMonth() }));
  const pos = useFloatingPosition(anchor, pop, open);

  // Show the new dates when they change from outside.
  const [shown, setShown] = useState({ start, end });
  if (shown.start !== start || shown.end !== end) {
    if (shown.start !== start) setStartText(formatShortDate(start));
    if (shown.end !== end) setEndText(formatShortDate(end));
    setShown({ start, end });
  }

  function emit(s: string, e: string) {
    if (s !== start || e !== end) onChange({ start: s, end: e });
  }

  // Set when a day is clicked, so the blur that follows (focus moving to the
  // other half) does not re-read the old typed text over the pick.
  const justPicked = useRef(false);

  // Read what was typed in one half. A last date before the first swaps them.
  // Text that still shows the current date is left alone.
  function commit(which: "start" | "end") {
    if (justPicked.current) { justPicked.current = false; return; }
    if (which === "start" && startText === formatShortDate(start)) return;
    if (which === "end" && endText === formatShortDate(end)) return;
    if (which === "start") {
      const p = parseTypedDate(startText, fromISODate(end) ?? new Date());
      if (p === null || (p === "" && !allowClear)) { setStartText(formatShortDate(start)); return; }
      setStartText(formatShortDate(p));
      if (p && end && p > end) emit(end, p);
      else emit(p, p ? end : allowClear ? "" : end);
    } else {
      const p = parseTypedDate(endText, fromISODate(start) ?? new Date());
      if (p === null || (p === "" && !allowClear)) { setEndText(formatShortDate(end)); return; }
      setEndText(formatShortDate(p));
      if (p && start && p < start) emit(p, start);
      else emit(start, p);
    }
  }

  function openCal(which: "start" | "end") {
    const d = (which === "end" ? fromISODate(end) ?? fromISODate(start) : fromISODate(start)) ?? new Date();
    // When showing two months, show the end's month second if it is the next one.
    setTwoMonths(window.innerWidth >= 640);
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setActive(which);
    setOpen(true);
  }

  useOutsideClose([anchor, pop], open, () => { justPicked.current = false; commit("start"); commit("end"); setOpen(false); setHover(null); });

  function pick(iso: string) {
    if (active === "start" || !start || iso < start) {
      justPicked.current = document.activeElement === startInput.current;
      // New first date. Keep the last date when it still comes after it.
      emit(iso, end && end >= iso ? end : "");
      setActive("end");
      endInput.current?.focus();
      return;
    }
    emit(start, iso);
    setActive("start");
    setOpen(false);
    setHover(null);
  }

  // Preview the range while choosing the last date.
  const previewEnd = open && active === "end" && start && hover && hover >= start ? hover : end;
  const dayState = (iso: string): DayState => {
    const s = start, e = previewEnd;
    const rangeStart = !!s && iso === s;
    const rangeEnd = !!s && !!e && iso === e;
    return {
      selected: rangeStart || (iso === end && !!end),
      rangeStart: rangeStart && !!e && e !== s,
      rangeEnd: rangeEnd && e !== s,
      inRange: !!s && !!e && iso > s && iso < e,
    };
  };

  const step = (n: number) => setView(v => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const second = new Date(view.y, view.m + 1, 1);
  const nights = start && end ? daysBetween(start, end) : 0;
  const summary = start ? `${formatTourDates(start, end || start)}${end ? ` · ${nights + 1} day${nights ? "s" : ""}` : ""}` : "";

  const half = (which: "start" | "end") => {
    const isStart = which === "start";
    const label = isStart ? startLabel : endLabel;
    const highlighted = open && active === which;
    return (
      <div
        style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", padding: compact ? 0 : "4px 0 3px", cursor: "text", borderRadius: 7, background: highlighted ? "rgba(87,132,230,.10)" : "transparent" }}
        onClick={() => { (isStart ? startInput : endInput).current?.focus(); }}
      >
        {!compact && (
          <span style={{ fontSize: 10, fontWeight: 700, color: highlighted ? BRAND.blue : "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8, padding: "0 11px" }}>{label}</span>
        )}
        <input
          ref={isStart ? startInput : endInput}
          className="date-picker-input"
          value={isStart ? startText : endText}
          placeholder={compact ? label : "Add date"}
          aria-label={`${ariaLabel}: ${label}`}
          onChange={e => (isStart ? setStartText : setEndText)(e.target.value)}
          onFocus={() => { if (!open) openCal(which); else setActive(which); }}
          onKeyDown={e => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(which);
              if (isStart) endInput.current?.focus(); else { setOpen(false); (e.target as HTMLInputElement).blur(); }
            } else if (e.key === "Escape") {
              setStartText(formatShortDate(start)); setEndText(formatShortDate(end)); setOpen(false);
            }
          }}
          onBlur={() => commit(which)}
          style={{ ...textStyle("light"), padding: compact ? "7px 11px" : "1px 11px 2px", fontWeight: compact ? 400 : 600 }}
        />
      </div>
    );
  };

  return (
    <div ref={anchor} className="date-picker date-range-picker" style={{ position: "relative", width: "100%", minWidth: 0 }}>
      <div className="date-picker-box" style={{ ...boxStyle("light"), gap: 0, padding: compact ? 0 : 2 }}>
        {half("start")}
        <span aria-hidden style={{ width: 1, alignSelf: "stretch", margin: "6px 0", background: "var(--border)", flexShrink: 0 }} />
        {half("end")}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 2, flexShrink: 0, paddingRight: 8, paddingLeft: 4 }}>
          {allowClear && (start || end) && (
            <button type="button" title="Clear dates" className="date-picker-btn" onClick={() => { emit("", ""); setStartText(""); setEndText(""); setOpen(false); }}
              style={{ ...iconBtn, color: "var(--muted-2)" }}>
              <X size={13} />
            </button>
          )}
          <button type="button" title="Pick from calendar" aria-label="Open calendar" className="date-picker-btn"
            onClick={() => (open ? setOpen(false) : openCal(start && !end ? "end" : "start"))}
            style={{ ...iconBtn, color: open ? "var(--ink)" : "var(--muted-2)" }}>
            <CalendarDays size={14} />
          </button>
        </span>
      </div>
      {open && (
        <Popover popRef={pop} pos={pos} label={`Choose ${startLabel.toLowerCase()} and ${endLabel.toLowerCase()} dates`}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 8, textAlign: "center" }}>
            {active === "start" ? `Pick the ${startLabel.toLowerCase()} date` : `Pick the ${endLabel.toLowerCase()} date`}
          </div>
          <div style={{ display: "flex", gap: 20 }}>
            <Month year={view.y} month={view.m} dayState={dayState} onPick={pick} onHover={setHover} prev={() => step(-1)} next={twoMonths ? undefined : () => step(1)} />
            {twoMonths && (
              <Month year={second.getFullYear()} month={second.getMonth()} dayState={dayState} onPick={pick} onHover={setHover} next={() => step(1)} />
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, borderTop: "1px solid var(--surface-3)", marginTop: 8, paddingTop: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{summary}</span>
            <span style={{ display: "inline-flex", gap: 6 }}>
              {allowClear && (start || end) && (
                <button type="button" className="date-cal-foot" style={footerBtn(false)} onClick={() => { emit("", ""); setActive("start"); startInput.current?.focus(); }}>Clear</button>
              )}
              <button type="button" className="date-cal-foot" style={footerBtn(true)} onClick={() => { setOpen(false); setHover(null); }}>Done</button>
            </span>
          </div>
        </Popover>
      )}
    </div>
  );
}
