"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, KeyRound, Plug, Save, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import type { LLMRole, ProviderId, ProviderPreset, ProviderState } from "@/lib/llm-providers";

type SharedSystemProvider = {
  provider: ProviderId;
  label: string;
  keySource: "saved" | "env" | "none";
  defaultModel: string;
};

type Assignment = {
  role: LLMRole;
  source: "private" | "system";
  provider: ProviderId;
  model: string;
  reviewModel: string;
} | null;

type Message = { text: string; type: "success" | "error" };
type ModelCheck = { purpose: "generation"; model: string; ok: boolean; message: string };
type ScanAttempt = { model: string; ok: boolean; message: string };

export default function TutorLLMConfigPage() {
  const [presets, setPresets] = useState<Record<ProviderId, ProviderPreset> | null>(null);
  const [hidden, setHidden] = useState<ProviderId[]>([]);
  const [providers, setProviders] = useState<ProviderState[]>([]);
  const [sharedSystem, setSharedSystem] = useState<SharedSystemProvider[]>([]);
  const [assignments, setAssignments] = useState<{ text: Assignment; image: Assignment }>({
    text: null,
    image: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Private provider editor state
  const [activeProvider, setActiveProvider] = useState<ProviderId>("openai");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerMessage, setProviderMessage] = useState<Message | null>(null);
  const [testedModels, setTestedModels] = useState<string[] | null>(null);
  const [providerVersion, setProviderVersion] = useState(0);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/llm-config", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load LLM settings.");
      setPresets(data.presets);
      setHidden(data.hiddenProviders ?? []);
      const provList: ProviderState[] = (data.providers ?? []).filter(
        (p: ProviderState) => !(data.hiddenProviders ?? []).includes(p.provider),
      );
      setProviders(provList);
      setSharedSystem(data.sharedSystemProviders ?? []);
      setAssignments(data.assignments ?? { text: null, image: null });
      const selected = provList.find((p) => p.provider === activeProvider) ?? provList[0];
      if (selected) {
        setActiveProvider(selected.provider);
        setBaseUrl(selected.baseUrl || data.presets?.[selected.provider]?.baseUrl || "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load LLM settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectProvider(provider: ProviderId) {
    setActiveProvider(provider);
    setProviderMessage(null);
    setTestedModels(null);
    setApiKey("");
    const state = providers.find((p) => p.provider === provider);
    setBaseUrl(state?.baseUrl || presets?.[provider]?.baseUrl || "");
  }

  async function saveProvider(e: FormEvent) {
    e.preventDefault();
    setProviderBusy(true);
    setProviderMessage(null);
    try {
      const res = await fetch("/api/tutor/llm-config/provider", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeProvider,
          baseUrl: baseUrl.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save provider.");
      setProviders((curr) =>
        curr.map((p) => (p.provider === activeProvider ? data.provider : p)),
      );
      setApiKey("");
      setProviderVersion((v) => v + 1);
      setProviderMessage({
        text: `${presets?.[activeProvider]?.label ?? activeProvider} private settings saved.`,
        type: "success",
      });
    } catch (err) {
      setProviderMessage({
        text: err instanceof Error ? err.message : "Could not save provider.",
        type: "error",
      });
    } finally {
      setProviderBusy(false);
    }
  }

  async function clearKey() {
    if (!window.confirm("Remove your saved private API key for this provider?")) return;
    setProviderBusy(true);
    setProviderMessage(null);
    try {
      const res = await fetch(`/api/tutor/llm-config/provider?provider=${encodeURIComponent(activeProvider)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove API key.");
      setProviders((curr) =>
        curr.map((p) => (p.provider === activeProvider ? data.provider : p)),
      );
      setProviderVersion((v) => v + 1);
      setProviderMessage({ text: "Private API key removed.", type: "success" });
    } catch (err) {
      setProviderMessage({
        text: err instanceof Error ? err.message : "Could not remove API key.",
        type: "error",
      });
    } finally {
      setProviderBusy(false);
    }
  }

  async function testProvider() {
    setProviderBusy(true);
    setProviderMessage(null);
    setTestedModels(null);
    try {
      const res = await fetch("/api/tutor/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "private",
          provider: activeProvider,
          baseUrl: baseUrl.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Connection test failed.");
      setTestedModels(data.models ?? []);
      setProviderMessage({
        text: `Connected! Found ${(data.models ?? []).length} available model(s).`,
        type: "success",
      });
    } catch (err) {
      setProviderMessage({
        text: err instanceof Error ? err.message : "Connection test failed.",
        type: "error",
      });
    } finally {
      setProviderBusy(false);
    }
  }

  const visibleProviders = providers.filter((p) => !hidden.includes(p.provider));
  const currentState = visibleProviders.find((p) => p.provider === activeProvider);
  const currentPreset = presets?.[activeProvider];
  const configuredPrivate = visibleProviders.filter((p) => {
    const preset = presets?.[p.provider];
    if (!preset) return false;
    return p.keySource === "saved" || !preset.needsApiKey;
  });

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">LLM Configuration</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            My LLM Configuration
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
            Configure your own private LLM providers (always prioritized over System Models). Your private keys are encrypted and never visible to administrators or other tutors.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {loading || !presets ? (
          <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm dark:bg-slate-800 dark:text-slate-300">
            Loading LLM settings…
          </p>
        ) : (
          <>
            {/* My Private Providers */}
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                <h2 className="text-xl font-black text-navy dark:text-white">My Private Providers</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save your own API key and endpoint for any provider below. Private models cannot be shared with other users.
              </p>

              <div className="flex flex-wrap gap-2">
                {visibleProviders.map((p) => {
                  const preset = presets[p.provider];
                  const active = p.provider === activeProvider;
                  const configured = p.keySource === "saved";
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      onClick={() => selectProvider(p.provider)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-200"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      <span>{preset.label}</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          configured ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {providerMessage && (
                <div
                  className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
                    providerMessage.type === "success"
                      ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"
                      : "bg-red-50 text-red-700 dark:bg-red-400/15 dark:text-red-200"
                  }`}
                >
                  {providerMessage.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{providerMessage.text}</span>
                </div>
              )}

              <form onSubmit={saveProvider} className="space-y-4">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Endpoint URL
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder={currentPreset?.baseUrl || "https://..."}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>

                {currentPreset?.needsApiKey && (
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Private API Key
                    <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                      {currentState?.keySource === "saved" ? "Key saved (leave blank to keep)" : "Not configured"}
                    </span>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={
                        currentState?.keySource === "saved"
                          ? "••••••••••••••••"
                          : "Paste your private API key"
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {currentPreset?.needsApiKey && currentState?.keySource === "saved" && (
                      <button
                        type="button"
                        disabled={providerBusy}
                        onClick={() => void clearKey()}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-400/30 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove key
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={providerBusy}
                      onClick={() => void testProvider()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Plug className="h-3.5 w-3.5" /> Test connection
                    </button>
                    <button
                      type="submit"
                      disabled={providerBusy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" /> {providerBusy ? "Saving…" : "Save provider"}
                    </button>
                  </div>
                </div>

                {testedModels && testedModels.length > 0 && (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    Sample models: {testedModels.slice(0, 8).join(", ")}
                    {testedModels.length > 8 ? ` (+${testedModels.length - 8} more)` : ""}
                  </p>
                )}
              </form>
            </section>

            {/* Role Model Assignments */}
            <TutorRoleAssignmentCard
              role="text"
              title="Lesson & Question Generation Model"
              description="Used when generating lessons, question banks, and quizzes."
              assignment={assignments.text}
              configuredPrivate={configuredPrivate}
              sharedSystem={sharedSystem}
              presets={presets}
              providerVersion={providerVersion}
              onSaved={(next) => setAssignments((curr) => ({ ...curr, text: next }))}
            />

            <TutorRoleAssignmentCard
              role="image"
              title="Diagram & Visual Generation Model"
              description="Used when generating optional SVG diagrams for questions."
              assignment={assignments.image}
              configuredPrivate={configuredPrivate}
              sharedSystem={sharedSystem}
              presets={presets}
              providerVersion={providerVersion}
              onSaved={(next) => setAssignments((curr) => ({ ...curr, image: next }))}
            />
          </>
        )}
      </div>
    </main>
  );
}

function TutorRoleAssignmentCard({
  role,
  title,
  description,
  assignment,
  configuredPrivate,
  sharedSystem,
  presets,
  providerVersion,
  onSaved,
}: {
  role: LLMRole;
  title: string;
  description: string;
  assignment: Assignment;
  configuredPrivate: ProviderState[];
  sharedSystem: SharedSystemProvider[];
  presets: Record<ProviderId, ProviderPreset>;
  providerVersion: number;
  onSaved: (next: Assignment) => void;
}) {
  const initialSelection = assignment
    ? `${assignment.source}:${assignment.provider}`
    : configuredPrivate[0]
      ? `private:${configuredPrivate[0].provider}`
      : sharedSystem[0]
        ? `system:${sharedSystem[0].provider}`
        : "";

  const [selection, setSelection] = useState(initialSelection);
  const [model, setModel] = useState(assignment?.model || "");
  const [models, setModels] = useState<string[] | null>(null);
  const [modelChecks, setModelChecks] = useState<ModelCheck[] | null>(null);
  const [scanAttempts, setScanAttempts] = useState<ScanAttempt[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (!selection && initialSelection) {
      setSelection(initialSelection);
    }
    if (!model && initialSelection) {
      const [src, prov] = initialSelection.split(":");
      if (src === "system") {
        const s = sharedSystem.find((item) => item.provider === prov);
        if (s?.defaultModel) setModel(s.defaultModel);
      } else if (presets[prov as ProviderId]) {
        setModel(presets[prov as ProviderId].model);
      }
    }
  }, [initialSelection, model, presets, selection, sharedSystem]);

  // Automatically load the selected provider's live model list on mount, provider switch, or after saving provider credentials.
  useEffect(() => {
    if (!selection) {
      setModels(null);
      return;
    }
    const [source, provider] = selection.split(":") as ["private" | "system", ProviderId];
    let cancelled = false;
    fetch("/api/tutor/llm-config/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, provider, listOnly: true }),
    })
      .then((res) => res.json())
      .then((result) => {
        if (cancelled) return;
        if (Array.isArray(result.models) && result.models.length > 0) {
          setModels(result.models);
          setModel((curr) => (curr && result.models.includes(curr) ? curr : curr || result.models[0]));
        } else {
          setModels(null);
        }
      })
      .catch(() => {
        if (!cancelled) setModels(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selection, providerVersion]);

  const noProviders = configuredPrivate.length === 0 && sharedSystem.length === 0;

  async function run(label: string, action: () => Promise<string | void>) {
    setBusy(true);
    setBusyLabel(label);
    setMessage(null);
    try {
      const result = await action();
      if (result) setMessage({ text: result, type: "success" });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Something went wrong.",
        type: "error",
      });
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!selection || !model.trim()) return;
    const [source, provider] = selection.split(":") as ["private" | "system", ProviderId];
    void run("Saving assignment…", async () => {
      const res = await fetch("/api/tutor/llm-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, source, provider, model: model.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save model assignment.");
      onSaved(data.assignment);
      return "Model assignment saved.";
    });
  }

  function testConnection() {
    if (!selection) return;
    const [source, provider] = selection.split(":") as ["private" | "system", ProviderId];
    setModelChecks(null);
    setScanAttempts(null);
    void run("Testing selected model…", async () => {
      const res = await fetch("/api/tutor/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, provider, model: model.trim() }),
      });
      const result = await res.json();
      if (!result.models && !result.ok) throw new Error(result.error ?? "Connection failed.");
      const list: string[] = result.models ?? [];
      if (list.length > 0) setModels(list);

      const checks: ModelCheck[] = result.checks ?? [];
      setModelChecks(checks);
      if (!result.ok) {
        const failure = checks.find((check) => !check.ok);
        throw new Error(
          failure
            ? `Please choose a usable model. Model “${failure.model}”: ${failure.message}`
            : result.error ?? "Model test failed.",
        );
      }
      return `Selected model is ready. ${list.length} model(s) available.`;
    });
  }

  function findWorkingModel() {
    if (!selection) return;
    const [source, provider] = selection.split(":") as ["private" | "system", ProviderId];
    setModelChecks(null);
    setScanAttempts(null);
    void run("Checking available models…", async () => {
      const res = await fetch("/api/tutor/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, provider, model: model.trim(), scanModels: true }),
      });
      const result = await res.json();
      if (Array.isArray(result.models) && result.models.length > 0) {
        setModels(result.models);
      }
      setScanAttempts(result.attempts ?? []);
      if (!result.ok || !result.workingModel) {
        throw new Error(result.error ?? "No usable model was found.");
      }
      setModel(result.workingModel);
      return `Found a responding model: ${result.workingModel}. It is selected — click Save to keep it.`;
    });
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white";

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
      <div>
        <h2 className="text-lg font-black text-navy dark:text-white">{title}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
      </div>

      {noProviders ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
          No LLM providers are available yet. Add a private provider above, or ask an administrator to share a System LLM with your account.
        </p>
      ) : (
        <form onSubmit={save} className="space-y-4">
          {message && (
            <div
              className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
                message.type === "success"
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"
                  : "bg-red-50 text-red-700 dark:bg-red-400/15 dark:text-red-200"
              }`}
            >
              {message.type === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Provider
              <select
                value={selection}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelection(next);
                  setModels(null);
                  setModelChecks(null);
                  setScanAttempts(null);
                  setMessage(null);
                  const [src, prov] = next.split(":");
                  if (src === "system") {
                    const s = sharedSystem.find((item) => item.provider === prov);
                    setModel(s?.defaultModel || presets[prov as ProviderId]?.model || "");
                  } else {
                    setModel(presets[prov as ProviderId]?.model || "");
                  }
                }}
                className={inputClass}
              >
                {configuredPrivate.length > 0 && (
                  <optgroup label="My Models">
                    {configuredPrivate.map((p) => (
                      <option key={`private:${p.provider}`} value={`private:${p.provider}`}>
                        {presets[p.provider].label} (Private)
                      </option>
                    ))}
                  </optgroup>
                )}
                {sharedSystem.length > 0 && (
                  <optgroup label="System Models">
                    {sharedSystem.map((s) => (
                      <option key={`system:${s.provider}`} value={`system:${s.provider}`}>
                        {s.label} (System)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Model
              {models && models.length > 0 ? (
                <select
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setModelChecks(null);
                    setScanAttempts(null);
                  }}
                  required
                  className={inputClass}
                >
                  {model && !models.includes(model) && (
                    <option value={model}>{model} (not listed)</option>
                  )}
                  {models.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setModelChecks(null);
                    setScanAttempts(null);
                  }}
                  placeholder="e.g. gpt-4o-mini"
                  className={inputClass}
                />
              )}
              {!models && (
                <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
                  Click Test connection to load the provider&apos;s model list, or type a model name.
                </span>
              )}
            </label>
          </div>

          {modelChecks && modelChecks.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5" aria-live="polite">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Selected model check</h3>
              <div className="space-y-2">
                {modelChecks.map((check, index) => (
                  <div
                    key={`${check.purpose}-${index}`}
                    className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
                      check.ok
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
                        : "bg-red-50 text-red-800 dark:bg-red-400/10 dark:text-red-200"
                    }`}
                  >
                    {check.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>
                      <strong>{check.model}</strong>
                      <br />
                      {check.message}
                    </span>
                  </div>
                ))}
              </div>
              {modelChecks.some((check) => !check.ok) && (
                <p className="mt-3 text-xs font-semibold text-red-700 dark:text-red-200">
                  The selected model could not complete a request. Choose another model and test again before saving.
                </p>
              )}
            </div>
          )}

          {scanAttempts && scanAttempts.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5" aria-live="polite">
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">Model discovery results</h3>
              <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">
                Checked up to 8 models with short inference requests.
              </p>
              <div className="space-y-2">
                {scanAttempts.map((attempt) => (
                  <div
                    key={attempt.model}
                    className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
                      attempt.ok
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
                        : "bg-red-50 text-red-800 dark:bg-red-400/10 dark:text-red-200"
                    }`}
                  >
                    {attempt.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>
                      <strong>{attempt.model}</strong>
                      <br />
                      {attempt.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={busy || !selection || !model.trim()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-70"
            >
              {busy && busyLabel.startsWith("Saving") ? "Saving…" : "Save"}
              <Save className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={busy || !selection}
              onClick={testConnection}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-violet-400 bg-violet-300 py-3 text-sm font-semibold text-violet-900 hover:bg-violet-400/60 disabled:opacity-70 dark:border-violet-400/60 dark:bg-violet-500/35 dark:text-violet-100 dark:hover:bg-violet-500/50"
            >
              {busy && busyLabel.startsWith("Testing") ? "Testing…" : "Test connection"}
              <Plug className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              disabled={busy || !selection}
              onClick={findWorkingModel}
              className="w-full rounded-xl border border-amber-400 bg-amber-200 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-300 disabled:opacity-70 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100 dark:hover:bg-amber-300/20"
            >
              {busy && busyLabel.startsWith("Checking") ? "Checking models…" : "Find a working model"}
            </button>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sends small test requests to up to 8 listed models. This may use a small amount of API quota. The first responding model is selected; click Save to keep it.
            </p>
          </div>
        </form>
      )}
    </section>
  );
}
