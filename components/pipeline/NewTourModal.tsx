"use client";

import { useState } from "react";
import { BRAND, STATUSES, PERSONAS, DEFAULT_ACTIVE_PERSONAS } from "@/lib/helpers";
import { DateRangePicker } from "@/components/shared/DatePicker";
import { formatTourDates } from "@/lib/dateInput";

interface Props {
  onClose: () => void;
  onCreate: (fields: {
    name: string; school: string; destination: string;
    dates: string; startDate: string; endDate: string;
    status: string; transport_type: string;
    activePersonas: string[]; personaLabels: Record<string, string>;
    isPersonal: boolean;
  }) => Promise<void>;
}

const inp: React.CSSProperties = {
  width: "100%", border: "1.5px solid var(--border)", borderRadius: 8,
  padding: "8px 12px", fontSize: 13, color: "var(--text)", fontFamily: "inherit",
  background: "var(--surface)", outline: "none", boxSizing: "border-box",
};

const TRANSPORT = [
  { value: "flight", label: "Flight" },
  { value: "bus", label: "Charter Bus" },
  { value: "both", label: "Comparing Both" },
];

export default function NewTourModal({ onClose, onCreate }: Props) {
  const [form, setForm] = useState({
    // Dates are picked as a range (December 2026, Linda): the first and last
    // day, like an airline ticket. The Dates label is written from them.
    name: "", school: "", destination: "", startDate: "", endDate: "",
    status: "bid", transport_type: "flight",
    activePersonas: [...DEFAULT_ACTIVE_PERSONAS] as string[],
    personaLabels: {} as Record<string, string>,
    // Personal tour (December 2026, Linda): a family trip or anything that is
    // not an Infinity tour. Only the person who makes it can see it.
    isPersonal: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const f = (patch: Partial<typeof form>) => setForm(p => ({ ...p, ...patch }));

  function togglePersona(key: string) {
    const p = PERSONAS.find(x => x.key === key);
    if (!p || p.locked) return;
    const next = form.activePersonas.includes(key)
      ? form.activePersonas.filter(k => k !== key)
      : [...form.activePersonas, key];
    f({ activePersonas: PERSONAS.filter(x => next.includes(x.key)).map(x => x.key) });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { setError("Tour name is required."); return; }
    if (!form.school.trim() && !form.isPersonal) { setError("School name is required."); return; }
    setSaving(true);
    setError("");
    // Drop blank label overrides.
    const personaLabels = Object.fromEntries(
      Object.entries(form.personaLabels).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v),
    );
    try {
      const endDate = form.endDate || form.startDate;
      await onCreate({ ...form, endDate, dates: formatTourDates(form.startDate, endDate), personaLabels });
    } catch {
      setError("Something went wrong. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(10,25,40,.65)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: "var(--surface)", borderRadius: 16, boxShadow: "0 24px 80px rgba(0,0,0,.3)", width: "100%", maxWidth: 520, maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: "1.5px solid var(--surface-3)", background: BRAND.navy }}>
          <span style={{ fontSize: 15, fontWeight: 400, color: "#fff", fontFamily: "'Fjalla One', Georgia, sans-serif", letterSpacing: 0.3 }}>New Tour</span>
          <button onClick={onClose} style={{ background: "rgba(255,255,255,.15)", border: "none", cursor: "pointer", color: "#fff", borderRadius: 6, padding: "4px 8px", fontSize: 18, lineHeight: 1, display: "flex", alignItems: "center" }}>×</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 24, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Tour Name *</label>
            <input style={inp} value={form.name} onChange={e => f({ name: e.target.value })} placeholder="Westridge HS — NYC Spring Musical" autoFocus />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>{form.isPersonal ? "Group" : "School *"}</label>
            <input style={inp} value={form.school} onChange={e => f({ school: e.target.value })} placeholder={form.isPersonal ? "Deming family" : "Westridge High School"} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Destination</label>
            <input style={inp} value={form.destination} onChange={e => f({ destination: e.target.value })} placeholder="New York, NY" />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Dates</label>
            <DateRangePicker start={form.startDate} end={form.endDate} onChange={r => f({ startDate: r.start, endDate: r.end })} />
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Status</label>
              <select style={{ ...inp, background: "var(--surface)" }} value={form.status} onChange={e => f({ status: e.target.value })}>
                {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Transport</label>
              <select style={{ ...inp, background: "var(--surface)" }} value={form.transport_type} onChange={e => f({ transport_type: e.target.value })}>
                {TRANSPORT.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: 0.8 }}>Participant Personas</label>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {PERSONAS.map(p => {
                const on = form.activePersonas.includes(p.key);
                return (
                  <div key={p.key} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <input type="checkbox" checked={on} disabled={p.locked} onChange={() => togglePersona(p.key)}
                      style={{ accentColor: BRAND.navy, width: 15, height: 15, cursor: p.locked ? "default" : "pointer", flexShrink: 0 }} />
                    <span style={{ width: 84, flexShrink: 0, fontSize: 12, fontWeight: 700, color: on ? "var(--text)" : "var(--muted-2)" }}>{p.default}</span>
                    <input
                      style={{ ...inp, padding: "6px 10px", fontSize: 12 }}
                      value={form.personaLabels[p.key] ?? ""}
                      placeholder={`Label (default: ${p.default})`}
                      onChange={e => f({ personaLabels: { ...form.personaLabels, [p.key]: e.target.value } })}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Personal tour: small and last, so it does not compete with the
              tour fields (Linda, Dec 16). */}
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 12, color: "var(--muted)" }}>
            <input type="checkbox" checked={form.isPersonal} onChange={e => f({ isPersonal: e.target.checked })}
              style={{ accentColor: BRAND.navy, width: 14, height: 14, margin: 0, cursor: "pointer", flexShrink: 0 }} />
            Personal tour (won&apos;t show as an Infinity tour)
          </label>

          {error && (
            <div style={{ background: "var(--red-bg)", color: "var(--red-text)", borderRadius: 8, padding: "9px 14px", fontSize: 13 }}>{error}</div>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button type="button" onClick={onClose} style={{ flex: 1, background: "var(--surface-3)", color: "var(--muted)", border: "1.5px solid var(--border)", borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              Cancel
            </button>
            <button type="submit" disabled={saving} style={{ flex: 1, background: BRAND.navy, color: "#fff", border: "none", borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 600, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit", opacity: saving ? 0.7 : 1 }}>
              {saving ? "Creating..." : "Create Tour"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
