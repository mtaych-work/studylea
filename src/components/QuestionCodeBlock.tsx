"use client";

type Props = {
  code: string;
  language?: string;
};

export default function QuestionCodeBlock({ code, language }: Props) {
  const label = language?.trim() ? language.trim().toUpperCase() : "CODE";

  return (
    <div className="w-full max-w-full overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 shadow-inner">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
          {label}
        </span>
      </div>
      <pre className="w-full max-w-full overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}
