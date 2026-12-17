import { describe, expect, it } from "vitest";
import {
  clip, csvCell, describeBrowser, environmentName, isSafePagePath, isSafeQuery, joinNames, locationLabel,
  pageHref, pickDefaultSection, requestsToCsv, sanitizeClientContext, statusesForFilter, whereItGoes,
  type HelpRequestRow,
} from "../shared";

describe("isSafePagePath", () => {
  it("accepts app paths", () => {
    expect(isSafePagePath("/")).toBe(true);
    expect(isSafePagePath("/tour/7d9c2659-2031-431d-8c7e-c77f18ade9f5")).toBe(true);
  });
  it("refuses anything that is not a same-site path", () => {
    expect(isSafePagePath("tour/abc")).toBe(false);
    expect(isSafePagePath("//evil.example")).toBe(false);
    expect(isSafePagePath("/\\evil.example")).toBe(false);
    expect(isSafePagePath("https://evil.example/")).toBe(false);
    expect(isSafePagePath("/a b")).toBe(false);
    expect(isSafePagePath("/a\nb")).toBe(false);
    expect(isSafePagePath("")).toBe(false);
    expect(isSafePagePath(null)).toBe(false);
    expect(isSafePagePath("/" + "a".repeat(2000))).toBe(false);
  });
});

describe("isSafeQuery and pageHref", () => {
  it("only keeps a query that starts with ? and has no spaces", () => {
    expect(isSafeQuery("?tab=vendors")).toBe(true);
    expect(isSafeQuery("tab=vendors")).toBe(false);
    expect(isSafeQuery("?a=b c")).toBe(false);
  });
  it("rebuilds the link, dropping a bad query and refusing a bad path", () => {
    expect(pageHref("/tour/1", "?tab=post")).toBe("/tour/1?tab=post");
    expect(pageHref("/tour/1", "tab=post")).toBe("/tour/1");
    expect(pageHref("/tour/1", null)).toBe("/tour/1");
    expect(pageHref("//evil.example", "?x=1")).toBeNull();
  });
});

describe("clip", () => {
  it("collapses whitespace and leaves short text alone", () => {
    expect(clip("  Day 2:\n  Broadway  ", 50)).toBe("Day 2: Broadway");
  });
  it("cuts at a word break and marks the cut", () => {
    const out = clip("The save button on the itinerary does nothing at all today", 30);
    expect(out.length).toBeLessThanOrEqual(30);
    expect(out.endsWith("...")).toBe(true);
    expect(out).toBe("The save button on the...");
  });
  it("handles empty input", () => {
    expect(clip(null, 10)).toBe("");
  });
});

describe("pickDefaultSection", () => {
  it("picks the last section that starts at or above the middle", () => {
    expect(pickDefaultSection([10, 200, 380, 900], 400)).toBe(2);
  });
  it("returns -1 (the whole page) when every section is below the middle", () => {
    expect(pickDefaultSection([500, 900], 400)).toBe(-1);
    expect(pickDefaultSection([], 400)).toBe(-1);
  });
  it("counts sections scrolled above the screen", () => {
    expect(pickDefaultSection([-800, -20, 700], 400)).toBe(1);
  });
});

describe("sanitizeClientContext", () => {
  it("keeps only the keys the page may supply, in the expected shape", () => {
    expect(sanitizeClientContext({
      screen: "1440x900",
      viewport: "1280x720",
      quote_source: "pointed",
      quote_heading: "  Day 2  ",
      app_version: "9.9.9",
      sender_id: "someone else",
      environment: "live",
    })).toEqual({ screen: "1440x900", viewport: "1280x720", quote_source: "pointed", quote_heading: "Day 2" });
  });
  it("drops malformed values", () => {
    expect(sanitizeClientContext({ screen: "big", quote_source: "typed", quote_heading: 5 })).toEqual({});
    expect(sanitizeClientContext(["screen"])).toEqual({});
    expect(sanitizeClientContext(null)).toEqual({});
  });
  it("clips a long heading", () => {
    expect(sanitizeClientContext({ quote_heading: "x ".repeat(300) }).quote_heading!.length).toBeLessThanOrEqual(200);
  });
});

