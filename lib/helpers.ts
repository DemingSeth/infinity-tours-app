import type { TourMemberRow, RoomConfig, TripInfo, Role, NoteAudience } from "@/lib/types";

// ─── Brand ────────────────────────────────────────────────────────────────────

export const BRAND = {
  // 2025 style guide palette.
  navy: "#0B1957",       // primary dark — headers, footer bands, dark text
  blue: "#5784E6",       // primary accent — buttons, active states, links, highlights
  lightBlue: "#D1E8FF",  // soft accent panels / subtle backgrounds
  cream: "#F8F3EA",      // page background / surface
  phone: "801-477-8963",
  email: "info@infinitytours.us",
} as const;

// Banner header tile overlay. Single source of truth for the gradient + text
// shadow used over the banner photo so text stays legible without hiding the
// image. Referenced by every place that renders the banner header tile — tweak
// here to change it everywhere (editing view, previews, public view, Settings
// preview).
// The tile is tall enough now that the middle of the photo should stay clear;
// the scrim deepens only over the bottom band where the lockup and tour name sit.
export const BANNER_OVERLAY_GRADIENT = "linear-gradient(to bottom, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.14) 40%, rgba(0,0,0,0.68) 100%)";
export const BANNER_TEXT_SHADOW = "0 1px 6px rgba(0,0,0,0.75)";

// ─── Constants ────────────────────────────────────────────────────────────────

// color / bg are theme tokens (globals.css) so status pills read in light and
// dark; dot stays a hex because callers append alpha to it (`${st.dot}33`).
export const STATUSES = [
  { id: "bid",         label: "Quote",       color: "var(--amber-text)", bg: "var(--amber-bg)",     dot: "#d97706" },
  // Labels renamed September 2026 (Amy); the stored ids are unchanged.
  { id: "committed",   label: "Signed",   color: "var(--green-text)", bg: "var(--green-bg-soft)", dot: "#10b981" },
  { id: "in-progress", label: "On Tour", color: "var(--sky-text)",   bg: "var(--sky-bg-soft)",   dot: "#3b82f6" },
  { id: "closed",      label: "Tour Complete",      color: "var(--text-2)",     bg: "var(--surface-3)",     dot: "#9ca3af" },
] as const;

// Top-level itinerary item types. "Travel" and "Activity" have sub-types
// (see TRAVEL_SUBTYPES / ACTIVITY_SUBTYPES) whose selection drives the icon.
export const AGENDA_TYPES = [
  { value: "travel",       label: "Travel",        emoji: "✈" },
  { value: "activity",     label: "Activity",      emoji: "🎢" },
  { value: "food",         label: "Dining",        emoji: "🍽" },
  { value: "hotel",        label: "Hotel",         emoji: "🏨" },
  { value: "free",         label: "Free Time",     emoji: "🌴" },
  { value: "break",        label: "Break",         emoji: "☕" },
  { value: "meeting",      label: "Meeting Point", emoji: "📍" },
  { value: "instructions", label: "Instructions",  emoji: "📋" },
  { value: "general",      label: "General",       emoji: "✨" },
] as const;

// Travel sub-types — stored in the item's `travel_method` field.
export const TRAVEL_SUBTYPES = [
  { value: "bus",       label: "Bus" },
  { value: "flight",    label: "Flight" },
  { value: "train",     label: "Train" },
  { value: "rideshare", label: "Uber / Rideshare" },
  { value: "subway",    label: "Subway" },
  { value: "ferry",     label: "Ferry" },
  { value: "cruise",    label: "Cruise" },
  { value: "walking",   label: "Walking" },
  { value: "gas_station", label: "Gas Station" },
] as const;

// Activity sub-types — stored in the item's `activity_subtype` field.
// August 2026 (Amy): Beach -> Beach / Park, Clinic -> Clinic / Workshop, plus
// Game / Tournament (sports teams) and Performance (distinct from a clinic).
// "Other" is the write-in option: it keeps the generic icon and the host types
// the type name (agenda_items.custom_type_label), shown as a tag on the item.
export const ACTIVITY_SUBTYPES = [
  { value: "theme_park",     label: "Theme Park" },
  { value: "disney",         label: "Disney" },
  { value: "medieval_times", label: "Medieval Times" },
  { value: "beach",          label: "Beach / Park" },
  { value: "clinic",         label: "Clinic / Workshop" },
  { value: "performance",    label: "Performance" },
  { value: "game",           label: "Game / Tournament" },
  { value: "concert",        label: "Concert" },
  { value: "broadway",       label: "Broadway" },
  { value: "play_show",      label: "Play / Show" },
  { value: "museum",         label: "Museum" },
  // October 2026: useful on every tour.
  { value: "swim",           label: "Swim" },
  { value: "group_photo",    label: "Group Photo" },
  { value: "other",          label: "Other (write in)" },
] as const;

// Dining sub-types (August 2026: Delivered Meal lives under Dining). Also
// stored in activity_subtypes; the first one drives the item icon.
export const FOOD_SUBTYPES = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch",     label: "Lunch" },
  { value: "dinner",    label: "Dinner" },
  { value: "snack",     label: "Snack" },
  { value: "delivered", label: "Delivered Meal" },
] as const;

// City-aware activity suggestions: when the tour destination matches a keyword,
// these sub-types are surfaced first in the Activity Types picker (with a
// "Suggested for <destination>" hint). Purely an ordering aid — every sub-type
// stays selectable on every tour.
const CITY_ACTIVITY_SUGGESTIONS: { match: RegExp; subtypes: string[] }[] = [
  { match: /new york|nyc|manhattan/i,            subtypes: ["broadway", "play_show", "museum", "concert"] },
  { match: /orlando|disney world|kissimmee/i,    subtypes: ["disney", "theme_park", "medieval_times"] },
  { match: /anaheim|los angeles|california/i,    subtypes: ["disney", "theme_park", "beach"] },
  { match: /washington|d\.?c\.?$/i,              subtypes: ["museum"] },
  { match: /chicago/i,                           subtypes: ["museum", "play_show", "concert"] },
  { match: /san diego|florida|hawaii|miami/i,    subtypes: ["beach", "theme_park"] },
  { match: /nashville|branson/i,                 subtypes: ["concert", "play_show"] },
];

// ─── Multi-group tours ─────────────────────────────────────────────────────────

// Whether an item applies to a viewer filtering by `groupId`. Untagged items
// apply to every group; a null/empty filter shows everything.
export function itemMatchesGroup(
  item: { group_tags?: string[] | null },
  groupId: string | null | undefined,
): boolean {
  if (!groupId) return true;
  const tags = item.group_tags ?? [];
  return tags.length === 0 || tags.includes(groupId);
}

// Resolve a group id to its display name (falls back to the id).
export function groupName(groups: { id: string; name: string }[] | null | undefined, id: string): string {
  return groups?.find(g => g.id === id)?.name ?? id;
}

// Whether a custom Trip Information row is visible to a persona. A missing or
// all-false visibility map means the row is visible to everyone. Tour hosts
// always see every row.
export function customRowVisibleTo(
  row: { visibility?: Record<string, boolean> | null },
  personaKey: string | null | undefined,
): boolean {
  if (!personaKey || personaKey === "tour_host") return true;
  const vis = row.visibility ?? null;
  if (!vis || !Object.values(vis).some(Boolean)) return true;
  return vis[personaKey] === true;
}

