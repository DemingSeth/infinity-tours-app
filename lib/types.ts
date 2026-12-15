export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

// ─── Database types ────────────────────────────────────────────────────────────

export interface Database {
  public: {
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
    Tables: {
      tour_hosts: {
        Row: TourHostRow;
        Insert: Omit<TourHostRow, "created_at">;
        Update: Partial<Omit<TourHostRow, "id">>;
        Relationships: [];
      };
      tours: {
        Row: TourRow;
        Insert: Omit<TourRow, "id" | "created_at" | "updated_at">;
        Update: Partial<Omit<TourRow, "id" | "created_at">>;
        Relationships: [];
      };
      agenda_days: {
        Row: AgendaDayRow;
        Insert: Omit<AgendaDayRow, "id">;
        Update: Partial<Omit<AgendaDayRow, "id">>;
        Relationships: [];
      };
      agenda_items: {
        Row: AgendaItemRow;
        Insert: Omit<AgendaItemRow, "id" | "created_at">;
        Update: Partial<Omit<AgendaItemRow, "id" | "created_at">>;
        Relationships: [];
      };
      agenda_feedback: {
        Row: AgendaFeedbackRow;
        Insert: Omit<AgendaFeedbackRow, "id" | "submitted_at">;
        Update: Partial<Omit<AgendaFeedbackRow, "id">>;
        Relationships: [];
      };
      tour_members: {
        Row: TourMemberRow;
        Insert: Omit<TourMemberRow, "id">;
        Update: Partial<Omit<TourMemberRow, "id">>;
        Relationships: [];
      };
      participant_groups: {
        Row: ParticipantGroupRow;
        Insert: Omit<ParticipantGroupRow, "id" | "created_at">;
        Update: Partial<Omit<ParticipantGroupRow, "id" | "created_at">>;
        Relationships: [];
      };
      participant_group_members: {
        Row: ParticipantGroupMemberRow;
        Insert: ParticipantGroupMemberRow;
        Update: Partial<ParticipantGroupMemberRow>;
        Relationships: [];
      };
      vendors: {
        Row: VendorRow;
        Insert: Omit<VendorRow, "id" | "created_at">;
        Update: Partial<Omit<VendorRow, "id" | "created_at">>;
        Relationships: [];
      };
      post_trip: {
        Row: PostTripRow;
        Insert: Omit<PostTripRow, "id">;
        Update: Partial<Omit<PostTripRow, "id">>;
        Relationships: [];
      };
      post_trip_reviews: {
        Row: PostTripReviewRow;
        Insert: Omit<PostTripReviewRow, "id" | "submitted_at">;
        Update: Partial<Omit<PostTripReviewRow, "id">>;
        Relationships: [];
      };
      tour_notes: {
        Row: TourNoteRow;
        Insert: Omit<TourNoteRow, "id" | "created_at" | "updated_at">;
        Update: Partial<Omit<TourNoteRow, "id" | "created_at">>;
        Relationships: [];
      };
    };
  };
}

// ─── Row types ────────────────────────────────────────────────────────────────

// Mirrors the tour_hosts.role check constraint. Gate admin ACCESS through the
// helpers in lib/roles.ts rather than comparing these strings inline.
export type HostRole = "host" | "admin" | "super_admin";

export interface TourHostRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  initials: string | null;
  company: string | null;
  role: HostRole;
  // Deactivated accounts keep their credentials but are refused by the
  // dashboard layout, and are filtered out of list_personnel().
  is_active: boolean;
  created_at: string;
}

// Shape returned by the admin_list_users() RPC: the tour_hosts row joined to the
// auth.users columns an admin needs to see. Read-only; role and active changes
// go through admin_set_host_role / admin_set_host_active.
export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  initials: string | null;
  role: HostRole;
  is_active: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  invited_at: string | null;
  confirmed: boolean;
}

export type TourStatus = "bid" | "committed" | "in-progress" | "closed";
export type TransportType = "bus" | "flight" | "both";

