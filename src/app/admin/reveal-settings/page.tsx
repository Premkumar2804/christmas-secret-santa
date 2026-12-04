"use client";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { utcToZonedLocal } from "@/lib/time";

interface RevealState {
  event: { id: string; name: string; timezone: string; celebration_date: string };
  settings: {
    name_reveal_mode: "auto" | "manual" | "disabled";
    name_reveal_at: string | null;
    name_released_at: string | null;
    name_revoked: boolean;
    address_reveal_mode: "auto" | "manual" | "disabled";
    address_reveal_at: string | null;
    address_released_at: string | null;
    address_revoked: boolean;
    phone_reveal_mode: "auto" | "manual" | "disabled";
    phone_reveal_at: string | null;
    phone_released_at: string | null;
    phone_revoked: boolean;
    task_reveal_mode?: "auto" | "manual" | "disabled";
    task_reveal_at?: string | null;
    task_released_at?: string | null;
    task_revoked?: boolean;
    santa_reveal_mode?: "auto" | "manual" | "disabled";
    santa_reveal_at?: string | null;
    santa_released_at?: string | null;
    santa_revoked?: boolean;
  } | null;
  reveal: { nameRevealed: boolean; addressRevealed: boolean; phoneRevealed: boolean; taskRevealed: boolean; santaRevealed: boolean };
}

function RevealSettingsBody({ eventId }: { eventId: string }) {
  const [state, setState] = useState<RevealState | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) return;
    const res = await fetch(`/api/admin/events/${eventId}/reveal-settings`, { cache: "no-store" });
    if (res.ok) setState(await res.json());
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  async function patch(payload: Record<string, unknown>, msg: string) {
    setBusy(true);
    const res = await fetch(`/api/admin/events/${eventId}/reveal-settings`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    setNote(res.ok ? msg : d.error ?? "Update failed.");
    load();
  }

  async function saveSchedule(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    await patch(
      {
        action: "update_schedule",
        nameRevealMode: f.nameMode,
        nameRevealAt: f.nameAt || null,
        addressRevealMode: f.addressMode,
        addressRevealAt: f.addressAt || null,
        phoneRevealMode: f.phoneMode,
        phoneRevealAt: f.phoneAt || null,
        taskRevealMode: f.taskMode,
        taskRevealAt: f.taskAt || null,
        santaRevealMode: f.santaMode,
        santaRevealAt: f.santaAt || null,
      },
      "Reveal schedule updated.",
    );
  }

  if (!state) return <p className="text-sm text-slate-500">Loading reveal settings...</p>;
  const tz = state.event.timezone;
  const s = state.settings;
  const toLocal = (iso: string | null | undefined) => (iso ? utcToZonedLocal(iso, tz) : "");

  return (
    <div className="space-y-6">
      {note && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">{note}</p>}

      {/* Manual Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Instant Manual Controls</h2>
        <p className="mt-1 text-xs text-slate-500">
          Release recipient names, delivery addresses, and phone numbers separately or together, or revoke future access.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "manual_release", target: "name" }, "Recipient names released!")}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Release Names Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "manual_release", target: "address" }, "Delivery addresses released!")}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Release Address Only
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "manual_release", target: "phone" }, "Phone numbers released!")}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Release Phone Only
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              patch({ action: "manual_release", target: "address_and_phone" }, "Address & phone released together!")
            }
            className="rounded-lg bg-xgreen px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            Release Address + Phone Together
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "manual_release", target: "task" }, "Secret tasks released!")}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Release Tasks Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "manual_release", target: "santa" }, "Gifted Santa names released!")}
            className="rounded-lg bg-xred px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            Release Gifted Santa Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "revoke", target: "all", revoked: true }, "All future reveal access revoked.")}
            className="rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
          >
            Revoke All Access
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ action: "revoke", target: "all", revoked: false }, "Revocation cleared.")}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Clear Revocation
          </button>
        </div>
      </div>

      {/* Scheduled Reveal Form */}
      <form onSubmit={saveSchedule} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Scheduled Reveal ({tz})</h2>
          <span className="text-xs text-slate-500">
            Live: Name {state.reveal.nameRevealed ? "✓" : "Locked"} • Address{" "}
            {state.reveal.addressRevealed ? "✓" : "Locked"} • Phone {state.reveal.phoneRevealed ? "✓" : "Locked"} • Task{" "}
            {state.reveal.taskRevealed ? "✓" : "Locked"} • Gifted Santa {state.reveal.santaRevealed ? "✓" : "Locked"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-800">Recipient Name</p>
            <select
              name="nameMode"
              defaultValue={s?.name_reveal_mode ?? "auto"}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
              <option value="disabled">Disabled</option>
            </select>
            <input
              name="nameAt"
              type="datetime-local"
              defaultValue={toLocal(s?.name_reveal_at)}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-800">Delivery Address</p>
            <select
              name="addressMode"
              defaultValue={s?.address_reveal_mode ?? "auto"}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
              <option value="disabled">Disabled</option>
            </select>
            <input
              name="addressAt"
              type="datetime-local"
              defaultValue={toLocal(s?.address_reveal_at)}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-800">Phone Number</p>
            <select
              name="phoneMode"
              defaultValue={s?.phone_reveal_mode ?? "auto"}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
              <option value="disabled">Disabled</option>
            </select>
            <input
              name="phoneAt"
              type="datetime-local"
              defaultValue={toLocal(s?.phone_reveal_at)}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-800">Secret Task</p>
            <select
              name="taskMode"
              defaultValue={s?.task_reveal_mode ?? "auto"}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
              <option value="disabled">Disabled</option>
            </select>
            <input
              name="taskAt"
              type="datetime-local"
              defaultValue={toLocal(s?.task_reveal_at)}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-800">Gifted Santa (Who Sent To Me)</p>
            <select
              name="santaMode"
              defaultValue={s?.santa_reveal_mode ?? "manual"}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
              <option value="disabled">Disabled</option>
            </select>
            <input
              name="santaAt"
              type="datetime-local"
              defaultValue={toLocal(s?.santa_reveal_at)}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Save Schedule
        </button>
      </form>
    </div>
  );
}

export default function AdminRevealSettingsPage() {
  return <AdminShell title="Reveal Settings">{({ eventId }) => <RevealSettingsBody eventId={eventId} />}</AdminShell>;
}
