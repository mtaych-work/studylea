/**
 * Learner button that creates a public, expiring share link for the current lesson and copies it to the clipboard.
 *
 * Change history:
 * - 2026-12-15: Made the mobile button full-width and kept the failure message inside the viewport on narrow screens.
 * - Created: share button calling PUT /api/lessons/{id}/share, with copy feedback and error messages (including the per-learner limit).
 * - Changed: failure reasons (such as the per-learner limit) are shown as visible text under the button, not only in the hover tooltip.
 */
"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

/**
 * Copies text to the clipboard. Returns false when the browser blocks clipboard access.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates a share link for one lesson, copies it, and shows the result or the server's error message.
 */
export default function ShareLessonButton({ lessonId, className }: { lessonId: string; className?: string }) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ label: string; detail: string; failed?: boolean } | null>(null);

  /**
   * Requests a share link through PUT and copies the URL. The server returns the same active link if one already exists.
   */
  async function share() {
    setPending(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/lessons/${encodeURIComponent(lessonId)}/share`, { method: "PUT" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create a share link");
      const copied = await copyText(data.url);
      const expires = new Date(data.expiresAt).toLocaleDateString();
      setStatus(copied
        ? { label: "Link copied", detail: `Link copied. It expires on ${expires}.` }
        : { label: "Share", detail: `Share link (expires ${expires}): ${data.url}` });
    } catch (error) {
      setStatus({ label: "Share failed", detail: error instanceof Error ? error.message : "Could not create a share link", failed: true });
    } finally {
      setPending(false);
    }
  }

  // The failure reason is shown in a popover under the button so learners see why sharing stopped (for example, the link limit).
  return (
    <div className="relative flex w-full shrink-0 sm:inline-flex sm:w-auto">
      <button
        type="button"
        onClick={share}
        disabled={pending}
        title={status?.detail ?? "Create a read-only link to this lesson for a friend"}
        className={className}
      >
        {status && !pending ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
        <span className="whitespace-nowrap">{pending ? "Creating…" : status?.label ?? "Share"}</span>
      </button>
      {status?.failed && !pending && (
        <p role="alert" className="absolute left-0 right-0 top-full z-10 mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 shadow-md sm:left-auto sm:w-72 dark:border-rose-400/30 dark:bg-slate-900 dark:text-rose-200">
          {status.detail}
        </p>
      )}
    </div>
  );
}
