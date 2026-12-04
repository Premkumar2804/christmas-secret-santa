import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authz";
import { ChooseGiftClient } from "@/components/ChooseGiftClient";

export const dynamic = "force-dynamic";

export default async function ChooseGiftPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/choose-gift");
  return <ChooseGiftClient />;
}