// Suggested activity sub-types for a destination (empty when no match).
export function suggestedActivitySubtypes(destination: string | null | undefined): string[] {
  if (!destination) return [];
  const hit = CITY_ACTIVITY_SUGGESTIONS.find(c => c.match.test(destination));
  return hit ? hit.subtypes : [];
}

// Activity sub-type options ordered for a destination: suggested first (in
// suggestion order), then the rest in canonical order.
export function orderedActivitySubtypes(destination: string | null | undefined) {
  const suggested = suggestedActivitySubtypes(destination);
  if (suggested.length === 0) return { options: [...ACTIVITY_SUBTYPES], suggested: [] as string[] };
  const bySuggestion = [...ACTIVITY_SUBTYPES].sort((a, b) => {
    const ai = suggested.indexOf(a.value); const bi = suggested.indexOf(b.value);
    const ar = ai === -1 ? suggested.length : ai; const br = bi === -1 ? suggested.length : bi;
    return ar - br;
  });
  return { options: bySuggestion, suggested };
}

// Instructions sub-types (wake-up / lights-out). Also stored in `activity_subtype`.
export const INSTRUCTION_SUBTYPES = [
  { value: "wake_up",    label: "Wake Up" },
  { value: "lights_out", label: "Lights Out" },
] as const;

// Generic sub-types for miscellaneous items that don't fit the other types.
// Stored in `activity_subtype`.
export const GENERAL_SUBTYPES = [
  { value: "general",   label: "General" },
  { value: "highlight", label: "Highlight" },
  { value: "weather",   label: "Weather" },
  // October 2026: crossing a time zone on the tour.
  { value: "time_change", label: "Time Change" },
] as const;

// Sub-type option lists keyed by top-level type. Travel keeps its own field
// (travel_method); activity, instructions, and general all use activity_subtype.
export const SUBTYPES_BY_TYPE: Record<string, readonly { value: string; label: string }[]> = {
  activity: ACTIVITY_SUBTYPES,
  food: FOOD_SUBTYPES,
  instructions: INSTRUCTION_SUBTYPES,
  general: GENERAL_SUBTYPES,
};

// Meal-money option list (multi-select). "group" carries no amount; the others
// each take a dollar amount. Order here drives the editor button order.
export const MEAL_MONEY_TYPES = [
  { value: "group",           label: "Group Meal",                hasAmount: false },
  { value: "hotel_breakfast", label: "Hotel Breakfast",           hasAmount: false },
  { value: "delivered",       label: "Delivered Meal",            hasAmount: false },
  { value: "stipend",         label: "Meal Stipend (Till Card)",  hasAmount: true  },
  { value: "disney_dining",   label: "Disney Dining Dollars",     hasAmount: true  },
  { value: "cash",            label: "Cash",                      hasAmount: true  },
  // The meal is on the schedule but not part of the package (September 2026).
  { value: "not_included",    label: "Not Included",              hasAmount: false },
] as const;

export function mealMoneyHasAmount(type: string): boolean {
  return MEAL_MONEY_TYPES.find(t => t.value === type)?.hasAmount ?? false;
}

export function mealMoneyLabel(type: string): string {
  return MEAL_MONEY_TYPES.find(t => t.value === type)?.label ?? type;
}

// Display labels for the travel-method badge shown on items. Mirrors the
// TRAVEL_SUBTYPES values (the empty option means "not specified").
export const TRAVEL_METHODS = [
  { value: "",          label: "Not specified" },
  { value: "bus",       label: "Charter Bus" },
  { value: "flight",    label: "Flight" },
  { value: "subway",    label: "Subway / Metro" },
  { value: "train",     label: "Train" },
  { value: "walking",   label: "Walking" },
  { value: "rideshare", label: "Taxi / Rideshare" },
  { value: "ferry",     label: "Ferry" },
  { value: "cruise",    label: "Cruise" },
  { value: "gas_station", label: "Gas Station" },
] as const;

export const MEMBER_TYPES = [
  { value: "student",   label: "Student" },
  { value: "chaperone", label: "Chaperone" },
  { value: "tour-host", label: "Tour Host" },
  { value: "teacher",   label: "Teacher / Admin" },
  { value: "driver",    label: "Bus Driver" },
] as const;

export const VENDOR_CATS = ["Airfare", "Bus", "Hotel", "Tickets", "Restaurant", "Activity", "Other"] as const;

export const ROLES = {
  coordinator: { label: "Tour Host",          color: BRAND.navy, bg: "#e8f4f8", rank: 4 },
  teacher:     { label: "Teacher / Admin",     color: "#5b21b6",  bg: "#f5f3ff", rank: 3 },
  // Bus Driver is red everywhere (September 2026): the driver note, the driver
  // maps, and this role's own preview button, badges and access link all match,
  // because bus material is host and driver only and never client facing.
  driver:      { label: "Bus Driver",          color: "#b91c1c",  bg: "#fee2e2", rank: 2 },
  student:     { label: "Student / Chaperone", color: "#065f46",  bg: "#ecfdf5", rank: 1 },
} as const;

// Payment information (cost / paid status) is visible ONLY to the tour host
// (coordinator) view — off by default for every other role (July 2026 request).
// Details / Notes is on for EVERY role (September 2026): it carries the plain
// instructions for a stop ("about 30-35 minutes"), which a bus driver needs as
// much as anyone. The host-only material lives in the Internal Note.
export const DEFAULT_VISIBILITY = {
  coordinator: { address: true, mapLink: true, contactName: true, contactPhone: true, contactEmail: true, cost: true, costPaid: true, driverNote: true, detail: true, internalNote: true },
  teacher:     { address: true, mapLink: true, contactName: true, contactPhone: true, contactEmail: true, cost: false, costPaid: false, driverNote: false, detail: true, internalNote: false },
  driver:      { address: true, mapLink: true, contactName: false, contactPhone: false, contactEmail: false, cost: false, costPaid: false, driverNote: true, detail: true,  internalNote: false },
  student:     { address: true, mapLink: true, contactName: false, contactPhone: false, contactEmail: false, cost: false, costPaid: false, driverNote: false, detail: true, internalNote: false },
} as const;

// ─── Participant personas ─────────────────────────────────────────────────────

export interface PersonaDef {
  key: string;          // persona key stored in active_personas
  default: string;      // default label
  locked: boolean;      // tour_host is always on
  defaultOn: boolean;   // included in a new tour's defaults
  viewRole: Role;       // which itinerary view (visibility) this persona sees
  codeKey: string;      // access_codes key
  memberType: string;   // tour_members.type used for participant counts
  color: string;        // accent color (distinct per persona)
  bg: string;           // accent background tint
}

