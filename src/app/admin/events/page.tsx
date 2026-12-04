import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authz";
import AdminEvents from "./AdminEvents";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/events");
  const organizers = (process.env.ORGANIZER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase());
  return <AdminEvents canCreate={organizers.includes(user.email)} appUrl={process.env.NEXT_PUBLIC_APP_URL ?? ""} />;
}
