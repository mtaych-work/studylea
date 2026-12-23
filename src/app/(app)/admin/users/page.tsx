// Change history
// - 2026-12-23: Show classroom-assignment and activity dependency breakdowns when deleting students, allowed confirmed deletion of classroom-tagged students, and clarified that deleting Deletion Records permanently removes saved dependencies together.
// - 2026-12-17: Disable admin deletion of student accounts that still belong to any classroom and show their classroom association count.
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, KeyRound, Plus, Save, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type UserRow = {
  id: string;
  name: string | null;
  email: string;
  role: "STUDENT" | "TUTOR" | "ADMIN";
  createdAt: string;
  trialEndsAt: string | null;
  termsAcceptedAt: string | null;
  privacyAcceptedAt: string | null;
  isCurrentUser: boolean;
  /** Classroom memberships (any status) and class roster assignments; deleting students prompts before moving these to Deletion Records. */
  classroomCount?: number;
  classRosterCount?: number;
  newPassword?: string;
};

function dateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export default function UserManagementPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "STUDENT" as "STUDENT" | "TUTOR" | "ADMIN" });
  const [trialDays, setTrialDays] = useState<number | null>(null);
  const [savedTrialDays, setSavedTrialDays] = useState<number | null>(null);
  const [defaultPassword, setDefaultPassword] = useState("00000");
  const [savedDefaultPassword, setSavedDefaultPassword] = useState("00000");
  const [savingTrial, setSavingTrial] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "STUDENT" | "TUTOR" | "ADMIN">("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkRole, setBulkRole] = useState<"STUDENT" | "TUTOR" | "ADMIN">("STUDENT");
  const [bulkBusy, setBulkBusy] = useState(false);

  async function loadUsers() {
    try {
      const [response, settingsResponse] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/users/settings")]);
      const [data, settings] = await Promise.all([response.json(), settingsResponse.json()]);
      if (!response.ok) throw new Error(data.error || "Could not load users");
      if (!settingsResponse.ok) throw new Error(settings.error || "Could not load trial settings");
      setUsers(data.users ?? []);
      setTrialDays(settings.trialDays ?? null);
      setSavedTrialDays(settings.trialDays ?? null);
      if (typeof settings.defaultPassword === "string" && settings.defaultPassword) {
        setDefaultPassword(settings.defaultPassword);
        setSavedDefaultPassword(settings.defaultPassword);
      }
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load users", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadUsers(); }, []);

  function updateDraft(id: string, patch: Partial<UserRow>) {
    setUsers((current) => current.map((user) => user.id === id ? { ...user, ...patch } : user));
  }

  async function createUser(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create account");
      setNewUser({ name: "", email: "", password: "", role: "STUDENT" });
      setMessage({ text: "Account created.", error: false });
      await loadUsers();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not create account", error: true });
    } finally {
      setCreating(false);
    }
  }

  async function saveTrialSettings() {
    const trimmedPassword = defaultPassword.trim();
    if (trimmedPassword.length < 4 || trimmedPassword.length > 100) {
      setMessage({ text: "Default password must be between 4 and 100 characters.", error: true });
      return;
    }
    setSavingTrial(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/users/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trialDays, defaultPassword: trimmedPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save account settings");
      setTrialDays(data.trialDays ?? null);
      setSavedTrialDays(data.trialDays ?? null);
      if (typeof data.defaultPassword === "string") {
        setDefaultPassword(data.defaultPassword);
        setSavedDefaultPassword(data.defaultPassword);
      }
      setMessage({ text: "Default access and password settings saved.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save account settings", error: true });
    } finally {
      setSavingTrial(false);
    }
  }

  async function saveUser(user: UserRow) {
    setSavingId(user.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: user.name, email: user.email, role: user.role, password: user.newPassword, trialEndsAt: user.trialEndsAt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update account");
      setUsers((current) => current.map((item) => item.id === user.id ? { ...data.user, classroomCount: item.classroomCount, classRosterCount: item.classRosterCount, isCurrentUser: item.isCurrentUser, newPassword: "" } : item));
      setMessage({ text: `Saved changes for ${data.user.email}.`, error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update account", error: true });
    } finally {
      setSavingId(null);
    }
  }

  /**
   * Deletes a user account via the admin API. Students still assigned to a classroom
   * or holding activity records prompt the admin; proceeding moves all linked records
   * into Deletion Records alongside the account.
   */
  async function deleteUser(user: UserRow) {
    if (user.isCurrentUser) {
      setMessage({ text: "You cannot delete your own account.", error: true });
      return;
    }
    if (!window.confirm(`Delete ${user.email}? They will be moved to Deletion Records where they can be restored.`)) return;
    setSavingId(user.id);
    setMessage(null);
    try {
      let response = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      let data = await response.json();

      if (response.status === 409 && data.requiresConfirm) {
        const classroomCount = Number(data.classroomAssignmentCount ?? 0);
        const activityCount = Number(data.activityRecordCount ?? 0);
        const ownedCount = Number(data.ownedRecordCount ?? 0);
        const linkedDetails = Object.entries((data.linkedRecords ?? {}) as Record<string, number>)
          .map(([k, v]) => `• ${k}: ${v}`)
          .join("\n");
        const classroomLine = classroomCount > 0
          ? `${user.email} is still tagged to classrooms (${classroomCount} classroom/class record(s)).${activityCount > 0 ? ` It also has ${activityCount} activity record(s) such as coins, progress, attempts, and saved lessons.` : ""}`
          : `${user.email} still has ${activityCount + ownedCount} linked record(s) such as progress, coins, attempts, saved lessons${ownedCount > 0 ? ", or owned classroom/content resources" : ""}.`;
        const ok = window.confirm(
          `${classroomLine}\n\n${linkedDetails}\n\nDo you really want to delete this user? All of these classroom memberships and activity records will be moved to Deletion Records with the account, and remain restorable until the deletion record is permanently deleted.`,
        );
        if (!ok) return;
        response = await fetch(`/api/admin/users/${user.id}?force=true`, { method: "DELETE" });
        data = await response.json();
      }

      if (!response.ok) throw new Error(data.error || "Could not delete account");
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setMessage({ text: `Moved ${user.email} and its linked classroom/activity records to Deletion Records.`, error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete account", error: true });
    } finally {
      setSavingId(null);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "ALL" && user.role !== roleFilter) return false;
      if (!q) return true;
      return (user.name ?? "").toLowerCase().includes(q) || user.email.toLowerCase().includes(q);
    });
  }, [users, searchQuery, roleFilter]);

  const selectableFilteredIds = useMemo(
    () => filteredUsers.filter((u) => !u.isCurrentUser).map((u) => u.id),
    [filteredUsers],
  );

  const allFilteredSelected =
    selectableFilteredIds.length > 0 && selectableFilteredIds.every((id) => selectedIds.includes(id));

  function toggleSelectUser(id: string) {
    setSelectedIds((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
  }

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      setSelectedIds((curr) => curr.filter((id) => !selectableFilteredIds.includes(id)));
    } else {
      setSelectedIds((curr) => Array.from(new Set([...curr, ...selectableFilteredIds])));
    }
  }

  async function handleBulkRoleChange() {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/users/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "change_role", userIds: selectedIds, role: bulkRole }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update roles");
      setMessage({ text: `Updated role to ${bulkRole} for ${data.updatedCount} account(s).`, error: false });
      setSelectedIds([]);
      await loadUsers();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update roles", error: true });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected account(s)? They will be moved to Deletion Records where they can be restored.`)) return;
    setBulkBusy(true);
    setMessage(null);
    try {
      let response = await fetch("/api/admin/users/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", userIds: selectedIds }),
      });
      let data = await response.json();

      if (response.status === 409 && data.requiresConfirm) {
        const affected = (data.affectedUsers ?? []) as Array<{
          email: string;
          totalLinked: number;
          classroomAssignmentCount?: number;
          activityRecordCount?: number;
          ownedRecordCount?: number;
        }>;
        const classroomUsers = affected.filter((u) => (u.classroomAssignmentCount ?? 0) > 0);
        const summary = affected
          .slice(0, 8)
          .map((u) => {
            const parts: string[] = [];
            if ((u.classroomAssignmentCount ?? 0) > 0) {
              parts.push(`${u.classroomAssignmentCount} classroom/class tag${u.classroomAssignmentCount === 1 ? "" : "s"}`);
            }
            const activityTotal = (u.activityRecordCount ?? 0) + (u.ownedRecordCount ?? 0);
            if (activityTotal > 0) parts.push(`${activityTotal} activity/record${activityTotal === 1 ? "" : "s"}`);
            return `• ${u.email} (${parts.join(", ") || `${u.totalLinked} linked record${u.totalLinked === 1 ? "" : "s"}`})`;
          })
          .join("\n");
        const more = affected.length > 8 ? `\n...and ${affected.length - 8} more user(s).` : "";
        const classroomLine = classroomUsers.length > 0
          ? `${classroomUsers.length} selected user(s) still have records tagged to classrooms (classroom memberships or class rosters).\n\n`
          : "";
        const ok = window.confirm(
          `${classroomLine}${affected.length} selected user(s) still have linked records:\n\n${summary}${more}\n\nDo you really want to delete them? All classroom memberships and activity records (coins, progress, attempts, saved lessons, etc.) will be moved to Deletion Records with the accounts, and remain restorable until the deletion records are permanently deleted.`,
        );
        if (!ok) return;
        response = await fetch("/api/admin/users/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", userIds: selectedIds, force: true }),
        });
        data = await response.json();
      }

      if (!response.ok) throw new Error(data.error || "Could not delete selected accounts");
      setMessage({ text: `Moved ${data.deletedCount} account(s) and their linked classroom/activity records to Deletion Records.`, error: false });
      setSelectedIds([]);
      await loadUsers();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete selected accounts", error: true });
    } finally {
      setBulkBusy(false);
    }
  }

  const fieldClass = "w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">User Management</span><ThemeToggle /></div></header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Accounts & access</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">User Management</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Create accounts, edit profile details, reset passwords, and manage admin roles.</p></div>

        <section className="mb-6 rounded-3xl border border-violet-400 bg-violet-200 p-6 shadow-sm dark:border-violet-300/15 dark:bg-slate-800 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-sm font-extrabold uppercase tracking-[.15em] text-violet-900 dark:text-violet-300">New user accounts</p><h2 className="mt-1 text-xl font-black text-gray-900 dark:text-white">Default access &amp; password</h2><p className="mt-1 max-w-xl text-base text-gray-600 dark:text-slate-300">Applies to newly created/imported student accounts and restored legacy accounts without a saved password snapshot. Admin accounts are unlimited by default.</p></div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Default password<input type="text" minLength={4} maxLength={100} value={defaultPassword} onChange={(event) => setDefaultPassword(event.target.value)} placeholder="e.g. 00000" className={`${fieldClass} mt-1.5 w-40`} /></label>
              <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Trial length (days)<input type="number" min={1} max={3650} disabled={trialDays === null} value={trialDays ?? ""} onChange={(event) => setTrialDays(event.target.value ? Number(event.target.value) : null)} className={`${fieldClass} mt-1.5 w-36 disabled:opacity-50`} /></label>
              <label className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200"><input type="checkbox" checked={trialDays === null} onChange={(event) => setTrialDays(event.target.checked ? null : 14)} className="h-4 w-4 rounded border-gray-300 text-violet-700 focus:ring-violet-500" />Unlimited</label>
              <button type="button" onClick={saveTrialSettings} disabled={savingTrial || (trialDays === savedTrialDays && defaultPassword.trim() === savedDefaultPassword) || defaultPassword.trim().length < 4 || (trialDays !== null && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 3650))} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950">{savingTrial ? "Saving…" : "Save settings"}</button>
            </div>
          </div>
        </section>

        <form onSubmit={createUser} className="mb-8 rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white"><Plus className="h-5 w-5 text-teal-700 dark:text-teal-300" />Add user</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} placeholder="Full name" className={fieldClass} />
            <input required type="email" value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} placeholder="Email address" className={fieldClass} />
            <input required type="password" minLength={6} value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} placeholder="Temporary password" className={fieldClass} />
            <div className="flex gap-2"><select value={newUser.role} onChange={(event) => setNewUser({ ...newUser, role: event.target.value as "STUDENT" | "TUTOR" | "ADMIN" })} className={fieldClass}><option value="STUDENT">Student</option><option value="TUTOR">Tutor</option><option value="ADMIN">Admin</option></select><button type="submit" disabled={creating} className="shrink-0 rounded-xl bg-teal-700 px-4 font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">{creating ? "Adding…" : "Add"}</button></div>
          </div>
        </form>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Accounts</h2>
            <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">
              {filteredUsers.length} of {users.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-gray-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or email…"
                className="rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-teal-500 dark:border-white/10 dark:bg-slate-800 dark:text-white"
              />
            </label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "ALL" | "STUDENT" | "TUTOR" | "ADMIN")}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-900 outline-none focus:border-teal-500 dark:border-white/10 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">All roles</option>
              <option value="STUDENT">Student</option>
              <option value="TUTOR">Tutor</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>

        {/* Mass Selection & Bulk Actions Bar */}
        {!loading && filteredUsers.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-gray-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                  className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                />
                Select all shown
              </label>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
                >
                  Clear ({selectedIds.length} selected)
                </button>
              )}
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkRole}
                  onChange={(e) => setBulkRole(e.target.value as "STUDENT" | "TUTOR" | "ADMIN")}
                  className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  <option value="STUDENT">Student</option>
                  <option value="TUTOR">Tutor</option>
                  <option value="ADMIN">Admin</option>
                </select>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkRoleChange}
                  className="rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  Change Role
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Selected ({selectedIds.length})
                </button>
              </div>
            )}
          </div>
        )}

        {message && <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}
        {loading ? <p className="rounded-2xl bg-amber-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading accounts…</p> : filteredUsers.length === 0 ? <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">No matching accounts found.</p> : <div className="space-y-3">{filteredUsers.map((user) => <article key={user.id} className={`rounded-2xl border p-4 shadow-sm transition sm:p-5 ${selectedIds.includes(user.id) ? "border-teal-600 bg-teal-100 dark:border-teal-400/50 dark:bg-slate-800/95" : "border-teal-400 bg-teal-200 dark:border-white/10 dark:bg-slate-800"}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">{!user.isCurrentUser && <input type="checkbox" checked={selectedIds.includes(user.id)} onChange={() => toggleSelectUser(user.id)} aria-label={`Select ${user.email}`} className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" />}<span className={`flex h-8 w-8 items-center justify-center rounded-xl ${user.role === "ADMIN" ? "bg-amber-200 text-amber-700 dark:bg-amber-300/15 dark:text-amber-200" : "bg-teal-200 text-teal-700 dark:bg-teal-300/15 dark:text-teal-200"}`}>{user.role === "ADMIN" ? <ShieldCheck className="h-4 w-4" /> : <Users className="h-4 w-4" />}</span>{user.isCurrentUser ? "You" : user.role === "ADMIN" ? "Administrator" : user.role === "TUTOR" ? "Tutor" : "Student"}<span className="font-normal text-gray-600">· Joined {new Date(user.createdAt).toLocaleDateString()}</span><span className="rounded-full bg-violet-200 px-2.5 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{user.trialEndsAt ? `Access ends ${new Date(user.trialEndsAt).toLocaleDateString()}` : "Unlimited access"}</span>{user.role === "STUDENT" && ((user.classroomCount ?? 0) > 0 || (user.classRosterCount ?? 0) > 0) && <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-300/15 dark:text-amber-200">{[user.classroomCount ? `In ${user.classroomCount} ${user.classroomCount === 1 ? "classroom" : "classrooms"}` : "", user.classRosterCount ? `${user.classRosterCount} ${user.classRosterCount === 1 ? "class roster" : "class rosters"}` : ""].filter(Boolean).join(" · ")} · moved to Deletion Records on delete</span>}<span className="text-sm font-normal text-gray-700 dark:text-slate-400">Terms: {user.termsAcceptedAt ? new Date(user.termsAcceptedAt).toLocaleString() : "not recorded"} · Privacy: {user.privacyAcceptedAt ? new Date(user.privacyAcceptedAt).toLocaleString() : "not recorded"}</span></div>{user.isCurrentUser && <span className="rounded-full bg-teal-200 px-2.5 py-1 text-sm font-bold text-teal-900 dark:bg-teal-300/10 dark:text-teal-200">Current account</span>}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Name<input value={user.name ?? ""} onChange={(event) => updateDraft(user.id, { name: event.target.value })} className={`${fieldClass} mt-1.5 font-normal`} /></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Email<input type="email" value={user.email} onChange={(event) => updateDraft(user.id, { email: event.target.value })} className={`${fieldClass} mt-1.5 font-normal`} /></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Role<select value={user.role} disabled={user.isCurrentUser} onChange={(event) => updateDraft(user.id, { role: event.target.value as "STUDENT" | "TUTOR" | "ADMIN" })} className={`${fieldClass} mt-1.5 font-normal disabled:opacity-60`}><option value="STUDENT">Student</option><option value="TUTOR">Tutor</option><option value="ADMIN">Admin</option></select></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Access expires<input type="date" value={dateInput(user.trialEndsAt)} onChange={(event) => updateDraft(user.id, { trialEndsAt: event.target.value ? new Date(`${event.target.value}T23:59:59`).toISOString() : null })} className={`${fieldClass} mt-1.5 font-normal`} /><span className="mt-1 block font-normal">Leave blank for unlimited</span></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400"><span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3" />New password</span><input type="password" minLength={6} value={user.newPassword ?? ""} onChange={(event) => updateDraft(user.id, { newPassword: event.target.value })} placeholder="Leave empty to keep" className={`${fieldClass} mt-1.5 font-normal`} /></label></div>
          <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => saveUser(user)} disabled={savingId === user.id} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"><Save className="h-4 w-4" />{savingId === user.id ? "Saving…" : "Save changes"}</button>{!user.isCurrentUser && <button type="button" onClick={() => deleteUser(user)} disabled={savingId === user.id} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />Delete</button>}</div>
        </article>)}</div>}
      </div>
    </main>
  );
}