// Order here is the canonical checklist order (Tour Host, Teacher, Student,
// Chaperone, Bus Driver). Each persona has its OWN color so Student and
// Chaperone are distinguishable everywhere (Chaperone = blue).
export const PERSONAS: PersonaDef[] = [
  { key: "tour_host",  default: "Tour Host",  locked: true,  defaultOn: true,  viewRole: "coordinator", codeKey: "coordinator", memberType: "tour-host", color: BRAND.navy, bg: "#e8f4f8" },
  { key: "teacher",    default: "Teacher",    locked: false, defaultOn: true,  viewRole: "teacher",     codeKey: "teacher",     memberType: "teacher",   color: "#5b21b6", bg: "#f5f3ff" },
  { key: "student",    default: "Student",    locked: false, defaultOn: true,  viewRole: "student",     codeKey: "student",     memberType: "student",   color: "#065f46", bg: "#ecfdf5" },
  { key: "chaperone",  default: "Chaperone",  locked: false, defaultOn: true,  viewRole: "student",     codeKey: "chaperone",   memberType: "chaperone", color: "#1d4ed8", bg: "#eff6ff" },
  // Bus Driver is on by default (December 2026, Linda): over 90% of tours have
  // a bus. Hosts uncheck it on the few that do not. Existing tours keep the
  // list saved on them; this only changes what a new tour starts with.
  { key: "bus_driver", default: "Bus Driver", locked: false, defaultOn: true,  viewRole: "driver",      codeKey: "driver",      memberType: "driver",    color: "#b91c1c", bg: "#fee2e2" },
];

// Accent color/background for a persona (distinct per persona, not per view role).
export function personaColors(key: string): { color: string; bg: string } {
  const p = getPersona(key);
  return { color: p?.color ?? "#64748b", bg: p?.bg ?? "#f1f5f9" };
}

export const DEFAULT_ACTIVE_PERSONAS = PERSONAS.filter(p => p.defaultOn).map(p => p.key);

export function getPersona(key: string): PersonaDef | undefined {
  return PERSONAS.find(p => p.key === key);
}

// Resolve a persona's display label (custom override → default).
export function personaLabel(key: string, labels?: Record<string, string> | null): string {
  const override = labels?.[key]?.trim();
  return override || getPersona(key)?.default || key;
}

// Active persona keys for a tour, falling back to the defaults.
export function activePersonaKeys(active?: string[] | null): string[] {
  const list = active && active.length ? active : DEFAULT_ACTIVE_PERSONAS;
  // Return in canonical PERSONAS order.
  return PERSONAS.filter(p => list.includes(p.key)).map(p => p.key);
}

export function isPersonaActive(key: string, active?: string[] | null): boolean {
  return activePersonaKeys(active).includes(key);
}

// Unguessable, non-sequential access code. Uses the crypto RNG (works in both the
// browser and Node) over an unambiguous alphabet (no 0/O/1/I/L/U), so a code is
// safe to drop into a shareable ?c= link and still legible if typed by hand.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export function generateAccessCode(len = 10): string {
  const bytes = new Uint8Array(len);
  (globalThis.crypto ?? crypto).getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

// ─── Internal note audience ───────────────────────────────────────────────────
// September 2026 (Linda): an Internal Note can name which tour host it is for,
// and can be opened to another persona's itinerary (the Teacher today).
//
// Tour hosts always see internal notes — they co-manage the tour and the share
// link is per persona, not per person, so there is no identity to hide behind.
// Naming hosts marks WHO the note is for, and that name is what the itinerary
// prints. With no name chosen the note still reads "Tour Host", never
// "Internal". Adding a persona is the real gate: it puts the note on that
// persona's own itinerary under their label.

// Personas that may be given an internal note. Tour host is implicit (always),
// and travelers (student / chaperone / bus driver) are deliberately excluded —
// a bus driver already has the Bus Driver Note.
export const INTERNAL_NOTE_PERSONAS = ["teacher"] as const;

// Normalize the stored jsonb into a predictable shape.
export function noteAudience(raw: NoteAudience | null | undefined): { hosts: string[]; personas: string[] } {
  const hosts = Array.isArray(raw?.hosts) ? raw!.hosts.map(h => String(h).trim()).filter(Boolean) : [];
  const personas = Array.isArray(raw?.personas) ? raw!.personas.map(p => String(p).trim()).filter(Boolean) : [];
  return { hosts, personas };
}

// True when the note has no audience choices at all — a plain tour-host note.
export function noteAudienceIsDefault(raw: NoteAudience | null | undefined): boolean {
  const a = noteAudience(raw);
  return a.hosts.length === 0 && a.personas.length === 0;
}

// The label the itinerary shows in front of an internal note. The tour host
// always sees the note and can never be removed from it, so the label always
// leads with them: the named host(s) when the note is addressed to someone
// ("Linda", "Linda, Amy"), otherwise the tour host label itself ("Tour Host",
// or whatever it is renamed to in Settings). Any persona given the note is
// appended under its own label, so a Teacher renamed to "Director" reads
// "Tour Host, Director". The word "Internal" is never shown.
export function internalNoteLabel(
  raw: NoteAudience | null | undefined,
  personaLabels?: Record<string, string> | null,
): string {
  const { hosts, personas } = noteAudience(raw);
  const hostPart = hosts.length ? hosts.join(", ") : personaLabel("tour_host", personaLabels);
  return [hostPart, ...personas.map(p => personaLabel(p, personaLabels))].join(", ");
}

// Can this viewer see the internal note? Tour hosts always can. The Teacher can
// when the tour has "No Tour Host traveling" on (allToTeacher). Every other
// persona has to be named on the note itself.
export function canSeeInternalNote(
  raw: NoteAudience | null | undefined,
  role: Role,
  personaKey?: string | null,
  allToTeacher = false,
): boolean {
  if (role === "coordinator") return true;
  // Tour-level switch (no traveling Tour Host): the teacher sees every note.
  if (allToTeacher && (personaKey ? personaKey === "teacher" : role === "teacher")) return true;
  const { personas } = noteAudience(raw);
  if (personas.length === 0) return false;
  if (personaKey) return personas.includes(personaKey);
  // No persona key (a plain role view): fall back to the personas that map to
  // this view role, so a Teacher-role link still resolves.
  return PERSONAS.some(p => p.viewRole === role && personas.includes(p.key));
}

// The tour host names a note can be addressed to: the tour's own host list.
export function tourHostNames(tourHostsList?: { name?: string | null }[] | null): string[] {
  return (tourHostsList || [])
    .map(h => (h?.name ?? "").trim())
    .filter(Boolean);
}

// Smart per-persona visibility defaults for a NEW item, by type + travel method.
// Bus Driver only sees bus-relevant items (bus travel, breaks, meeting points)
// by default. In a future phase, these defaults can be made configurable
// per-tour in Settings.
// Accepts either a single travel method (legacy) or the multi-select array.
export function defaultPersonaVisibility(type: string, travelMethods?: string | string[] | null): Record<string, boolean> {
  const base: Record<string, boolean> = { tour_host: true, teacher: true, student: true, chaperone: true, bus_driver: false };
  const arr = Array.isArray(travelMethods) ? travelMethods : travelMethods ? [travelMethods] : [];
  // Bus-related travel (a charter-bus leg or a gas-station fuel stop on the
  // route), plus break/meeting items, default to visible for the bus driver.
  const busRelated = arr.includes("bus") || arr.includes("gas_station");
  if (busRelated || type === "break" || type === "meeting") {
    return { ...base, bus_driver: true };
  }
  // flight, hotel, and everything else keep bus_driver hidden.
  return base;
}

