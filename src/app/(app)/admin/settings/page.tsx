/**
 * Admin settings page with one panel per feature: the login page contribution blurb and lesson sharing.
 * Each panel loads and saves its own API, so a save in one panel does not touch the other.
 *
 * Change history:
 * - Created: combined admin settings page replacing the separate contribution blurb page.
 * - Fixed: blurb number fields can be cleared and retyped; an empty field no longer snaps back to 0.
 * - Fixed: lesson sharing number fields can be cleared and retyped without snapping back to 0 while editing.
 */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Bug, Globe, Heart, Save, Share2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type BlurbSettings = { voluntaryContributionEnabled: boolean; enabled: boolean; intervalDays: number; chance: number };
// While editing, a number field may be "" (cleared); it is only sent to the API once it passes validation.
type BlurbDraft = { voluntaryContributionEnabled: boolean; enabled: boolean; intervalDays: number | ""; chance: number | "" };
type SharingSettings = { enabled: boolean; days: number; limitPerUser: number };
type SharingDraft = { enabled: boolean; days: number | ""; limitPerUser: number | "" };

const BLURB_DEFAULTS: BlurbSettings = { voluntaryContributionEnabled: false, enabled: true, intervalDays: 7, chance: 30 };
const SHARING_DEFAULTS: SharingSettings = { enabled: true, days: 3, limitPerUser: 5 };

const fieldClass = "mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-white";

type Message = { text: string; error: boolean } | null;

/**
 * Shows a status line for a settings panel: green for success, red for errors.
 */
function StatusLine({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>
  );
}

/**
 * Loads a settings object from an admin API, returning the fallback when the request fails.
 */
async function loadSettings<T>(url: string, fallback: T, setMessage: (message: Message) => void): Promise<T> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    const text = await response.text();
    let data: T & { error?: string };
    try {
      data = text ? JSON.parse(text) as T & { error?: string } : ({} as T & { error?: string });
    } catch {
      throw new Error(`Could not read settings from ${url}: the server returned invalid JSON.`);
    }
    if (!response.ok) throw new Error(data.error || "Could not load settings");
    return data as T;
  } catch (error) {
    setMessage({ text: error instanceof Error ? error.message : "Could not load settings", error: true });
    return fallback;
  }
}

/**
 * Converts a number input's text to a draft value, keeping an empty field as "" instead of 0.
 */
function toDraftNumber(raw: string): number | "" {
  return raw === "" ? "" : Number(raw);
}

/**
 * Panel for the voluntary contribution blurb shown on the login page.
 */
