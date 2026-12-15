"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isItemConfirmed, BRAND, STATUSES, formatAgendaDate, expandStateName } from "@/lib/helpers";
import StatusPill from "@/components/shared/StatusPill";
import OverviewTab from "@/components/tour/OverviewTab";
import AgendaTab from "@/components/tour/AgendaTab";
import RosterTab from "@/components/tour/RosterTab";
import ConfirmationsTab from "@/components/tour/ConfirmationsTab";
import PostTripTab from "@/components/tour/PostTripTab";
import SettingsTab from "@/components/tour/SettingsTab";
import { canEditTour, type EditorViewer } from "@/lib/roles";

// Icon paths (subset used in tabs)
const ICONS: Record<string, string> = {
  map:      "M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4",
  users:    "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 11a4 4 0 100-8 4 4 0 000 8z",
  home:     "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
  flag:     "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7",
  note:     "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zm6.93-3c0-.36-.04-.72-.09-1.06l2.3-1.8-2.2-3.8-2.7 1.08A7 7 0 0014 5.43V2.7h-4v2.73a7 7 0 00-2.24 1.27L5.07 5.62 2.87 9.42l2.3 1.8C5.04 11.58 5 11.78 5 12s.04.42.07.62L2.87 14.42l2.2 3.8 2.69-1.08A7 7 0 0010 18.57V21h4v-2.43a7 7 0 002.24-1.27l2.69 1.08 2.2-3.8-2.3-1.8c.05-.34.1-.7.1-1.08z",
  check:    "M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z",
};