// The icon color to render for an item: the host's per-item choice, else the
// pre-August-2026 per-type color (flight / bus / meeting point), else null so
// TypeDot uses the item type's own color. A stored "#FFFFFF" comes from the old
// navy-chip rendering and is ignored (TypeDot treats it as default too).
// Items saved before the icon palette was muted hold the old full-strength hex.
// Translate it to the muted counterpart at display time so an existing itinerary
// softens with everything else. Nothing is rewritten in the database, and a hex
// that is not a known legacy choice is left exactly as the host set it.
const LEGACY_ICON_COLOR_MAP: Record<string, string> = {
  "#0B1957": "#303E78",
  "#2563EB": "#4163AF",
  "#0891B2": "#358BA0",
  "#059669": "#309576",
  "#D97706": "#B07837",
  "#EA580C": "#B3653C",
  "#E11D48": "#AB455B",
  "#7C3AED": "#6941AF",
  "#DB2777": "#A74973",
  "#475569": "#5D6673",
};

export function mutedIconColor(hex: string): string {
  return LEGACY_ICON_COLOR_MAP[hex.trim().toUpperCase()] ?? hex;
}

export function resolveIconColor(item: {
  icon_color?: string | null;
  travel_methods?: string[] | null;
  travel_method?: string | null;
  type?: string | null;
  flight_icon_color?: string | null;
  bus_icon_color?: string | null;
  meeting_icon_color?: string | null;
}): string | null {
  if (item.icon_color) return mutedIconColor(item.icon_color);
  const methods = item.travel_methods ?? (item.travel_method ? [item.travel_method] : []);
  if (methods.includes("flight") && item.flight_icon_color) return item.flight_icon_color;
  if (methods.includes("bus") && item.bus_icon_color) return item.bus_icon_color;
  if (item.type === "meeting" && item.meeting_icon_color) return item.meeting_icon_color;
  return null;
}

// Whether an item is visible to a persona — strictly visibility[persona] === true.
export function isItemVisibleTo(
  item: { persona_visibility?: Record<string, boolean> | null },
  personaKey: string,
): boolean {
  return item.persona_visibility?.[personaKey] === true;
}

// ─── Roster ───────────────────────────────────────────────────────────────────

// Which roster role-sections a viewer may see. Reuses the existing persona/role
// model (PersonaDef.viewRole) rather than a parallel visibility system. The
// host/coordinator sees every active section; other roles will get filtered
// roster views later — they map to the personas that share their itinerary view
// role. Roster v1 only renders the host view, so only the coordinator branch is
// exercised today; the rest is the foundation for role-filtered views.
export function visibleRosterPersonas(personaKeys: string[], viewerRole: Role): string[] {
  if (viewerRole === "coordinator") return personaKeys;
  return personaKeys.filter(k => getPersona(k)?.viewRole === viewerRole);
}

// Expected headcount for a persona's roster section, pulled from the tour's
// planning numbers. Only students carry a planned count today; other roles
// return null (the header shows the actual count without an "of N").
export function expectedCountForPersona(
  key: string,
  tour: { student_count?: number | null },
): number | null {
  if (key === "student") return tour.student_count ?? null;
  return null;
}

// ─── Location formatting ──────────────────────────────────────────────────────

const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia",
};

// Expand a trailing 2-letter US state abbreviation to its full name, e.g.
// "Anaheim, CA" → "Anaheim, California". Only the final comma-delimited
// segment is touched, so city names are never altered. Non-US / already-full
// destinations pass through unchanged.
export function expandStateName(dest: string | null | undefined): string {
  if (!dest) return dest ?? "";
  const parts = dest.split(",");
  const last = parts[parts.length - 1].trim();
  if (last.length === 2 && US_STATES[last.toUpperCase()]) {
    parts[parts.length - 1] = ` ${US_STATES[last.toUpperCase()]}`;
    return parts.join(",");
  }
  return dest;
}

// ─── Trip Information ─────────────────────────────────────────────────────────