function ContributionBlurbPanel() {
  const [draft, setDraft] = useState<BlurbDraft>(BLURB_DEFAULTS);
  const [saved, setSaved] = useState<BlurbSettings>(BLURB_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    /**
     * Loads the saved blurb settings once when the panel opens.
     */
    async function load() {
      const data = await loadSettings("/api/admin/settings/contribution-blurb", BLURB_DEFAULTS, setMessage);
      setDraft(data);
      setSaved(data);
      setLoading(false);
    }
    void load();
  }, []);

  /**
   * Saves the blurb draft and updates the saved copy when the API accepts it.
   */
  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/settings/contribution-blurb", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      // save() only runs when `valid` is true, so the draft numbers are guaranteed to be numbers here.
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save settings");
      setDraft(data);
      setSaved(data);
      setMessage({ text: "Contribution blurb settings saved.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save settings", error: true });
    } finally {
      setSaving(false);
    }
  }

  const valid = typeof draft.intervalDays === "number" && Number.isFinite(draft.intervalDays) && draft.intervalDays >= 0 && draft.intervalDays <= 365 && typeof draft.chance === "number" && Number.isInteger(draft.chance) && draft.chance >= 0 && draft.chance <= 100;
  const unchanged = draft.voluntaryContributionEnabled === saved.voluntaryContributionEnabled && draft.enabled === saved.enabled && draft.intervalDays === saved.intervalDays && draft.chance === saved.chance;

  return (
    <section className="rounded-3xl border border-amber-400 bg-amber-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
      <div className="mb-2 flex items-center gap-2"><Heart className="h-5 w-5 text-amber-800 dark:text-amber-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Voluntary Contribution &amp; Blurb</h2></div>
      <p className="mb-5 text-sm text-gray-700 dark:text-slate-300">Enable or disable voluntary contributions across the Support page and login page blurb.</p>
      <StatusLine message={message} />
      {loading ? <p className="text-sm text-gray-700 dark:text-slate-400">Loading…</p> : (
        <>
          <label className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
            <input type="checkbox" checked={draft.voluntaryContributionEnabled} onChange={(event) => setDraft({ ...draft, voluntaryContributionEnabled: event.target.checked })} className="h-4 w-4 rounded border-gray-300 text-amber-700 focus:ring-amber-500" />
            Enable voluntary contribution
          </label>
          <p className="mb-5 text-xs text-gray-600 dark:text-slate-400">
            When disabled (default), the Voluntary Contributions section is hidden on the Support page and the login page blurb is inactive.
          </p>
          <label className={`mb-6 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200 ${!draft.voluntaryContributionEnabled ? "opacity-50" : ""}`}>
            <input type="checkbox" checked={draft.enabled} disabled={!draft.voluntaryContributionEnabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} className="h-4 w-4 rounded border-gray-300 text-amber-700 focus:ring-amber-500" />
            Show the contribution blurb on the login page
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Show chance (%)
              <input type="number" min={0} max={100} step={1} value={draft.chance} onChange={(event) => setDraft({ ...draft, chance: toDraftNumber(event.target.value) })} disabled={!draft.voluntaryContributionEnabled || !draft.enabled} className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-slate-400">Chance each login page visit shows the blurb. 0 never shows it, 100 always does.</span>
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Hide for (days)
              <input type="number" min={0} max={365} step="any" value={draft.intervalDays} onChange={(event) => setDraft({ ...draft, intervalDays: toDraftNumber(event.target.value) })} disabled={!draft.voluntaryContributionEnabled || !draft.enabled} className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-slate-400">After the blurb is shown, it stays hidden on that browser for this many days. Use 0 for no cooldown, or decimals like 0.5 for 12 hours.</span>
            </label>
          </div>
          <div className="mt-6 flex justify-end">
            <button type="button" onClick={save} disabled={saving || unchanged || !valid} className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-300 dark:text-slate-950"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save blurb settings"}</button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Panel for server-console generation debug logging.
 */
function GenerationDebugPanel() {
  const [enabled, setEnabled] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    async function load() {
      const data = await loadSettings("/api/admin/settings/generation-debug", { enabled: false }, setMessage);
      setEnabled(data.enabled);
      setSaved(data.enabled);
      setLoading(false);
    }
    void load();
  }, []);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/settings/generation-debug", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const text = await response.text();
      let data: { enabled?: boolean; error?: string };
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw new Error("Could not read the save response: the server returned invalid JSON.");
      }
      if (!response.ok) throw new Error(data.error || "Could not save settings");
      const savedEnabled = data.enabled === true;
      setEnabled(savedEnabled);
      setSaved(savedEnabled);
      setMessage({ text: savedEnabled ? "Generation prompt debugging enabled." : "Generation prompt debugging disabled.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save settings", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-3xl border border-violet-300 bg-violet-100 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
      <div className="mb-2 flex items-center gap-2"><Bug className="h-5 w-5 text-violet-800 dark:text-violet-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Generation prompt debugging</h2></div>
      <p className="mb-5 text-sm text-gray-700 dark:text-slate-300">When enabled, course, review, enhancement and image model system prompts, user prompts and responses are written to the server console. Keep disabled for normal operation because source text and model replies may be sensitive.</p>
      <StatusLine message={message} />
      {loading ? <p className="text-sm text-gray-700 dark:text-slate-400">Loading…</p> : (
        <>
          <label className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-violet-700 focus:ring-violet-500" />
            Write generation model prompts and responses to the server console
          </label>
          <div className="flex justify-end">
            <button type="button" onClick={save} disabled={saving || enabled === saved} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save debug settings"}</button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Panel for learner lesson sharing: on/off, link lifetime, and active links per learner.
 */
function LessonSharingPanel() {
  const [draft, setDraft] = useState<SharingDraft>(SHARING_DEFAULTS);
  const [saved, setSaved] = useState<SharingSettings>(SHARING_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    /**
     * Loads the saved sharing settings once when the panel opens.
     */
    async function load() {
      const data = await loadSettings("/api/admin/settings/lesson-sharing", SHARING_DEFAULTS, setMessage);
      setDraft(data);
      setSaved(data);
      setLoading(false);
    }
    void load();
  }, []);

  /**
   * Saves the sharing draft and updates the saved copy when the API accepts it.
   */
  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/settings/lesson-sharing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save settings");
      setDraft(data);
      setSaved(data);
      setMessage({ text: "Lesson sharing settings saved.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save settings", error: true });
    } finally {
      setSaving(false);
    }
  }

  const valid = typeof draft.days === "number" && Number.isInteger(draft.days) && draft.days >= 1 && draft.days <= 30 && typeof draft.limitPerUser === "number" && Number.isInteger(draft.limitPerUser) && draft.limitPerUser >= 1 && draft.limitPerUser <= 50;
  const unchanged = draft.enabled === saved.enabled && draft.days === saved.days && draft.limitPerUser === saved.limitPerUser;

  return (
    <section className="rounded-3xl border border-teal-300 bg-teal-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
      <div className="mb-2 flex items-center gap-2"><Share2 className="h-5 w-5 text-teal-800 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Lesson sharing</h2></div>
      <p className="mb-5 text-sm text-gray-700 dark:text-slate-300">Learners can share one lesson as a public read-only link. Links expire automatically and only show that lesson.</p>
      <StatusLine message={message} />
      {loading ? <p className="text-sm text-gray-700 dark:text-slate-400">Loading…</p> : (
        <>
          <label className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" />
            Allow learners to share lessons
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Link lifetime (days)
              <input type="number" min={1} max={30} step={1} value={draft.days} onChange={(event) => setDraft({ ...draft, days: toDraftNumber(event.target.value) })} disabled={!draft.enabled} className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-slate-400">After this many days, the link stops working and shows an expiry message.</span>
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Active shares per learner
              <input type="number" min={1} max={50} step={1} value={draft.limitPerUser} onChange={(event) => setDraft({ ...draft, limitPerUser: toDraftNumber(event.target.value) })} disabled={!draft.enabled} className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-slate-400">Expired links do not count. A learner sharing a lesson they already shared gets the same link back.</span>
            </label>
          </div>
          <div className="mt-6 flex justify-end">
            <button type="button" onClick={save} disabled={saving || unchanged || !valid} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save sharing settings"}</button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Admin settings panel for configuring contact email, website/landing URL, and legal page URLs.
 */
function SiteContactPanel() {
  const defaults = {
    supportEmail: "idealea.support@gmail.com",
    websiteUrl: "https://studylea.vercel.app",
    supportUrl: "/support",
    termsUrl: "/terms",
    privacyUrl: "/privacy",
    guideUrl: "/guide",
  };
  const [supportEmail, setSupportEmail] = useState(defaults.supportEmail);
  const [websiteUrl, setWebsiteUrl] = useState(defaults.websiteUrl);
  const [supportUrl, setSupportUrl] = useState(defaults.supportUrl);
  const [termsUrl, setTermsUrl] = useState(defaults.termsUrl);
  const [privacyUrl, setPrivacyUrl] = useState(defaults.privacyUrl);
  const [guideUrl, setGuideUrl] = useState(defaults.guideUrl);
  const [saved, setSaved] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    async function load() {
      const data = await loadSettings<typeof defaults>(
        "/api/admin/settings/site-contact",
        defaults,
        setMessage,
      );
      setSupportEmail(data.supportEmail);
      setWebsiteUrl(data.websiteUrl);
      setSupportUrl(data.supportUrl);
      setTermsUrl(data.termsUrl);
      setPrivacyUrl(data.privacyUrl);
      setGuideUrl(data.guideUrl ?? "/guide");
      setSaved(data);
      setLoading(false);
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/settings/site-contact", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supportEmail: supportEmail.trim(),
          websiteUrl: websiteUrl.trim(),
          supportUrl: supportUrl.trim(),
          termsUrl: termsUrl.trim(),
          privacyUrl: privacyUrl.trim(),
          guideUrl: guideUrl.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save contact and URL settings");
      setSupportEmail(data.supportEmail);
      setWebsiteUrl(data.websiteUrl);
      setSupportUrl(data.supportUrl);
      setTermsUrl(data.termsUrl);
      setPrivacyUrl(data.privacyUrl);
      setGuideUrl(data.guideUrl ?? "/guide");
      setSaved(data);
      setMessage({ text: "Contact and URL settings saved.", error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save contact and URL settings", error: true });
    } finally {
      setSaving(false);
    }
  }

  const isUrlOrPath = (value: string) => value.startsWith("/") || /^https?:\/\/.+/i.test(value);
  const trimmedEmail = supportEmail.trim();
  const trimmedWebsite = websiteUrl.trim();
  const trimmedSupport = supportUrl.trim();
  const trimmedTerms = termsUrl.trim();
  const trimmedPrivacy = privacyUrl.trim();
  const trimmedGuide = guideUrl.trim();

  const valid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) &&
    isUrlOrPath(trimmedWebsite) &&
    isUrlOrPath(trimmedSupport) &&
    isUrlOrPath(trimmedTerms) &&
    isUrlOrPath(trimmedPrivacy) &&
    isUrlOrPath(trimmedGuide);

  const unchanged =
    trimmedEmail === saved.supportEmail &&
    trimmedWebsite === saved.websiteUrl &&
    trimmedSupport === saved.supportUrl &&
    trimmedTerms === saved.termsUrl &&
    trimmedPrivacy === saved.privacyUrl &&
    trimmedGuide === (saved.guideUrl ?? "/guide");

  return (
    <section className="rounded-3xl border border-teal-300 bg-teal-50 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
      <div className="mb-2 flex items-center gap-2"><Globe className="h-5 w-5 text-teal-800 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Contact &amp; Legal Pages</h2></div>
      <p className="mb-5 text-sm text-gray-700 dark:text-slate-300">Configure the support email, main website/landing URL (used on shared lesson links and legal pages), and URLs for Support, Terms of Use, and Privacy Policy.</p>
      <StatusLine message={message} />
      {loading ? <p className="text-sm text-gray-700 dark:text-slate-400">Loading…</p> : (
        <>
          <div className="space-y-4">
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Support email
              <input
                type="email"
                value={supportEmail}
                onChange={(event) => setSupportEmail(event.target.value)}
                placeholder="idealea.support@gmail.com"
                className={fieldClass}
              />
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Website URL
              <input
                type="text"
                value={websiteUrl}
                onChange={(event) => setWebsiteUrl(event.target.value)}
                placeholder="https://studylea.vercel.app"
                className={fieldClass}
              />
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Support URL
              <input
                type="text"
                value={supportUrl}
                onChange={(event) => setSupportUrl(event.target.value)}
                placeholder="/support"
                className={fieldClass}
              />
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Terms of Use URL
              <input
                type="text"
                value={termsUrl}
                onChange={(event) => setTermsUrl(event.target.value)}
                placeholder="/terms"
                className={fieldClass}
              />
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              Privacy URL
              <input
                type="text"
                value={privacyUrl}
                onChange={(event) => setPrivacyUrl(event.target.value)}
                placeholder="/privacy"
                className={fieldClass}
              />
            </label>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300">
              User Manual URL
              <input
                type="text"
                value={guideUrl}
                onChange={(event) => setGuideUrl(event.target.value)}
                placeholder="/guide"
                className={fieldClass}
              />
            </label>
          </div>
          <p className="mt-3 text-xs text-gray-600 dark:text-slate-400">Each URL must start with https://, http://, or a relative path such as /support.</p>
          <div className="mt-6 flex justify-end">
            <button type="button" onClick={save} disabled={saving || unchanged || !valid} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save settings"}</button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Admin settings page: one panel per feature.
 */
export default function AdminSettingsPage() {
  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Settings</span><ThemeToggle /></div></header>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-2"><h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">Settings</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Each panel saves on its own.</p></div>
        <ContributionBlurbPanel />
        <GenerationDebugPanel />
        <LessonSharingPanel />
        <SiteContactPanel />
      </div>
    </main>
  );
}
