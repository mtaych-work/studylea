/*
 * Change history
 * - 2026-12-17: Added optional moduleId so lesson links opened from a module page preserve the module context query parameter.
 * - 2026-12-14: Added a top category-theme strip to distinguish lesson cards by learning path.
 * - 2026-12-14: Applied the category theme to the full lesson card surface and header artwork.
 * - 2026-12-13: Lesson links use the opaque urlKey (new urlKey prop) instead of the internal lesson ID.
 * - 2026-12-12: Shows the author beside the source name, using the book's author field. The source name drops its type prefix.
 */
import Link from "next/link";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { colorHex } from "@/lib/presentation";
import { coverColorHex, parseCoverPreset } from "@/lib/lesson-cover";
import LessonCoverHeader from "@/components/LessonCoverHeader";
import SaveLessonButton from "@/components/SaveLessonButton";
import { sourceDisplayName } from "@/lib/source-display";

export type LessonCardProps = {
  id: string;
  /** Opaque key used in the lesson link so the internal ID never appears in the address bar. */
  urlKey: string;
  title: string;
  description: string | null;
  estimatedMinutes?: number | null;
  categoryName: string;
  categoryColor: string | null;
  coverImageUrl?: string | null;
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
  categoryName,
  categoryColor,
  coverImageUrl,
  visualSvg,
  source,
  sourceAuthor,
  userId,
  hrefPrefix = "/lessons",
  moduleId,
}: LessonCardProps) {
  const moduleQuery = moduleId ? `?module=${encodeURIComponent(moduleId)}` : "";
  const lessonHref = `${hrefPrefix}/${urlKey}${moduleQuery}`;
  const preset = parseCoverPreset(coverImageUrl);
  const hex = preset && preset.color !== "auto" ? coverColorHex(preset.color) : colorHex(categoryColor);
  const sourceName = sourceDisplayName(source, sourceAuthor);

  return (
    <article
      className="group flex flex-col overflow-hidden rounded-3xl shadow-md ring-1 ring-black/5 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-slate-900/10 dark:bg-slate-800 dark:ring-white/10 dark:hover:shadow-black/30"
      style={{ borderColor: `${hex}55`, background: `linear-gradient(145deg, ${hex}38, ${hex}18)` }}
    >
      <div className="h-2 shrink-0" style={{ backgroundColor: hex }} aria-hidden="true" />
      <div className="relative h-28 overflow-hidden bg-slate-950 sm:h-32">
        <Link href={lessonHref} aria-label={`Open lesson: ${title}`} className="absolute inset-0 z-0">
          <LessonCoverHeader
            title={title}
            categoryName={categoryName}
            categoryColor={categoryColor}
            coverImageUrl={coverImageUrl}
            visualSvg={visualSvg}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between p-4">
            <span className="max-w-[75%] truncate rounded-full border border-white/70 bg-white/80 px-3 py-1 text-sm font-extrabold uppercase tracking-[.14em] text-slate-700 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-950/55 dark:text-slate-100">
              {categoryName}
            </span>
          </div>
          <span className="pointer-events-none absolute bottom-3 right-3 z-10 flex h-8 w-8 translate-y-2 items-center justify-center rounded-full bg-white/90 text-slate-800 opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 dark:bg-slate-950/80 dark:text-white">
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
        {source && <div className="mt-auto flex min-w-0 items-start gap-1.5 pt-3 text-sm text-slate-700 dark:text-slate-400" title={`Lesson source: ${sourceName}`}>
          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-300" />
          <span className="min-w-0"><span className="block text-sm font-bold uppercase tracking-wide">Lesson source</span><span className="mt-0.5 block truncate">{sourceName}</span></span>
        </div>}
      </Link>
    </article>
  );
}
