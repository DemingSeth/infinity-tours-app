import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/roles";
import TourDetailClient from "./TourDetailClient";

export default async function TourDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: tour }, { data: members }, { data: days }, { data: postTrip }, { data: postTripReview }, { data: viewerHost }, { data: generalFeedback }] = await Promise.all([
    supabase
      .from("tours")
      .select("*, tour_hosts(id, name, initials, phone, email)")
      .eq("id", id)
      .single(),
    supabase
      .from("tour_members")
      .select("*")
      .eq("tour_id", id)
      .order("sort_order"),
    supabase
      .from("agenda_days")
      .select("*, agenda_items(*, agenda_feedback(*))")
      .eq("tour_id", id)
      // day_number breaks a sort_order tie so the day order can never vary
      // between requests (see orderAgendaDays in lib/helpers).
      .order("sort_order")
      .order("day_number"),
    supabase
      .from("post_trip")
      .select("*")
      .eq("tour_id", id)
      .maybeSingle(),
    supabase
      .from("post_trip_reviews")
      .select("*")
      .eq("tour_id", id)
      .maybeSingle(),
    supabase
      .from("tour_hosts")
      .select("id, name, email, role")
      .eq("id", user.id)
      .single(),
    // Whole-tour ("general") feedback — rows with a null item_id.
    supabase
      .from("agenda_feedback")
      .select("*")
      .eq("tour_id", id)
      .is("item_id", null)
      .order("submitted_at", { ascending: false }),
  ]);

  if (!tour) notFound();

  return (
    <TourDetailClient
      initialTab={typeof tab === "string" ? tab : null}
      tour={tour}
      initialMembers={members ?? []}
      initialDays={days ?? []}
      initialPostTrip={postTrip ?? null}
      initialPostTripReview={postTripReview ?? null}
      initialGeneralFeedback={generalFeedback ?? []}
      currentUserId={user.id}
      viewerIsAdmin={isAdmin(viewerHost?.role)}
      // The client derives edit rights from live tour state (canEditTour), so
      // a Trip Information save that lists a new consultant takes effect at once.
      viewer={viewerHost ? { id: viewerHost.id, name: viewerHost.name, email: viewerHost.email, role: viewerHost.role } : { id: user.id, email: user.email ?? null }}
    />
  );
}
