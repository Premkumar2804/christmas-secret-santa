import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/authz";
import { participantTemplate } from "@/lib/excel";
import { json } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    const { data } = await adminClient().from("event_admins").select("event_id").eq("user_id", user.id).limit(1);
    if (!data?.length) return json({ error: "You do not have permission for this action." }, 403);
    return new Response(new Uint8Array(participantTemplate()), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": 'attachment; filename="participants-template.xlsx"',
      },
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
