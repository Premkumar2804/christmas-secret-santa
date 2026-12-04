"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";

interface OverviewData {
  event: {
    id: string;
    name: string;
    celebration_date: string;
    timezone: string;
    registration_open: boolean;
    selection_open: boolean;
    finalized_at: string | null;
  };
  stats: {
    totalParticipants: number;
    registeredParticipants: number;
    giftBoxesGenerated: number;
    selectionsCompleted: number;
    pendingSelections: number;
  };
  reveal: {
    nameRevealed: boolean;
    addressRevealed: boolean;
    phoneRevealed: boolean;
  };
}

function OverviewBody({ eventId }: { eventId: string }) {
  const [data, setData] = useState<OverviewData | null>(null);

  useEffect(() => {
    if (!eventId) return;
    fetch(`/api/admin/events/${eventId}/overview`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, [eventId]);

  if (!data) return <p className="text-sm text-slate-500">Loading overview...</p>;

  const pct =
    data.stats.giftBoxesGenerated > 0
      ? Math.round((data.stats.selectionsCompleted / data.stats.giftBoxesGenerated) * 100)
      : 0;

  const cards = [
    { label: "Total Participants", value: data.stats.totalParticipants },
    { label: "Registered", value: data.stats.registeredParticipants },
    { label: "Gift Boxes Generated", value: data.stats.giftBoxesGenerated },
    { label: "Selections Completed", value: data.stats.selectionsCompleted },
    { label: "Pending Selections", value: data.stats.pendingSelections },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{c.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Selection Progress Chart Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-900">Gift Selection Progress</span>
          <span className="font-medium text-slate-600">
            {data.stats.selectionsCompleted} / {data.stats.giftBoxesGenerated} ({pct}%)
          </span>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-xgreen transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Reveal & Event Statuses */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Reveal Status</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Recipient Name Reveal</dt>
              <dd className={`font-medium ${data.reveal.nameRevealed ? "text-emerald-700" : "text-amber-700"}`}>
                {data.reveal.nameRevealed ? "Authorized / Live" : "Locked"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Delivery Address Reveal</dt>
              <dd className={`font-medium ${data.reveal.addressRevealed ? "text-emerald-700" : "text-amber-700"}`}>
                {data.reveal.addressRevealed ? "Authorized / Live" : "Locked"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Phone Number Reveal</dt>
              <dd className={`font-medium ${data.reveal.phoneRevealed ? "text-emerald-700" : "text-amber-700"}`}>
                {data.reveal.phoneRevealed ? "Authorized / Live" : "Locked"}
              </dd>
            </div>
          </dl>
          <Link
            href="/admin/reveal-settings"
            className="mt-4 inline-block text-xs font-medium text-slate-900 underline"
          >
            Manage reveal schedule & manual release →
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Event Configuration</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Celebration Date</dt>
              <dd className="font-medium text-slate-900">{data.event.celebration_date}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Timezone</dt>
              <dd className="font-medium text-slate-900">{data.event.timezone}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Registration</dt>
              <dd className="font-medium text-slate-900">{data.event.registration_open ? "Open" : "Closed"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Gift Selection</dt>
              <dd className="font-medium text-slate-900">{data.event.selection_open ? "Open" : "Closed"}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  return <AdminShell title="Overview">{({ eventId }) => <OverviewBody eventId={eventId} />}</AdminShell>;
}
