// Change history
// - 2026-12-17: Student accounts now see an admin-deletion notice instead of the self-service delete form.
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { ArrowLeft, KeyRound, LockKeyhole, LogOut, Trash2, UserRound } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type Profile = { name: string | null; email: string; studentId?: string | null; role?: string };

export default function AccountPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountMessage, setAccountMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load your account");
        setProfile(data.profile);
        setAccountName(data.profile?.name ?? "");
        setAccountEmail(data.profile?.email ?? "");
      })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "Could not load your account"))
      .finally(() => setLoading(false));
  }, []);

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ text: "The new passwords do not match.", error: true });
      return;
    }
    setPasswordSaving(true);
    try {
      const response = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update your password");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({ text: data.message || "Password updated successfully.", error: false });
    } catch (error) {
      setPasswordMessage({ text: error instanceof Error ? error.message : "Could not update your password", error: true });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function saveAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccountMessage(null);
    setAccountSaving(true);
    try {
      const response = await fetch("/api/profile/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: accountName, email: accountEmail, currentPassword: accountPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update your account details");
      setProfile((current) => current ? { ...current, name: data.profile.name, email: data.profile.email } : current);
      setAccountName(data.profile.name ?? "");
      setAccountEmail(data.profile.email);
      setAccountPassword("");
      setAccountMessage({ text: "Account details saved.", error: false });
    } catch (error) {
      setAccountMessage({ text: error instanceof Error ? error.message : "Could not update your account details", error: true });
    } finally {
      setAccountSaving(false);
    }
  }

  async function deleteAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm("Permanently delete your Idealea account and learning progress? This cannot be undone.")) return;
    setDeleting(true);
    setDeleteMessage(null);
    try {
      const response = await fetch("/api/profile/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete your account");
      await signOut({ callbackUrl: "/login" });
    } catch (error) {
      setDeleteMessage(error instanceof Error ? error.message : "Could not delete your account");
      setDeleting(false);
    }
  }

  const isStudent = profile?.role?.toUpperCase() === "STUDENT";
  const studentDisplayId = profile?.studentId?.trim() || profile?.email?.replace(/@studylea\.com$/i, "") || "";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/profile" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Profile</Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden font-extrabold text-gray-900 sm:inline dark:text-white">Account settings</span><ThemeToggle /><button type="button" aria-label="Log off" onClick={() => void signOut({ callbackUrl: "/login" })} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 hover:text-red-700 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-red-300"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Log off</span></button></div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="mb-8 rounded-[2rem] border border-teal-400 bg-teal-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-9">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Account</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Account settings</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600 dark:text-slate-300">Manage your login details, password and account. For your learning preferences, go back to your profile.</p>
          {loadError && <p className="mt-4 text-sm text-red-700 dark:text-red-300" role="alert">{loadError}</p>}
          {loading && <p className="mt-4 text-sm text-gray-700 dark:text-gray-500">Loading your account…</p>}
          {profile && (
            <p className="mt-4 text-sm text-gray-600 dark:text-slate-300">
              Signed in as{" "}
              <strong className="text-gray-900 dark:text-white">
                {isStudent ? studentDisplayId : profile.email}
              </strong>
            </p>
          )}
        </section>

        <section className="rounded-[2rem] border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-9">
          <div className="mb-6 flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-200 text-teal-700 dark:bg-teal-300/15 dark:text-teal-200"><UserRound className="h-5 w-5" /></span>
            <div>
              <h2 className="text-xl font-black tracking-tight text-gray-900 dark:text-white">Account details</h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                {isStudent
                  ? "Update your display name."
                  : "Update your name or login email. Changing your email requires your current password."}
              </p>
            </div>
          </div>
          <form onSubmit={saveAccount} className="max-w-xl space-y-4">
            <div><label htmlFor="account-name" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Name</label><input id="account-name" type="text" autoComplete="name" maxLength={100} value={accountName} onChange={(event) => setAccountName(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
            {!isStudent && (
              <>
                <div><label htmlFor="account-email" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Email</label><input id="account-email" type="email" autoComplete="email" required value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
                <div><label htmlFor="account-password" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Current password <span className="font-normal text-gray-700 dark:text-slate-400">(only needed to change your email)</span></label><input id="account-password" type="password" autoComplete="current-password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
              </>
            )}
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className={`min-h-5 text-sm ${accountMessage?.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`} role="status" aria-live="polite">{accountMessage?.text}</p>
              <button type="submit" disabled={accountSaving || !accountEmail} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200">{accountSaving ? "Saving…" : "Save account details"}</button>
            </div>
          </form>
        </section>

        <section className="mt-6 rounded-[2rem] border border-amber-400 bg-amber-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-9">
          <div className="mb-6 flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-200 text-violet-700 dark:bg-violet-300/15 dark:text-violet-200"><LockKeyhole className="h-5 w-5" /></span>
            <div><h2 className="text-xl font-black tracking-tight text-gray-900 dark:text-white">Change password</h2><p className="mt-1 text-sm text-gray-600 dark:text-slate-300">Enter your current password, then choose a new one.</p></div>
          </div>
          <form onSubmit={changePassword} className="max-w-xl space-y-4">
            <div><label htmlFor="current-password" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Current password</label><input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="new-password" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">New password</label><input id="new-password" type="password" autoComplete="new-password" minLength={6} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
              <div><label htmlFor="confirm-password" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Confirm new password</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={6} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
            </div>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className={`min-h-5 text-sm ${passwordMessage?.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`} role="status" aria-live="polite">{passwordMessage?.text}</p>
              <button type="submit" disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950 dark:hover:bg-violet-200"><KeyRound className="h-4 w-4" />{passwordSaving ? "Updating…" : "Update password"}</button>
            </div>
          </form>
        </section>

        {profile && (
        <section className="mt-6 rounded-[2rem] border border-red-100 bg-rose-200 p-6 shadow-sm dark:border-red-300/20 dark:bg-slate-800 sm:p-9">
          <div className="mb-6 flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-200 text-red-700 dark:bg-red-300/15 dark:text-red-200"><Trash2 className="h-5 w-5" /></span>
            <div><h2 className="text-xl font-black tracking-tight text-gray-900 dark:text-white">Delete account</h2><p className="mt-1 text-base text-gray-600 dark:text-slate-300">This permanently deletes your account, your learning progress, quiz attempts and your course requests. Published lessons stay in the library. The system keeps a record that the deletion happened, with your email address and the time. It is deleted after 3 months. Your name and user ID are not kept.</p></div>
          </div>
          {profile.role === "STUDENT" ? (
            // Student accounts are controlled by the school admin and cannot be self-deleted.
            <p className="max-w-xl rounded-xl border border-red-200 bg-white/70 p-4 text-sm font-semibold text-red-800 dark:border-red-300/20 dark:bg-white/5 dark:text-red-200">
              Student accounts can only be deleted by an administrator. Ask your tutor to remove you from all of your classrooms first, then contact an administrator.
            </p>
          ) : (
          <form onSubmit={deleteAccount} className="max-w-xl space-y-4">
            <div><label htmlFor="delete-password" className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-slate-200">Enter your current password to confirm</label><input id="delete-password" type="password" autoComplete="current-password" required value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white" /></div>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className={`min-h-5 text-sm text-red-700 dark:text-red-300`} role="status" aria-live="polite">{deleteMessage}</p>
              <button type="submit" disabled={deleting || !deletePassword} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-5 py-3 font-bold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-4 w-4" />{deleting ? "Deleting…" : "Delete my account"}</button>
            </div>
          </form>
          )}
        </section>
        )}
      </div>
    </main>
  );
}
