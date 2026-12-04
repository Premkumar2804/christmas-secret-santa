"use client";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

interface AuditLog {
  id: number;
  actor_id: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface AccessLog {
  id: number;
  viewer_user_id: string;
  field: string;
  accessed_at: string;
}

function AuditLogsBody({ eventId }: { eventId: string }) {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!eventId) return;
    fetch(`/api/admin/events/${eventId}/audit-logs`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { auditLogs: [], accessLogs: [] }))
      .then((d) => {
        setAuditLogs(d.auditLogs ?? []);
        setAccessLogs(d.accessLogs ?? []);
      });
  }, [eventId]);

  const filteredAudit = auditLogs.filter((l) =>
    [l.action, l.entity ?? "", l.actor_id ?? ""].some((v) => v.toLowerCase().includes(query.toLowerCase())),
  );

  return (
    <div className="space-y-6">
      <input
        type="search"
        placeholder="Filter action, entity, actor..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
      />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">
          Admin & Event Audit Logs
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Timestamp (UTC)</th>
              <th className="px-4 py-2.5">Action</th>
              <th className="px-4 py-2.5">Entity</th>
              <th className="px-4 py-2.5">Metadata</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAudit.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  No audit logs recorded yet.
                </td>
              </tr>
            ) : (
              filteredAudit.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 text-slate-600">{new Date(l.created_at).toISOString()}</td>
                  <td className="px-4 py-2 font-medium text-slate-900">{l.action}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {l.entity ?? "—"} {l.entity_id ? `(${l.entity_id.slice(0, 8)}…)` : ""}
                  </td>
                  <td className="px-4 py-2 font-mono text-slate-500">{JSON.stringify(l.metadata)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">
          Reveal & Address Access Logs
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Timestamp (UTC)</th>
              <th className="px-4 py-2.5">Viewer User ID</th>
              <th className="px-4 py-2.5">Field Accessed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {accessLogs.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                  No reveal accesses recorded yet.
                </td>
              </tr>
            ) : (
              accessLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 text-slate-600">{new Date(l.accessed_at).toISOString()}</td>
                  <td className="px-4 py-2 font-mono text-slate-700">{l.viewer_user_id}</td>
                  <td className="px-4 py-2 font-medium text-slate-900">{l.field}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return <AdminShell title="Audit Logs">{({ eventId }) => <AuditLogsBody eventId={eventId} />}</AdminShell>;
}
