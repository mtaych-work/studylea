"use client";

type Props = {
  bankName: string;
  targetStatus: "PUBLISHED" | "DRAFT";
  linkedItemTitles: string[];
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function BankStatusConfirmModal({
  bankName,
  targetStatus,
  linkedItemTitles,
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  const isDraft = targetStatus === "DRAFT";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-status-confirm-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/10 dark:bg-slate-800">
        <h3
          id="bank-status-confirm-title"
          className="text-base font-black text-navy dark:text-white"
        >
          {isDraft ? `Set "${bankName}" to Draft?` : `Publish "${bankName}"?`}
        </h3>

        {linkedItemTitles.length > 0 && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-white/10 dark:bg-slate-900/70">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isDraft ? "Will hide from" : "Will activate in"}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {linkedItemTitles.map((title, idx) => (
                <span
                  key={`${title}-${idx}`}
                  className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-white/10"
                >
                  {title}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${
              isDraft
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            {busy ? "Saving…" : isDraft ? "Set Draft" : "Publish"}
          </button>
        </div>
      </div>
    </div>
  );
}
