"use client";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Trash2 } from "lucide-react";

interface AdminChatRow {
  id: string;
  aliasName: string;
  avatarUrl: string | null;
  message: string;
  createdAt: string;
  senderName: string;
  senderEmail: string;
}

function AdminChatBody({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<AdminChatRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    const res = await fetch(`/api/admin/events/${eventId}/chat`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setRows(d.messages ?? []);
    }
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(messageId: string) {
    await fetch(`/api/admin/events/${eventId}/chat`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messageId }),
    });
    load();
  }

  const filtered = rows.filter((r) =>
    [r.aliasName, r.senderName, r.senderEmail, r.message].some((v) =>
      v.toLowerCase().includes(query.toLowerCase()),
    ),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          placeholder="Search real name, alias, email, message..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={load}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Public Alias</th>
              <th className="px-4 py-3">Real Sender (Admin Trace)</th>
              <th className="px-4 py-3">Message</th>
              <th className="px-4 py-3 text-right">Moderation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading group chat logs...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No chat messages yet.
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    {new Date(m.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{m.aliasName}</td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-slate-900">{m.senderName}</p>
                    <p className="text-xs text-slate-500">{m.senderEmail}</p>
                  </td>
                  <td className="max-w-md px-4 py-2.5 text-slate-700">{m.message}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => remove(m.id)}
                      className="inline-flex items-center gap-1 rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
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

export default function AdminChatPage() {
  return <AdminShell title="Group Chat Trace">{({ eventId }) => <AdminChatBody eventId={eventId} />}</AdminShell>;
}
