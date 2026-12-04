import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authz";
import { resolveRegistrationEvent } from "@/lib/events";
import { adminClient } from "@/lib/supabase/admin";
import { formatInZone } from "@/lib/time";
import RegisterForm, { type Prefill } from "./RegisterForm";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function RegisterPage({ searchParams }: { searchParams: { event?: string } }) {
  const user = await getSessionUser();
  if (!user) {
    const target = searchParams.event ? `/register?event=${encodeURIComponent(searchParams.event)}` : "/register";
    redirect(`/login?next=${encodeURIComponent(target)}`);
  }

  const ev = await resolveRegistrationEvent(/^[0-9a-f-]{36}$/i.test(searchParams.event ?? "") ? searchParams.event : null);
  const shell = (children: React.ReactNode) => (
    <main className="mx-auto min-h-screen max-w-xl space-y-4 px-6 py-12">{children}</main>
  );
  if (!ev) return shell(<><h1 className="font-display text-3xl text-gold">Registration</h1><p>No event is open for registration right now.</p></>);

  let registered = false; let prefill: Prefill = {};
  if (user) {
    const db = adminClient();
    const [{ data: part }, { data: p }] = await Promise.all([
      db.from("event_participants").select("id").eq("event_id", ev.id).eq("user_id", user.id).eq("status", "registered").maybeSingle(),
      db.from("profiles").select("full_name,phone,country,state,city,address,postal_code,gift_preferences").eq("id", user.id).maybeSingle(),
    ]);
    registered = !!part;
    if (p) prefill = { fullName: p.full_name, phone: p.phone, country: p.country, state: p.state, city: p.city, address: p.address, postalCode: p.postal_code, giftPreferences: p.gift_preferences ?? "" };
  }
  const now = Date.now();
  const open = ev.registration_open && !ev.finalized_at
    && (!ev.registration_opens_at || now >= Date.parse(ev.registration_opens_at))
    && (!ev.registration_closes_at || now <= Date.parse(ev.registration_closes_at));
  const locked = !!ev.profile_lock_at && now >= Date.parse(ev.profile_lock_at);

  return shell(<>
    <h1 className="font-display text-3xl text-gold">{ev.name}</h1>
    {ev.description && <p className="text-snow/80">{ev.description}</p>}
    {ev.registration_closes_at && open && <p className="text-sm text-snow/60">Registration closes {formatInZone(ev.registration_closes_at, ev.timezone)}</p>}
    {open || registered
      ? <RegisterForm eventId={ev.id} eventName={ev.name} email={user?.email ?? null} registered={registered} locked={locked} prefill={prefill} />
      : <p>Registration is closed for this event.</p>}
  </>);
}