export interface RoomConfig {
  boysPerRoom: number;
  girlsPerRoom: number;
}

export interface AccessCodes {
  coordinator: string;
  teacher: string;
  driver: string;
  student: string;
  chaperone?: string;
}

// A named person reference used by the multi-teacher / multi-host Trip
// Information rows. `contact` holds an email (teachers / consultants) or a
// phone (tour hosts); `phone` is the separate phone number carried by teachers
// and consultants, who list an email and a phone side by side.
export interface PersonRef {
  name: string;
  contact?: string | null;
  phone?: string | null;
  // tour_hosts.id when the person was picked from the staff dropdown. This is
  // what grants a listed consultant / tour host edit access to the tour (see
  // can_edit_tour() in the database and canEditTour() in lib/roles.ts).
  id?: string | null;
  // Optional link for the person's name, e.g. a Tour Host bio (September 2026).
  url?: string | null;
}

// Host-named extra Trip Information row: plain text, or a link when `url` is set.
// `visibility` restricts the row to specific personas (persona key -> bool);
// missing/empty means everyone sees it.
export interface CustomTripRow {
  id: string;
  label: string;
  value?: string | null;
  url?: string | null;
  visibility?: Record<string, boolean> | null;
  // When true the row offers a confirmation attachment (September 2026).
  // Stored in tour_confirmations with type "custom:<row id>".
  confirmation?: boolean | null;
}

// Free-text overrides for the derived Flight / Hotel / Bus Trip Information
// rows. Non-empty text replaces the itinerary-derived summary (supports tours
// with multiple flights, hotels, or buses). Departure / Return let the host add
// bus or flight times beneath the date (or replace it entirely).
export interface TripInfoOverrides {
  flight?: string | null;
  hotel?: string | null;
  bus?: string | null;
  departure?: string | null;
  return?: string | null;
}

// A tour-defined participant group for multi-group tours (band, choir, drama).
// Items can be tagged with group ids; untagged items apply to everyone.
export interface TourGroup {
  id: string;
  name: string;
}

