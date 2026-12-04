"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Gift,
  Shuffle,
  Clock,
  FileSpreadsheet,
  ShieldAlert,
  ExternalLink,
  MessageCircle,
} from "lucide-react";

export interface AdminEventSummary {
  id: string;
  name: string;
  celebration_date: string;
  timezone: string;
  registration_open: boolean;
  selection_open: boolean;
  finalized_at: string | null;
  participants: number;
  selections: number;
}

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/events", label: "Events", icon: Calendar },
  { href: "/admin/participants", label: "Participants", icon: Users },
  { href: "/admin/gifts", label: "Gifts", icon: Gift },
  { href: "/admin/assignments", label: "Assignments", icon: Shuffle },
  { href: "/admin/reveal-settings", label: "Reveal Settings", icon: Clock },
  { href: "/admin/chat", label: "Group Chat", icon: MessageCircle },
  { href: "/admin/reports", label: "Reports & Export", icon: FileSpreadsheet },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ShieldAlert },
];

export function AdminShell({
  title,
  children,
}: {
  title: string;
  children: (ctx: {
    events: AdminEventSummary[];
    eventId: string;
    setEventId: (id: string) => void;
    reloadEvents: () => Promise<void>;
  }) => React.ReactNode;
}) {
  const pathname = usePathname();
  const [events, setEvents] = useState<AdminEventSummary[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const reloadEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/events", { cache: "no-store" });
      if (res.ok) {
        const body = await res.json();
        const list: AdminEventSummary[] = body.events ?? [];
        setEvents(list);
        setEventId((prev) => (prev && list.some((e) => e.id === prev) ? prev : list[0]?.id ?? ""));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadEvents();
  }, [reloadEvents]);

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 px-6 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-xred to-[#751223] text-gold shadow-sm">
              <Gift className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900">Secret Santa Admin</p>
              <p className="text-xs font-medium text-slate-500">{title}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {events.length > 0 && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                Active Event:
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm outline-none focus:border-slate-400"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.celebration_date})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Participant View <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <nav className="mx-auto mt-3 flex max-w-7xl gap-1.5 overflow-x-auto pb-1">
          {NAV.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-xgreen text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl p-6">
        {loading ? (
          <p className="text-sm text-slate-500">Loading admin workspace...</p>
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-base font-medium text-slate-900">No events found</p>
            <p className="mt-1 text-sm text-slate-500">Create your first Secret Santa event to get started.</p>
            <Link
              href="/admin/events"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Go to Events
            </Link>
          </div>
        ) : (
          children({ events, eventId, setEventId, reloadEvents })
        )}
      </main>
    </div>
  );
}