// Spell a DATE column out in full, e.g. "Saturday, June 14, 2026".
export function formatFullDate(value: string | null | undefined): string {
  const d = parseISODate(value);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

// Resolve the Trip Information summary from the tour record, roster, itinerary
// items (hotel/bus), and host contact. Tolerant of missing data — callers render
// fallback dashes rather than hiding the section.
export function buildTripInfo({ tour, members, days, hostName, hostPhone, confirmations }: {
  tour: any;
  members: { type?: string | null }[];
  days: { agenda_items?: { type?: string | null; travel_methods?: string[] | null; title?: string | null; address?: string | null; contact_name?: string | null; contact_phone?: string | null }[] }[];
  hostName?: string | null;
  hostPhone?: string | null;
  confirmations?: { type: string; label: string | null; file_url: string }[] | null;
}): TripInfo {
  const items = (days ?? []).flatMap(d => d.agenda_items ?? []);
  const m = members ?? [];

  // Hotel: prefer a "Check In - <Name>" style item (carries the real hotel
  // name), else the first hotel item. Strip the leading action verb so we show
  // the hotel name rather than "Arrive at Hotel".
  const hotelItems = items.filter(i => i.type === "hotel");
  const hotel = hotelItems.find(i => /[-–]/.test(i.title ?? "")) ?? hotelItems[0];
  const stripAction = (s: string) =>
    s.replace(/^\s*(check[\s-]*in|check[\s-]*out|arrive(?:\s+at)?|arrival(?:\s+at)?|depart(?:\s+for)?|return(?:\s+to)?|load\s+bus.*?depart(?:\s+for)?|meet.*?depart(?:\s+for)?)\b[\s:–-]*/i, "").trim();
  const hotelName = hotel?.title ? (stripAction(hotel.title) || hotel.title) : null;

  // Bus: the company name now comes from the tour record (tours.bus_company),
  // set on the Overview inputs — no longer parsed from the bus item title. We
  // still pick the bus item to preserve the existing DISPATCH contact (its
  // contact_name / contact_phone fields), which is unchanged.
  const busItems = items.filter(i => (i.travel_methods ?? []).includes("bus"));
  const bus = busItems.find(i => i.contact_name || i.contact_phone) ?? busItems[0] ?? null;
  const busCompany = (tour?.bus_company ?? "").trim() || null;
  // Host-only bus driver contact (from the tour record).
  const driver = (tour?.bus_driver_contact as { name?: string | null; phone?: string | null } | null) || null;

  // Flight: the first flight travel item carries the airline/flight title and
  // (optionally) the airport in its address field.
  const flightItems = items.filter(i => (i.travel_methods ?? []).includes("flight"));
  const flight = flightItems[0] ?? null;
  const flightName = flight ? (stripAction(flight.title ?? "") || flight.contact_name || null) : null;

  const rc = (tour?.room_config as RoomConfig | null) || null;
  const roomBits: string[] = [];
  if (rc?.boysPerRoom) roomBits.push(`${rc.boysPerRoom} boys/room`);
  if (rc?.girlsPerRoom) roomBits.push(`${rc.girlsPerRoom} girls/room`);

  // Participant breakdown by active persona, using the tour's custom labels.
  // Display order puts travelers first and Tour Host last (e.g. "26 Choir
  // Members, 11 Chaperones, 1 Tour Host").
  const labels = tour?.persona_labels as Record<string, string> | undefined;
  const active = activePersonaKeys(tour?.active_personas);
  const order = ["student", "chaperone", "teacher", "bus_driver", "tour_host"];
  // Manual count overrides (tours.participant_counts) win over the roster-derived
  // count, per persona; a missing key falls back to the derived value.
  const overrides = (tour?.participant_counts as Record<string, number> | null) || {};
  const participants = order
    .filter(k => active.includes(k))
    .map(k => {
      const derived = m.filter(x => x.type === getPersona(k)?.memberType).length;
      const override = overrides[k];
      const count = typeof override === "number" && Number.isFinite(override) ? override : derived;
      return { key: k, label: personaLabel(k, labels), count };
    });

  // Multi-teacher / multi-host lists. When the new arrays are empty, backfill a
  // single entry from the legacy fields so existing tours look unchanged.
  const rawTeachers = (tour?.teachers as { name?: string; contact?: string | null; phone?: string | null; id?: string | null }[] | null) || [];
  const teachers = rawTeachers.filter(t => (t?.name ?? "").trim() || (t?.contact ?? "").trim() || (t?.phone ?? "").trim());
  // tours.contact_phone is the legacy single teacher phone: use it for the first
  // teacher until one is entered on the list (mirrors contact_name / contact_email).
  const legacyTeacherPhone = (tour?.contact_phone ?? "").trim() || null;
  const teacherList = teachers.length
    ? teachers.map((t, i) => ({
        name: (t.name ?? "").trim(),
        contact: (t.contact ?? "").trim() || null,
        phone: (t.phone ?? "").trim() || (i === 0 ? legacyTeacherPhone : null),
        id: t.id ?? null,
      }))
    : (tour?.contact_name || tour?.contact_email || legacyTeacherPhone
        ? [{ name: tour?.contact_name ?? "", contact: tour?.contact_email ?? null, phone: legacyTeacherPhone }]
        : []);
  const rawHosts = (tour?.tour_hosts_list as { name?: string; contact?: string | null; id?: string | null; url?: string | null }[] | null) || [];
  const hostEntries = rawHosts.filter(h => (h?.name ?? "").trim() || (h?.contact ?? "").trim());
  const hostList = hostEntries.length
    // Keep the account id (it is what grants edit access, and dropping it here
    // meant every Trip Information save wiped it) and the optional bio link.
    ? hostEntries.map(h => ({ name: (h.name ?? "").trim(), contact: (h.contact ?? "").trim() || null, id: h.id ?? null, url: (h.url ?? "").trim() || null }))
    : (tour?.traveling_tour_host || hostName
        ? [{ name: (tour?.traveling_tour_host || hostName) as string, contact: hostPhone ?? null }]
        : []);

  // Consultants: prefer the new multi list, backfill a single entry from the
  // legacy planning_tour_host so existing tours look unchanged.
  const rawConsultants = (tour?.consultants as { name?: string; contact?: string | null; phone?: string | null; id?: string | null }[] | null) || [];
  const consultantEntries = rawConsultants.filter(c => (c?.name ?? "").trim() || (c?.contact ?? "").trim() || (c?.phone ?? "").trim());
  const consultantList = consultantEntries.length
    ? consultantEntries.map(c => ({ name: (c.name ?? "").trim(), contact: (c.contact ?? "").trim() || null, phone: (c.phone ?? "").trim() || null, id: c.id ?? null }))
    : ((tour?.planning_tour_host ?? "").trim()
        ? [{ name: (tour!.planning_tour_host as string).trim(), contact: null, phone: null }]
        : []);

  const infoOverrides = (tour?.trip_info_overrides as TripInfo["overrides"] | null) || {};
  const customRows = ((tour?.custom_trip_rows as { id?: string; label?: string; value?: string | null; url?: string | null; visibility?: Record<string, boolean> | null; confirmation?: boolean | null }[] | null) || [])
    .filter(r => (r?.label ?? "").trim() || (r?.value ?? "").trim() || (r?.url ?? "").trim())
    .map((r, i) => ({ id: r.id || `row-${i}`, label: (r.label ?? "").trim(), value: (r.value ?? "").trim() || null, url: (r.url ?? "").trim() || null, visibility: r.visibility ?? null, confirmation: r.confirmation === true }));
  const groups = ((tour?.groups as { id?: string; name?: string }[] | null) || [])
    .filter(g => g && g.id && (g.name ?? "").trim())
    .map(g => ({ id: g.id as string, name: (g.name as string).trim() }));

  return {
    teacherName: tour?.contact_name || null,
    teacherEmail: tour?.contact_email || null,
    tourHostName: tour?.traveling_tour_host || hostName || null,
    tourHostPhone: hostPhone || null,
    teachers: teacherList,
    tourHosts: hostList,
    consultants: consultantList,
    consultantName: consultantList[0]?.name || (tour?.planning_tour_host ?? "").trim() || null,
    overrides: infoOverrides,
    customRows,
    driverMapUrls: (tour?.driver_map_urls as string[] | null) || [],
    participants,
    totalParticipants: participants.reduce((s, p) => s + p.count, 0),
    participantsOverride: tour?.participants_display_override ?? null,
    departure: tour?.start_date || null,
    returnDate: tour?.end_date || null,
    groups,
    activePersonas: active,
    personaLabels: labels ?? {},
    confirmationsTeacherVisible: tour?.confirmations_teacher_visible === true,
    confirmationPersonas: confirmationPersonaList(tour),
    internalNotesTeacherVisible: tour?.internal_notes_teacher_visible === true,
    summaryPersonas: Array.isArray(tour?.summary_personas) ? (tour.summary_personas as string[]) : ["tour_host"],
    rowOrder: Array.isArray(tour?.trip_info_row_order) ? (tour.trip_info_row_order as string[]).filter(k => typeof k === "string") : [],
    flightName: flightName || null,
    flightAddress: flight?.address || null,
    // October 2026: a flight item whose title says nothing about the flight
    // ("Check in") no longer counts. The row shows only when it has text.
    hasFlight: !!(flightName || flight?.address),
    hotelName: hotelName || null,
    hotelAddress: hotel?.address || null,
    hotelRooms: roomBits.length ? roomBits.join(" · ") : null,
    busCompany,
    busContactName: bus?.contact_name || null,
    busContactPhone: bus?.contact_phone || null,
    busDriverName: (driver?.name ?? "").trim() || null,
    busDriverPhone: (driver?.phone ?? "").trim() || null,
    busCapacity: tour?.bus_capacity ?? null,
    // The Bus row's text is the company (tour record) and the dispatch contact,
    // so a bus item with neither leaves the row empty and it stays hidden.
    hasBus: busItems.length > 0 && !!(busCompany || bus?.contact_name || bus?.contact_phone),
    confirmations: confirmations ?? [],
  };
}

// ─── Who sees confirmation documents on shared links (October 2026) ────────────
// The Tour Host always does. Others are picked in Settings > Confirmations.
// Older tours only had the Teacher on/off switch, which still counts.
export function confirmationPersonaList(tour: { confirmation_personas?: unknown; confirmations_teacher_visible?: unknown } | null | undefined): string[] {
  const list = Array.isArray(tour?.confirmation_personas) ? (tour!.confirmation_personas as unknown[]).filter((k): k is string => typeof k === "string") : [];
  if (tour?.confirmations_teacher_visible === true && !list.includes("teacher")) list.push("teacher");
  return list;
}

export function confirmationsVisibleTo(info: Pick<TripInfo, "confirmationPersonas"> | null | undefined, persona: string | null | undefined): boolean {
  if (!persona) return false;
  if (persona === "tour_host") return true;
  return (info?.confirmationPersonas ?? []).includes(persona);
}

// Which Trip Information transport sections to render. SINGLE source of truth so
// every renderer agrees — the live React view AND the server-side PDF renderer
// must call this, never re-derive the rule. Driven by buildTripInfo's shared
// hasFlight/hasBus flags: outward views (participant + PDF) hide a Flight/Bus row
// when the itinerary has no such travel item; the host editor keeps it visible
// (to show the "add a … item" guidance).
export function showTripSection(
  section: "flight" | "bus",
  info: Pick<TripInfo, "hasFlight" | "hasBus"> & Partial<Pick<TripInfo, "overrides">>,
  opts?: { isHost?: boolean },
): boolean {
  if (opts?.isHost) return true;
  // A host-entered free-text override makes the row meaningful even when no
  // matching itinerary item exists (e.g. multi-flight tours typed by hand).
  if ((info.overrides?.[section] ?? "").trim()) return true;
  return section === "flight" ? info.hasFlight : info.hasBus;
}

// ─── Agenda item time ordering ────────────────────────────────────────────────

// Parse a display time string ("5:20 AM", "9:00 PM", "12:00 AM", "14:30") into
// minutes since midnight (0–1439). Returns null for empty/unparseable values so
// callers can sort those to a stable position rather than crashing.
export function timeToMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const m = time.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i)
    ?? time.trim().match(/^(\d{1,2}):(\d{2})$/); // 24-hour fallback
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(min) || min > 59) return null;
  const mer = m[3]?.toLowerCase();
  if (mer === "a") { if (h === 12) h = 0; }       // 12 AM = midnight
  else if (mer === "p") { if (h !== 12) h += 12; } // PM (except 12 PM = noon)
  else if (h > 23) return null;                    // 24-hour out of range
  if (h > 23) return null;
  return h * 60 + min;
}