export interface TourRow {
  id: string;
  tour_host_id: string;
  name: string;
  school: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  planning_tour_host: string | null;
  traveling_tour_host: string | null;
  destination: string | null;
  alt_destination: string | null;
  dates: string | null;
  start_date: string | null;
  end_date: string | null;
  date_flexible: boolean;
  /** Personal tour (December 2026, Linda): only the owner can see or edit it.
   *  Optional so the app runs before the column exists. */
  is_personal?: boolean | null;
  status: TourStatus;
  transport_type: TransportType;
  bus_capacity: number;
  company_pct: number;
  room_config: RoomConfig;
  student_count: number;
  boys_count: number;
  girls_count: number;
  activities: string[];
  notes: string | null;
  access_codes: AccessCodes;
  // Optional banner photo shown behind the itinerary header tile. Null → solid navy.
  banner_image_url: string | null;
  // Focal point (percent across/down) applied as object-position when the banner
  // is cropped into the header tile. Default 50/50 = centered.
  banner_focus_x: number;
  banner_focus_y: number;
  // Participant personas enabled for this tour (drives preview buttons, access
  // codes, and label usage). persona_labels holds per-persona label overrides.
  active_personas: string[];
  persona_labels: Record<string, string>;
  // When true, students/guests are invited to leave whole-tour feedback (a card
  // at the bottom of the itinerary, plus an end-of-tour banner). Host-toggleable.
  general_feedback_enabled: boolean;
  // Bus company name shown in Trip Information (replaces parsing the bus item title).
  bus_company: string | null;
  // Host-only bus driver contact. Never exposed to participants / the public RPC.
  bus_driver_contact: { name: string | null; phone: string | null } | null;
  // Manual per-persona participant count overrides, e.g. { student: 26 }. When a
  // key is present, Trip Information uses it instead of the roster-derived count.
  participant_counts: Record<string, number>;
  // Free-text override for the Participants row in Trip Information. When non-empty
  // it replaces the structured per-persona breakdown + total (host-controlled).
  participants_display_override: string | null;
  // Free-text overrides for the Flight / Hotel / Bus Trip Information rows.
  trip_info_overrides: TripInfoOverrides;
  // Host-named extra Trip Information rows (text or links).
  custom_trip_rows: CustomTripRow[];
  // Multiple teachers ({ name, contact: email, phone }). Empty → fall back to
  // the legacy single contact_name / contact_email pair.
  teachers: PersonRef[];
  // Multiple tour hosts ({ name, contact: phone }). Empty → fall back to the
  // legacy traveling_tour_host + host profile phone.
  tour_hosts_list: PersonRef[];
  // Multiple tour consultants / travel planners ({ name, contact: email,
  // phone }). Empty → fall back to the legacy planning_tour_host single field.
  consultants: PersonRef[];
  // Tour-level map images for bus drivers (visible to hosts + bus drivers only).
  driver_map_urls: string[];
  // Multi-group tours: the groups travelers belong to (band, choir, ...).
  groups: TourGroup[];
  // When true, Trip Information confirmation links (flight / hotel / bus) are
  // also shown on the Teacher view. Tour hosts always see them; students,
  // chaperones and bus drivers never do.
  confirmations_teacher_visible: boolean;
  // Personas (besides the Tour Host, who always sees them) that see
  // confirmation documents on shared links (October 2026). Teacher stays in
  // sync with confirmations_teacher_visible.
  confirmation_personas?: string[] | null;
  // When true, every Internal Note also shows on the Teacher view (tours with
  // no traveling Tour Host, where the teacher runs the trip).
  internal_notes_teacher_visible: boolean;
  // Which viewers see the Summary of Itinerary on shared links and print
  // (persona keys). The editor always shows it to staff.
  summary_personas?: string[] | null;
  // Host-chosen order of the Trip Information rows (row keys such as
  // "teacher", "flight", "custom:<id>"). Missing keys append in default order.
  trip_info_row_order: string[];
  created_at: string;
  updated_at: string;
}

export interface AgendaDayRow {
  id: string;
  tour_id: string;
  day_number: number;
  date: string;
  collapsed: boolean;
  sort_order: number;
  // Optional host-written title shown beside "Day N  date" (October 2026).
  title?: string | null;
}

export type AgendaItemType = "travel" | "activity" | "food" | "hotel" | "free" | "break" | "meeting" | "instructions" | "general";
export type MealPayType = "group" | "stipend" | "disney_dining" | "";
export type TravelMethod = "bus" | "flight" | "subway" | "train" | "walking" | "rideshare" | "ferry" | "cruise" | "gas_station" | "";

// A single meal-money entry. "group" and "hotel_breakfast" carry no amount (the
// meal is covered — as a group, or included with the hotel stay); stipend /
// disney_dining / cash each carry their own dollar amount. A meal may hold
// several entries at once (e.g. Group Meal + Cash).
export type MealMoneyType = "group" | "hotel_breakfast" | "delivered" | "stipend" | "disney_dining" | "cash" | "not_included";
export interface MealMoneyEntry {
  type: MealMoneyType;
  amount?: number | null;
}

// Audience for an item's Internal Note. Tour hosts always see internal notes;
// `hosts` marks which host the note is addressed to (and is what the itinerary
// prints in place of "Internal:"), while `personas` opens the note to another
// participant persona's own itinerary view.
export interface NoteAudience {
  hosts?: string[];
  personas?: string[];
}

export interface ItemVisibility {
  coordinator: Record<string, boolean>;
  teacher: Record<string, boolean>;
  driver: Record<string, boolean>;
  student: Record<string, boolean>;
}

