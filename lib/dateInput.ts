// ─── Date fields (December 2026, Linda) ──────────────────────────────────────
// Every date field in the app is a DatePicker or DateRangePicker
// (components/shared/DatePicker.tsx): type a date or pick it from a calendar.
// Values are ISO "YYYY-MM-DD" strings, the same as a DATE column and an
// <input type="date">. These helpers are the pure parts, kept here so they can
// be unit tested.

const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad2 = (n: number) => String(n).padStart(2, "0");

// A local Date at noon (avoids time zone drift) for a valid y/m/d, else null.
function mk(y: number, m: number, d: number): Date | null {
  const x = new Date(y, m, d, 12, 0, 0);
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null;
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fromISODate(value: string | null | undefined): Date | null {
  const m = (value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? mk(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

// "Apr 14, 2027"
export function formatShortDate(iso: string | null | undefined): string {
  const d = fromISODate(iso);
  return d ? `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : "";
}

// Read what someone typed into a date field. Returns an ISO date, "" for an
// empty field, or null when it cannot be read (the field then reverts).
// Accepts "4/14/27", "4/14/2027", "4-14-2027", "2027-04-14", "Apr 14 2027",
// "April 14th, 2027", "Wed, Apr 14, 2027", "14 Apr 2027", and a date with no
// year ("Apr 14", "4/14"), which takes the year of `ref` (the field's other
// date, or today), moving to the next year when that lands well in the past.
export function parseTypedDate(raw: string, ref: Date = new Date()): string | null {
  let t = raw.trim().toLowerCase();
  if (!t) return "";
  t = t.replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/\./g, " ").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  // Drop a leading weekday ("wed apr 14 2027").
  t = t.replace(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s+/, "");

  const fullYear = (y: string) => (y.length <= 2 ? 2000 + parseInt(y, 10) : parseInt(y, 10));
  const noYear = (m: number, d: number): Date | null => {
    const floor = new Date(ref.getTime() - 60 * 86400000);
    const first = mk(ref.getFullYear(), m, d);
    if (!first) return mk(ref.getFullYear() + 1, m, d); // Feb 29 only exists in some years
    return first < floor ? mk(ref.getFullYear() + 1, m, d) : first;
  };

  let d: Date | null = null;
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    d = mk(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  } else if ((m = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/))) {
    d = m[3] ? mk(fullYear(m[3]), Number(m[1]) - 1, Number(m[2])) : noYear(Number(m[1]) - 1, Number(m[2]));
  } else if ((m = t.match(/^([a-z]+)\s*(\d{1,2})(?:\s+(\d{4}))?$/))) {
    const mo = MONTH_KEYS.indexOf(m[1].slice(0, 3));
    if (mo >= 0) d = m[3] ? mk(Number(m[3]), mo, Number(m[2])) : noYear(mo, Number(m[2]));
  } else if ((m = t.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/))) {
    const mo = MONTH_KEYS.indexOf(m[2].slice(0, 3));
    if (mo >= 0) d = m[3] ? mk(Number(m[3]), mo, Number(m[1])) : noYear(mo, Number(m[1]));
  }
  return d ? toISODate(d) : null;
}

// The tour's Dates label from a picked range, in the style hosts already use:
//   "Apr 14-18, 2027", "Mar 30-Apr 2, 2027", "Dec 28, 2026-Jan 2, 2027",
//   "Apr 14, 2027" for a one-day tour. "" when there is no start.
// parseTourDateText in lib/helpers.ts reads every one of these back.
export function formatTourDates(startIso: string | null | undefined, endIso: string | null | undefined): string {
  const s = fromISODate(startIso);
  if (!s) return "";
  const e = fromISODate(endIso) ?? s;
  const mon = (d: Date) => MONTH_SHORT[d.getMonth()];
  if (e <= s) return `${mon(s)} ${s.getDate()}, ${s.getFullYear()}`;
  if (s.getFullYear() !== e.getFullYear()) {
    return `${mon(s)} ${s.getDate()}, ${s.getFullYear()}-${mon(e)} ${e.getDate()}, ${e.getFullYear()}`;
  }
  if (s.getMonth() !== e.getMonth()) {
    return `${mon(s)} ${s.getDate()}-${mon(e)} ${e.getDate()}, ${e.getFullYear()}`;
  }
  return `${mon(s)} ${s.getDate()}-${e.getDate()}, ${e.getFullYear()}`;
}

// Whole days from a to b (b minus a), ignoring the time of day.
export function daysBetween(aIso: string, bIso: string): number {
  const a = fromISODate(aIso), b = fromISODate(bIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

// The 6 x 7 grid of days a month view shows, Sunday first. Days outside the
// month are included (shown dimmed) so every week row is full.
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1, 12, 0, 0);
  const start = new Date(year, month, 1 - first.getDay(), 12, 0, 0);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0));
}
