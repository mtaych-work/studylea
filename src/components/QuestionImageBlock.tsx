"use client";

type Props = {
  src: string;
  caption?: string;
  compact?: boolean;
};

export default function QuestionImageBlock({ src, caption, compact = false }: Props) {
  if (!src || !src.trim()) return null;

  if (compact) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={caption || "Option image"}
        className="mt-2 max-h-40 w-auto max-w-full rounded-lg border border-slate-200 bg-white object-contain dark:border-white/10"
      />
    );
  }

  return (
    <figure className="w-full max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-600/60 dark:bg-slate-900">
      <div className="flex max-h-96 w-full items-center justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={caption || "Question image"}
          className="max-h-80 w-auto max-w-full rounded-lg object-contain"
        />
      </div>
      {caption && (
        <figcaption className="mt-2 border-t border-slate-100 pt-2 text-center text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
