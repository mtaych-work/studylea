"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Save, Share2 } from "lucide-react";
import { PROVIDER_PRESETS, type ProviderId } from "@/lib/llm-providers";

type ShareRow = {
  provider: ProviderId;
  isShared: boolean;
  recipientIds: string[];
};

type TutorOption = {
  id: string;
  name: string | null;
  email: string;
};

export default function AdminLLMShareSection({
  embeddedProvider,
}: {
  embeddedProvider?: ProviderId | null;
}) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [tutors, setTutors] = useState<TutorOption[]>([]);
  const [hidden, setHidden] = useState<ProviderId[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderId | "">("");
  const [isShared, setIsShared] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync automatically with the selected provider dropdown when embedded inside the Providers panel.
  useEffect(() => {
    if (!embeddedProvider) return;
    setSelectedProvider(embeddedProvider);
    setMessage(null);
    const row = shares.find((s) => s.provider === embeddedProvider);
    setIsShared(row?.isShared ?? false);
    setRecipientIds(row?.recipientIds ?? []);
  }, [embeddedProvider, shares]);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/llm-config/shares", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load sharing settings.");
      const hiddenList: ProviderId[] = data.hiddenProviders ?? [];
      const shareList: ShareRow[] = (data.shares ?? []).filter(
        (row: ShareRow) => !hiddenList.includes(row.provider),
      );
      setHidden(hiddenList);
      setShares(shareList);
      setTutors(data.tutors ?? []);
      const target = embeddedProvider
        ? shareList.find((s) => s.provider === embeddedProvider)
        : shareList[0];
      if (target) {
        setSelectedProvider(target.provider);
        setIsShared(target.isShared);
        setRecipientIds(target.recipientIds);
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not load sharing settings.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  function handleSelectProvider(provider: ProviderId) {
    setSelectedProvider(provider);
    setMessage(null);
    const row = shares.find((s) => s.provider === provider);
    setIsShared(row?.isShared ?? false);
    setRecipientIds(row?.recipientIds ?? []);
  }

  function toggleRecipient(userId: string) {
    setRecipientIds((curr) =>
      curr.includes(userId) ? curr.filter((id) => id !== userId) : [...curr, userId],
    );
  }

  async function save() {
    const targetProvider = embeddedProvider ?? selectedProvider;
    if (!targetProvider) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/llm-config/shares", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: targetProvider,
          isShared,
          recipientIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save sharing settings.");
      const saved: ShareRow = data.share;
      setShares((curr) => curr.map((row) => (row.provider === saved.provider ? saved : row)));
      setIsShared(saved.isShared);
      setRecipientIds(saved.recipientIds);
      setMessage({
        text: saved.isShared
          ? `${PROVIDER_PRESETS[saved.provider].label} shared with ${saved.recipientIds.length} ${saved.recipientIds.length === 1 ? "tutor" : "tutors"}.`
          : `Sharing disabled for ${PROVIDER_PRESETS[saved.provider].label}.`,
        type: "success",
      });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not save sharing settings.", type: "error" });
    } finally {
      setSaving(false);
    }
  }

  const activeProvider = embeddedProvider ?? selectedProvider;
  const visibleShares = shares.filter((s) => !hidden.includes(s.provider));
  const allTutorsSelected = tutors.length > 0 && tutors.every((t) => recipientIds.includes(t.id));

  const wrapperClass = embeddedProvider
    ? "mt-6 border-t border-gray-200 pt-5 dark:border-white/10"
    : "rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800";

  return (
    <div className={wrapperClass}>
      <div className="mb-1.5 flex items-center gap-2">
        <Share2 className="h-4 w-4 text-teal-700 dark:text-teal-300" />
        <h3 className="text-base font-bold text-gray-900 dark:text-white">
          Share with Tutors
        </h3>
      </div>
      <p className="mb-4 text-xs text-gray-600 dark:text-slate-300">
        Toggle sharing for{" "}
        <strong>{activeProvider ? PROVIDER_PRESETS[activeProvider].label : "this provider"}</strong>{" "}
        and select which tutors can use it under <strong>System Models</strong>. Unshared providers are hidden from tutors.
      </p>

      {message && (
        <div
          className={`mb-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"
              : "bg-red-50 text-red-700 dark:bg-red-400/15 dark:text-red-200"
          }`}
        >
          {message.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-600 dark:text-slate-400">Loading sharing settings…</p>
      ) : (
        <div className="space-y-4">
          {!embeddedProvider && (
            <div className="flex flex-wrap gap-2">
              {visibleShares.map((row) => {
                const active = row.provider === selectedProvider;
                return (
                  <button
                    key={row.provider}
                    type="button"
                    onClick={() => handleSelectProvider(row.provider)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-200"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <span>{PROVIDER_PRESETS[row.provider].label}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        row.isShared && row.recipientIds.length > 0 ? "bg-emerald-500" : "bg-gray-300 dark:bg-slate-600"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm font-semibold text-gray-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-700"
            />
            Share {activeProvider ? PROVIDER_PRESETS[activeProvider].label : "this LLM"} with selected tutors
          </label>

          {tutors.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 p-4 text-xs text-gray-600 dark:border-white/10 dark:text-slate-400">
              No tutor accounts exist yet.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-white/10">
              <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-3.5 py-2 dark:border-white/10 dark:bg-white/5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-gray-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={allTutorsSelected}
                    disabled={!isShared}
                    onChange={() =>
                      setRecipientIds(allTutorsSelected ? [] : tutors.map((t) => t.id))
                    }
                    className="h-3.5 w-3.5 rounded accent-teal-700"
                  />
                  Select all tutors ({tutors.length})
                </label>
                <span className="text-xs font-semibold text-gray-500 dark:text-slate-400">
                  {recipientIds.length} assigned
                </span>
              </div>
              <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto dark:divide-white/10">
                {tutors.map((tutor) => (
                  <li key={tutor.id} className="px-3.5 py-2.5">
                    <label
                      className={`flex cursor-pointer items-center justify-between gap-3 ${
                        !isShared ? "opacity-50" : ""
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={!isShared}
                          checked={recipientIds.includes(tutor.id)}
                          onChange={() => toggleRecipient(tutor.id)}
                          className="h-4 w-4 rounded accent-teal-700"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {tutor.name || "Unnamed tutor"}
                          </span>
                          <span className="block truncate text-xs text-gray-500 dark:text-slate-400">
                            {tutor.email}
                          </span>
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving || !activeProvider}
              onClick={() => void save()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving…" : "Save sharing"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
