"use client";

import { useRouter, usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type { TourHostRow } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import BrandLockup from "@/components/shared/BrandLockup";
import ThemeToggle from "@/components/shared/ThemeToggle";
import HelpWidget from "@/components/help/HelpWidget";
import { sendHelpRequest } from "./requests/actions";
import type { HelpRole } from "@/lib/help/shared";
import { KanbanSquare, LayoutGrid, FileText, Users, Inbox } from "lucide-react";
import { BRAND } from "@/lib/helpers";
import { isAdmin, canUseQuoteBuilder } from "@/lib/roles";

// Help and Requests header info, from public.help_header() in the layout.
// null means no Help button and no Requests link.
export interface HelpHeader {
  role: HelpRole;
  waiting: number;
  gatekeepers: string[];
}

interface Props {
  children: React.ReactNode;
  user: User;
  tourHost: TourHostRow | null;
  help: HelpHeader | null;
}

// Quote Builder is admin-only. With this flag on, the nav link renders for admins
// only (the routes themselves also enforce admin); non-admin hosts never see it.
const SHOW_QUOTE_BUILDER_NAV = true;

const BASE_NAV_LINKS = [
  { href: "/dashboard", label: "Tour Pipeline", Icon: KanbanSquare },
];

export default function DashboardShell({ children, user, tourHost, help }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const initials = tourHost?.initials ||
    (tourHost?.name || user.email || "TH").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

  // Quote Builder and Team Access are admin-only (role already arrives via
  // tourHost.role). isAdmin() rather than an inline role comparison, so a
  // super_admin keeps every link. Each route enforces admin server-side as well;
  // hiding the links just keeps the nav honest about what a host can open.
  // Overview is open to everyone (its revenue row and banner library are gated
  // inside the page).
  const admin = isAdmin(tourHost?.role);
  const navLinks = [
    { href: "/overview", label: "Overview", Icon: LayoutGrid },
    ...BASE_NAV_LINKS,
    // Quote Builder: active admins (canUseQuoteBuilder).
    ...(SHOW_QUOTE_BUILDER_NAV && canUseQuoteBuilder(tourHost)
      ? [{ href: "/quote-builder", label: "Quote Page", Icon: FileText }]
      : []),
    ...(admin ? [{ href: "/admin/users", label: "Team Access", Icon: Users }] : []),
    // Requests: everyone who can send one. The badge counts new requests
    // waiting for this person (approvers and support).
    ...(help ? [{ href: "/requests", label: "Requests", Icon: Inbox, badge: help.waiting }] : []),
  ];

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--page)", display: "flex", flexDirection: "column" }}>
      {/* Top nav */}
      {/* Responsive: the lockup shrinks and the nav drops to its own scrolling
          row at narrow widths (see .app-header rules in globals.css), so the
          logo never overlaps the menu at half-screen or phone sizes. */}
      <header className="app-header" style={{ background: BRAND.navy, padding: "0 24px", minHeight: 72, display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, gap: 12 }}>
        <div
          className="app-brand"
          onClick={() => router.push("/dashboard")}
          style={{ cursor: "pointer", display: "flex", alignItems: "center", flexShrink: 0 }}
        >
          {/* Brand lockup: crisp mark PNG + live Fjalla One wordmark. Light on navy. */}
          <BrandLockup height={52} variant="light" className="brand-lockup--nav" />
        </div>

        {/* Primary nav */}
        <nav className="app-nav" style={{ display: "flex", alignItems: "center", gap: 4, marginRight: "auto", marginLeft: 28, minWidth: 0 }}>
          {navLinks.map(({ href, label, Icon, badge }: { href: string; label: string; Icon: typeof Inbox; badge?: number }) => {
            const active = pathname === href || (href === "/dashboard" && pathname.startsWith("/tour"));
            return (
              <button
                key={href}
                onClick={() => router.push(href)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 13px",
                  borderRadius: 8, border: "none", cursor: "pointer", fontFamily: "inherit",
                  fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0,
                  background: active ? "rgba(255,255,255,0.12)" : "transparent",
                  color: active ? "#fff" : "rgba(255,255,255,0.6)",
                }}
              >
                <Icon size={15} />
                {label}
                {!!badge && badge > 0 && (
                  <span
                    aria-label={`${badge} new`}
                    style={{ background: "#f97316", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 700, padding: "1px 7px", lineHeight: 1.5 }}
                  >
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="app-user" style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{
              width: 30,
              height: 30,
              borderRadius: "50%",
              background: BRAND.blue,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 700,
              color: "#fff",
            }}>
              {initials}
            </div>
            <span className="app-user-name" style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>
              {tourHost?.name || user.email}
            </span>
          </div>
          <ThemeToggle />
          <button
            onClick={() => router.push("/account")}
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "rgba(255,255,255,0.7)",
              borderRadius: 6,
              padding: "5px 12px",
              fontSize: 12,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Account
          </button>
          <button
            onClick={handleSignOut}
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "rgba(255,255,255,0.7)",
              borderRadius: 6,
              padding: "5px 12px",
              fontSize: 12,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Page content */}
      <main className="app-main" style={{ flex: 1, padding: 24, maxWidth: 1400, width: "100%", margin: "0 auto", minWidth: 0 }}>
        {children}
      </main>

      {help && <HelpWidget role={help.role} gatekeeperNames={help.gatekeepers} send={sendHelpRequest} />}
    </div>
  );
}