// "TBD" start time (December 2026, Seth): the host knows an item happens but
// not when yet. Stored as the literal text "TBD" in agenda_items.time with no
// end time, so every view that prints the time shows "TBD". It does not parse
// as a time, so ordering treats it like an untimed item.
export const TIME_TBD = "TBD";
export function isTimeTbd(time: string | null | undefined): boolean {
  return (time ?? "").trim().toUpperCase() === TIME_TBD;
}

// Display a start/end time pair as a single string: "9:00 AM – 11:30 AM",
// falling back to just the start when no end time is set.
export function formatTimeRange(time: string | null | undefined, endTime: string | null | undefined): string {
  const start = (time ?? "").trim();
  const end = (endTime ?? "").trim();
  if (!start) return end ? `– ${end}` : "";
  return end ? `${start} – ${end}` : start;
}

// Do all of a tour's days carry a real, parseable date? A dated tour runs in
// calendar order by definition, so the date is the ordering. A tour still being
// sketched out (days with no date yet) keeps the host's manual order.
export function agendaDaysAreDated<T extends { date?: string | null }>(days: T[]): boolean {
  return days.length > 0 && days.every(d => !!parseAgendaDate(d.date ?? ""));
}

// AUTHORITATIVE display order for a tour's DAYS.
//
// sort_order used to be the only authority, but it is written by fire-and-forget
// renumbers (add / move / delete a day) that can leave it stale, duplicated, or
// simply disagreeing with the dates the days now carry, and the itinerary then
// shows Jun 14, Jun 16, Jun 18, Jun 15. Dates are the thing a tour host, a
// teacher and a bus driver all read, so on a fully dated tour the dates decide
// and the itinerary is always chronological. sort_order only breaks a tie
// between two days on the same date.
//
// A tour with any undated day is still being laid out, so there the host's
// manual order stands: sort_order, then day_number, then whatever date exists.
export function orderAgendaDays<T extends { sort_order?: number | null; day_number?: number | null; date?: string | null }>(days: T[]): T[] {
  if (agendaDaysAreDated(days)) {
    return [...days].sort((a, b) => {
      const da = parseAgendaDate(a.date ?? "")!.getTime();
      const db = parseAgendaDate(b.date ?? "")!.getTime();
      if (da !== db) return da - db;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });
  }
  return [...days].sort((a, b) => {
    const so = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (so !== 0) return so;
    const dn = (a.day_number ?? 0) - (b.day_number ?? 0);
    if (dn !== 0) return dn;
    const da = parseAgendaDate(a.date ?? "")?.getTime() ?? 0;
    const db = parseAgendaDate(b.date ?? "")?.getTime() ?? 0;
    return da - db;
  });
}

// AUTHORITATIVE display order for a day's items: manual sort_order (drag &
// drop), with untracked rows falling back to time order. sort_order was
// normalized to the historical time-sorted order in the 2026-07-20 migration,
// so this is visually identical for existing tours until a host drags.
export function orderAgendaItems<T extends { time?: string | null; sort_order?: number | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ao = a.sort_order ?? 0;
    const bo = b.sort_order ?? 0;
    if (ao !== bo) return ao - bo;
    const am = timeToMinutes(a.time); const bm = timeToMinutes(b.time);
    if (am !== bm) {
      if (am === null) return 1;
      if (bm === null) return -1;
      return am - bm;
    }
    return 0;
  });
}

// Where a (possibly re-timed) item should slot into a day, by time: after the
// last item whose time is <= the new time; untimed items go to the end. Returns
// the target index within `others` (the day's items WITHOUT the moving item,
// already in display order).
export function timeInsertIndex<T extends { time?: string | null }>(others: T[], newTime: string | null | undefined): number {
  const mins = timeToMinutes(newTime ?? null);
  if (mins === null) return others.length;
  let idx = 0;
  for (let i = 0; i < others.length; i++) {
    const m = timeToMinutes(others[i].time);
    if (m !== null && m <= mins) idx = i + 1;
    // Untimed items are skipped (they neither advance nor stop the scan), so a
    // timed item still lands after the last earlier-or-equal timed item.
  }
  return idx;
}

// Order a day's agenda items chronologically by their time. Timed items come
// first (ascending); untimed items keep their existing order and sort to the end.
// Ties (same time, or both untimed) fall back to sort_order, then original index,
// for a stable result. Pure — returns a new array.
export function sortAgendaItemsByTime<T extends { time?: string | null; sort_order?: number | null }>(items: T[]): T[] {
  return items
    .map((item, idx) => ({ item, idx, mins: timeToMinutes(item.time) }))
    .sort((a, b) => {
      if (a.mins !== b.mins) {
        if (a.mins === null) return 1;   // untimed after timed
        if (b.mins === null) return -1;
        return a.mins - b.mins;
      }
      const ao = a.item.sort_order ?? 0;
      const bo = b.item.sort_order ?? 0;
      if (ao !== bo) return ao - bo;
      return a.idx - b.idx;
    })
    .map(x => x.item);
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export function parseAgendaDate(str: string): Date | null {
  if (!str) return null;
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(str.trim())) return new Date(str.trim() + "T12:00:00");
    const m = str.match(/([A-Za-z]+)\s+(\d+)(?:,?\s*(\d{4}))?/);
    if (m) {
      const month = MONTHS.findIndex(mo => mo.toLowerCase() === m[1].toLowerCase().slice(0, 3));
      const day = parseInt(m[2]);
      const year = m[3] ? parseInt(m[3]) : new Date().getFullYear();
      if (month >= 0) return new Date(year, month, day, 12, 0, 0);
    }
  } catch {}
  return null;
}

// Weekday for an agenda day's free-text date ("Nov. 11, 2026", "2026-11-11",
// "Apr 14"). Derived from the same string the day header already renders, so
// there is no new data field to maintain. Returns "" when the value is empty or
// unparseable, and callers then fall back to showing the raw date alone.
// Screens use "short" (Wed); print/PDF uses "long" (Wednesday).
export function agendaWeekday(value: string | null | undefined, style: "short" | "long" = "short"): string {
  if (!value) return "";
  const d = parseAgendaDate(value);
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: style });
}

