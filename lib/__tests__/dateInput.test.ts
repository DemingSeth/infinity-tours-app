import { describe, expect, it } from "vitest";
import { parseTypedDate, formatTourDates, monthGrid, daysBetween, formatShortDate } from "@/lib/dateInput";
import { parseTourDateText } from "@/lib/helpers";

const ref = new Date(2026, 11, 17, 12); // Dec 17, 2026

describe("parseTypedDate", () => {
  it.each([
    ["4/14/27", "2027-04-14"],
    ["4/14/2027", "2027-04-14"],
    ["04-14-2027", "2027-04-14"],
    ["2027-04-14", "2027-04-14"],
    ["Apr 14 2027", "2027-04-14"],
    ["April 14th, 2027", "2027-04-14"],
    ["Wed, Apr 14, 2027", "2027-04-14"],
    ["Nov. 16, 2026", "2026-11-16"],
    ["14 Apr 2027", "2027-04-14"],
    ["apr14", "2027-04-14"],
  ])("reads %s", (raw, iso) => {
    expect(parseTypedDate(raw, ref)).toBe(iso);
  });

  it("gives a date with no year the next one that is not well in the past", () => {
    expect(parseTypedDate("Apr 14", ref)).toBe("2027-04-14");
    expect(parseTypedDate("Dec 20", ref)).toBe("2026-12-20");
    expect(parseTypedDate("Nov 1", ref)).toBe("2026-11-01"); // within 60 days back
    expect(parseTypedDate("3/2", ref)).toBe("2027-03-02");
  });

  it("returns empty for an empty field and null for nonsense", () => {
    expect(parseTypedDate("  ", ref)).toBe("");
    expect(parseTypedDate("next tuesday", ref)).toBeNull();
    expect(parseTypedDate("2/30/2027", ref)).toBeNull();
    expect(parseTypedDate("13/1/2027", ref)).toBeNull();
  });
});

describe("formatTourDates", () => {
  it.each([
    ["2027-04-14", "2027-04-18", "Apr 14-18, 2027"],
    ["2027-03-30", "2027-04-02", "Mar 30-Apr 2, 2027"],
    ["2026-12-28", "2027-01-02", "Dec 28, 2026-Jan 2, 2027"],
    ["2027-04-14", "2027-04-14", "Apr 14, 2027"],
    ["2027-04-14", "", "Apr 14, 2027"],
    ["", "2027-04-14", ""],
  ])("%s to %s is %s", (s, e, label) => {
    expect(formatTourDates(s, e)).toBe(label);
  });

  it("writes labels the calendar parser reads back to the same dates", () => {
    for (const [s, e] of [["2027-04-14", "2027-04-18"], ["2027-03-30", "2027-04-02"], ["2026-12-28", "2027-01-02"], ["2027-04-14", "2027-04-14"]]) {
      const r = parseTourDateText(formatTourDates(s, e), ref)!;
      const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      expect([iso(r.start), iso(r.end)]).toEqual([s, e]);
    }
  });
});

describe("helpers", () => {
  it("builds a full Sunday-first month grid", () => {
    const g = monthGrid(2027, 3); // April 2027 starts on a Thursday
    expect(g).toHaveLength(42);
    expect(g[0].getDay()).toBe(0);
    expect(g[4].getDate()).toBe(1);
    expect(g[4].getMonth()).toBe(3);
  });
  it("counts days and formats a short date", () => {
    expect(daysBetween("2027-03-30", "2027-04-02")).toBe(3);
    expect(formatShortDate("2027-04-14")).toBe("Apr 14, 2027");
  });
});