const I = ({ n, s = 13 }: { n: string; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d={ICONS[n] ?? ""} />
  </svg>
);

// Roster is hidden for now (September 2026, Amy): groups are not using it and
// it confused consultants. The tab's code and data are untouched; add this
// entry back to bring it back.
const TABS = [
  { id: "agenda",   label: "Itinerary", icon: "map"      },
  { id: "vendors",  label: "Confirmations", icon: "check" },
  { id: "post",     label: "Post-Trip", icon: "note"     },
  { id: "overview", label: "Overview",  icon: "home"     },
  { id: "settings", label: "Settings",  icon: "settings" },
];

// The open tab lives in the address (?tab= one of the ids in TABS) so a link, a
// refresh or a Help request reopens the same tab (December 2026).
function isTabId(v: unknown): v is string {
  return typeof v === "string" && TABS.some(t => t.id === v);
}

interface Props {
  initialTab?: string | null;
  tour: any;
  initialMembers: any[];
  initialDays: any[];
  initialPostTrip: any;
  initialPostTripReview: any;
  initialGeneralFeedback: any[];
  currentUserId: string;
  viewerIsAdmin: boolean;
  viewer: EditorViewer;
}

export default function TourDetailClient({ initialTab, tour: initialTour, initialMembers, initialDays, initialPostTrip, initialPostTripReview, initialGeneralFeedback, currentUserId, viewerIsAdmin, viewer }: Props) {
  const router = useRouter();
  const [tour, setTour] = useState(initialTour);
  const [members, setMembers] = useState(initialMembers);
  const [days, setDays] = useState(initialDays);
  const [tab, setTabState] = useState(isTabId(initialTab) ? initialTab : "agenda");
  // Switching tabs updates the address in place (no navigation, no reload).
  function setTab(id: string) {
    setTabState(id);
    const url = new URL(window.location.href);
    if (id === "agenda") url.searchParams.delete("tab");
    else url.searchParams.set("tab", id);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }
  const [saving, setSaving] = useState(false);
  const [cascadePrompt, setCascadePrompt] = useState<{ newStartDate: string; dayCount: number } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameVal, setNameVal] = useState("");

  // "Owner" here means "may edit": the creator, an admin, or a staff member
  // listed on the tour as a Tour Host / Consultant (mirrors the RLS policies).
  // Every child still receives it as isOwner, which is the edit gate they use.
  const isOwner = canEditTour(tour, viewer);
  // Set when a persona is newly activated in Settings → shows a review banner on Itinerary.
  const [addedPersona, setAddedPersona] = useState<string | null>(null);

  // Count itinerary items with no linked confirmation — surfaced on the
  // Confirmations tab label so consultants see outstanding work at a glance.
  // Count only genuinely outstanding items: no confirmation linked AND not
  // marked "no confirmation required".
  const unconfirmedCount = days.reduce(
    (n, d) => n + d.agenda_items.filter((i: any) => !isItemConfirmed(i) && !i.confirmation_not_required).length,
    0,
  );

  async function handleTourChange(rawPatch: Record<string, any>) {
    // Date columns refuse "" (a cleared date input). Send null instead, whichever
    // screen the patch came from.
    const patch = { ...rawPatch };
    for (const k of ["start_date", "end_date"]) if (k in patch && !patch[k]) patch[k] = null;
    const prevStartDate = tour.start_date;
    const prevTour = tour;
    const optimistic = { ...tour, ...patch };
    setTour(optimistic);
    setSaving(true);
    const supabase = createClient();
    // Inspect the response — never optimistically "succeed". A bad column or an
    // RLS denial returns an error (or zero rows) that must surface, otherwise the
    // UI looks saved while nothing persists. `.select()` lets us catch both.
    const { data, error } = await supabase.from("tours").update(patch).eq("id", tour.id).select();
    setSaving(false);

    if (error || !data || data.length === 0) {
      console.error("[tours.update] save failed", { tourId: tour.id, patch, data, error });
      setTour(prevTour); // roll back so the host can see it did NOT save
      if (typeof window !== "undefined") {
        window.alert(`Could not save changes: ${error?.message ?? "no row updated (permission?)"}`);
      }
      return;
    }

    // Reconcile with the persisted row, preserving the joined tour_hosts relation
    // (which the bare update row does not include).
    setTour((t: any) => ({ ...t, ...data[0] }));

    if ("start_date" in patch && patch.start_date && patch.start_date !== prevStartDate && days.length > 0) {
      setCascadePrompt({ newStartDate: patch.start_date, dayCount: days.length });
    }
  }

  // Phone lives on the tour_hosts row, not the tour. The host edits their own
  // profile phone inline from the Itinerary tab, so scope the write to their
  // own tour_hosts record (id === auth user id).
  async function handleHostPhoneChange(phone: string | null) {
    const prevTour = tour;
    setTour((t: any) => (t.tour_hosts ? { ...t, tour_hosts: { ...t.tour_hosts, phone } } : t));
    const supabase = createClient();
    const { data, error } = await supabase.from("tour_hosts").update({ phone }).eq("id", currentUserId).select("id");
    if (error || !data || data.length === 0) {
      console.error("[tour_hosts.phone] save failed", error);
      setTour(prevTour);
      window.alert(`Could not save your phone: ${error?.message ?? "no row updated (permission?)"}`);
    }
  }

  async function applyCascade(newStartDate: string) {
    const supabase = createClient();
    const startDate = new Date(newStartDate + "T12:00:00");
    const updates = days.map((day: any, i: number) => {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      return { id: day.id, date: formatAgendaDate(d) };
    });
    const results = await Promise.all(updates.map((u: { id: string; date: string }) =>
      supabase.from("agenda_days").update({ date: u.date }).eq("id", u.id).select("id")
    ));
    setCascadePrompt(null);
    const failed = results.filter(r => r.error || !r.data || r.data.length === 0);
    // Reflect only the days that actually saved, and say so if any did not.
    setDays((prev: any[]) => prev.map((day: any, i: number) => {
      const r = results[i];
      return r && !r.error && r.data && r.data.length > 0 ? { ...day, date: updates[i].date } : day;
    }));
    if (failed.length) {
      console.error("[agenda_days.cascade] some dates failed", failed.map(f => f.error));
      window.alert(`${failed.length} day date${failed.length === 1 ? "" : "s"} could not be updated: ${failed[0].error?.message ?? "no row updated (permission?)"}`);
    }
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 20 }}>
        <button
          onClick={() => router.push("/dashboard")}
          style={{ background: "var(--surface-3)", border: "none", borderRadius: 8, padding: "7px 13px", fontSize: 12, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600, marginTop: 3, flexShrink: 0 }}
        >
          Back
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {isOwner && editingName ? (
              <input
                value={nameVal}
                onChange={e => setNameVal(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && nameVal.trim()) { handleTourChange({ name: nameVal.trim() }); setEditingName(false); }
                  if (e.key === "Escape") setEditingName(false);
                }}
                onBlur={() => { if (nameVal.trim()) handleTourChange({ name: nameVal.trim() }); setEditingName(false); }}
                autoFocus
                style={{ fontFamily: "'Fjalla One', Georgia, sans-serif", fontSize: 22, fontWeight: 400, color: "var(--ink)", border: "none", borderBottom: `2px solid ${"var(--ink)"}`, outline: "none", background: "transparent", padding: "0 2px", minWidth: 200 }}
              />
            ) : (
              <h2
                data-help-title
                onClick={isOwner ? () => { setNameVal(tour.name); setEditingName(true); } : undefined}
                title={isOwner ? "Click to edit tour name" : undefined}
                style={{ fontFamily: "'Fjalla One', Georgia, sans-serif", fontSize: 22, fontWeight: 400, color: "var(--ink)", margin: 0, cursor: isOwner ? "text" : "default" }}
              >
                {tour.name}
              </h2>
            )}
            <StatusPill status={tour.status} />
            {saving && <span style={{ fontSize: 11, color: "var(--muted-2)" }}>Saving...</span>}
          </div>
          <div style={{ color: "var(--muted)", fontSize: 12, marginTop: 3 }}>
            {/* School/group name omitted (redundant with the title); state names spelled out in full. */}
            {[expandStateName(tour.destination), tour.dates].filter(Boolean).join(" · ")}
          </div>
        </div>
        {isOwner && (
          <select
            value={tour.status}
            onChange={e => handleTourChange({ status: e.target.value })}
            style={{ border: "1.5px solid var(--border)", borderRadius: 8, padding: "6px 10px", fontSize: 12, color: "var(--text)", fontFamily: "inherit", background: "var(--surface)", outline: "none", width: 140 }}
          >
            {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 1, borderBottom: "2px solid var(--surface-3)", marginBottom: 24, overflowX: "auto" }}>
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              display: "flex", alignItems: "center", gap: 5, padding: "9px 14px",
              fontSize: 12, fontWeight: 600, background: "none", border: "none", cursor: "pointer",
              color: tab === t.id ? "var(--ink)" : "var(--muted-2)",
              borderBottom: tab === t.id ? `2px solid ${"var(--ink)"}` : "2px solid transparent",
              marginBottom: -2, fontFamily: "inherit", whiteSpace: "nowrap", flexShrink: 0,
            }}
          >
            <I n={t.icon} />{t.label}
            {t.id === "vendors" && unconfirmedCount > 0 && (
              <span style={{ marginLeft: 2, background: "#f97316", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 700, padding: "1px 7px", lineHeight: 1.5 }}>
                {unconfirmedCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content. The wrapper names the tab for the Help panel's "Which
          part" list. */}
      <div data-help-section={`${TABS.find(t => t.id === tab)?.label ?? "Roster"} tab`}>
      {tab === "overview" && (
        <OverviewTab
          tour={tour}
          members={members}
          isOwner={isOwner}
          onChange={handleTourChange}
          saving={saving}
        />
      )}
      {tab === "agenda" && (
        <AgendaTab
          tour={tour}
          days={days}
          members={members}
          isOwner={isOwner}
          onDaysChange={setDays}
          onTourChange={handleTourChange}
          onSaveHostPhone={handleHostPhoneChange}
          recentlyAddedPersona={addedPersona}
          onDismissAddedPersona={() => setAddedPersona(null)}
          viewer={viewer}
        />
      )}
      {tab === "roster" && (
        <RosterTab
          tour={tour}
          members={members}
          isOwner={isOwner}
          viewerRole="coordinator"
          onMembersChange={setMembers}
        />
      )}
      {tab === "vendors" && (
        <ConfirmationsTab
          tourId={tour.id}
          days={days}
          onDaysChange={setDays}
          isOwner={isOwner}
        />
      )}
      {tab === "post" && (
        <PostTripTab
          tour={tour}
          days={days}
          initialPostTrip={initialPostTrip}
          initialReview={initialPostTripReview}
          generalFeedback={initialGeneralFeedback}
          currentUserId={currentUserId}
        />
      )}
      {tab === "settings" && (
        <SettingsTab
          tour={tour}
          isOwner={isOwner}
          viewerIsAdmin={viewerIsAdmin}
          currentUserId={currentUserId}
          onTourChange={handleTourChange}
          onPersonaAdded={key => setAddedPersona(key)}
          saving={saving}
        />
      )}
      </div>

      {cascadePrompt && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "var(--surface)", borderRadius: 16, padding: 24, maxWidth: 420, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,.2)" }}>
            <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 17, fontWeight: 400, color: "var(--ink)", marginBottom: 10 }}>
              Update Itinerary Dates?
            </div>
            <p style={{ fontSize: 13, color: "var(--text-2)", margin: "0 0 18px", lineHeight: 1.6 }}>
              Would you like to update your itinerary day dates to match the new tour dates? This will reassign dates starting from <strong>{formatAgendaDate(new Date(cascadePrompt.newStartDate + "T12:00:00"))}</strong> across all <strong>{cascadePrompt.dayCount}</strong> existing day{cascadePrompt.dayCount !== 1 ? "s" : ""}.
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setCascadePrompt(null)}
                style={{ flex: 1, background: "var(--surface-3)", color: "var(--muted)", border: "1.5px solid var(--border)", borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
              >
                Keep Existing Dates
              </button>
              <button
                onClick={() => applyCascade(cascadePrompt.newStartDate)}
                style={{ flex: 1, background: BRAND.navy, color: "#fff", border: "none", borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
              >
                Update Itinerary Dates
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