describe("describeBrowser", () => {
  it("names common browsers and systems", () => {
    expect(describeBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"))
      .toBe("Chrome 131 on macOS");
    expect(describeBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"))
      .toBe("Safari 18 on iPhone");
    expect(describeBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"))
      .toBe("Edge 131 on Windows");
    expect(describeBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0"))
      .toBe("Firefox 133 on Windows");
    expect(describeBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1"))
      .toBe("Chrome 131 on iPhone");
    expect(describeBrowser("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36"))
      .toBe("Samsung Internet 26 on Android");
  });
  it("copes with nothing", () => {
    expect(describeBrowser(null)).toBe("Unknown browser");
  });
});

describe("environmentName", () => {
  it("maps Vercel environments", () => {
    expect(environmentName("production")).toBe("live");
    expect(environmentName("preview")).toBe("staging");
    expect(environmentName(undefined)).toBe("local");
  });
});

describe("whereItGoes", () => {
  it("names the approvers for staff", () => {
    expect(whereItGoes("staff", ["Amy Hill", "Greta Crockett", "Mike Crockett"]))
      .toBe("Goes to Amy, Greta and Mike first. They can answer it or pass it to support.");
  });
  it("has a fallback when there are no approvers", () => {
    expect(whereItGoes("staff", [])).toMatch(/your team's approvers/);
  });
  it("tells approvers and support where theirs go", () => {
    expect(whereItGoes("gatekeeper", ["Amy Hill"])).toBe("Goes straight to AI Leverage support.");
    expect(whereItGoes("support", [])).toMatch(/internal note/);
  });
  it("joins names", () => {
    expect(joinNames(["Mike"])).toBe("Mike");
    expect(joinNames(["Mike", "Greta"])).toBe("Mike and Greta");
  });
});

describe("filters and labels", () => {
  it("splits open and finished statuses", () => {
    expect(statusesForFilter("open")).toEqual(["new", "looking", "planned", "building"]);
    expect(statusesForFilter("finished")).toEqual(["done", "not_doing", "duplicate"]);
    expect(statusesForFilter("all")).toBeNull();
  });
  it("labels where a request is", () => {
    expect(locationLabel({ route: "team", internal: false })).toBe("With the Infinity team");
    expect(locationLabel({ route: "support", internal: false })).toBe("With support");
    expect(locationLabel({ route: "support", internal: true })).toBe("Internal note");
  });
});

describe("CSV", () => {
  it("quotes cells that need it", () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(42)).toBe("42");
  });
  it("never lets a cell run as a spreadsheet formula", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+1 801")).toBe("'+1 801");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("@sum")).toBe("'@sum");
  });
  it("writes one row per request with a link back to the page", () => {
    const row: HelpRequestRow = {
      id: "r1", sender_id: "u1", sender_name: "Jenn Ainge", sender_email: "jenn@example.com", sender_role: "staff",
      organization: "Infinity Tours", kind: "bug", body: "Save does nothing", page_path: "/tour/1", page_query: "?tab=vendors",
      page_title: "Rigby HS", section: "Day 2", quote: null, context: { app_version: "0.1.0", environment: "live" },
      route: "team", internal: false, status: "new", response: null, answered_by: null, answered_by_name: null,
      answered_at: null, forwarded_by: null, forwarded_by_name: null, forwarded_at: null, crm_request_id: null,
      crm_portal_user_id: null, crm_synced_at: null, crm_error: null, created_at: "2026-12-15T19:00:00Z", updated_at: "2026-12-15T19:00:00Z",
    };
    const csv = requestsToCsv([row], "https://infinity-tours-app.vercel.app");
    const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith("Created,Kind,Status,Where,From")).toBe(true);
    expect(lines[1]).toContain("https://infinity-tours-app.vercel.app/tour/1?tab=vendors");
    expect(lines[1]).toContain("Dec 15, 2026");
    expect(lines[1]).toContain("With the Infinity team");
  });
});
