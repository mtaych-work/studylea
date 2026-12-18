/**
 * Admin page for shared lesson links, with two views: by lesson (who shares it) and by learner (what they share).
 * Both views use the same list from /api/admin/shared-links. Admins can enable or disable single links,
 * or disable every active link for a lesson or learner.
 *
 * Change history:
 * - Created: admin shared links page with lesson and learner views, lifetime counts, and link controls.
 * - Changed: the lesson title in each link row opens the shared page in a new tab; the learner's name shows in the detail line in the By lesson view.
 */
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Ban, ChevronDown, ChevronRight, Power, Share2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type SharedLink = {
  id: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  disabled: boolean;
  viewCount: number;
  lastViewedAt: string | null;
  lesson: { id: string; title: string };
  user: { id: string; name: string | null; email: string };
};

type LessonRow = { id: string; title: string; timesShared: number };
type LearnerRow = { id: string; name: string | null; email: string; sharesCreated: number };

type ListData = { links: SharedLink[]; lessons: LessonRow[]; learners: LearnerRow[] };
type View = "lesson" | "learner";
type Message = { text: string; error: boolean } | null;

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * Formats a stored timestamp for display, or shows a dash when it is empty.
 */
function formatDate(value: string | null) {
  return value ? DATE_FORMAT.format(new Date(value)) : "—";
}

/**
 * Shows a status badge for one link: Active (teal) or Disabled (amber).
 */
