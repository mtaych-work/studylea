"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, LoaderCircle, Palette, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { svgDataUrl } from "@/lib/presentation";
import { confirmGenerationCredits } from "@/lib/generation-credits";
import { ImageGenerationProgress, useElapsedSeconds } from "@/components/admin/ImageGenerationProgress";
import ActiveModelNote from "@/components/admin/ActiveModelNote";

type Design = { id: string; svg: string; source: string; categoryId: string | null };
type Category = { id: string; name: string };
type Message = { text: string; error: boolean } | null;

const sourceLabels: Record<string, string> = { seed: "Starter", admin: "Generated" };
const jsonHeaders = { "Content-Type": "application/json" };
const fieldClass = "w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:border-white/10 dark:bg-white/5 dark:text-white";

export default function BuiltinDesignsPage() {
  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [newTheme, setNewTheme] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categories, setCategories] = useState<Category[]>([]);
  const [regenerate, setRegenerate] = useState<{ id: string; theme: string; categoryId: string } | null>(null);
  const regenerating = regenerate !== null && busy === regenerate.id;
  const working = busy === "generate" || regenerating;
  const elapsed = useElapsedSeconds(working);

  async function load() {
    try {
      const [designResponse, categoryResponse] = await Promise.all([
        fetch("/api/admin/builtin-designs"),
        fetch("/api/categories"),
      ]);
      const data = await designResponse.json();
      const categoryData = await categoryResponse.json();
      if (!designResponse.ok) throw new Error(data.error || "Could not load designs");
      if (!categoryResponse.ok) throw new Error(categoryData.error || "Could not load categories");
      setDesigns(data.designs ?? []);
      setCategories(categoryData.categories ?? []);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load designs", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function generate(event: FormEvent) {
    event.preventDefault();
    if (!(await confirmGenerationCredits(["image"]))) return;
    setBusy("generate");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/builtin-designs", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ theme: newTheme, categoryId: newCategoryId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate the design");
      setNewTheme("");
      setNewCategoryId("");
      setMessage({ text: "Design added to the built-in library.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not generate the design", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function regenerateDesign(event: FormEvent) {
    event.preventDefault();
    if (!regenerate) return;
    if (!(await confirmGenerationCredits(["image"]))) return;
    setBusy(regenerate.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/builtin-designs/${regenerate.id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ theme: regenerate.theme, categoryId: regenerate.categoryId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not regenerate the design");
      setRegenerate(null);
      setMessage({ text: "Design regenerated.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not regenerate the design", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function remove(design: Design) {
    if (!window.confirm("Delete this built-in design? Lessons that already use it keep their copy.")) return;
    setBusy(design.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/builtin-designs/${design.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the design");
      setMessage({ text: "Design deleted.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete the design", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function assignCategory(design: Design, categoryId: string) {
    setBusy(design.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/builtin-designs/${design.id}`, {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ categoryId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not assign the design");
      setMessage({ text: categoryId ? "Design assigned to the selected category." : "Design changed to General.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not assign the design", error: true });
    } finally {
      setBusy(null);
    }
  }

  const visibleDesigns = designs.filter((design) =>
    categoryFilter === "all"
      ? true
      : categoryFilter === "general"
        ? !design.categoryId
        : design.categoryId === categoryFilter,
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Built-in Designs</span><ThemeToggle /></div></header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Card headers</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Built-in Designs</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Generate, regenerate, and delete the card header designs offered in the lesson editor.</p>
        </div>

        <form onSubmit={generate} className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-300 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03] sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <label htmlFor="new-design-theme" className="text-sm font-bold text-gray-700 dark:text-slate-300">Theme for a new design</label>
              <ActiveModelNote role="image" />
            </div>
            <input id="new-design-theme" value={newTheme} onChange={(event) => setNewTheme(event.target.value)} maxLength={200} placeholder="e.g. growth mindset, personal finance, teamwork" className={`${fieldClass} mt-1.5 font-normal`} />
          </div>
          <div className="w-full sm:w-56">
            <label htmlFor="new-design-category" className="text-sm font-bold text-gray-700 dark:text-slate-300">Category</label>
            <select id="new-design-category" value={newCategoryId} onChange={(event) => setNewCategoryId(event.target.value)} className={`${fieldClass} mt-1.5`}>
              <option value="">General</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          <button type="submit" disabled={busy !== null || !newTheme.trim()} className="inline-flex items-center justify-center gap-2 self-end rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">
            {busy === "generate" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy === "generate" ? "Generating…" : "Generate design"}
          </button>
        </form>

        <div className="mb-6 flex items-center gap-3">
          <label htmlFor="filter-design-category" className="text-sm font-bold text-gray-700 dark:text-slate-300">Show designs for</label>
          <select
            id="filter-design-category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className={`${fieldClass} w-full sm:w-64`}
          >
            <option value="all">All categories</option>
            <option value="general">General</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>

        {working && (
          <ImageGenerationProgress label={regenerating ? "Regenerating design" : "Generating a new design"} elapsed={elapsed} />
        )}

        {message && <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}

        {loading ? (
          <p className="text-sm text-gray-600 dark:text-slate-400">Loading designs…</p>
        ) : visibleDesigns.length === 0 ? (
          <p className="rounded-xl bg-white px-4 py-6 text-center text-gray-600 dark:bg-white/5 dark:text-slate-300">No built-in designs are assigned to this category.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDesigns.map((design) => {
              const editing = regenerate?.id === design.id;
              return (
                <article key={design.id} className="flex flex-col gap-3 rounded-2xl border border-slate-300 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950"><img src={svgDataUrl(design.svg)} alt="" className="h-full w-full rounded-xl object-fill" /></div>
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-slate-400"><Palette className="h-3.5 w-3.5" />{categories.find((category) => category.id === design.categoryId)?.name ?? "General"} · {sourceLabels[design.source] ?? design.source}</p>
                  <label className="text-sm font-bold text-gray-700 dark:text-slate-300">
                    Category
                    <select
                      value={design.categoryId ?? ""}
                      onChange={(event) => void assignCategory(design, event.target.value)}
                      disabled={busy !== null}
                      className={`${fieldClass} mt-1 font-normal`}
                    >
                      <option value="">General</option>
                      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </label>
                  {editing ? (
                    <form onSubmit={regenerateDesign} className="flex flex-col gap-2">
                      <label className="text-sm font-bold text-gray-700 dark:text-slate-300">New theme
                        <input value={regenerate.theme} onChange={(event) => setRegenerate({ ...regenerate, theme: event.target.value })} maxLength={200} className={`${fieldClass} mt-1 font-normal`} />
                      </label>
                      <label className="text-sm font-bold text-gray-700 dark:text-slate-300">Category
                        <select value={regenerate.categoryId} onChange={(event) => setRegenerate({ ...regenerate, categoryId: event.target.value })} className={`${fieldClass} mt-1 font-normal`}>
                          <option value="">General</option>
                          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select>
                      </label>
                      <div className="flex gap-2">
                        <button type="submit" disabled={busy !== null || !regenerate.theme.trim()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">
                          {busy === design.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{busy === design.id ? "Regenerating…" : "Regenerate"}
                        </button>
                        <button type="button" onClick={() => setRegenerate(null)} disabled={busy === design.id} className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-slate-300">Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setRegenerate({ id: design.id, theme: "", categoryId: design.categoryId ?? "" })} disabled={busy !== null} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-300">
                        <RefreshCw className="h-4 w-4" />Regenerate
                      </button>
                      <button type="button" onClick={() => remove(design)} disabled={busy !== null} aria-label="Delete design" className="inline-flex items-center justify-center rounded-xl border border-red-300 px-3 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-200 dark:hover:bg-red-300/10">
                        {busy === design.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
