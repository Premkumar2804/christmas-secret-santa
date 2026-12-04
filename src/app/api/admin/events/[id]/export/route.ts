import * as XLSX from "xlsx";
import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);

    const url = new URL(req.url);
    const type = url.searchParams.get("type") || "participants";
    if (!["participants", "selections", "assignments", "addresses", "tasks"].includes(type)) {
      return json({ error: "Invalid export type." }, 400);
    }

    const db = adminClient();
    const [{ data: event }, { data: participants }, { data: gifts }, { data: selections }, { data: assigns }] =
      await Promise.all([
        db.from("events").select("name").eq("id", id.data).maybeSingle(),
        db.from("event_participants").select("id, user_id, status, registered_at").eq("event_id", id.data),
        db.from("gift_numbers").select("id, number").eq("event_id", id.data).order("number", { ascending: true }),
        db
          .from("gift_selections")
          .select(
            "gift_id, giver_participant_id, selected_at, name_first_viewed_at, delivery_status, delivery_note, delivery_updated_at, task_description, task_url, task_sent_at, task_completed_at",
          )
          .eq("event_id", id.data),
        db.from("gift_assignments").select("gift_id, recipient_participant_id").eq("event_id", id.data),
      ]);

    const userIds = (participants ?? []).map((p) => p.user_id);
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("*").in("id", userIds)
      : { data: [] };

    const profByUser = new Map((profiles ?? []).map((p) => [p.id, p]));
    const partById = new Map((participants ?? []).map((p) => [p.id, p]));
    const selByGiver = new Map((selections ?? []).map((s) => [s.giver_participant_id, s]));
    const selByGift = new Map((selections ?? []).map((s) => [s.gift_id, s]));
    const assignByGift = new Map((assigns ?? []).map((a) => [a.gift_id, a.recipient_participant_id]));
    const giftById = new Map((gifts ?? []).map((g) => [g.id, g.number]));

    let rows: Record<string, unknown>[] = [];
    let sheetName = "Export";

    if (type === "participants") {
      sheetName = "Participants";
      rows = (participants ?? []).map((p) => {
        const pr = profByUser.get(p.user_id);
        return {
          "Full Name": pr?.full_name ?? "",
          Email: pr?.email ?? "",
          Status: p.status,
          City: pr?.city ?? "",
          State: pr?.state ?? "",
          Country: pr?.country ?? "",
          "Gift Preferences": pr?.gift_preferences ?? "",
          "Registered At (UTC)": p.registered_at,
        };
      });
    } else if (type === "selections") {
      sheetName = "Selection Status";
      rows = (participants ?? []).map((p) => {
        const pr = profByUser.get(p.user_id);
        const sel = selByGiver.get(p.id);
        return {
          "Full Name": pr?.full_name ?? "",
          Email: pr?.email ?? "",
          "Selected Gift #": sel ? giftById.get(sel.gift_id) ?? "" : "Pending",
          "Selected At (UTC)": sel?.selected_at ?? "",
          "Reveal Viewed At (UTC)": sel?.name_first_viewed_at ?? "",
          "Delivery Status": sel ? sel.delivery_status : "Pending",
          "Delivery Note": sel?.delivery_note ?? "",
          "Delivery Updated At (UTC)": sel?.delivery_updated_at ?? "",
        };
      });
    } else if (type === "assignments") {
      sheetName = "Assignments";
      rows = (gifts ?? []).map((g) => {
        const sel = selByGift.get(g.id);
        const giverPr = sel ? profByUser.get(partById.get(sel.giver_participant_id)?.user_id ?? "") : undefined;
        const recPartId = assignByGift.get(g.id);
        const recPr = recPartId ? profByUser.get(partById.get(recPartId)?.user_id ?? "") : undefined;
        return {
          "Gift #": g.number,
          "Giver Name": giverPr?.full_name ?? "Unclaimed",
          "Giver Email": giverPr?.email ?? "",
          "Recipient Name": recPr?.full_name ?? "",
          "Recipient Email": recPr?.email ?? "",
          "Selected At (UTC)": sel?.selected_at ?? "",
          "Delivery Status": sel?.delivery_status ?? "Pending",
          "Task Description": sel?.task_description ?? "",
          "Task URL": sel?.task_url ?? "",
          "Task Completed At (UTC)": sel?.task_completed_at ?? "",
        };
      });
    } else if (type === "tasks") {
      sheetName = "Secret Tasks";
      rows = (gifts ?? []).map((g) => {
        const sel = selByGift.get(g.id);
        const giverPr = sel ? profByUser.get(partById.get(sel.giver_participant_id)?.user_id ?? "") : undefined;
        const recPartId = assignByGift.get(g.id);
        const recPr = recPartId ? profByUser.get(partById.get(recPartId)?.user_id ?? "") : undefined;
        return {
          "Gift #": g.number,
          "Giver Name": giverPr?.full_name ?? "Unclaimed",
          "Giver Email": giverPr?.email ?? "",
          "Recipient Name": recPr?.full_name ?? "",
          "Recipient Email": recPr?.email ?? "",
          "Task Description": sel?.task_description ?? "No task sent",
          "Task URL": sel?.task_url ?? "",
          "Task Status": sel?.task_completed_at ? "Completed" : sel?.task_sent_at ? "Pending Completion" : "Not Sent",
          "Task Sent At (UTC)": sel?.task_sent_at ?? "",
          "Task Completed At (UTC)": sel?.task_completed_at ?? "",
          "Delivery Status": sel?.delivery_status ?? "Pending",
          "Delivery Note": sel?.delivery_note ?? "",
        };
      });
    } else if (type === "addresses") {
      sheetName = "Delivery Addresses";
      rows = (participants ?? []).map((p) => {
        const pr = profByUser.get(p.user_id);
        return {
          "Full Name": pr?.full_name ?? "",
          Email: pr?.email ?? "",
          "Phone Number": pr?.phone ?? "",
          "Full Delivery Address": pr?.address ?? "",
          City: pr?.city ?? "",
          State: pr?.state ?? "",
          "Postal Code": pr?.postal_code ?? "",
          Country: pr?.country ?? "",
          "Gift Preferences": pr?.gift_preferences ?? "",
        };
      });
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await audit(id.data, user.id, "admin_excel_export", "event", id.data, { type, rowCount: rows.length });

    const safeName = (event?.name ?? "secret-santa").replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();
    return new Response(new Uint8Array(buf), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${safeName}-${type}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
