"use client";
import { AdminShell } from "@/components/admin/AdminShell";
import { FileSpreadsheet } from "lucide-react";

const EXPORTS = [
  {
    type: "participants",
    title: "Registered Participants",
    desc: "All registered team members, status, city/state, and gift preferences.",
  },
  {
    type: "selections",
    title: "Gift Selection Status",
    desc: "Who has selected a gift box, which number, and whether they opened the reveal.",
  },
  {
    type: "assignments",
    title: "Secret Santa Assignments",
    desc: "Protected organizer report mapping Gift # → Giver → Recipient, delivery status, and tasks.",
  },
  {
    type: "tasks",
    title: "Secret Tasks & Challenges",
    desc: "All secret tasks assigned by givers to recipients, task URLs, completion status, and delivery status.",
  },
  {
    type: "addresses",
    title: "Delivery Addresses & Phone Numbers",
    desc: "Authorized admin-only export of full delivery addresses and contact numbers.",
  },
];

export default function AdminReportsPage() {
  return (
    <AdminShell title="Reports & Excel Exports">
      {({ eventId }) => (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {EXPORTS.map((ex) => (
            <div key={ex.type} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <div className="flex items-center gap-2 text-slate-900">
                  <FileSpreadsheet className="h-5 w-5 text-xgreen" />
                  <h2 className="text-base font-semibold">{ex.title}</h2>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">{ex.desc}</p>
              </div>
              <div className="mt-4">
                <a
                  href={`/api/admin/events/${eventId}/export?type=${ex.type}`}
                  className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
                >
                  Download .xlsx
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
