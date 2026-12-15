import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));

import { fileRequestInCrm, syncWithCrm } from "../crm";
import type { HelpRequestRow } from "../shared";

// A tiny in-memory stand-in for the service-role client: just the calls the
// CRM bridge makes (select by id, update with eq / is filters).
type Table = Record<string, Record<string, unknown>>;
function fakeAdmin(tables: Record<string, Table>) {
  function query(table: string) {
    const filters: [string, string, unknown][] = [];
    let patch: Record<string, unknown> | null = null;
    const rows = () => Object.values(tables[table] ?? {}).filter(r =>
      filters.every(([op, col, v]) => (op === "is" ? (r[col] ?? null) === v : r[col] === v)));
    const q = {
      select() { return q; },
      update(p: Record<string, unknown>) { patch = p; return q; },
      eq(col: string, v: unknown) { filters.push(["eq", col, v]); return q; },
      is(col: string, v: unknown) { filters.push(["is", col, v]); return q; },
      async maybeSingle() { return { data: rows()[0] ?? null, error: null }; },
      then(resolve: (v: unknown) => void) {
        if (patch) for (const r of rows()) Object.assign(r, patch);
        resolve({ data: null, error: null });
      },
    };
    return q;
  }
  return { from: query } as unknown as SupabaseClient;
}

const TOKEN_GATE = "GateToken_0123456789abcdef";
const TOKEN_AMY = "AmyToken_0123456789abcdef";

function row(over: Partial<HelpRequestRow>): HelpRequestRow {
  return {
    id: "req-1", sender_id: "u-jenn", sender_name: "Jenn Ainge", sender_email: "jenn@x.test", sender_role: "staff",
    organization: "Infinity Tours", kind: "bug", body: "Save does nothing", page_path: "/tour/1", page_query: null,
    page_title: "Rigby HS", section: null, quote: null, context: {}, route: "support", internal: false, status: "new",
    response: null, answered_by: null, answered_by_name: null, answered_at: null, forwarded_by: null, forwarded_by_name: null,
    forwarded_at: null, crm_request_id: null, crm_portal_user_id: null, crm_synced_at: null, crm_error: null,
    created_at: "2026-12-15T18:00:00Z", updated_at: "2026-12-15T18:00:00Z", ...over,
  };
}

function setup(reqs: HelpRequestRow[]) {
  const tables: Record<string, Table> = {
    help_requests: Object.fromEntries(reqs.map(r => [r.id, { ...r } as Record<string, unknown>])),
    help_portal_links: {
      "u-gate": { user_id: "u-gate", url: `https://crm.aileverageautomation.com/portal/${TOKEN_GATE}`, role: "approver" },
      "u-amy": { user_id: "u-amy", url: `https://crm.aileverageautomation.com/portal/${TOKEN_AMY}`, role: "approver" },
      "u-jenn": { user_id: "u-jenn", url: "https://crm.aileverageautomation.com/portal/JennToken_0123456789abcdef", role: "submitter" },
    },
  };
  return { admin: fakeAdmin(tables), tables };
}

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const okJson = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe("fileRequestInCrm", () => {
  it("files an approver's own request through their link and records the CRM id", async () => {
    const { admin, tables } = setup([row({ sender_id: "u-gate", sender_role: "gatekeeper", sender_name: "Test Gate", sender_email: "gate@x.test" })]);
    fetchMock.mockResolvedValue(okJson({ ok: true, id: "crm-1", status: "new" }));

    expect(await fileRequestInCrm(admin, "req-1", "https://app.test")).toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://crm.aileverageautomation.com/api/portal/${TOKEN_GATE}/request`);
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({ kind: "bug", urgency: "soon", title: "Bug: Save does nothing", name: "Test Gate", email: "gate@x.test" });
    expect(sent.details).toContain("Page: Rigby HS https://app.test/tour/1");
    const saved = tables.help_requests["req-1"];
    expect(saved.crm_request_id).toBe("crm-1");
    expect(saved.crm_portal_user_id).toBe("u-gate");
    expect(saved.crm_error).toBeNull();
  });

  it("files a forwarded request through the link of the approver who forwarded it, in the sender's name", async () => {
    const { admin, tables } = setup([row({ forwarded_by: "u-amy", forwarded_by_name: "Amy Hill" })]);
    fetchMock.mockResolvedValue(okJson({ ok: true, id: "crm-2", status: "new" }));
    await fileRequestInCrm(admin, "req-1", "https://app.test");
    expect(fetchMock.mock.calls[0][0]).toContain(TOKEN_AMY);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.name).toBe("Jenn Ainge");
    expect(sent.details).toContain("Sent to support by: Amy Hill");
    expect(tables.help_requests["req-1"].crm_portal_user_id).toBe("u-amy");
  });

  it("never uses a submitter's link, and records why", async () => {
    const { admin, tables } = setup([row({})]); // staff request, not forwarded
    expect(await fileRequestInCrm(admin, "req-1", "https://app.test")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(tables.help_requests["req-1"].crm_error).toMatch(/No approver portal link/);
  });

  it("leaves team requests, internal notes and already-filed requests alone", async () => {
    const { admin } = setup([
      row({ id: "a", route: "team" }),
      row({ id: "b", internal: true, sender_role: "support" }),
      row({ id: "c", sender_id: "u-gate", sender_role: "gatekeeper", crm_request_id: "crm-9" }),
    ]);
    for (const id of ["a", "b", "c"]) await fileRequestInCrm(admin, id, "https://app.test");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records a refusal from the CRM for a retry", async () => {
    const { admin, tables } = setup([row({ sender_id: "u-gate", sender_role: "gatekeeper" })]);
    fetchMock.mockResolvedValue(okJson({ ok: false, error: "rate_limited" }, 429));
    expect(await fileRequestInCrm(admin, "req-1", "https://app.test")).toBe(false);
    expect(tables.help_requests["req-1"].crm_request_id).toBeNull();
    expect(tables.help_requests["req-1"].crm_error).toBe("The CRM did not accept it (429, rate_limited). Will retry.");
  });

  it("records a network failure without throwing", async () => {
    const { admin, tables } = setup([row({ sender_id: "u-gate", sender_role: "gatekeeper" })]);
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await fileRequestInCrm(admin, "req-1", "https://app.test")).toBe(false);
    expect(tables.help_requests["req-1"].crm_error).toBe("Could not reach the CRM. Will retry.");
  });
});

