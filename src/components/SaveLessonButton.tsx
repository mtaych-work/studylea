"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";

export const savedLessonsEvent = "mindvault:saved-lessons-changed";

const MAX_IDS_PER_REQUEST = 500;
export const savedIdsByUser = new Map<string, Set<string>>();
const loadingByUser = new Map<string, Promise<Set<string>>>();

function legacyStorageKey(userId: string) {
  return `mindvault:saved-lessons:${userId}`;
}

function readLegacyIds(userId: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(legacyStorageKey(userId)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

// Saves made before lessons moved to the account are uploaded once, then the local copy is removed.
async function importLegacyIds(userId: string, current: string[]): Promise<string[]> {
  const legacy = readLegacyIds(userId).filter((id) => !current.includes(id));
  if (!legacy.length) return current;

  let latest = current;
  for (let i = 0; i < legacy.length; i += MAX_IDS_PER_REQUEST) {
    const res = await fetch("/api/saved-lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonIds: legacy.slice(i, i + MAX_IDS_PER_REQUEST) }),
    });
    if (!res.ok) return latest;
    latest = (await res.json()).lessonIds;
  }
  localStorage.removeItem(legacyStorageKey(userId));
  return latest;
}

async function fetchSavedIds(userId: string): Promise<Set<string>> {
  const res = await fetch("/api/saved-lessons", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load saved lessons");
  const ids: string[] = (await res.json()).lessonIds;
  return new Set(await importLegacyIds(userId, ids));
}

export function loadSavedLessonIds(userId: string): Promise<Set<string>> {
  const cached = savedIdsByUser.get(userId);
  if (cached) return Promise.resolve(cached);

  let pending = loadingByUser.get(userId);
  if (!pending) {
    pending = fetchSavedIds(userId)
      .then((ids) => {
        savedIdsByUser.set(userId, ids);
        return ids;
      })
      .finally(() => loadingByUser.delete(userId));
    loadingByUser.set(userId, pending);
  }
  return pending;
}

export async function setLessonSaved(userId: string, lessonId: string, saved: boolean): Promise<void> {
  const current = await loadSavedLessonIds(userId);
  const res = saved
    ? await fetch("/api/saved-lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonIds: [lessonId] }),
      })
    : await fetch(`/api/saved-lessons/${encodeURIComponent(lessonId)}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Could not update saved lessons");

  if (saved) {
    savedIdsByUser.set(userId, new Set((await res.json()).lessonIds));
  } else {
    current.delete(lessonId);
  }
  window.dispatchEvent(new CustomEvent(savedLessonsEvent, { detail: { userId } }));
}

export default function SaveLessonButton({ userId, lessonId, className }: { userId: string; lessonId: string; className?: string }) {
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    const onChange = (event: Event) => {
      if ((event as CustomEvent<{ userId: string }>).detail?.userId !== userId) return;
      setSaved(savedIdsByUser.get(userId)?.has(lessonId) ?? false);
    };
    window.addEventListener(savedLessonsEvent, onChange);
    loadSavedLessonIds(userId)
      .then((ids) => {
        if (active) setSaved(ids.has(lessonId));
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener(savedLessonsEvent, onChange);
    };
  }, [lessonId, userId]);

  async function toggleSaved() {
    setPending(true);
    try {
      await setLessonSaved(userId, lessonId, !saved);
    } catch {
      // The button keeps its previous state when the request fails.
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggleSaved}
      disabled={pending}
      aria-pressed={saved}
      aria-label={saved ? "Remove lesson from saved lessons" : "Save lesson for later"}
      title={saved ? "Saved · click to remove" : "Save for later"}
      className={className ?? `absolute bottom-3 left-3 z-20 inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-bold shadow-lg ring-1 ring-black/5 transition hover:scale-105 disabled:opacity-70 ${saved ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950" : "bg-white/95 text-slate-700 backdrop-blur hover:bg-white dark:bg-slate-950/85 dark:text-white dark:hover:bg-slate-950"}`}
    >
      {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
      {saved ? "Saved" : "Save"}
    </button>
  );
}
