"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import type { StaffRole } from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface AdminStaffRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: StaffRole;
  is_active: boolean;
}

export interface AuditLogRow {
  id: string;
  actor_role: string | null;
  action: string;
  entity_type: string;
  created_at: string;
}

export function StaffManager({
  initialStaff,
  initialLogs,
  canManageStaff,
}: {
  initialStaff: AdminStaffRow[];
  initialLogs: AuditLogRow[];
  canManageStaff: boolean;
}) {
  const [staff, setStaff] = useState(initialStaff);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function updateMember(id: string, patch: { role?: StaffRole; is_active?: boolean }) {
    const res = await fetch("/api/v1/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      setStaff((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      );
      setFeedback("Staff member permissions updated.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Staff Management & Activity Audit Trail
        </h1>
        <p className="text-sm text-stone-500">
          Assign Owner, Manager, Cashier, and Kitchen roles and audit administrative actions.
        </p>
      </div>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-[#C2410C]" />
            Team Roster ({staff.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Staff Member</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {staff.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-semibold text-stone-900">
                    {m.full_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-600">{m.email}</td>
                  <td className="px-4 py-3">
                    {canManageStaff ? (
                      <select
                        aria-label={`Role for ${m.full_name}`}
                        value={m.role}
                        onChange={(e) =>
                          void updateMember(m.id, {
                            role: e.target.value as StaffRole,
                          })
                        }
                        className="h-8 rounded-lg border border-stone-300 bg-white px-2 text-xs font-medium"
                      >
                        <option value="owner">Owner</option>
                        <option value="manager">Manager</option>
                        <option value="cashier">Cashier</option>
                        <option value="kitchen">Kitchen Staff</option>
                      </select>
                    ) : (
                      <Badge variant="brand" className="capitalize">
                        {m.role}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canManageStaff}
                      onClick={() =>
                        void updateMember(m.id, { is_active: !m.is_active })
                      }
                      className={canManageStaff ? "cursor-pointer" : "cursor-default"}
                    >
                      <Badge variant={m.is_active ? "success" : "outline"}>
                        {m.is_active ? "Active" : "Disabled"}
                      </Badge>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Staff Activity Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {initialLogs.length === 0 ? (
            <p className="text-stone-500">No audit entries recorded yet.</p>
          ) : (
            initialLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2 last:border-0"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="uppercase text-[10px]">
                    {log.actor_role ?? "system"}
                  </Badge>
                  <span className="font-mono font-semibold text-stone-900">
                    {log.action}
                  </span>
                  <span className="text-stone-500">({log.entity_type})</span>
                </div>
                <span className="font-mono text-[11px] text-stone-400">
                  {new Date(log.created_at).toLocaleString("en-IN")}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