// Full day-header date label: weekday + date. On screen the trailing year is
// dropped (the tour header already carries it); in print the full date stays so
// a printed page is unambiguous on its own.
export function agendaDayDateLabel(value: string | null | undefined, print = false): string {
  const date = (value ?? "").trim();
  if (!date) return "";
  const weekday = agendaWeekday(date, print ? "long" : "short");
  if (!weekday) return date;
  return print ? `${weekday}, ${date}` : `${weekday}, ${date.replace(/,\s*\d{4}$/, "")}`;
}

export function formatAgendaDate(d: Date): string {
  if (!d) return "";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function toDateInput(d: Date): string {
  if (!d) return "";
  return d.toISOString().slice(0, 10);
}

export function suggestNextDate(agendaDays: Array<{ date: string }>): Date | null {
  if (!agendaDays || agendaDays.length === 0) return null;
  const lastDay = agendaDays[agendaDays.length - 1];
  const parsed = parseAgendaDate(lastDay.date);
  if (!parsed) return null;
  const next = new Date(parsed);
  next.setDate(next.getDate() + 1);
  return next;
}

export function expandDateRange(rangeStr: string): Date[] {
  if (!rangeStr) return [];
  const m = rangeStr.match(/([A-Za-z]+)\s+(\d+)[–\-](\d+),?\s*(\d{4})?/);
  if (m) {
    const month = MONTHS.findIndex(mo => mo.toLowerCase() === m[1].toLowerCase().slice(0, 3));
    const start = parseInt(m[2]);
    const end   = parseInt(m[3]);
    const year  = m[4] ? parseInt(m[4]) : new Date().getFullYear();
    if (month >= 0 && start <= end) {
      return Array.from({ length: end - start + 1 }, (_, i) => new Date(year, month, start + i, 12, 0, 0));
    }
  }
  const single = parseAgendaDate(rangeStr);
  return single ? [single] : [];
}

export function isDayInPast(dateStr: string): boolean {
  const parsed = parseAgendaDate(dateStr);
  if (!parsed) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed < today;
}

// Initial collapse state for the on-screen itinerary, keyed by day id. Past days
// (device-local calendar date — see isDayInPast) start collapsed; the current day
// and all future days start expanded. When the whole tour is already over (every
// day past), only the LAST day stays expanded so a finished itinerary still leads
// with something. Device-local is correct: hosts author times in the tour's local
// clock and live viewers are physically in the tour's timezone, so the device's
// calendar day IS the tour day during the trip (only the calendar day matters here,
// not clock times). Collapse is DISPLAY-ONLY — callers keep every day in the
// rendered output and let the viewer expand any day; this just seeds the map.
export function initialCollapsedDays(days: { id: string; date: string }[]): Record<string, boolean> {
  if (days.length === 0) return {};
  const past = days.map(d => isDayInPast(d.date));
  const allPast = past.every(Boolean);
  // WHILE ON TOUR (today falls on one of the itinerary days) everything except
  // the current day starts collapsed (August 2026 request): past days AND the
  // days still ahead, so the viewer lands straight on today's schedule.
  const todayIdx = days.findIndex(d => isDayToday(d.date));
  if (todayIdx !== -1) {
    return Object.fromEntries(days.map((d, i) => [d.id, i !== todayIdx]));
  }
  return Object.fromEntries(
    days.map((d, i) => [d.id, allPast ? i !== days.length - 1 : past[i]]),
  );
}

// True when the itinerary day is the device-local calendar day.
export function isDayToday(dateStr: string): boolean {
  const parsed = parseAgendaDate(dateStr);
  if (!parsed) return false;
  return sameDay(parsed, new Date());
}

// "On tour" = today is one of the itinerary days. From the SECOND day onward the
// Trip Information card starts minimized so the current day is what the viewer
// sees first (August 2026 request); on day one it stays open.
export function tripInfoStartsCollapsed(days: { date: string }[]): boolean {
  const idx = days.findIndex(d => isDayToday(d.date));
  return idx > 0;
}

// ─── Map URL ──────────────────────────────────────────────────────────────────

const FAKE_MAP_SUFFIXES = [
  "/ewr","/slc","/rigbyhs","/slcairport","/lehmancollege","/highline","/chelseamarket",
  "/holidayinnchelsea","/lincolncenter","/timessquare","/redstairs","/ellens","/gershwin",
  "/summitvanderbilt","/vanderbiltmarket","/apollotheater","/jazzmuseum","/rayspizza",
  "/amnh","/centralparkwalk","/stbarts","/batterypark","/ellisisland","/911museum",
  "/hudsoneats","/anitas","/brooklynbridge","/puglias","/centerville","/maverick",
  "/jfk","/centralparkwalk","/jazzmuseum",
];

export function getMapUrl(mapLink: string | null, address: string | null): string | null {
  if (mapLink && mapLink.startsWith("http")) {
    const isFake = FAKE_MAP_SUFFIXES.some(s => mapLink.endsWith(s));
    if (!isFake) return mapLink;
  }
  if (address && address.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
  }
  return null;
}

// ─── Roster calculations ──────────────────────────────────────────────────────

export function calcRoster(members: TourMemberRow[], busCapacity: number) {
  const students   = members.filter(m => m.type === "student");
  const chaperones = members.filter(m => m.type === "chaperone");
  const hosts      = members.filter(m => m.type === "tour-host" || m.type === "teacher");
  const drivers    = members.filter(m => m.type === "driver");
  const busRiders  = members.filter(m => m.type !== "driver").length;
  const busesNeeded = busCapacity > 0 ? Math.ceil(busRiders / busCapacity) : 1;
  const payingCount = students.length + chaperones.length;
  return { students, chaperones, hosts, drivers, busRiders, busesNeeded, payingCount };
}

export function calcRooms(members: TourMemberRow[], roomConfig: RoomConfig) {
  const boys = members.filter(m => m.type === "student" && m.gender === "male").length;
  const girls = members.filter(m => m.type === "student" && m.gender === "female").length;
  const boysPerRoom = roomConfig?.boysPerRoom || 4;
  const girlsPerRoom = roomConfig?.girlsPerRoom || 4;
  const boyRooms = Math.ceil(boys / boysPerRoom);
  const girlRooms = Math.ceil(girls / girlsPerRoom);
  return { boys, girls, boyRooms, girlRooms, totalRooms: boyRooms + girlRooms };
}

// ─── Formatting ───────────────────────────────────────────────────────────────

export function fmt$(n: number | null | undefined): string {
  return "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function getStatus(id: string) {
  return STATUSES.find(s => s.id === id) || STATUSES[0];
}

export function getAgendaType(value: string) {
  return AGENDA_TYPES.find(t => t.value === value) || AGENDA_TYPES[0];
}

// ─── Overview command center helpers ───────────────────────────────────────────

// Distinct, readable colors for the calendar's "By Host" mode. Cycles if there
// are more hosts than colors.
export const HOST_PALETTE = [
  "#2563eb", "#db2777", "#16a34a", "#d97706", "#7c3aed",
  "#0891b2", "#dc2626", "#4f46e5", "#ca8a04", "#0d9488",
] as const;

// Build a stable hostId → color map. Sorting by id keeps colors consistent
// across renders regardless of tour ordering.
export function buildHostColorMap(hostIds: (string | null | undefined)[]): Record<string, string> {
  const unique = Array.from(new Set(hostIds.filter((id): id is string => !!id))).sort();
  const map: Record<string, string> = {};
  unique.forEach((id, i) => { map[id] = HOST_PALETTE[i % HOST_PALETTE.length]; });
  return map;
}

// Resolve a tour's display host name. Prefers the joined `tour_hosts` row (the
// assigned account owner — e.g. Mike Crockett), then falls back to the free-text
// traveling/planning host columns, and only shows "Unassigned" when none exist.
// Used by the calendar so a tour with a real host never renders as "Unassigned".
export function hostNameOf(tour: {
  tour_hosts?: { name?: string | null } | null;
  traveling_tour_host?: string | null;
  planning_tour_host?: string | null;
}): string {
  return (
    tour.tour_hosts?.name?.trim() ||
    tour.traveling_tour_host?.trim() ||
    tour.planning_tour_host?.trim() ||
    "Unassigned"
  );
}

export function initialsFrom(name: string | null | undefined, fallback = "?"): string {
  if (!name) return fallback;
  return name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase() || fallback;
}

// ─── Tour date range (calendar fallback) ──────────────────────────────────────
// September 2026: the New Tour form only takes free-text dates ("Apr 14-18,
// 2026"), and start_date / end_date are only set from the Trip Information
// Departure / Return pickers, so 29 of 69 open tours never showed on the
// calendar. This reads the free text when the real columns are empty.
// Handles "March 12-16, 2027", "May 5 - 17, 2027", "Feb 26th-Mar 1st, 2027",
// "April 4th- April 10th", "April 29-May 2, 2027", "March 27-April1, 2027",
// "02/17/27-02/22/27" and a single "May 15th, 2026". With no year, the first
// occurrence on or after (anchor - 60 days) is used, the anchor being when the
// tour was created.
const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseTourDateText(text: string | null | undefined, anchor: Date = new Date()): { start: Date; end: Date } | null {
  const t = (text ?? "").trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  if (!t) return null;
  const mk = (y: number, m: number, d: number) => {
    const x = new Date(y, m, d, 12, 0, 0);
    return x.getMonth() === m && x.getDate() === d ? x : null;
  };
  const fullYear = (y: string) => (y.length === 2 ? 2000 + parseInt(y, 10) : parseInt(y, 10));

  // Numeric: 02/17/27-02/22/27 or 2/17/2027 - 2/22/2027 or a single 2/17/27.
  const num = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*[-\u2013]\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4}))?$/);
  if (num) {
    const s = mk(fullYear(num[3]), parseInt(num[1], 10) - 1, parseInt(num[2], 10));
    const e = num[4] ? mk(fullYear(num[6]), parseInt(num[4], 10) - 1, parseInt(num[5], 10)) : s;
    return s && e && e >= s ? { start: s, end: e } : null;
  }

  // Month-name forms.
  const re = /^([a-z]+)\.?\s+(\d{1,2})(?:\s*,?\s*(\d{4}))?(?:\s*[-\u2013]\s*(?:([a-z]+)\.?\s*)?(\d{1,2}))?(?:\s*,?\s*(\d{4}))?$/;
  const m = t.match(re);
  if (!m) return null;
  const m1 = MONTH_KEYS.indexOf(m[1].slice(0, 3));
  const m2 = m[4] ? MONTH_KEYS.indexOf(m[4].slice(0, 3)) : m1;
  if (m1 < 0 || m2 < 0) return null;
  const d1 = parseInt(m[2], 10);
  const d2 = m[5] ? parseInt(m[5], 10) : d1;
  const explicitYear = m[6] ? parseInt(m[6], 10) : m[3] ? parseInt(m[3], 10) : null;

  let endYear: number;
  if (explicitYear !== null) {
    endYear = explicitYear;
  } else {
    const floor = new Date(anchor.getTime() - 60 * 86400000);
    endYear = anchor.getFullYear();
    const trial = mk(endYear, m1, d1);
    if (trial && trial < floor) endYear += 1;
    if (m2 < m1) endYear += 1; // "Dec 28-Jan 2" crosses the year
  }
  const startYear = m2 < m1 ? endYear - 1 : endYear;
  const start = mk(startYear, m1, d1);
  const end = mk(endYear, m2, d2);
  if (!start || !end || end < start) return null;
  return { start, end };
}