function StatusBadge({ disabled }: { disabled: boolean }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${disabled ? "bg-amber-200 text-amber-900 dark:bg-amber-300/15 dark:text-amber-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/15 dark:text-emerald-200"}`}>
      {disabled ? "Disabled" : "Active"}
    </span>
  );
}

/**
 * Lists the links inside an expanded row, with an enable or disable button for each one.
 * The lesson title is the clickable link to the shared page. In the By lesson view, the learner who shared it is shown in the detail line.
 */
function LinkList({ links, busyId, onToggle, showLearner }: { links: SharedLink[]; busyId: string | null; onToggle: (link: SharedLink) => void; showLearner: boolean }) {
  if (links.length === 0) return <p className="py-3 text-sm text-gray-600 dark:text-slate-400">No live links.</p>;
  return (
    <ul className="divide-y divide-gray-200 dark:divide-white/10">
      {links.map((link) => (
        <li key={link.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm text-gray-700 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge disabled={link.disabled} />
              <a
                href={`/shared/${link.token}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Open the shared page in a new tab"
                className="font-semibold text-teal-800 underline-offset-4 hover:underline dark:text-teal-300"
              >
                {link.lesson.title}
              </a>
            </div>
            <p className="mt-1 text-xs text-gray-600 dark:text-slate-400">
              {showLearner ? `Shared by ${link.user.name || link.user.email} · ` : ""}Shared {formatDate(link.createdAt)} · Expires {formatDate(link.expiresAt)} · Views {link.viewCount}{link.lastViewedAt ? ` · Last viewed ${formatDate(link.lastViewedAt)}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggle(link)}
            disabled={busyId === link.id}
            className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Power className="h-3.5 w-3.5" />
            {link.disabled ? "Enable" : "Disable"}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Admin shared links page.
 */
export default function AdminSharedLinksPage() {
  const [data, setData] = useState<ListData>({ links: [], lessons: [], learners: [] });
  const [view, setView] = useState<View>("lesson");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);

  /**
   * Loads the current live links and counters from the admin API.
   */
  async function load() {
    try {
      const response = await fetch("/api/admin/shared-links", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load shared links");
      setData(body);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load shared links", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  /**
   * Enables or disables one link, then reloads so the counts stay accurate.
   */
  async function toggleLink(link: SharedLink) {
    setBusyId(link.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/shared-links/${link.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled: !link.disabled }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not update the link");
      setMessage({ text: link.disabled ? "Link enabled." : "Link disabled.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update the link", error: true });
    } finally {
      setBusyId(null);
    }
  }

  /**
   * Disables every active link for one lesson or one learner.
   */
  async function disableAll(scope: "lesson" | "user", id: string) {
    setBusyId(`${scope}:${id}`);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/shared-links/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not disable the links");
      setMessage({ text: `${body.disabled} active link${body.disabled === 1 ? "" : "s"} disabled.`, error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not disable the links", error: true });
    } finally {
      setBusyId(null);
    }
  }

  const lessonRows = useMemo(
    () => data.lessons.map((lesson) => {
      const links = data.links.filter((link) => link.lesson.id === lesson.id);
      return { key: lesson.id, label: lesson.title, subLabel: "", lifetime: lesson.timesShared, links, active: links.filter((l) => !l.disabled).length, disabled: links.filter((l) => l.disabled).length, views: links.reduce((sum, l) => sum + l.viewCount, 0) };
    }),
    [data]
  );

  const learnerRows = useMemo(
    () => data.learners.map((learner) => {
      const links = data.links.filter((link) => link.user.id === learner.id);
      return { key: learner.id, label: learner.name || learner.email, subLabel: learner.name ? learner.email : "", lifetime: learner.sharesCreated, links, active: links.filter((l) => !l.disabled).length, disabled: links.filter((l) => l.disabled).length, views: links.reduce((sum, l) => sum + l.viewCount, 0) };
    }),
    [data]
  );

  const tabClass = (tab: View) => `rounded-xl px-4 py-2 text-sm font-bold transition ${view === tab ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950" : "bg-white text-gray-700 hover:bg-gray-100 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"}`;
  const rows = view === "lesson" ? lessonRows : learnerRows;
  const scope = view === "lesson" ? "lesson" : "user";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Shared links</span><ThemeToggle /></div></header>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div><h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">Shared links</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Lifetime counts stay the same when expired links are removed. Disabled links can be enabled again until they expire.</p></div>

        <div className="flex gap-2">
          <button type="button" className={tabClass("lesson")} onClick={() => { setView("lesson"); setExpanded(null); }}>By lesson</button>
          <button type="button" className={tabClass("learner")} onClick={() => { setView("learner"); setExpanded(null); }}>By learner</button>
        </div>

        {message && <p className={`rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}

        <section className="rounded-3xl border border-teal-300 bg-teal-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          {loading ? <p className="text-sm text-gray-700 dark:text-slate-400">Loading…</p> : rows.length === 0 ? (
            <p className="text-sm text-gray-700 dark:text-slate-400">No shared links yet.</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => {
                const key = `${view}:${row.key}`;
                const isOpen = expanded === key;
                const actionBusy = busyId === `${scope}:${row.key}`;
                return (
                  <li key={key} className="rounded-2xl bg-white/70 dark:bg-white/5">
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <button type="button" onClick={() => setExpanded(isOpen ? null : key)} className="flex min-w-0 items-center gap-2 text-left" aria-expanded={isOpen}>
                        {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                        <span className="truncate font-bold text-gray-900 dark:text-white">{row.label}</span>
                        {row.subLabel && <span className="truncate text-xs text-gray-600 dark:text-slate-400">{row.subLabel}</span>}
                      </button>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-gray-700 dark:text-slate-300">
                        <span>Lifetime {row.lifetime}</span>
                        <span>Active {row.active}</span>
                        <span>Disabled {row.disabled}</span>
                        <span>Views {row.views}</span>
                        {row.active > 0 && (
                          <button
                            type="button"
                            onClick={() => disableAll(scope, row.key)}
                            disabled={actionBusy}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-100 px-3 py-1.5 font-bold text-amber-900 transition hover:bg-amber-200 disabled:opacity-50 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-200"
                          >
                            <Ban className="h-3.5 w-3.5" /> Disable all active
                          </button>
                        )}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="border-t border-gray-200 px-4 dark:border-white/10">
                        <LinkList links={row.links} busyId={busyId} onToggle={toggleLink} showLearner={view === "lesson"} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <p className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-400"><Share2 className="h-3.5 w-3.5" /> Expired links are removed automatically and no longer appear here.</p>
      </div>
    </main>
  );
}
