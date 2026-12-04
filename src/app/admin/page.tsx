"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  Gift,
  CheckCircle2,
  Clock,
  Calendar,
  Sparkles,
  FileSpreadsheet,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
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
    { label: "Total Participants", value: data.stats.totalParticipants, icon: Users, accent: "bg-slate-100 text-slate-700" },
    { label: "Registered", value: data.stats.registeredParticipants, icon: UserCheck, accent: "bg-emerald-50 text-emerald-700" },
    { label: "Gift Boxes Generated", value: data.stats.giftBoxesGenerated, icon: Gift, accent: "bg-rose-50 text-xred" },
    { label: "Selections Completed", value: data.stats.selectionsCompleted, icon: CheckCircle2, accent: "bg-amber-50 text-amber-700" },
    { label: "Pending Selections", value: data.stats.pendingSelections, icon: Clock, accent: "bg-slate-100 text-slate-600" },
  ];

  const badge = (ok: boolean, yes: string, no: string) => (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
      }`}
    >
      {ok ? yes : no}
    </span>
  );

  return (
    <div className="space-y-6">
      {/* Event Hero Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-xgreen via-[#154936] to-midnight p-6 text-white shadow-md">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Active Celebration</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-snow">{data.event.name}</h1>
          <p className="mt-1 text-xs text-snow/75">
            Celebration Date: <span className="font-semibold text-gold">{data.event.celebration_date}</span> • Timezone:{" "}
            <span className="font-semibold text-snow">{data.event.timezone}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            <Calendar className="h-3.5 w-3.5 text-gold" />
            Manage Event
          </Link>
          <Link
            href="/admin/reveal-settings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-xs font-bold text-midnight shadow transition hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Reveal Controls
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:shadow">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">{c.label}</p>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${c.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{c.value}</p>
            </div>
          );
        })}
      </div>

      {/* Selection Progress Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-900">Gift Selection Progress</span>
          <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700">
            {data.stats.selectionsCompleted} / {data.stats.giftBoxesGenerated} ({pct}%)
          </span>
        </div>
        <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-xgreen to-emerald-600 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Reveal & Event Statuses */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Reveal Status</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Recipient Name Reveal</dt>
              <dd>{badge(data.reveal.nameRevealed, "Authorized / Live", "Locked")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Delivery Address Reveal</dt>
              <dd>{badge(data.reveal.addressRevealed, "Authorized / Live", "Locked")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Phone Number Reveal</dt>
              <dd>{badge(data.reveal.phoneRevealed, "Authorized / Live", "Locked")}</dd>
            </div>
          </dl>
          <Link
            href="/admin/reveal-settings"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-xgreen hover:underline"
          >
            Manage reveal schedule & manual release <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Event Configuration</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Celebration Date</dt>
              <dd className="font-semibold text-slate-900">{data.event.celebration_date}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Finalized & Boxes Generated</dt>
              <dd>{badge(Boolean(data.event.finalized_at), "Finalized", "Not Finalized")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Registration</dt>
              <dd>{badge(data.event.registration_open, "Open", "Closed")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Gift Selection</dt>
              <dd>{badge(data.event.selection_open, "Open", "Closed")}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link href="/admin/gifts" className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Gifts & Delivery</span>
            <Gift className="h-4 w-4 text-xred" />
          </div>
          <p className="mt-1 text-xs text-slate-500">Track delivery status, send reminders, or reset gift selections.</p>
        </Link>
        <Link href="/admin/reports" className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Excel Reports</span>
            <FileSpreadsheet className="h-4 w-4 text-xgreen" />
          </div>
          <p className="mt-1 text-xs text-slate-500">Export participants, selections, assignments, and addresses.</p>
        </Link>
        <Link href="/admin/audit-logs" className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Audit & Access Logs</span>
            <ShieldAlert className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 text-xs text-slate-500">Review admin actions, reminders, and reveal access history.</p>
        </Link>
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  return <AdminShell title="Overview">{({ eventId }) => <OverviewBody eventId={eventId} />}</AdminShell>;
}
