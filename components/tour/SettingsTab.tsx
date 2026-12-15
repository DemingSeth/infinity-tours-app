"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { BRAND, ROLES, DEFAULT_VISIBILITY, PERSONAS, activePersonaKeys, personaColors, personaLabel, BANNER_OVERLAY_GRADIENT, confirmationPersonaList } from "@/lib/helpers";
import { I, Field, Inp, Btn } from "@/components/tour/ui";
import FocalPointPicker from "@/components/tour/FocalPointPicker";
import BannerLibraryPicker from "@/components/tour/BannerLibraryPicker";
import BannerLibraryManager from "@/components/tour/BannerLibraryManager";
import SaveStatusBar from "@/components/shared/SaveStatusBar";
import type { TourRow, TourGroup, PersonnelRow } from "@/lib/types";
import { Tag, X, Plus } from "lucide-react";

const ROLES_TYPED = ROLES as Record<string, { label: string; color: string; bg: string }>;

// Transfer ownership (October 2026, Amy): when a different consultant takes
// over a tour, an admin moves the record to them. The new owner gets full
// edit rights and the tour moves to their My Tours. The previous owner keeps
// access only if they are still listed as a Tour Host or Tour Consultant.
// The database refuses an owner change from anyone but an admin.
function OwnershipTransfer({ tour }: { tour: TourRow }) {
  const [people, setPeople] = useState<PersonnelRow[]>([]);
  const [pick, setPick] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await createClient().rpc("list_personnel");
      if (active && Array.isArray(data)) setPeople(data as PersonnelRow[]);
    })();
    return () => { active = false; };
  }, []);

  // The tour page joins the owner's tour_hosts row onto the tour.
  const joinedOwner = (tour as TourRow & { tour_hosts?: { name?: string } | null }).tour_hosts?.name;
  const currentName = joinedOwner ?? people.find(p => p.id === tour.tour_host_id)?.name ?? "Unknown";
  const options = people.filter(p => p.id !== tour.tour_host_id).sort((a, b) => a.name.localeCompare(b.name));
  const target = options.find(p => p.id === pick);

  async function transfer() {
    if (!target) return;
    setBusy(true);
    const { error } = await createClient().rpc("admin_transfer_tour", { p_tour: tour.id, p_new_owner: target.id });
    setBusy(false);
    if (error) {
      window.alert(`Could not transfer the tour: ${error.message}`);
      return;
    }
    window.location.reload();
  }

  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
      <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>Tour Owner</div>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
        Owned by <strong style={{ color: "var(--text)" }}>{currentName}</strong>. When another consultant takes over this tour, transfer it to them: they get full edit rights and it moves to their My Tours. Admin only.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select value={pick} onChange={e => { setPick(e.target.value); setConfirming(false); }}
          style={{ padding: "8px 10px", borderRadius: 8, border: "1.5px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 13, fontFamily: "inherit", minWidth: 220 }}>
          <option value="">Choose the new owner</option>
          {options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {!confirming && (
          <button disabled={!target} onClick={() => setConfirming(true)}
            style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: target ? BRAND.navy : "var(--surface-3)", color: target ? "#fff" : "var(--muted)", fontSize: 13, fontWeight: 700, cursor: target ? "pointer" : "default", fontFamily: "inherit" }}>
            Transfer
          </button>
        )}
      </div>
      {confirming && target && (
        <div style={{ marginTop: 12, background: "var(--amber-bg)", color: "var(--amber-text)", borderRadius: 10, padding: "10px 12px", fontSize: 12, lineHeight: 1.6 }}>
          Transfer this tour from {currentName} to {target.name}? {currentName} keeps access only if listed as a Tour Host or Tour Consultant in Trip Information.
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button disabled={busy} onClick={transfer}
              style={{ padding: "6px 12px", borderRadius: 7, border: "none", background: BRAND.navy, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              {busy ? "Transferring..." : `Yes, transfer to ${target.name}`}
            </button>
            <button disabled={busy} onClick={() => setConfirming(false)}
              style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Multi-group tours (band, choir, drama, orchestra ...): define the groups
// here, then tag itinerary items with them. Untagged items apply to everyone;
// shared views get a group filter and share links can open to one group.
function GroupsConfig({ tour, isOwner, onTourChange }: {
  tour: TourRow; isOwner: boolean; onTourChange: (patch: Record<string, any>) => void;
}) {
  const groups: TourGroup[] = (tour.groups ?? []).filter(g => g && g.id);
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");

  function add() {
    const name = draft.trim();
    if (!name || !isOwner) return;
    if (groups.some(g => g.name.toLowerCase() === name.toLowerCase())) { setDraft(""); return; }
    onTourChange({ groups: [...groups, { id: crypto.randomUUID(), name }] });
    setDraft("");
  }
  function remove(id: string) {
    if (!isOwner) return;
    onTourChange({ groups: groups.filter(g => g.id !== id) });
  }
  function commitRename(id: string) {
    const name = renameVal.trim();
    if (name) onTourChange({ groups: groups.map(g => g.id === id ? { ...g, name } : g) });
    setRenaming(null);
  }

  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
      <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>Groups (multi-group tours)</div>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 14px", lineHeight: 1.6 }}>
        For tours with several departments traveling together (band, choir, drama, orchestra). Add the groups here, then mark any itinerary item with the group it applies to. Items with no group show for everyone. Viewers get a group filter on the shared itinerary, and Share Links can open to one group.
      </p>
      {isOwner && groups.length > 0 && (
        <p style={{ fontSize: 12, color: "var(--muted)", margin: "-6px 0 14px", lineHeight: 1.6 }}>
          To rename a group, double-click its name. Renaming keeps it on every item it is already on.
        </p>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {groups.length === 0 && <span style={{ fontSize: 12, color: "var(--muted-2)" }}>No groups yet. Single-group tours do not need any.</span>}
        {groups.map(g => (
          <span key={g.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: BRAND.blue + "18", color: BRAND.blue, border: `1.5px solid ${BRAND.blue}55`, borderRadius: 20, padding: "5px 6px 5px 12px", fontSize: 12, fontWeight: 700 }}>
            <Tag size={12} />
            {renaming === g.id ? (
              <input autoFocus value={renameVal} onChange={e => setRenameVal(e.target.value)}
                onBlur={() => commitRename(g.id)}
                onKeyDown={e => { if (e.key === "Enter") commitRename(g.id); if (e.key === "Escape") setRenaming(null); }}
                style={{ border: "none", outline: "none", background: "var(--surface)", borderRadius: 6, padding: "1px 6px", fontSize: 12, fontFamily: "inherit", color: "var(--text)", width: 120 }} />
            ) : (
              <span onDoubleClick={() => { if (isOwner) { setRenaming(g.id); setRenameVal(g.name); } }} title={isOwner ? "Double-click to rename" : undefined}>{g.name}</span>
            )}
            {isOwner && (
              <button type="button" title={`Remove ${g.name}`} onClick={() => remove(g.id)}
                style={{ background: "none", border: "none", cursor: "pointer", color: BRAND.blue, padding: 2, display: "flex" }}>
                <X size={12} strokeWidth={3} />
              </button>
            )}
          </span>
        ))}
      </div>
      {isOwner && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", maxWidth: 420 }}>
          <Inp value={draft} placeholder="Add a group (e.g. Band, Choir, Drama)" onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <Btn onClick={add} disabled={!draft.trim()}><Plus size={13} /> Add</Btn>
        </div>
      )}
    </div>
  );
}

function BannerUploader({ tour, isOwner, onTourChange }: {
  tour: TourRow; isOwner: boolean; onTourChange: (patch: Record<string, any>) => void;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState({ x: 50, y: 50 });

  const focusX = tour.banner_focus_x ?? 50;
  const focusY = tour.banner_focus_y ?? 50;

  // Apply a chosen library image (reset focus, open the focal adjuster) or clear it.
  function chooseImage(url: string | null) {
    if (url) {
      onTourChange({ banner_image_url: url, banner_focus_x: 50, banner_focus_y: 50 });
      setDraft({ x: 50, y: 50 });
      setAdjusting(true);
    } else {
      onTourChange({ banner_image_url: null });
      setAdjusting(false);
    }
  }

  function openAdjust() {
    setDraft({ x: focusX, y: focusY });
    setAdjusting(true);
  }

  function saveFocus() {
    onTourChange({ banner_focus_x: draft.x, banner_focus_y: draft.y });
    setAdjusting(false);
  }

  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
      <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>Banner Image</div>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
        Choose from the approved image library to show behind the itinerary header. Leave empty for the default navy header.
      </p>

      {/* Saved-state preview (header crop at the saved focal point) */}
      {tour.banner_image_url && !adjusting && (
        <div style={{ position: "relative", width: "100%", aspectRatio: "3 / 1", borderRadius: 10, overflow: "hidden", border: "1px solid var(--border)", background: "var(--surface-3)", marginBottom: 12 }}>
          <Image src={tour.banner_image_url} alt="Tour banner" fill sizes="(max-width: 720px) 100vw, 680px" style={{ objectFit: "cover", objectPosition: `${focusX}% ${focusY}%` }} />
          <div style={{ position: "absolute", inset: 0, background: BANNER_OVERLAY_GRADIENT }} />
        </div>
      )}

      {/* Focal point picker */}
      {tour.banner_image_url && adjusting && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
            Drag the focal point to the most important part of the photo. The header keeps this point visible when it crops. Aim a little high: the tour name and logo sit across the bottom of the banner.
          </div>
          <FocalPointPicker imageUrl={tour.banner_image_url} x={draft.x} y={draft.y} onChange={(x, y) => setDraft({ x, y })} />

          {/* Live header crop preview */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>Header preview</div>
            <div style={{ position: "relative", width: "100%", maxWidth: 420, aspectRatio: "3 / 1", borderRadius: 8, overflow: "hidden", border: "1px solid var(--border)", background: "var(--surface-3)" }}>
              <Image src={tour.banner_image_url} alt="Header preview" fill sizes="360px" style={{ objectFit: "cover", objectPosition: `${draft.x}% ${draft.y}%` }} />
              <div style={{ position: "absolute", inset: 0, background: BANNER_OVERLAY_GRADIENT }} />
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
            <Btn onClick={saveFocus} disabled={!isOwner}><I n="check" s={13} />Save Focus</Btn>
            <Btn variant="muted" onClick={() => setAdjusting(false)}>Cancel</Btn>
            <button
              type="button"
              onClick={() => setDraft({ x: 50, y: 50 })}
              style={{ background: "none", border: "none", color: "var(--sky-text)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}
            >
              Reset to Center
            </button>
            <span style={{ fontSize: 11, color: "var(--muted-2)" }}>Focus: {draft.x}% / {draft.y}%</span>
          </div>
        </div>
      )}

      {!adjusting && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Btn onClick={() => setPicking(true)} disabled={!isOwner}>
            {tour.banner_image_url ? "Change Banner Image" : "Choose Banner Image"}
          </Btn>
          {tour.banner_image_url && isOwner && (
            <Btn variant="muted" onClick={openAdjust}>Adjust Focus</Btn>
          )}
          {tour.banner_image_url && isOwner && (
            <Btn variant="muted" onClick={() => chooseImage(null)}>Remove Banner</Btn>
          )}
        </div>
      )}

      {picking && (
        <BannerLibraryPicker
          tourDestination={tour.destination}
          tourName={tour.name}
          currentUrl={tour.banner_image_url}
          onSelect={chooseImage}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

function PersonaConfig({ tour, isOwner, onTourChange, onPersonaAdded }: {
  tour: TourRow; isOwner: boolean; onTourChange: (patch: Record<string, any>) => void;
  onPersonaAdded: (key: string) => void;
}) {
  const active = activePersonaKeys(tour.active_personas);
  const labels = (tour.persona_labels || {}) as Record<string, string>;
  const [draft, setDraft] = useState<Record<string, string>>({ ...labels });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist the full label set (dropping blanks) so preview buttons / access
  // codes / badges everywhere update from tour.persona_labels.
  function persistDraft(d: Record<string, string>) {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(d)) { const t = v.trim(); if (t) next[k] = t; }
    onTourChange({ persona_labels: next });
  }
  // Debounce while typing, and flush immediately on blur (so a quick tab switch
  // can't lose an edit).
  function onLabelChange(key: string, value: string) {
    setDraft(prev => {
      const d = { ...prev, [key]: value };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => persistDraft(d), 400);
      return d;
    });
  }
  function onLabelBlur() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    persistDraft(draft);
  }

  function toggle(key: string) {
    const p = PERSONAS.find(x => x.key === key);
    if (!p || p.locked || !isOwner) return;
    const turningOn = !active.includes(key);
    const next = active.includes(key) ? active.filter(k => k !== key) : [...active, key];
    onTourChange({ active_personas: PERSONAS.filter(x => next.includes(x.key)).map(x => x.key) });
    if (turningOn) {
      // Add the persona key (default false) to every existing item, then prompt a review.
      // .then() is what actually sends the request (see deleteDayRow in AgendaTab).
      createClient().rpc("add_persona_visibility", { p_tour: tour.id, p_key: key })
        .then(({ error }) => { if (error) console.error("[add_persona_visibility] failed", error.message); });
      onPersonaAdded(key);
    }
  }

  return (
    <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
      <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>Participant Personas</div>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 14px", lineHeight: 1.6 }}>
        Choose which participant types are active for this tour. Active personas control the preview buttons, access codes, and labels shown to travelers. Customize any label (e.g. &ldquo;Choir Member&rdquo;).
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {PERSONAS.map(p => {
          const on = active.includes(p.key);
          return (
            <div key={p.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 10px", background: on ? "var(--surface-2)" : "var(--surface)", border: "1px solid var(--border-soft)", borderRadius: 9 }}>
              <input
                type="checkbox"
                checked={on}
                disabled={p.locked || !isOwner}
                onChange={() => toggle(p.key)}
                title={p.locked ? "Tour Host is always on" : undefined}
                style={{ accentColor: BRAND.navy, width: 16, height: 16, cursor: p.locked || !isOwner ? "default" : "pointer", flexShrink: 0 }}
              />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: personaColors(p.key).color, flexShrink: 0 }} title={`${p.default} color`} />
              <div style={{ width: 92, flexShrink: 0, fontSize: 12.5, fontWeight: 700, color: on ? "var(--ink)" : "var(--muted-2)" }}>
                {p.default}{p.locked && <span style={{ fontSize: 10, fontWeight: 600, color: "var(--muted-2)" }}> 🔒</span>}
              </div>
              <Inp
                value={draft[p.key] ?? ""}
                placeholder={`Label (default: ${p.default})`}
                onChange={e => onLabelChange(p.key, e.target.value)}
                onBlur={onLabelBlur}
                disabled={!isOwner}
                style={{ flex: 1, padding: "6px 10px", fontSize: 12 }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

const VIS_FIELDS = [
  { key: "detail",       label: "Detail / Notes" },
  { key: "address",      label: "Address" },
  { key: "mapLink",      label: "Google Maps Link" },
  { key: "contactName",  label: "Contact Name" },
  { key: "contactPhone", label: "Contact Phone" },
  { key: "contactEmail", label: "Contact Email" },
  { key: "cost",         label: "Cost" },
  { key: "costPaid",     label: "Paid / Unpaid Status" },
  { key: "driverNote",   label: "Driver Notes" },
  { key: "internalNote", label: "Internal Notes" },
];

const VIS_ROLES = ["teacher", "driver", "student"] as const;

interface Props {
  tour: TourRow;
  isOwner: boolean;
  viewerIsAdmin: boolean;
  currentUserId: string;
  onTourChange: (patch: Record<string, any>) => void;
  onPersonaAdded: (key: string) => void;
  // True while a tour write is in flight (drives the saved indicator).
  saving?: boolean;
}

export default function SettingsTab({ tour, isOwner, viewerIsAdmin, currentUserId, onTourChange, onPersonaAdded, saving = false }: Props) {
  // Read-only view of the fixed per-field defaults (lib/helpers DEFAULT_VISIBILITY).
  const vis = Object.fromEntries(VIS_ROLES.map(r => [r, { ...(DEFAULT_VISIBILITY as any)[r] }])) as Record<string, Record<string, boolean>>;

  const roomConfig = tour.room_config || { boysPerRoom: 4, girlsPerRoom: 4 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {isOwner && <SaveStatusBar saving={saving} />}

      {/* Manage Banner Library — admin only, above the chooser */}
      {viewerIsAdmin && (
        <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
          <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>Manage Banner Library</div>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
            Approved images that all tour hosts can choose from. Admin only.
          </p>
          <BannerLibraryManager currentHostId={currentUserId} />
        </div>
      )}

      {/* Personal tour (December 2026, Linda): only the owner sees this switch,
          and the database refuses the change from anyone else. */}
      {tour.tour_host_id === currentUserId && (
        <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
          <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Personal Tour</div>
          <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={tour.is_personal === true}
              onChange={() => onTourChange({ is_personal: !(tour.is_personal === true) })}
              style={{ accentColor: BRAND.navy, width: 16, height: 16, marginTop: 1, cursor: "pointer", flexShrink: 0 }}
            />
            <span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>This is a personal tour, not an Infinity tour</span>
              <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2, lineHeight: 1.6 }}>
                Only you can see or edit it, including in All Tours, the Overview and the calendar. Admins and anyone listed on it do not see it, and it stays out of the company totals. Share links and access codes still work for the people you send them to.
              </span>
            </span>
          </label>
        </div>
      )}

      {/* Tour Owner: admin only transfer to another consultant. A personal tour
          cannot be transferred. */}
      {viewerIsAdmin && !tour.is_personal && <OwnershipTransfer tour={tour} />}

      {/* Banner Image — choose from the library */}
      <BannerUploader tour={tour} isOwner={isOwner} onTourChange={onTourChange} />

      {/* Participant Personas */}
      <PersonaConfig tour={tour} isOwner={isOwner} onTourChange={onTourChange} onPersonaAdded={onPersonaAdded} />

      {/* Groups for multi-group tours */}
      <GroupsConfig tour={tour} isOwner={isOwner} onTourChange={onTourChange} />

      {/* Confirmation documents: the Tour Host always sees them; pick which
          other shared links do too (October 2026, was a Teacher-only switch). */}
      {(() => {
        const current = confirmationPersonaList(tour);
        const keys = activePersonaKeys(tour.active_personas).filter(k => k !== "tour_host");
        const toggle = (k: string) => {
          const next = current.includes(k) ? current.filter(x => x !== k) : [...current, k];
          onTourChange({ confirmation_personas: next, confirmations_teacher_visible: next.includes("teacher") });
        };
        return (
          <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
            <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Confirmations</div>
            <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
              Confirmation documents (flight, hotel and bus in Trip Information, plus the confirmations attached to itinerary items) always show to the Tour Host. Check anyone else who should be able to open them on their link.
            </p>
            {keys.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--muted-2)" }}>Turn on a participant persona above to share confirmations with it.</div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                {keys.map(k => (
                  <label key={k} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, color: "var(--text)", cursor: isOwner ? "pointer" : "default" }}>
                    <input type="checkbox" checked={current.includes(k)} disabled={!isOwner} onChange={() => toggle(k)}
                      style={{ accentColor: BRAND.navy, width: 15, height: 15 }} />
                    {personaLabel(k, tour.persona_labels)}
                  </label>
                ))}
              </div>
            )}
            <div style={{ fontSize: 11, color: "var(--muted-2)", marginTop: 10 }}>
              A custom Trip Information row also shares its documents with whoever that row is shown to.
            </div>
          </div>
        );
      })()}

      {/* Summary of Itinerary: which shared views show it (September 2026). */}
      {(() => {
        const current: string[] = Array.isArray(tour.summary_personas) ? tour.summary_personas : ["tour_host"];
        const keys = activePersonaKeys(tour.active_personas);
        const toggle = (k: string) => onTourChange({ summary_personas: current.includes(k) ? current.filter(x => x !== k) : [...current, k] });
        return (
          <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
            <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Summary of Itinerary</div>
            <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
              A read-only grid of each day&apos;s meals and morning, afternoon and evening activities, built from the itinerary. Staff always see it on the Itinerary tab. Choose which shared links and printouts also show it.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
              {keys.map(k => (
                <label key={k} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, color: "var(--text)", cursor: isOwner ? "pointer" : "default" }}>
                  <input type="checkbox" checked={current.includes(k)} disabled={!isOwner} onChange={() => toggle(k)}
                    style={{ accentColor: BRAND.navy, width: 15, height: 15 }} />
                  {personaLabel(k, tour.persona_labels)}
                </label>
              ))}
            </div>
          </div>
        );
      })()}

      {/* No traveling Tour Host: the teacher runs the trip, so every internal
          note goes on the Teacher view (September 2026, Amy). */}
      <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
        <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Internal Notes</div>
        <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
          Internal notes are shown to the Tour Host. A single note can also be shared with the Teacher from its &quot;Who sees this?&quot; option.
        </p>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: isOwner ? "pointer" : "default" }}>
          <input
            type="checkbox"
            checked={tour.internal_notes_teacher_visible === true}
            disabled={!isOwner}
            onChange={() => onTourChange({ internal_notes_teacher_visible: !(tour.internal_notes_teacher_visible === true) })}
            style={{ accentColor: BRAND.navy, width: 16, height: 16, marginTop: 1, cursor: isOwner ? "pointer" : "default", flexShrink: 0 }}
          />
          <span>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>No Tour Host traveling: show all internal notes on the Teacher view</span>
            <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
              Off by default. Turn on when the teacher is running the trip without a host, so they see every note without logging in. Students, chaperones and bus drivers still never see them.
            </span>
          </span>
        </label>
      </div>

      {/* Room & Bus Configuration */}
      <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
        <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Room &amp; Bus Configuration</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <Field label="Boys per Room" third>
            <Inp type="number" min={1} value={roomConfig.boysPerRoom}
              onChange={e => onTourChange({ room_config: { ...roomConfig, boysPerRoom: parseInt(e.target.value) || 1 } })}
              disabled={!isOwner} />
          </Field>
          <Field label="Girls per Room" third>
            <Inp type="number" min={1} value={roomConfig.girlsPerRoom}
              onChange={e => onTourChange({ room_config: { ...roomConfig, girlsPerRoom: parseInt(e.target.value) || 1 } })}
              disabled={!isOwner} />
          </Field>
          <Field label="Bus Capacity (seats)" third>
            <Inp type="number" min={1} value={tour.bus_capacity}
              onChange={e => onTourChange({ bus_capacity: parseInt(e.target.value) || 1 })}
              disabled={!isOwner} />
          </Field>
          <Field label="Company Margin %" third>
            <Inp type="number" min={0} max={100} step={0.5} value={tour.company_pct}
              onChange={e => onTourChange({ company_pct: parseFloat(e.target.value) || 0 })}
              disabled={!isOwner} />
          </Field>
        </div>
        <div style={{ marginTop: 12, padding: "10px 14px", background: "var(--surface-2)", borderRadius: 8, fontSize: 12, color: "var(--muted)" }}>
          Bus count includes all travelers except drivers. Room count uses student gender data. Changes here update immediately.
        </div>
      </div>

      {/* Feedback */}
      <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
        <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 12 }}>Feedback</div>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: isOwner ? "pointer" : "default" }}>
          <input
            type="checkbox"
            checked={tour.general_feedback_enabled ?? true}
            disabled={!isOwner}
            onChange={() => onTourChange({ general_feedback_enabled: !(tour.general_feedback_enabled ?? true) })}
            style={{ accentColor: BRAND.navy, width: 16, height: 16, marginTop: 1, cursor: isOwner ? "pointer" : "default", flexShrink: 0 }}
          />
          <span>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>Collect end-of-tour feedback</span>
            <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
              Invites students &amp; guests to rate the overall tour — a card at the bottom of the itinerary, plus a prominent banner on the final day.
            </span>
          </span>
        </label>
      </div>

      {/* Itinerary Visibility Matrix */}
      <div style={{ background: "var(--surface)", border: "1.5px solid var(--border-soft)", borderRadius: 14, padding: 20 }}>
        <div style={{ fontFamily: "'Fjalla One',Georgia,sans-serif", letterSpacing: "0.03em", fontSize: 15, fontWeight: 400, color: "var(--ink)", marginBottom: 6 }}>What Each Role Sees on an Item</div>
        <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
          Reference only: which details each role sees on an itinerary item. Tour Hosts always see everything. To show or hide a whole item for a role, use the &ldquo;Who sees this item&rdquo; chips on that item; to set a whole day at once, use the eye button on the day header.
        </p>
        <div style={{ background: "var(--sky-bg-soft)", border: "1px solid var(--sky-border)", borderRadius: 8, padding: "9px 14px", marginBottom: 14, fontSize: 12, color: "var(--sky-text)" }}>
          <strong>Always visible to all roles:</strong> Item title, time, type, travel method, Public Notes, meal payment info, Google Maps link, and Website link.
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--surface-3)" }}>
                <th style={{ textAlign: "left", padding: "8px 12px", fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: .6 }}>Field</th>
                {VIS_ROLES.map(r => (
                  <th key={r} style={{ textAlign: "center", padding: "8px 12px", fontSize: 11, fontWeight: 700, color: ROLES_TYPED[r].color, textTransform: "uppercase", letterSpacing: .6 }}>
                    {ROLES_TYPED[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {VIS_FIELDS.map((f, i) => (
                <tr key={f.key} style={{ borderBottom: "1px solid var(--surface-2)", background: i % 2 === 0 ? "var(--surface)" : "var(--surface-2)" }}>
                  <td style={{ padding: "9px 12px", fontWeight: 500, color: "var(--text)" }}>{f.label}</td>
                  {VIS_ROLES.map(r => (
                    <td key={r} style={{ textAlign: "center", padding: "9px 12px" }}>
                      <input
                        type="checkbox"
                        checked={vis[r]?.[f.key] ?? false}
                        readOnly
                        disabled
                        title="Fixed for now"
                        style={{ accentColor: ROLES_TYPED[r].color, width: 15, height: 15 }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: 12, fontSize: 11, color: "var(--muted-2)" }}>
          These per-field rules are the same on every tour for now. Changing them per tour is a planned update.
        </div>
      </div>
    </div>
  );
}
