"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type ProviderOption = {
  source?: "private" | "system";
  provider: string;
  label: string;
  models: string[];
};

type AssignedLLM = {
  source?: "private" | "system";
  provider: string;
  providerLabel: string;
  model: string;
};

type Props = {
  onError?: (message: string) => void;
};

/**
 * Reusable inline LLM switcher for tutors, supporting My Models, System Models, and live model list loading.
 */
export default function TutorLLMSelector({ onError }: Props) {
  const [canGenerate, setCanGenerate] = useState(true);
  const [assignedLLM, setAssignedLLM] = useState<AssignedLLM | null>(null);
  const [privateProviders, setPrivateProviders] = useState<ProviderOption[]>([]);
  const [systemProviders, setSystemProviders] = useState<ProviderOption[]>([]);
  const [availableProviders, setAvailableProviders] = useState<ProviderOption[]>([]);
  const [changingModel, setChangingModel] = useState(false);
  const [draftSource, setDraftSource] = useState<"private" | "system">("private");
  const [draftProvider, setDraftProvider] = useState("");
  const [draftModel, setDraftModel] = useState("");
  const [savingModel, setSavingModel] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    fetch("/api/tutor/llm", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.canGenerate === "boolean") setCanGenerate(data.canGenerate);
        if (Array.isArray(data.privateProviders)) setPrivateProviders(data.privateProviders);
        if (Array.isArray(data.systemProviders)) setSystemProviders(data.systemProviders);
        if (Array.isArray(data.availableProviders)) setAvailableProviders(data.availableProviders);
        if (data.assigned) {
          setAssignedLLM(data.assigned);
          setDraftSource(data.assigned.source === "system" ? "system" : "private");
          setDraftProvider(data.assigned.provider);
          setDraftModel(data.assigned.model);
        }
      })
      .catch(() => {});
  }, []);

  async function loadProviderModels(source: "private" | "system", provider: string, keepCurrentModel: boolean) {
    if (!provider) return;
    setLoadingModels(true);
    try {
      const res = await fetch(
        `/api/tutor/llm?source=${encodeURIComponent(source)}&provider=${encodeURIComponent(provider)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.models) && data.models.length > 0) {
        const updateList = (curr: ProviderOption[]) =>
          curr.map((p) => (p.provider === provider ? { ...p, models: data.models } : p));
        if (source === "system") setSystemProviders(updateList);
        else setPrivateProviders(updateList);
        setAvailableProviders((curr) =>
          curr.map((p) =>
            p.provider === provider && (!p.source || p.source === source)
              ? { ...p, models: data.models }
              : p,
          ),
        );
        setDraftModel((curr) => (keepCurrentModel && data.models.includes(curr) ? curr : data.models[0]));
      }
    } catch {
      // Keep fallback models
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleProviderChange(combinedValue: string) {
    const [nextSourceRaw, nextProvider] = combinedValue.split(":");
    const nextSource: "private" | "system" = nextSourceRaw === "system" ? "system" : "private";
    setDraftSource(nextSource);
    setDraftProvider(nextProvider);

    const list = nextSource === "system" ? systemProviders : privateProviders;
    const existingModels =
      list.find((p) => p.provider === nextProvider)?.models ??
      availableProviders.find((p) => p.provider === nextProvider)?.models ??
      [];
    setDraftModel(existingModels[0] ?? "");
    await loadProviderModels(nextSource, nextProvider, true);
  }

  function toggleOpen() {
    const next = !changingModel;
    setChangingModel(next);
    if (next && draftProvider) {
      void loadProviderModels(draftSource, draftProvider, true);
    }
  }

  async function saveModelChange() {
    if (!draftProvider || !draftModel.trim()) return;
    setSavingModel(true);
    onError?.("");
    try {
      const response = await fetch("/api/tutor/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: draftSource,
          provider: draftProvider,
          model: draftModel.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not switch LLM model.");
      setAssignedLLM(data.assigned);
      setCanGenerate(true);
      setChangingModel(false);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Could not switch LLM model.");
    } finally {
      setSavingModel(false);
    }
  }

  const activeList = draftSource === "system" ? systemProviders : privateProviders;
  const activeProviderModels =
    activeList.find((p) => p.provider === draftProvider)?.models ??
    availableProviders.find((p) => p.provider === draftProvider)?.models ??
    [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">
          LLM:{" "}
          <strong className="text-slate-900 dark:text-white">
            {assignedLLM
              ? `${assignedLLM.providerLabel} · ${assignedLLM.model} (${assignedLLM.source === "system" ? "System" : "My Model"})`
              : "None configured"}
          </strong>
        </span>
        <button
          type="button"
          disabled={privateProviders.length === 0 && systemProviders.length === 0}
          onClick={toggleOpen}
          className="text-xs font-bold text-teal-700 hover:underline disabled:opacity-40 dark:text-teal-300"
        >
          {changingModel ? "Cancel" : "Change LLM model"}
        </button>
      </div>

      {!canGenerate && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
          No LLM is configured for your account.{" "}
          <Link href="/tutor/llm-config" className="underline">
            Configure your private LLM
          </Link>{" "}
          or ask an administrator to share a System LLM with you before generating.
        </div>
      )}

      {changingModel && (
        <div className="grid gap-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-[1fr_1fr_auto] dark:border-teal-300/20 dark:bg-teal-300/5">
          <select
            value={`${draftSource}:${draftProvider}`}
            onChange={(e) => void handleProviderChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
          >
            {privateProviders.length > 0 && (
              <optgroup label="My Models">
                {privateProviders.map((p) => (
                  <option key={`private:${p.provider}`} value={`private:${p.provider}`}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
            {systemProviders.length > 0 && (
              <optgroup label="System Models">
                {systemProviders.map((p) => (
                  <option key={`system:${p.provider}`} value={`system:${p.provider}`}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {activeProviderModels.length > 0 ? (
            <select
              value={draftModel}
              disabled={loadingModels}
              onChange={(e) => setDraftModel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              {activeProviderModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              placeholder={loadingModels ? "Loading models…" : "Model ID"}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
          )}

          <button
            type="button"
            disabled={savingModel || !draftModel.trim()}
            onClick={() => void saveModelChange()}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {savingModel ? "Saving…" : "Apply"}
          </button>
        </div>
      )}
    </div>
  );
}
