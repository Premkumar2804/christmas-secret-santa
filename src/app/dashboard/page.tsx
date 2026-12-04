import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authz";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard");
  return <DashboardClient />;
}
