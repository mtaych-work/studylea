// Change history
// - 2026-12-17: Disable admin deletion of student accounts that still belong to any classroom and show their classroom association count.
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Plus, Save, ShieldCheck, Trash2, Users } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type UserRow = {
  id: string;
  name: string | null;
  email: string;
  role: "STUDENT" | "TEACHER" | "ADMIN";
  createdAt: string;
  trialEndsAt: string | null;
  termsAcceptedAt: string | null;
  privacyAcceptedAt: string | null;
  isCurrentUser: boolean;
  /** Number of classrooms (any status) this account belongs to; used to guard student deletion. */
  classroomCount?: number;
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
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "STUDENT" as "STUDENT" | "TEACHER" | "ADMIN" });
  const [trialDays, setTrialDays] = useState<number | null>(14);
  const [savedTrialDays, setSavedTrialDays] = useState<number | null>(14);
  const [savingTrial, setSavingTrial] = useState(false);

  async function loadUsers() {
    try {
      const [response, settingsResponse] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/users/settings")]);
      const [data, settings] = await Promise.all([response.json(), settingsResponse.json()]);
      if (!response.ok) throw new Error(data.error || "Could not load users");
      if (!settingsResponse.ok) throw new Error(settings.error || "Could not load trial settings");
      setUsers(data.users ?? []);
      setTrialDays(settings.trialDays ?? null);
      setSavedTrialDays(settings.trialDays ?? null);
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
    setSavingTrial(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/users/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trialDays }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save trial settings");
      setTrialDays(data.trialDays ?? null);
      setSavedTrialDays(data.trialDays ?? null);
      setMessage({ text: "Default access for new user accounts saved.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save trial settings", error: true });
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
      setUsers((current) => current.map((item) => item.id === user.id ? { ...data.user, classroomCount: item.classroomCount, isCurrentUser: item.isCurrentUser, newPassword: "" } : item));
      setMessage({ text: `Saved changes for ${data.user.email}.`, error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update account", error: true });
    } finally {
      setSavingId(null);
    }
  }

  /**
   * Deletes a user account via the admin API. Students still linked to any classroom
   * are blocked by the API (and the Delete button is disabled in the UI).
   */
  async function deleteUser(user: UserRow) {
    if (!window.confirm(`Delete ${user.email} and their account data? This cannot be undone.`)) return;
    setSavingId(user.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete account");
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setMessage({ text: `Deleted ${user.email}.`, error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete account", error: true });
    } finally {
      setSavingId(null);
    }
  }

  const fieldClass = "w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Admin</Link><span className="font-bold text-gray-900 dark:text-white">User Management</span><ThemeToggle /></div></header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Accounts & access</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">User Management</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Create accounts, edit profile details, reset passwords, and manage admin roles.</p></div>

        <section className="mb-6 rounded-3xl border border-violet-400 bg-violet-200 p-6 shadow-sm dark:border-violet-300/15 dark:bg-slate-800 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-sm font-extrabold uppercase tracking-[.15em] text-violet-900 dark:text-violet-300">New user accounts</p><h2 className="mt-1 text-xl font-black text-gray-900 dark:text-white">Default trial access</h2><p className="mt-1 max-w-xl text-base text-gray-600 dark:text-slate-300">This applies to user accounts created after you save. Existing accounts keep their current expiry. Admin accounts are unlimited by default.</p></div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Trial length (days)<input type="number" min={1} max={3650} disabled={trialDays === null} value={trialDays ?? ""} onChange={(event) => setTrialDays(event.target.value ? Number(event.target.value) : 14)} className={`${fieldClass} mt-1.5 w-36 disabled:opacity-50`} /></label>
              <label className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200"><input type="checkbox" checked={trialDays === null} onChange={(event) => setTrialDays(event.target.checked ? null : 14)} className="h-4 w-4 rounded border-gray-300 text-violet-700 focus:ring-violet-500" />Unlimited</label>
              <button type="button" onClick={saveTrialSettings} disabled={savingTrial || (trialDays === savedTrialDays) || (trialDays !== null && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 3650))} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950">{savingTrial ? "Saving…" : "Save trial setting"}</button>
            </div>
          </div>
        </section>

        <form onSubmit={createUser} className="mb-8 rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white"><Plus className="h-5 w-5 text-teal-700 dark:text-teal-300" />Add user</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} placeholder="Full name" className={fieldClass} />
            <input required type="email" value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} placeholder="Email address" className={fieldClass} />
            <input required type="password" minLength={6} value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} placeholder="Temporary password" className={fieldClass} />
            <div className="flex gap-2"><select value={newUser.role} onChange={(event) => setNewUser({ ...newUser, role: event.target.value as "STUDENT" | "TEACHER" | "ADMIN" })} className={fieldClass}><option value="STUDENT">Student</option><option value="TEACHER">Teacher</option><option value="ADMIN">Admin</option></select><button type="submit" disabled={creating} className="shrink-0 rounded-xl bg-teal-700 px-4 font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">{creating ? "Adding…" : "Add"}</button></div>
          </div>
        </form>

        <div className="mb-4 flex items-center gap-2"><Users className="h-5 w-5 text-teal-700 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Accounts</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{users.length}</span></div>
        {message && <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}
        {loading ? <p className="rounded-2xl bg-amber-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading accounts…</p> : <div className="space-y-3">{users.map((user) => <article key={user.id} className="rounded-2xl border border-teal-400 bg-teal-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold text-gray-900 dark:text-white"><span className={`flex h-8 w-8 items-center justify-center rounded-xl ${user.role === "ADMIN" ? "bg-amber-200 text-amber-700 dark:bg-amber-300/15 dark:text-amber-200" : "bg-teal-200 text-teal-700 dark:bg-teal-300/15 dark:text-teal-200"}`}>{user.role === "ADMIN" ? <ShieldCheck className="h-4 w-4" /> : <Users className="h-4 w-4" />}</span>{user.isCurrentUser ? "You" : user.role === "ADMIN" ? "Administrator" : user.role === "TEACHER" ? "Teacher" : "Student"}<span className="font-normal text-gray-600">· Joined {new Date(user.createdAt).toLocaleDateString()}</span><span className="rounded-full bg-violet-200 px-2.5 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{user.trialEndsAt ? `Access ends ${new Date(user.trialEndsAt).toLocaleDateString()}` : "Unlimited access"}</span>{user.role === "STUDENT" && (user.classroomCount ?? 0) > 0 && <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-300/15 dark:text-amber-200">In {user.classroomCount} {user.classroomCount === 1 ? "classroom" : "classrooms"} · remove before deleting</span>}<span className="text-sm font-normal text-gray-700 dark:text-slate-400">Terms: {user.termsAcceptedAt ? new Date(user.termsAcceptedAt).toLocaleString() : "not recorded"} · Privacy: {user.privacyAcceptedAt ? new Date(user.privacyAcceptedAt).toLocaleString() : "not recorded"}</span></div>{user.isCurrentUser && <span className="rounded-full bg-teal-200 px-2.5 py-1 text-sm font-bold text-teal-900 dark:bg-teal-300/10 dark:text-teal-200">Current account</span>}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Name<input value={user.name ?? ""} onChange={(event) => updateDraft(user.id, { name: event.target.value })} className={`${fieldClass} mt-1.5 font-normal`} /></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Email<input type="email" value={user.email} onChange={(event) => updateDraft(user.id, { email: event.target.value })} className={`${fieldClass} mt-1.5 font-normal`} /></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Role<select value={user.role} disabled={user.isCurrentUser} onChange={(event) => updateDraft(user.id, { role: event.target.value as "STUDENT" | "TEACHER" | "ADMIN" })} className={`${fieldClass} mt-1.5 font-normal disabled:opacity-60`}><option value="STUDENT">Student</option><option value="TEACHER">Teacher</option><option value="ADMIN">Admin</option></select></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400">Access expires<input type="date" value={dateInput(user.trialEndsAt)} onChange={(event) => updateDraft(user.id, { trialEndsAt: event.target.value ? new Date(`${event.target.value}T23:59:59`).toISOString() : null })} className={`${fieldClass} mt-1.5 font-normal`} /><span className="mt-1 block font-normal">Leave blank for unlimited</span></label><label className="text-sm font-bold text-gray-700 dark:text-slate-400"><span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3" />New password</span><input type="password" minLength={6} value={user.newPassword ?? ""} onChange={(event) => updateDraft(user.id, { newPassword: event.target.value })} placeholder="Leave empty to keep" className={`${fieldClass} mt-1.5 font-normal`} /></label></div>
          <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => saveUser(user)} disabled={savingId === user.id} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"><Save className="h-4 w-4" />{savingId === user.id ? "Saving…" : "Save changes"}</button><button type="button" onClick={() => deleteUser(user)} disabled={savingId === user.id || user.isCurrentUser || (user.role === "STUDENT" && (user.classroomCount ?? 0) > 0)} title={user.role === "STUDENT" && (user.classroomCount ?? 0) > 0 ? "Remove this student from all classrooms before deleting their account" : undefined} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />Delete</button></div>
        </article>)}</div>}
      </div>
    </main>
  );
}