export interface AgendaItemRow {
  id: string;
  day_id: string;
  tour_id: string;
  sort_order: number;
  time: string | null;
  // Optional end time ("11:30 AM"); displayed as a range with `time`.
  end_time: string | null;
  type: AgendaItemType;
  // Multi-select activity sub-types (theme_park, disney, medieval_times, …) and
  // travel methods (bus, walking, …). These arrays are authoritative; an item
  // may carry zero or more of each, independently toggleable.
  activity_subtypes: string[];
  travel_methods: string[];
  // LEGACY (dormant rollback insurance — kept backfilled/synced to the first
  // array element, but not read by any live display or derivation).
  // For travel items the sub-type was stored in travel_method; for activity
  // items it was stored here (theme_park, disney, medieval_times, beach, etc.).
  activity_subtype: string | null;
  title: string;
  detail: string | null;
  public_note: string | null;
  address: string | null;
  map_link: string | null;
  website: string | null;
  travel_method: TravelMethod | null;
  // Host-chosen icon color for THIS item, any type (hex). Null = the item
  // type's own color. Read it through resolveIconColor(), which falls back to
  // the three legacy per-type columns below for items saved before August 2026.
  icon_color: string | null;
  // LEGACY per-type icon colors (dormant: still read as a fallback by
  // resolveIconColor, cleared whenever an item is saved from the editor).
  flight_icon_color: string | null;
  bus_icon_color: string | null;
  meeting_icon_color: string | null;
  // "Elevate Your Experience" link (Infinity travel assets / social). Separate
  // from `website`, which stays the venue link.
  elevate_url: string | null;
  // Group ids (tours.groups) this item applies to. Empty = everyone.
  group_tags: string[];
  // Write-in type name when the "Other (write in)" sub-type is chosen.
  custom_type_label: string | null;
  // Bus-driver map images for THIS item (host + driver only), e.g. a parking
  // or drop-off map for the stop. Separate from image_urls (visible to all).
  driver_map_urls: string[];
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  cost: number;
  // Paid in Full. deposit_paid and confirmed were split out September 2026
  // (Amy) so each can be checked off on its own.
  cost_paid: boolean;
  deposit_paid?: boolean;
  // Paid at the venue on the day, not through Till or in advance (October 2026).
  pay_at_venue?: boolean;
  // Manually checked "Confirmed". An attached confirmation also counts.
  confirmed?: boolean;
  // Summary of Itinerary checkbox: null = automatic, true = show, false = hide.
  summary_include?: boolean | null;
  driver_note: string | null;
  internal_note: string | null;
  // Authoritative meal-money list (see MealMoneyEntry). Multi-select.
  meal_money: MealMoneyEntry[];
  // LEGACY (dormant rollback insurance — backfilled/synced, not read live).
  meal_pay_type: MealPayType | null;
  stipend_amount: number | null;
  item_visibility: ItemVisibility | null;
  // Who the Internal Note is for (September 2026, Linda). `hosts` names tour
  // hosts from tours.tour_hosts_list the note is addressed to (empty = every
  // tour host, the historical behavior); `personas` lists participant personas
  // beyond the tour host that may also see it (Teacher today). An empty object
  // keeps a note exactly as it has always rendered: tour hosts only, "Internal:".
  internal_note_audience: NoteAudience | null;
  // Per-persona show/hide for this item (tour_host/teacher/student/chaperone/bus_driver → bool).
  persona_visibility: Record<string, boolean>;
  image_urls: string[];
  // Resized photo display heights (px) by photo URL; missing = standard 300px.
  image_sizes?: Record<string, number> | null;
  // Confirmation documents (PDF or image) linked to this itinerary item.
  // Stored in the shared agenda-images bucket; display-layer "Confirmations".
  confirmation_urls: string[];
  // When true, the host has intentionally marked this item as not needing a
  // confirmation, so it is not flagged as "Unconfirmed" or counted in the badge.
  // FUTURE PHASE: auto-default this by item type/sub-type — confirmation-bearing
  // travel/lodging (Flight, Hotel, Bus, Cruise, Ferry) → false (flag for action),
  // while Meeting Point, Break, Walking, and Free Time → true (no confirmation
  // expected). Not implemented yet; the data model already supports it.
  confirmation_not_required: boolean;
  // When true, students/guests see the per-item feedback control on the shared
  // itinerary. Off unless the host ticks it (new items start off, November 2026).
  feedback_enabled: boolean;
  created_at: string;
}