// The tour's date range: the real start_date / end_date columns first, else
// the free-text dates. Null when neither can be read.
export function tourDateRange(tour: { start_date?: string | null; end_date?: string | null; dates?: string | null; created_at?: string | null }): { start: Date; end: Date; fromText: boolean } | null {
  const s = parseISODate(tour.start_date);
  if (s) {
    const e = parseISODate(tour.end_date) ?? s;
    return { start: s, end: e < s ? s : e, fromText: false };
  }
  const anchor = tour.created_at ? new Date(tour.created_at) : new Date();
  const r = parseTourDateText(tour.dates, Number.isNaN(anchor.getTime()) ? new Date() : anchor);
  return r ? { ...r, fromText: true } : null;
}

// ─── Confirmed / paid status (September 2026) ────────────────────────────────
// An item counts as confirmed when someone checked "Confirmed" OR a
// confirmation file or link is attached. One rule for every count in the app.
export function isItemConfirmed(item: { confirmed?: boolean | null; confirmation_urls?: string[] | null }): boolean {
  return item.confirmed === true || (item.confirmation_urls?.length ?? 0) > 0;
}

// Payment label for an item: Paid in Full wins, then Pay on-site (October
// 2026: paid on site rather than through Till), then Deposit Paid.
export type PaymentStatus = "paid" | "venue" | "deposit" | "unpaid";
export function paymentStatus(item: { cost_paid?: boolean | null; deposit_paid?: boolean | null; pay_at_venue?: boolean | null }): PaymentStatus {
  if (item.cost_paid) return "paid";
  if (item.pay_at_venue) return "venue";
  if (item.deposit_paid) return "deposit";
  return "unpaid";
}

export const PAYMENT_LABEL = { paid: "Paid in Full", venue: "Pay on-site", deposit: "Deposit Paid", unpaid: "Unpaid" } as const;

// Whether an item has any payment detail worth a chip.
export function hasPaymentInfo(item: { cost?: number | null; cost_paid?: boolean | null; deposit_paid?: boolean | null; pay_at_venue?: boolean | null }): boolean {
  return (item.cost ?? 0) > 0 || !!item.deposit_paid || !!item.cost_paid || !!item.pay_at_venue;
}

// Parse a DATE column ('YYYY-MM-DD') to a local Date at noon (avoids TZ drift).
export function parseISODate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

// Human date label for a tour: prefer the free-text `dates`, else derive from
// the start/end DATE columns. Falls back to "Dates TBD".
export function tourDateLabel(
  dates: string | null | undefined,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): string {
  if (dates && dates.trim()) return dates;
  const s = parseISODate(startDate);
  if (!s) return "Dates TBD";
  const e = parseISODate(endDate) ?? s;
  const fmt = (d: Date) => `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
  if (!sameDay(s, e)) return `${fmt(s)} – ${fmt(e)}, ${e.getFullYear()}`;
  return `${fmt(s)}, ${s.getFullYear()}`;
}
