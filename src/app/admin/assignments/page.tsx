"use client";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

interface AssignmentRow {
  giftNumber: number;
  selected: boolean;
  giverName: string | null;
  giverEmail: string | null;
  recipientName: string;
  recipientEmail: string;
  recipientLocation: string;
}

function AssignmentsBody({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<AssignmentRow[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!eventId) return;
    fetch(`/api/admin/events/${eventId}/assignments`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { assignments: [] }))
      .then((d) => setRows(d.assignments ?? []));
  }, [eventId]);

  const filtered = rows.filter((r) =>
    [String(r.giftNumber), r.giverName ?? "", r.recipientName, r.recipientEmail].some((v) =>
      v.toLowerCase().includes(query.toLowerCase()),
    ),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          placeholder="Search giver, recipient, gift #..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
        <a
          href={`/api/admin/events/${eventId}/export?type=assignments`}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
        >
          Export Assignments (.xlsx)
        </a>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Gift #</th>
              <th className="px-4 py-3">Giver (Santa)</th>
              <th className="px-4 py-3">Recipient (Inside Box)</th>
              <th className="px-4 py-3">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  No assignments available yet.
                </td>
              </tr>
            ) : (
              filtered.map((a) => (
                <tr key={a.giftNumber} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    Gift #{String(a.giftNumber).padStart(2, "0")}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {a.giverName ? `${a.giverName} (${a.giverEmail})` : <span className="text-slate-400">Unclaimed</span>}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {a.recipientName} <span className="font-normal text-slate-500">({a.recipientEmail})</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{a.recipientLocation}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminAssignmentsPage() {
  return <AdminShell title="Assignments">{({ eventId }) => <AssignmentsBody eventId={eventId} />}</AdminShell>;
}