describe("syncWithCrm", () => {
  it("reads status and answers back, once per approver link", async () => {
    const old = "2026-12-15T18:00:00Z";
    const { admin, tables } = setup([
      row({ id: "a", crm_request_id: "crm-a", crm_portal_user_id: "u-amy", crm_synced_at: old }),
      row({ id: "b", crm_request_id: "crm-b", crm_portal_user_id: "u-amy", crm_synced_at: old }),
    ]);
    fetchMock.mockResolvedValue(okJson({
      ok: true,
      requests: [
        { id: "crm-a", status: "completed", response: "Fixed, live now.", updatedAt: "2026-12-16T17:00:00Z" },
        { id: "crm-b", status: "new", response: null, updatedAt: null },
      ],
    }));
    const rows = Object.values(tables.help_requests) as unknown as HelpRequestRow[];
    expect(await syncWithCrm(admin, rows, "https://app.test")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`https://crm.aileverageautomation.com/api/portal/${TOKEN_AMY}/requests`);
    expect(tables.help_requests.a).toMatchObject({ status: "done", response: "Fixed, live now.", answered_by_name: "AI Leverage support", answered_at: "2026-12-16T17:00:00Z" });
    expect(tables.help_requests.b.status).toBe("new");
    expect(tables.help_requests.b.crm_synced_at).not.toBe(old);
  });

  it("skips rows checked in the last few seconds", async () => {
    const { admin, tables } = setup([row({ crm_request_id: "crm-a", crm_portal_user_id: "u-amy", crm_synced_at: new Date().toISOString() })]);
    await syncWithCrm(admin, Object.values(tables.help_requests) as unknown as HelpRequestRow[], "https://app.test");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries filing a request that never made it to the CRM", async () => {
    const { admin, tables } = setup([row({ sender_id: "u-gate", sender_role: "gatekeeper", crm_error: "Could not reach the CRM. Will retry." })]);
    fetchMock.mockResolvedValue(okJson({ ok: true, id: "crm-late", status: "new" }));
    await syncWithCrm(admin, Object.values(tables.help_requests) as unknown as HelpRequestRow[], "https://app.test");
    expect(tables.help_requests["req-1"]).toMatchObject({ crm_request_id: "crm-late", crm_error: null });
  });

  it("never touches internal notes or team requests", async () => {
    const { admin, tables } = setup([
      row({ id: "n", internal: true, crm_request_id: "crm-n", crm_portal_user_id: "u-amy" }),
      row({ id: "t", route: "team" }),
    ]);
    await syncWithCrm(admin, Object.values(tables.help_requests) as unknown as HelpRequestRow[], "https://app.test");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
