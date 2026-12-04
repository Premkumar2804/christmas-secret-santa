"use client";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

interface GiftRow {
  giftId: string;
  number: number;
  taken: boolean;
  selectedAt: string | null;
  nameFirstViewedAt: string | null;
  giverParticipantId: string | null;
  giverName: string | null;
  giverEmail: string | null;
}

function GiftsBody({ eventId }: { eventId: string }) {
  const [gifts, setGifts] = useState<GiftRow[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    const res = await fetch(`/api/admin/events/${eventId}/gifts`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setGifts(d.gifts ?? []);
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

  return (
    <div className="space-y-4">
      {note && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">{note}</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Gift #</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Selected By</th>
              <th className="px-4 py-3">Reveal Viewed</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gifts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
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
  return <AdminShell title="Gift Boxes">{({ eventId }) => <GiftsBody eventId={eventId} />}</AdminShell>;
}