export type FeedbackSentiment = "😊" | "😐" | "😞";

export interface AgendaFeedbackRow {
  id: string;
  // Null = whole-tour ("general") feedback; otherwise the rated itinerary item.
  item_id: string | null;
  tour_id: string;
  role: string;
  sentiment: FeedbackSentiment;
  text: string | null;
  // Optional "What was the highlight?" — only used by general tour feedback.
  highlight?: string | null;
  submitted_at: string;
}

export type MemberType = "student" | "chaperone" | "tour-host" | "teacher" | "driver";

export interface TourMemberRow {
  id: string;
  tour_id: string;
  name: string;
  type: MemberType;
  gender: string | null;
  waiver: boolean;
  notes: string | null;
  // Structured roster fields (previously crammed into `notes`).
  dietary_restrictions: string | null;
  allergies: string | null;
  // Free-form extra attributes (label → value), e.g. { "T-Shirt": "L" }.
  custom_attributes: Record<string, string>;
  sort_order: number;
}

// ─── Participant grouping (foundation; no grouping UI in roster v1) ────────────
// A participant can belong to one or more groups. A group has a type — chaperone
// today, bus / rooming later — and may be led by a chaperone (a tour_member).
export type ParticipantGroupType = "chaperone" | "bus" | "rooming" | "other";

export interface ParticipantGroupRow {
  id: string;
  tour_id: string;
  type: ParticipantGroupType;
  name: string;
  chaperone_member_id: string | null;
  sort_order: number;
  created_at: string;
}

export interface ParticipantGroupMemberRow {
  group_id: string;
  member_id: string;
}

