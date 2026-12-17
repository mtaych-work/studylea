/*
 * Change history
 * - 2026-12-17: Added optional moduleId so lesson links opened from a module page preserve the module context query parameter.
 * - 2026-12-14: Added a top category-theme strip to distinguish lesson cards by learning path.
 * - 2026-12-14: Applied the category theme to the full lesson card surface and header artwork.
 * - 2026-12-13: Lesson links use the opaque urlKey (new urlKey prop) instead of the internal lesson ID.
 * - 2026-12-12: Shows the author beside the source name, using the book's author field. The source name drops its type prefix.
 */
import Link from "next/link";
import { ArrowUpRight, BookOpen, Clock3 } from "lucide-react";
import { builtinIllustration, colorHex, deriveTags, isSafeSvg, svgDataUrl } from "@/lib/presentation";
import SaveLessonButton from "@/components/SaveLessonButton";
import { sourceDisplayName } from "@/lib/source-display";

export type LessonCardProps = {
  id: string;
  /** Opaque key used in the lesson link so the internal ID never appears in the address bar. */
  urlKey: string;
  title: string;
  description: string | null;
  estimatedMinutes: number | null;
  categoryName: string;
  categoryColor: string | null;
  visualSvg: string | null;
  source?: string | null;
  /** Author from the lesson's book record, shown next to the source title. */
  sourceAuthor?: string | null;
  userId?: string;
  hrefPrefix?: string;
  /** When set, lesson links include ?module=<id> so the lesson view returns to this module. */
  moduleId?: string;
};
export type LessonCardData = Omit<LessonCardProps, "userId">;

export default function LessonCard({
  id,
  urlKey,
  title,
  description,
  estimatedMinutes,
  categoryName,
  categoryColor,
  visualSvg,
  source,
  sourceAuthor,
  userId,
  hrefPrefix = "/lessons",
  moduleId,
}: LessonCardProps) {
  const moduleQuery = moduleId ? `?module=${encodeURIComponent(moduleId)}` : "";
  const lessonHref = `${hrefPrefix}/${urlKey}${moduleQuery}`;
  const hex = colorHex(categoryColor);
  const art = visualSvg && isSafeSvg(visualSvg) ? visualSvg : builtinIllustration(title, categoryColor);
  const tags = deriveTags(categoryName, title).slice(1);
  const sourceName = sourceDisplayName(source, sourceAuthor);

  return (
    <article
      className="group flex flex-col overflow-hidden rounded-3xl shadow-md ring-1 ring-black/5 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-slate-900/10 dark:bg-slate-800 dark:ring-white/10 dark:hover:shadow-black/30"
      style={{ borderColor: `${hex}55`, background: `linear-gradient(145deg, ${hex}38, ${hex}18)` }}
    >
      <div className="h-2 shrink-0" style={{ backgroundColor: hex }} aria-hidden="true" />
      <div className="relative aspect-[16/9] overflow-hidden rounded-t-3xl bg-slate-950">
        <Link href={lessonHref} aria-label={`Open lesson: ${title}`} className="absolute inset-0 z-0">
        <div className="absolute inset-0 opacity-70" style={{ background: `radial-gradient(circle at 78% 18%, ${hex}38, transparent 43%), radial-gradient(circle at 12% 90%, ${hex}22, transparent 48%)` }} />
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-4">
          <span className="max-w-[65%] truncate rounded-full border border-white/70 bg-white/75 px-3 py-1 text-sm font-extrabold uppercase tracking-[.14em] text-slate-700 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-950/45 dark:text-slate-100">
            {categoryName}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/75 px-2.5 py-1 text-sm font-bold text-slate-700 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-950/45 dark:text-slate-100">
            <Clock3 className="h-3 w-3" /> {estimatedMinutes ?? 3} min
          </span>
        </div>
        {/* SVG is shown through an img tag, so its markup never runs as page code. */}
        <img
          src={svgDataUrl(art)}
          alt=""
          className="relative h-full w-full object-fill transition duration-500 group-hover:scale-[1.04]"
        />
        <span className="absolute bottom-3 right-3 flex h-8 w-8 translate-y-2 items-center justify-center rounded-full bg-white/90 text-slate-800 opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 dark:bg-slate-950/80 dark:text-white">
          <ArrowUpRight className="h-4 w-4" />
        </span>
        </Link>
        {userId && <SaveLessonButton userId={userId} lessonId={id} />}
      </div>
      <Link href={lessonHref} className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="line-clamp-2 text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
        {description && (
          <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{description}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-[var(--tag)] bg-white px-2.5 py-0.5 text-sm font-bold text-slate-900 dark:border-transparent dark:bg-[color-mix(in_srgb,var(--tag)_10%,transparent)] dark:text-[var(--tag)]"
              style={{ "--tag": hex } as React.CSSProperties}
            >
              #{tag}
            </span>
          ))}
        </div>
        {source && <div className="mt-2 flex min-w-0 items-start gap-1.5 text-sm text-slate-700 dark:text-slate-400" title={`Lesson ideas from ${sourceName}`}>
          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-300" />
          <span className="min-w-0"><span className="block text-sm font-bold uppercase tracking-wide">Lesson ideas from</span><span className="mt-0.5 block truncate">{sourceName}</span></span>
        </div>}
      </Link>
    </article>
  );
}
