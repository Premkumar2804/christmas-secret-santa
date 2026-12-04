import { LandingExperience } from "@/components/LandingExperience";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function Home() {
  let eventName: string | null = null;
  let celebrationIso = "2026-12-25T09:00:00.000Z";

  try {
    const { data } = await adminClient()
      .from("events")
      .select("name, celebration_date")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      eventName = data.name;
      if (data.celebration_date) {
        celebrationIso = `${data.celebration_date}T09:00:00.000Z`;
      }
    }
  } catch {
    // Render gracefully even if env vars are not yet configured locally
  }

  return <LandingExperience eventName={eventName} celebrationIso={celebrationIso} />;
}