export interface VendorRow {
  id: string;
  name: string;
  category: string | null;
  rating: number;
  flag: boolean;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PostTripRow {
  id: string;
  tour_id: string;
  notes: string | null;
  school_feedback: string | null;
  what_worked: string | null;
  what_to_improve: string | null;
  do_next_time: string | null;
  do_not_repeat: string | null;
  completed: boolean;
  updated_at: string;
}

// Tour-host-submitted post-trip survey (separate from the free-form `post_trip`
// debrief notes). One row per tour; resubmitting updates the existing row.
export interface PostTripReviewRow {
  id: string;
  tour_id: string;
  host_id: string | null;
  overall_rating: number | null;
  went_well: string | null;
  to_improve: string | null;
  vendor_notes: string | null;
  submitted_at: string;
}

export type NotePriority = "low" | "medium" | "high";

// A timestamped overview note (multiple per tour, minimizable in the UI).
export interface TourNoteRow {
  id: string;
  tour_id: string;
  text: string;
  priority: NotePriority;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// A staff member from the personnel directory (list_personnel RPC), used to
// populate the Tour Host / Consultant dropdowns.
export interface PersonnelRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
}

// Curated banner image available to tour hosts (managed by admins).
export interface BannerImageLibraryRow {
  id: string;
  url: string;
  label: string;
  destination: string | null;
  /** Place tags (October 2026). Seeded from destination; the picker matches these. */
  tags: string[] | null;
  uploaded_by: string | null;
  created_at: string;
}

// Resolved "Trip Information" summary shown at the top of the itinerary view.
export interface TripInfo {
  teacherName: string | null;
  teacherEmail: string | null;
  tourHostName: string | null;
  tourHostPhone: string | null;
  // Multi-teacher / multi-host lists. Always at least one entry when the legacy
  // single fields carry data (buildTripInfo backfills from them).
  teachers: PersonRef[];
  tourHosts: PersonRef[];
  // Tour consultants (travel planners) — separate from the traveling tour host.
  // Multi-entry; consultantName mirrors the first for any single-value consumer.
  consultants: PersonRef[];
  consultantName: string | null;
  // Free-text overrides for Flight / Hotel / Bus rows (non-empty replaces the
  // derived summary) + host-named custom rows.
  overrides: TripInfoOverrides;
  customRows: CustomTripRow[];
  // Bus-driver map images (rendered only for hosts + bus drivers).
  driverMapUrls: string[];
  // Per-persona participant counts using the tour's custom labels. `key` is the
  // persona key (e.g. "student") so the host can edit each count inline.
  participants: { key: string; label: string; count: number }[];
  totalParticipants: number;
  // Host free-text override for the Participants row. Non-empty → render verbatim
  // in place of the breakdown + total. Null/empty → use the breakdown.
  participantsOverride: string | null;
  departure: string | null; // raw start date
  returnDate: string | null; // raw end date
  // Tour groups (for the custom-row / item group filters on shared views).
  groups: TourGroup[];
  // Active persona keys + label overrides (for per-persona custom rows).
  activePersonas: string[];
  personaLabels: Record<string, string>;
  // Whether teachers may see the confirmation links.
  confirmationsTeacherVisible: boolean;
  confirmationPersonas: string[];
  // Whether teachers see every internal note (no traveling Tour Host).
  internalNotesTeacherVisible: boolean;
  // Persona keys that see the Summary of Itinerary (default Tour Host only).
  summaryPersonas: string[];
  // Host-chosen Trip Information row order (row keys); empty = default.
  rowOrder: string[];
  flightName: string | null;
  flightAddress: string | null;
  hasFlight: boolean; // a flight travel item gives the Flight row something to show
  hotelName: string | null;
  hotelAddress: string | null;
  hotelRooms: string | null;
  busCompany: string | null;
  // Existing dispatch contact, derived from the bus itinerary item (preserved).
  busContactName: string | null;
  busContactPhone: string | null;
  // Host-only bus driver contact (from the tour record). Null in participant
  // payloads; TripInformation also hard-gates it on isHost.
  busDriverName: string | null;
  busDriverPhone: string | null;
  busCapacity: number | null;
  hasBus: boolean; // a bus travel item exists and the Bus row has text to show
  // Read-only confirmation links by type, used for the participant view link.
  // Authenticated host views fetch live (mutable) rows separately.
  confirmations: { type: string; label: string | null; file_url: string }[];
}

// A confirmation document (flight/hotel/bus/other) uploaded for a tour.
export interface TourConfirmationRow {
  id: string;
  tour_id: string;
  type: string;
  label: string | null;
  file_url: string;
  uploaded_by: string | null;
  uploaded_at: string;
}

// ─── App-level types (with relations) ─────────────────────────────────────────

export interface TourWithRelations extends TourRow {
  tour_hosts?: TourHostRow;
}

// Lightweight tour shape used by the dashboard pipeline + overview command center:
// the tour plus just the host fields and member fields those views render.
export interface TourWithHostAndMembers extends TourRow {
  tour_hosts: Pick<TourHostRow, "id" | "name" | "initials"> | null;
  tour_members: Pick<TourMemberRow, "id" | "type" | "waiver">[];
}

// Overview page shape: the pipeline shape plus the item fields the
// confirmation-completeness bars need.
export interface OverviewTour extends TourWithHostAndMembers {
  agenda_items: Pick<AgendaItemRow, "id" | "confirmation_urls" | "confirmation_not_required" | "confirmed">[];
}

export interface AgendaDayWithItems extends AgendaDayRow {
  agenda_items: AgendaItemWithFeedback[];
}

export interface AgendaItemWithFeedback extends AgendaItemRow {
  agenda_feedback: AgendaFeedbackRow[];
}

// ─── Role types ────────────────────────────────────────────────────────────────

export type Role = "coordinator" | "teacher" | "driver" | "student";

export interface RoleInfo {
  label: string;
  color: string;
  bg: string;
  rank: number;
}
