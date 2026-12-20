"use client";

type Props = {
  svg: string;
  caption?: string;
};

export default function QuestionDiagramBlock({ svg, caption }: Props) {
  if (!svg || !svg.trim()) return null;

  return (
    <figure className="w-full max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-600/60">
      <div
        className="flex max-h-80 w-full max-w-full items-center justify-center overflow-x-auto [&_svg]:max-h-72 [&_svg]:max-w-full [&_svg]:h-auto"
        role="img"
        aria-label={caption || "Question diagram"}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {caption && (
        <figcaption className="mt-2 border-t border-slate-100 pt-2 text-center text-xs font-medium text-slate-600">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
