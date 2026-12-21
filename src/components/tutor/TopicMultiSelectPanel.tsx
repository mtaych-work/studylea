"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

export type TopicOption = {
  topic: string;
  activeCount: number;
};

type Props = {
  title: string;
  emptyText?: string;
  options: TopicOption[];
  selectedTopics: string[];
  onChange: (nextSelected: string[]) => void;
};

export default function TopicMultiSelectPanel({
  title,
  emptyText = "Select a question bank above to see its topics.",
  options,
  selectedTopics,
  onChange,
}: Props) {
  const [search, setSearch] = useState("");
  const selectedSet = useMemo(() => new Set(selectedTopics), [selectedTopics]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...options].sort((a, b) => a.topic.localeCompare(b.topic));
    if (!q) return sorted;
    return sorted.filter((opt) => opt.topic.toLowerCase().includes(q));
  }, [options, search]);

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((opt) => selectedSet.has(opt.topic));

  function toggleOne(topic: string) {
    if (selectedSet.has(topic)) {
      onChange(selectedTopics.filter((t) => t !== topic));
    } else {
      onChange([...selectedTopics, topic]);
    }
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      const visible = new Set(filtered.map((opt) => opt.topic));
      onChange(selectedTopics.filter((t) => !visible.has(t)));
    } else {
      const merged = new Set(selectedTopics);
      for (const opt of filtered) merged.add(opt.topic);
      onChange(Array.from(merged));
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-slate-800 dark:text-white">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {selectedTopics.length > 0
              ? `Drawing from ${selectedTopics.length} selected topic${selectedTopics.length === 1 ? "" : "s"} across the selected question banks.`
              : "Leave all unchecked to include every active topic across the selected question banks."}
          </p>
        </div>
        {options.length > 0 && (
          <div className="flex items-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={toggleAllVisible}
              className="text-teal-700 hover:underline dark:text-teal-300"
            >
              {allVisibleSelected ? "Unselect visible" : "Select all"}
            </button>
            {selectedTopics.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-slate-600 hover:underline dark:text-slate-300"
              >
                Clear (allow all)
              </button>
            )}
          </div>
        )}
      </div>

      {options.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {emptyText}
        </p>
      ) : (
        <>
          {options.length >= 4 && (
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter topics…"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}

          <div className="mt-3 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <tr className="border-b border-slate-200 dark:border-white/10">
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all visible topics"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      className="h-4 w-4 rounded border-slate-300 accent-teal-700"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-bold uppercase tracking-wider">Topic</th>
                  <th className="px-3 py-2.5 text-right font-bold uppercase tracking-wider">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-slate-500 dark:text-slate-400">
                      No topics match the current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((opt) => {
                    const selected = selectedSet.has(opt.topic);
                    return (
                      <tr
                        key={opt.topic}
                        onClick={() => toggleOne(opt.topic)}
                        className={`cursor-pointer transition ${
                          selected
                            ? "bg-teal-50/70 dark:bg-teal-400/10"
                            : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleOne(opt.topic)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-4 w-4 rounded border-slate-300 accent-teal-700"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                          {opt.topic}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-600 dark:text-slate-300">
                          {opt.activeCount}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
