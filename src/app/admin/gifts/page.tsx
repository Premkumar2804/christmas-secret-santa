"use client";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

interface GiftRow {
  giftId: string;
  number: number;
  taken: boolean;
  selectedAt: string | null;
  nameFirstViewedAt: string | null;
  deliveryStatus: "pending" | "shipped" | "delivered";
  deliveryNote: string | null;
  deliveryUpdatedAt: string | null;
  giverParticipantId: string | null;
  giverName: string | null;
  giverEmail: string | null;
}

function GiftsBody({ eventId }: { eventId: string }) {
  const [gifts, setGifts] = useState<GiftRow[]>([]);
  const [reminderMsg, setReminderMsg] = useState("Friendly reminder: please ship your Secret Santa gift and mark it Delivered on your dashboard!");
  const [lastReminderAt, setLastReminderAt] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    const res = await fetch(`/api/admin/events/${eventId}/gifts`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setGifts(d.gifts ?? []);
      if (d.reminder?.message) setReminderMsg(d.reminder.message);
      setLastReminderAt(d.reminder?.sentAt ?? null);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  async function resetSelection(participantId: string, giftNum: number) {
    setBusyId(participantId);
    setNote(null);
    const res = await fetch(`/api/admin/events/${eventId}/gifts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reset_selection", participantId }),
    });
    const d = await res.json().catch(() => ({}));
    setBusyId(null);
    setNote(res.ok ? `Selection for Gift #${String(giftNum).padStart(2, "0")} has been reset.` : d.error ?? "Reset failed.");
    load();
  }

  async function updateDeliveryStatus(participantId: string, status: "pending" | "shipped" | "delivered") {
    setBusyId(participantId);
    setNote(null);
    const res = await fetch(`/api/admin/events/${eventId}/gifts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "update_delivery_status", participantId, status }),
    });
    const d = await res.json().catch(() => ({}));
    setBusyId(null);
    setNote(res.ok ? `Delivery status updated to ${status}.` : d.error ?? "Update failed.");
    load();
  }

  async function sendReminder(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("reminder");
    setNote(null);
    const res = await fetch(`/api/admin/events/${eventId}/gifts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "send_delivery_reminder", message: reminderMsg }),
    });
    const d = await res.json().catch(() => ({}));
    setBusyId(null);
    setNote(res.ok ? "Delivery reminder broadcast to pending participants and logged in Audit Logs." : d.error ?? "Failed.");
    load();
  }

  return (
    <div className="space-y-4">
      {note && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">{note}</p>}

      {/* Organizer Delivery Reminder Panel */}
      <form onSubmit={sendReminder} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Send Delivery Reminder</h2>
          {lastReminderAt && (
            <span className="text-xs text-slate-500">Last sent: {new Date(lastReminderAt).toLocaleString()}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            minLength={3}
            maxLength={500}
            value={reminderMsg}
            onChange={(e) => setReminderMsg(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            disabled={busyId === "reminder"}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Send Reminder
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Gift #</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Selected By</th>
              <th className="px-4 py-3">Reveal Viewed</th>
              <th className="px-4 py-3">Delivery Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gifts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No gift boxes generated yet. Finalize the event first.
                </td>
              </tr>
            ) : (
              gifts.map((g) => (
                <tr key={g.giftId} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Gift #{String(g.number).padStart(2, "0")}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        g.taken ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {g.taken ? "Claimed" : "Available"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {g.giverName ? `${g.giverName} (${g.giverEmail})` : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {g.nameFirstViewedAt ? new Date(g.nameFirstViewedAt).toLocaleString() : "Not yet"}
                  </td>
                  <td className="px-4 py-2.5">
                    {g.taken && g.giverParticipantId ? (
                      <div className="space-y-1">
                        <select
                          disabled={busyId === g.giverParticipantId}
                          value={g.deliveryStatus}
                          onChange={(e) =>
                            updateDeliveryStatus(
                              g.giverParticipantId!,
                              e.target.value as "pending" | "shipped" | "delivered",
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                        >
                          <option value="pending">Pending</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                        </select>
                        {g.deliveryNote && <p className="text-[11px] text-slate-500">{g.deliveryNote}</p>}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {g.taken && g.giverParticipantId && (
                      <button
                        type="button"
                        disabled={busyId === g.giverParticipantId}
                        onClick={() => resetSelection(g.giverParticipantId!, g.number)}
                        className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        Reset Selection
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminGiftsPage() {
  return <AdminShell title="Gift Boxes & Delivery">{({ eventId }) => <GiftsBody eventId={eventId} />}</AdminShell>;
}
