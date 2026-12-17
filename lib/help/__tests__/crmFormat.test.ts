import { describe, expect, it } from "vitest";
import {
  CRM_ANSWER_NAME, appStatusFromCrm, crmDetails, crmEndpoints, crmKind, crmTitle, crmUpdateFor, crmUrgency,
} from "../crmFormat";
import type { HelpRequestRow } from "../shared";

const base: HelpRequestRow = {
  id: "8f1c2c1e-0000-4000-8000-000000000001", sender_id: "u1", sender_name: "Jenn Ainge", sender_email: "jenn@example.com",
  sender_role: "staff", organization: "Infinity Tours", kind: "wrong", body: "The total on Day 2 is off by one bus.",
  page_path: "/tour/1", page_query: "?tab=vendors", page_title: "Rigby HS Wind Ensemble", section: "Day 2: Broadway",
  quote: "Bus total: 3", context: { quote_source: "pointed", app_version: "0.1.0", code_version: "abc1234", environment: "live", screen: "1440x900", viewport: "1280x720", browser: "Chrome 131 on macOS" },
  route: "support", internal: false, status: "new", response: null, answered_by: null, answered_by_name: null, answered_at: null,
  forwarded_by: "u2", forwarded_by_name: "Amy Hill", forwarded_at: "2026-12-15T19:00:00Z", crm_request_id: null,
  crm_portal_user_id: null, crm_synced_at: null, crm_error: null, created_at: "2026-12-15T18:00:00Z", updated_at: "2026-12-15T19:00:00Z",
};

describe("crmEndpoints", () => {
  it("turns a portal link into the submit and list endpoints", () => {
    expect(crmEndpoints("https://crm.aileverageautomation.com/portal/AbC_123-xyzTOKEN")).toEqual({
      submit: "https://crm.aileverageautomation.com/api/portal/AbC_123-xyzTOKEN/request",
      list: "https://crm.aileverageautomation.com/api/portal/AbC_123-xyzTOKEN/requests",
    });
  });
  it("refuses anything else", () => {
    expect(crmEndpoints("https://evil.example/portal/AbC_123-xyzTOKEN")).toBeNull();
    expect(crmEndpoints("https://crm.aileverageautomation.com/portal/../admin")).toBeNull();
    expect(crmEndpoints("https://crm.aileverageautomation.com/portal/short")).toBeNull();
    expect(crmEndpoints(null)).toBeNull();
  });
});

describe("kind, urgency and title", () => {
  it("maps the five kinds onto the CRM's three", () => {
    expect(crmKind("bug")).toBe("bug");
    expect(crmKind("wrong")).toBe("bug");
    expect(crmKind("change")).toBe("change");
    expect(crmKind("idea")).toBe("change");
    expect(crmKind("question")).toBe("question");
    expect(crmUrgency("idea")).toBe("whenever");
    expect(crmUrgency("bug")).toBe("soon");
  });
  it("builds a title within the CRM's 200 characters", () => {
    expect(crmTitle(base)).toBe("Something's wrong: The total on Day 2 is off by one bus.");
    expect(crmTitle({ kind: "bug", body: "word ".repeat(100) }).length).toBeLessThanOrEqual(200);
  });
});

describe("crmDetails", () => {
  it("carries the request and where it came from", () => {
    const d = crmDetails(base, "https://infinity-tours-app.vercel.app");
    expect(d.startsWith("The total on Day 2 is off by one bus.")).toBe(true);
    expect(d).toContain("Page: Rigby HS Wind Ensemble https://infinity-tours-app.vercel.app/tour/1?tab=vendors");
    expect(d).toContain("Section: Day 2: Broadway");
    expect(d).toContain('Pointing at: "Bus total: 3"');
    expect(d).toContain("Sent by: Jenn Ainge (jenn@example.com), Team member");
    expect(d).toContain("Sent to support by: Amy Hill");
    expect(d).toContain("Version: 0.1.0 (abc1234), live");
    expect(d).toContain("Screen: screen 1440x900, window 1280x720");
    expect(d).toContain(`Tour app request: ${base.id}`);
  });
  it("stays within the CRM's 4,000 characters, shortening only the request text", () => {
    const d = crmDetails({ ...base, body: "x".repeat(9000) }, "https://infinity-tours-app.vercel.app");
    expect(d.length).toBeLessThanOrEqual(4000);
    expect(d).toContain("[Shortened here. The full text is in the tour app.]");
    expect(d).toContain(`Tour app request: ${base.id}`);
  });
  it("labels highlighted text as Selected", () => {
    const d = crmDetails({ ...base, context: { quote_source: "selected" } }, "https://x.test");
    expect(d).toContain('Selected: "Bus total: 3"');
  });
});

describe("reading the CRM back", () => {
  it("maps CRM statuses to the app's", () => {
    expect(appStatusFromCrm("acknowledged")).toBe("looking");
    expect(appStatusFromCrm("in_scope")).toBe("building");
    expect(appStatusFromCrm("change_order")).toBe("planned");
    expect(appStatusFromCrm("completed")).toBe("done");
    expect(appStatusFromCrm("declined")).toBe("not_doing");
    expect(appStatusFromCrm("mystery")).toBeNull();
  });
  it("updates status and answer when the CRM has moved on", () => {
    expect(crmUpdateFor(base, { id: "c1", status: "completed", response: " Fixed, live now. ", updatedAt: "2026-12-16T17:00:00Z" })).toEqual({
      status: "done",
      response: "Fixed, live now.",
      answered_by_name: CRM_ANSWER_NAME,
      answered_at: "2026-12-16T17:00:00Z",
    });
  });
  it("changes nothing when the CRM matches", () => {
    expect(crmUpdateFor(base, { id: "c1", status: "new", response: null, updatedAt: null })).toBeNull();
  });
  it("ignores a status it does not know", () => {
    expect(crmUpdateFor(base, { id: "c1", status: "mystery", response: "x", updatedAt: null })).toBeNull();
  });
});
