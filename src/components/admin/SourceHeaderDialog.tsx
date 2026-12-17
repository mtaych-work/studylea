"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Sparkles, X } from "lucide-react";
import { svgDataUrl } from "@/lib/presentation";
import { ImageGenerationProgress, useElapsedSeconds } from "@/components/admin/ImageGenerationProgress";
import ActiveModelNote from "@/components/admin/ActiveModelNote";
import { confirmGenerationCredits } from "@/lib/generation-credits";

const jsonHeaders = { "Content-Type": "application/json" };
type BuiltinDesign = { id: string; svg: string; source: string; categoryId: string | null };

// Edits the one shared card header used by every lesson of a source.
export default function SourceHeaderDialog({ source, onClose, onSaved }: { source: string; onClose: () => void; onSaved: () => void }) {
  const [currentSvg, setCurrentSvg] = useState<string | null>(null);
  const [bookCount, setBookCount] = useState(0);
  const [builtinDesigns, setBuiltinDesigns] = useState<BuiltinDesign[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [candidate, setCandidate] = useState<{ svg: string; statement: string } | null>(null);
  // The header chosen in this session, saved only by the Save button.
  const [pending, setPending] = useState<{ svg: string; statement?: string } | null>(null);
  const [busy, setBusy] = useState<"load" | "generate" | "save" | "rename" | null>("load");
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState("");
  // Labels are stored without a type prefix (for example "Atomic Habits"); the type lives in Book.sourceType.
  // Legacy rows may still carry a prefix, so the display helper hides it.
  const sourcePrefix = source.match(/^(?:Book|Website|Article|Idea):\s*/i)?.[0] ?? "";
  const sourceName = source.slice(sourcePrefix.length);
  const [name, setName] = useState(sourceName);
  const elapsed = useElapsedSeconds(busy === "generate");
  const query = `source=${encodeURIComponent(source)}`;

  async function readError(response: Response, fallback: string) {
    const data = await response.json().catch(() => ({}));
    return data.error || fallback;
  }

  async function applySvg(svg: string, statement?: string) {
    const response = await fetch("/api/admin/sources/header", { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ source, svg, ...(statement !== undefined ? { statement } : {}) }) });
    if (!response.ok) throw new Error(await readError(response, "Could not update the source header."));
    setCurrentSvg(svg);
    onSaved();
  }

  // Drafts the prompt from the source and its lessons in the background. It fills the box only while the box is still blank.
  async function draftPrompt() {
    setDrafting(true);
    try {
      if (!(await confirmGenerationCredits(["text"]))) return;
      const response = await fetch("/api/admin/sources/header", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ source, draft: true }) });
      const data = await response.json().catch(() => ({}));
      if (response.ok && typeof data.statement === "string" && data.statement.trim()) {
        const statement = data.statement as string;
        setPrompt((current) => (current.trim() ? current : statement));
      }
    } catch {
      // A failed draft leaves the box blank; Generate then plans on the server.
    } finally {
      setDrafting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [headerRes, designsRes] = await Promise.all([
          fetch(`/api/admin/sources/header?${query}`),
          fetch("/api/admin/builtin-designs"),
        ]);
        if (!headerRes.ok) throw new Error(await readError(headerRes, "Could not load the source header."));
        const header = await headerRes.json();
        const designs: BuiltinDesign[] = designsRes.ok ? ((await designsRes.json()).designs ?? []) : [];
        if (cancelled) return;
        setBuiltinDesigns(designs);
        setBookCount(header.books);
        setCurrentSvg(header.svg);
        setCategoryId(typeof header.categoryId === "string" ? header.categoryId : null);
        setCategoryName(typeof header.categoryName === "string" ? header.categoryName : null);
        // A saved statement is reused as the template; otherwise one is drafted in the background.
        if (header.statement) setPrompt((current) => (current.trim() ? current : header.statement));
        else void draftPrompt();
        // A source without a shared header gets a random built-in design so its lessons are not left unassigned.
        if (!header.svg && designs.length > 0) {
          const related = header.categoryId ? designs.filter((design) => design.categoryId === header.categoryId) : [];
          const general = designs.filter((design) => !design.categoryId);
          const pool = related.length ? related : general.length ? general : designs;
          await applySvg(pool[Math.floor(Math.random() * pool.length)].svg);
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Could not load the source header.");
      } finally {
        if (!cancelled) setBusy(null);
      }
    }
    load();
    return () => { cancelled = true; };
    // Loads once per opened source; applySvg uses the current source value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  async function generate() {
    setBusy("generate");
    setError("");
    setCandidate(null);
    try {
      const response = await fetch("/api/admin/sources/header", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ source, prompt }) });
      if (!response.ok) throw new Error(await readError(response, "Could not generate a header."));
      const generated = await response.json();
      setCandidate(generated);
      setPending(generated);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Could not generate a header.");
    } finally {
      setBusy(null);
    }
  }

  // Drops the staged or generated header so the saved one stays in effect.
  function clearStaged() {
    setCandidate(null);
    setPending(null);
    setError("");
  }

  // Renames the source on its lessons and book. The dialog closes because the old name no longer identifies this source.
  async function rename() {
    setBusy("rename");
    setError("");
    try {
      const response = await fetch("/api/admin/sources/name", { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ source, name: `${sourcePrefix}${name.trim()}` }) });
      if (!response.ok) throw new Error(await readError(response, "Could not rename the source."));
      onSaved();
      onClose();
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : "Could not rename the source.");
    } finally {
      setBusy(null);
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy("save");
    setError("");
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl space-y-5 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-slate-800">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Source header</h2>
            <p className="text-sm text-gray-700 dark:text-slate-300">{source}</p>
            <p className="text-xs text-gray-600 dark:text-slate-400">Applies to {bookCount} course(s) with this source. Lessons with their own custom header keep it.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-600 hover:text-gray-900 dark:text-slate-300"><X className="h-5 w-5" /></button>
        </div>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Source name</h3>
          <div className="flex flex-wrap gap-2">
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} disabled={busy !== null} aria-label="Source name" className="min-w-0 flex-1 basis-80 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            <button type="button" onClick={rename} disabled={busy !== null || !name.trim() || name.trim() === sourceName} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200">{busy === "rename" ? "Renaming…" : "Rename source"}</button>
          </div>
        </section>

        {busy === "load" && <p className="text-sm text-gray-700 dark:text-slate-300">Loading header…</p>}
        {(pending?.svg ?? currentSvg) && <div className="mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(pending?.svg ?? currentSvg ?? "")} alt={`Source header for ${source}`} className="h-full w-full rounded-2xl object-fill" /></div>}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Assign a built-in design</h3>
          {(() => {
            const related = categoryId ? builtinDesigns.filter((design) => design.categoryId === categoryId) : [];
            const general = builtinDesigns.filter((design) => !design.categoryId);
            const sections: Array<{ title: string; items: BuiltinDesign[] }> = [
              ...(related.length ? [{ title: categoryName || "Lesson category", items: related }] : []),
              ...(general.length && !related.length ? [{ title: "General", items: general }] : []),
              ...(general.length && related.length ? [{ title: "General", items: general }] : []),
            ];
            return (
              <div className="space-y-3">
                {sections.map((section) => (
                  <div key={section.title} className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">{section.title}</p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {section.items.map((design, index) => (
                        <button key={design.id || index} type="button" onClick={() => setPending({ svg: design.svg })} disabled={busy !== null} aria-label={`Built-in design ${index + 1}`}
                          className={`overflow-hidden rounded-lg border bg-white p-1 disabled:opacity-60 ${(pending?.svg ?? currentSvg) === design.svg ? "border-teal-600 ring-2 ring-teal-500" : "border-slate-300 hover:border-teal-500"}`}>
                          <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-950"><img src={svgDataUrl(design.svg)} alt="" className="h-full w-full rounded-lg object-fill" /></div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">Generate a new source header</h3>
            <ActiveModelNote role="image" />
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <div className="flex min-w-0 flex-1 basis-80 flex-col gap-1">
              <textarea rows={3} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Filled in from the source when the dialog opens. Edit it to steer the drawing, or leave it blank to plan automatically." className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              {drafting && <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400"><LoaderCircle className="h-3 w-3 animate-spin" />Drafting prompt…</span>}
            </div>
            <div className="flex w-48 flex-col gap-2">
              <button type="button" onClick={generate} disabled={busy !== null} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-60">
                {busy === "generate" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {busy === "generate" ? "Generating header…" : "Generate"}
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPrompt("")} disabled={busy !== null || !prompt} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear prompt</button>
                <button type="button" onClick={clearStaged} disabled={busy !== null || (!candidate && !pending)} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear image</button>
              </div>
            </div>
          </div>
          {busy === "generate" && <ImageGenerationProgress label="Generating header…" elapsed={elapsed} />}
          {candidate && (
            <div className={`space-y-2 rounded-xl border p-3 ${pending?.svg === candidate.svg ? "border-violet-600 ring-2 ring-violet-500 bg-violet-50 dark:bg-violet-300/10" : "border-violet-500 bg-violet-50 dark:bg-violet-300/10"}`}>
              <div className="mx-auto aspect-video w-full overflow-hidden rounded-lg bg-slate-950"><img src={svgDataUrl(candidate.svg)} alt="New source header preview" className="h-full w-full rounded-lg object-fill" /></div>
              <button type="button" onClick={() => setPending(candidate)} disabled={busy !== null} className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-60">Select this header</button>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 pt-4 dark:border-white/10">
          <button type="button" onClick={onClose} disabled={busy === "save"} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200">Cancel</button>
          <button type="button" onClick={() => pending && run(async () => { await applySvg(pending.svg, pending.statement); setPending(null); onClose(); })} disabled={!pending || busy !== null} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">Save source header</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      </div>
    </div>
  );
}
