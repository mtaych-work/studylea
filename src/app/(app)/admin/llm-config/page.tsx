"use client";

/*
 * Change history
 * - 2026-12-12: The Providers section never selects a hidden provider (GitHub Copilot on the hosted site), so its GitHub sign-in block no longer shows there.
 */

import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Save, Plug, CheckCircle2, CircleAlert } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import AdminLLMShareSection from "@/components/admin/AdminLLMShareSection";
import { LLM_ROLES, type LLMRole, type LLMSettings, type ProviderId, type ProviderPreset, type ProviderState } from "@/lib/llm-providers";
import type { CopilotQuota } from "@/lib/llm-adapters";

type Message = { text: string; type: "success" | "error" };
type ModelCheck = { purpose: "generation" | "review"; model: string; ok: boolean; message: string };
type ScanAttempt = { model: string; ok: boolean; message: string };
type DeviceSignIn = { deviceCode: string; userCode: string; verificationUri: string; interval: number };

function LLMRoleForm({ role, title, description }: { role: LLMRole; title: string; description: string }) {
  const [presets, setPresets] = useState<Record<ProviderId, ProviderPreset> | null>(null);
  const [hidden, setHidden] = useState<ProviderId[]>([]);
  const [providerStates, setProviderStates] = useState<ProviderState[]>([]);
  const [settings, setSettings] = useState<LLMSettings | null>(null);
  const [models, setModels] = useState<string[] | null>(null);
  const [modelChecks, setModelChecks] = useState<ModelCheck[] | null>(null);
  const [scanAttempts, setScanAttempts] = useState<ScanAttempt[] | null>(null);
  const [copilotBroken, setCopilotBroken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const res = await fetch(`/api/llm-config?role=${role}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load settings");
      setSettings(data.settings);
      setPresets(data.presets);
      setHidden(data.hiddenProviders ?? []);
      setProviderStates(data.providers);
      // A saved Copilot token that GitHub rejects must be reconnected, so the option is disabled.
      if (data.providers.find((item: ProviderState) => item.provider === "copilot")?.keySource === "saved") {
        fetch("/api/llm-config/quota?provider=copilot")
          .then((quotaRes) => setCopilotBroken(!quotaRes.ok))
          .catch(() => setCopilotBroken(true));
      }
      // A provider with a key (saved or from the server environment) loads its model list straight away.
      // Copilot without a token waits for sign-in in the Providers section.
      const preset = data.presets[data.settings.provider as ProviderId];
      const state = data.providers.find((item: ProviderState) => item.provider === data.settings.provider);
      if ((state && state.keySource !== "none") || (!preset.needsApiKey && !preset.oauthSignIn)) {
        testConnection(data.settings, true, true);
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Failed to load settings", type: "error" });
    }
  }

  // Switching provider fills in that provider's default model. The provider's URL and key are set in the Providers section.
  function changeProvider(provider: ProviderId) {
    if (!settings || !presets) return;
    const next = { ...settings, provider, model: presets[provider].model };
    setSettings(next);
    setModels(null);
    setModelChecks(null);
    setScanAttempts(null);
    setMessage(null);
    // Load the new provider's model list straight away when it already has a key (or needs none).
    const state = providerStates.find((item) => item.provider === provider);
    const preset = presets[provider];
    if ((state && state.keySource !== "none") || (!preset.needsApiKey && !preset.oauthSignIn)) {
      testConnection(next, true, true);
    }
  }

  async function run(label: string, action: () => Promise<string | void>) {
    setBusy(true);
    setBusyLabel(label);
    setMessage(null);
    try {
      const result = await action();
      if (result) setMessage({ text: result, type: "success" });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Something went wrong", type: "error" });
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    run("Saving settings…", async () => {
      const res = await fetch("/api/llm-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          provider: settings.provider,
          model: settings.model,
          reviewModel: settings.reviewModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setSettings(data.settings);
      return "Model selection saved.";
    });
  }

  // Tests the saved provider settings with the models chosen here. Save the provider first if you changed its URL or key.
  function testConnection(
    draft: Pick<LLMSettings, "provider" | "model" | "reviewModel">,
    quiet = false,
    listOnly = false,
  ) {
    setModelChecks(null);
    setScanAttempts(null);
    run(listOnly ? "Loading the provider model list…" : "Testing both selected models…", async () => {
      const res = await fetch("/api/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, role, listOnly }),
      });
      const result = await res.json();
      if (!result.models && !result.ok) throw new Error(result.error ?? "Connection failed");
      const list: string[] = result.models ?? [];
      setModels(list);
      if (listOnly) return quiet ? undefined : `Connected. ${list.length} model(s) available.`;

      const checks: ModelCheck[] = result.checks ?? [];
      setModelChecks(checks);
      if (!result.ok) {
        const failures = checks.filter((check) => !check.ok).map((check) => `${check.purpose === "generation" ? "Generation" : "Review"} model “${check.model}”: ${check.message}`);
        throw new Error(failures.length ? `Please choose a usable model. ${failures.join(" ")}` : result.error ?? "Model test failed.");
      }
      return `Both selected models are ready. ${list.length} model(s) available.`;
    });
  }

  function findWorkingModel() {
    if (!settings) return;
    setModelChecks(null);
    setScanAttempts(null);
    run("Checking available models…", async () => {
      const res = await fetch("/api/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, role, scanModels: true }),
      });
      const result = await res.json();
      setModels(result.models ?? []);
      setScanAttempts(result.attempts ?? []);
      if (!result.ok || !result.workingModel) throw new Error(result.error ?? "No usable model was found.");
      setSettings((current) => current ? { ...current, model: result.workingModel, reviewModel: "" } : current);
      return `Found a responding model: ${result.workingModel}. It is selected but not saved yet.`;
    });
  }

  const inputClass =
    "w-full pl-4 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 placeholder:text-gray-700 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
        <p className="text-gray-900 mt-1">{description}</p>
      </div>

      {message && (
          <div
            className={cn(
              "rounded-xl p-4 mb-6 text-sm font-medium",
              message.type === "success"
                ? "bg-green-50 border border-green-100 text-green-700"
                : "bg-red-50 border border-red-100 text-red-700"
            )}
          >
            {message.text}
          </div>
        )}

        {!settings || !presets ? (
          <p className="text-gray-900 dark:text-gray-500">Loading…</p>
        ) : (
          <form onSubmit={save} className="rounded-2xl bg-sky-200 shadow-sm border border-sky-400 p-8 space-y-6 dark:bg-[var(--surface)] dark:border-white/10">
            {role === "image" && settings.inherited && (
              <p className="rounded-xl border border-amber-300 bg-amber-100 p-3 text-sm text-amber-900 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                No image model is saved yet, so generation uses the course generation provider and model. Save a model here to use a separate one.
              </p>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Provider</label>
              <select
                value={settings.provider}
                onChange={(e) => changeProvider(e.target.value as ProviderId)}
                className={inputClass}
              >
                {(Object.keys(presets) as ProviderId[]).filter((id) => !hidden.includes(id)).map((id) => {
                  const unconnected = presets[id].oauthSignIn && (providerStates.find((item) => item.provider === id)?.keySource !== "saved" || (id === "copilot" && copilotBroken));
                  return (
                    <option key={id} value={id} disabled={unconnected}>
                      {presets[id].label}{unconnected ? " (connect in Providers section first)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            {(() => {
              const keyPreset = presets[settings.provider];
              const state = providerStates.find((item) => item.provider === settings.provider);
              if (!keyPreset.needsApiKey && !keyPreset.oauthSignIn) return null;
              const text = state?.keySource === "saved"
                ? "Key saved in the Providers section above."
                : state?.keySource === "environment"
                  ? `Using ${keyPreset.keyEnv} from the server environment. Save a key in the Providers section to override it.`
                  : keyPreset.oauthSignIn
                    ? "Not signed in. Sign in with GitHub in the Providers section above."
                    : "No key set. Add one in the Providers section above.";
              return <p className="-mt-3 text-sm text-gray-900 dark:text-gray-400">{text}</p>;
            })()}

            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Model</label>
              {models ? (
                <select
                  value={settings.model}
                  onChange={(e) => { setSettings({ ...settings, model: e.target.value }); setModelChecks(null); setScanAttempts(null); }}
                  required
                  className={inputClass}
                >
                  {models.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={settings.model}
                  onChange={(e) => { setSettings({ ...settings, model: e.target.value }); setModelChecks(null); setScanAttempts(null); }}
                  required
                  className={inputClass}
                />
              )}
              {!models && (
                <p className="text-sm text-gray-900 dark:text-gray-400 mt-1">Click Test connection to load the provider&apos;s model list, or type a model name.</p>
              )}
            </div>

            {role === "text" && (
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Review model</label>
              {models ? (
                <select
                  value={settings.reviewModel}
                  onChange={(e) => { setSettings({ ...settings, reviewModel: e.target.value }); setModelChecks(null); setScanAttempts(null); }}
                  className={inputClass}
                >
                  <option value="">Same as model above</option>
                  {models.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={settings.reviewModel}
                  onChange={(e) => { setSettings({ ...settings, reviewModel: e.target.value }); setModelChecks(null); setScanAttempts(null); }}
                  placeholder="Choose a different model for course review"
                  className={inputClass}
                />
              )}
              <p className="text-sm text-gray-900 dark:text-gray-400 mt-1">Course generation requires a different review model. It will independently review and improve each draft before it enters the admin approval queue. Test connection sends a small request to both selected models.</p>
            </div>
            )}

            {modelChecks && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-white/10 dark:bg-white/5" aria-live="polite">
                <h3 className="mb-3 text-sm font-bold text-gray-900 dark:text-white">Selected model checks</h3>
                <div className="space-y-2">
                  {modelChecks.map((check, index) => (
                    <div key={`${check.purpose}-${index}`} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${check.ok ? "bg-green-50 text-green-800 dark:bg-green-300/10 dark:text-green-200" : "bg-red-50 text-red-800 dark:bg-red-300/10 dark:text-red-200"}`}>
                      {check.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
                      <span><strong>{check.purpose === "generation" ? "Generation" : "Review"} model · {check.model}</strong><br />{check.message}</span>
                    </div>
                  ))}
                </div>
                {modelChecks.some((check) => !check.ok) && <p className="mt-3 text-sm font-semibold text-red-700 dark:text-red-200">One or more selected models could not complete a request. Choose another model and test again before saving.</p>}
              </div>
            )}

            {scanAttempts && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-white/10 dark:bg-white/5" aria-live="polite">
                <h3 className="mb-1 text-sm font-bold text-gray-900 dark:text-white">Model discovery results</h3>
                <p className="mb-3 text-sm text-gray-900 dark:text-gray-300">Checked up to 8 models with short inference requests.</p>
                <div className="space-y-2">
                  {scanAttempts.map((attempt) => (
                    <div key={attempt.model} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${attempt.ok ? "bg-green-50 text-green-800 dark:bg-green-300/10 dark:text-green-200" : "bg-red-50 text-red-800 dark:bg-red-300/10 dark:text-red-200"}`}>
                      {attempt.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
                      <span><strong>{attempt.model}</strong><br />{attempt.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70"
              >
                {busy && busyLabel.startsWith("Saving") ? "Saving…" : "Save"}
                <Save className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => testConnection(settings)}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-violet-900 bg-violet-300 border border-violet-400 hover:bg-violet-400/60 dark:bg-violet-500/35 dark:text-violet-100 dark:border-violet-400/60 dark:hover:bg-violet-500/50 disabled:opacity-70"
              >
                {busy && !busyLabel.startsWith("Saving") ? "Testing…" : "Test connection"}
                <Plug className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={findWorkingModel}
                className="w-full rounded-xl border border-amber-400 bg-amber-200 py-3 font-semibold text-amber-900 hover:bg-amber-300 disabled:opacity-70 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100 dark:hover:bg-amber-300/20"
              >
                {busy && busyLabel.startsWith("Checking") ? "Checking models…" : "Find a working model"}
              </button>
              <p className="text-sm text-gray-900 dark:text-gray-400">Sends small test requests to up to 8 listed models. This may use a small amount of API quota. The first responding model is selected; click Save to keep it.</p>
            </div>
          </form>
        )}
    </section>
  );
}

function ProviderSection({ onSaved }: { onSaved: () => void }) {
  const [presets, setPresets] = useState<Record<ProviderId, ProviderPreset> | null>(null);
  const [hidden, setHidden] = useState<ProviderId[]>([]);
  const [environment, setEnvironment] = useState<"local" | "production" | null>(null);
  const [providerStates, setProviderStates] = useState<ProviderState[]>([]);
  const [provider, setProvider] = useState<ProviderId | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [deviceSignIn, setDeviceSignIn] = useState<DeviceSignIn | null>(null);
  const [quota, setQuota] = useState<CopilotQuota | null>(null);
  const [quotaError, setQuotaError] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [message, setMessage] = useState<Message | null>(null);

  const preset = provider && presets ? presets[provider] : null;
  const state = providerStates.find((item) => item.provider === provider);

  useEffect(() => {
    loadProviders();
  }, []);

  // Reloads provider states. Passing a provider switches the form to it and resets the URL field to the saved value.
  // Hidden providers (GitHub Copilot on the hosted site) are never selected, so their sign-in block does not render.
  async function loadProviders(select?: ProviderId) {
    try {
      const res = await fetch("/api/llm-config");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load providers");
      const hiddenIds: ProviderId[] = data.hiddenProviders ?? [];
      const visible = (data.providers as ProviderState[]).filter((item) => !hiddenIds.includes(item.provider));
      const requested: ProviderId | undefined = select ?? provider ?? (visible[0]?.provider as ProviderId | undefined);
      const chosen = requested && !hiddenIds.includes(requested) ? requested : (visible[0]?.provider as ProviderId | undefined);
      setPresets(data.presets);
      setHidden(hiddenIds);
      setEnvironment(data.environment ?? null);
      setProviderStates(data.providers);
      if (!chosen) return;
      setProvider(chosen);
      if (select || !provider) {
        setBaseUrl(data.providers.find((item: ProviderState) => item.provider === chosen)?.baseUrl ?? "");
        setApiKey("");
      }
      const saved = data.providers.find((item: ProviderState) => item.provider === chosen);
      if (data.presets[chosen].oauthSignIn && saved?.keySource === "saved") loadQuota();
      else setQuota(null);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Failed to load providers", type: "error" });
    }
  }

  async function loadQuota() {
    try {
      const res = await fetch("/api/llm-config/quota?provider=copilot");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read Copilot usage.");
      setQuota(data.quota);
      setQuotaError("");
    } catch (err) {
      setQuota(null);
      setQuotaError(err instanceof Error ? err.message : "Could not read Copilot usage.");
    }
  }

  // Polls GitHub at the interval it asks for until the user approves the code, then stores the token.
  useEffect(() => {
    if (!deviceSignIn) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/llm-config/github/poll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceCode: deviceSignIn.deviceCode }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "pending") {
          setDeviceSignIn({ ...deviceSignIn, interval: data.interval ?? deviceSignIn.interval });
          return;
        }
        setDeviceSignIn(null);
        if (data.status !== "connected") throw new Error(data.message ?? "GitHub sign-in failed.");
        setMessage({ text: "Connected to GitHub. The token is encrypted and stored.", type: "success" });
        onSaved();
        loadProviders();
      } catch (err) {
        if (cancelled) return;
        setDeviceSignIn(null);
        setMessage({ text: err instanceof Error ? err.message : "GitHub sign-in failed.", type: "error" });
      }
    }, deviceSignIn.interval * 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // loadProviders and onSaved are recreated each render; the effect only needs to react to the sign-in state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceSignIn]);

  async function startGitHubSignIn() {
    setMessage(null);
    try {
      const res = await fetch("/api/llm-config/github/start", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start GitHub sign-in");
      setDeviceSignIn(data);
      window.open(data.verificationUri, "_blank", "noopener");
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not start GitHub sign-in", type: "error" });
    }
  }

  function disconnectGitHub() {
    if (!provider) return;
    run("Disconnecting…", async () => {
      const res = await fetch("/api/llm-config/provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, clearKey: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to disconnect");
      setQuota(null);
      setQuotaError("");
      await loadProviders(provider);
      onSaved();
      return "Disconnected. Copilot will stay unavailable until you connect again.";
    });
  }

  async function run(label: string, action: () => Promise<string | void>) {
    setBusy(true);
    setBusyLabel(label);
    setMessage(null);
    try {
      const result = await action();
      if (result) setMessage({ text: result, type: "success" });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Something went wrong", type: "error" });
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!provider) return;
    run("Saving…", async () => {
      const res = await fetch("/api/llm-config/provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, baseUrl, apiKey: apiKey || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save provider");
      await loadProviders(provider);
      onSaved();
      return "Provider saved. Every role that uses it now uses these settings.";
    });
  }

  // Tests the URL and key currently typed here, so the model list loads before saving.
  function testConnection() {
    if (!provider) return;
    run("Loading the provider model list…", async () => {
      const res = await fetch("/api/llm-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, baseUrl, apiKey: apiKey || undefined, listOnly: true }),
      });
      const result = await res.json();
      if (!result.ok) throw new Error(result.error ?? "Connection failed");
      return `Connected. ${result.models.length} model(s) available.`;
    });
  }

  const inputClass =
    "w-full pl-4 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 placeholder:text-gray-700 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Providers</h2>
        <p className="text-gray-900 mt-1">
          Set each provider&apos;s address and API key once. The roles below choose which provider and model to use.
        </p>
        {environment && (
          <p className="text-sm text-gray-600 mt-1">
            {environment === "production"
              ? "These settings apply to the hosted site. Copilot is unavailable here, so roles set to Copilot use course-generation settings."
              : "These settings apply to this PC only. The hosted site keeps its own settings."}
          </p>
        )}
      </div>

      {message && (
        <div
          className={`rounded-xl p-4 text-sm font-medium ${message.type === "success"
            ? "bg-green-50 border border-green-100 text-green-700"
            : "bg-red-50 border border-red-100 text-red-700"}`}
        >
          {message.text}
        </div>
      )}

      {!presets || !provider || !preset || !state ? (
        <p className="text-gray-900 dark:text-gray-500">Loading…</p>
      ) : (
        <form onSubmit={save} className="rounded-2xl bg-sky-200 shadow-sm border border-sky-400 p-8 space-y-6 dark:bg-[var(--surface)] dark:border-white/10">
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-2">Provider</label>
            <select
              value={provider}
              onChange={(e) => loadProviders(e.target.value as ProviderId)}
              className={inputClass}
            >
              {(Object.keys(presets) as ProviderId[]).filter((id) => !hidden.includes(id)).map((id) => (
                <option key={id} value={id}>
                  {presets[id].label}
                </option>
              ))}
            </select>
          </div>

          {preset.oauthSignIn && (
            <div className="space-y-3">
              {state.keySource === "saved" && quotaError ? (
                <div className="rounded-xl border border-amber-400 bg-amber-100 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200">
                  The saved GitHub token isn&apos;t working. Disconnect it, then connect GitHub again.
                </div>
              ) : state.keySource === "saved" ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span className="font-semibold">Connected to GitHub.</span>
                  <span>The token is encrypted on the server.</span>
                </div>
              ) : (
                <p className="text-sm text-gray-900 dark:text-gray-400">
                  Sign in with the GitHub account that has Copilot access. The token is encrypted before it is stored.
                </p>
              )}
              {state.keySource === "saved" && !quotaError && (
                <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2 dark:border-white/10 dark:bg-black/20">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Premium request usage</p>
                    <button type="button" onClick={loadQuota} className="text-xs text-indigo-600 underline dark:text-indigo-300">Refresh</button>
                  </div>
                  {quota ? (
                    <>
                      <p className="text-sm text-gray-900 dark:text-gray-200">
                        {quota.entitlement < 0 ? "Unlimited plan" : `${quota.used} of ${quota.entitlement} used`}
                        {quota.resetDate && ` · resets ${new Date(quota.resetDate).toLocaleDateString()}`}
                        {quota.overage > 0 && ` · ${quota.overage} over the allowance`}
                      </p>
                      {quota.entitlement >= 0 && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
                          <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, 100 - quota.remainingPercentage))}%` }} />
                        </div>
                      )}
                      {(quota.remainingPercentage <= 20 || quota.overage > 0 || !quota.canUse) && (
                        <p className="rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200">
                          {!quota.canUse || quota.remainingPercentage <= 0
                            ? "You have run out of premium requests. Copilot calls may be blocked or billed until the reset. Disconnect GitHub or switch provider to avoid charges."
                            : quota.overage > 0
                              ? "You are using more than your included allowance, which may be billed. Disconnect GitHub or switch provider to stop usage."
                              : `Only ${Math.round(quota.remainingPercentage)}% of your premium requests remain. Consider disconnecting until the reset.`}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-gray-700 dark:text-gray-400">{quotaError || "Loading usage…"}</p>
                  )}
                </div>
              )}
              {deviceSignIn ? (
                <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-2 dark:bg-black/20 dark:border-white/10">
                  <p className="text-sm text-gray-900 dark:text-gray-200">
                    1. Open{" "}
                    <a href={deviceSignIn.verificationUri} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline dark:text-indigo-300">
                      {deviceSignIn.verificationUri}
                    </a>
                  </p>
                  <p className="text-sm text-gray-900 dark:text-gray-200">
                    2. Enter this code: <span className="font-mono text-lg font-bold tracking-widest">{deviceSignIn.userCode}</span>
                  </p>
                  <p className="text-sm text-gray-700 dark:text-gray-400">Waiting for you to approve the sign-in…</p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {(state.keySource !== "saved" || quotaError) && (
                  <button
                    type="button"
                    onClick={startGitHubSignIn}
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-700 disabled:opacity-50 dark:bg-white dark:text-gray-900"
                  >
                    Connect GitHub
                  </button>
                  )}
                  {state.keySource === "saved" && (
                    <button
                      type="button"
                      onClick={disconnectGitHub}
                      disabled={busy}
                      className="px-5 py-2.5 rounded-xl border border-red-300 bg-white text-red-700 font-medium hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:bg-transparent dark:text-red-300"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {preset.usesBaseUrl !== false && (
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Base URL</label>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                required
                className={inputClass}
              />
            </div>
          )}

          {preset.needsApiKey && (
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">API key</label>
              <input
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={state.keySource === "saved" ? "Saved; leave blank to keep" : "nvapi-…"}
                className={inputClass}
              />
              <p className="text-sm text-gray-900 dark:text-gray-400 mt-1">
                {state.keySource === "saved" && "A key is saved for this provider. "}
                {state.keySource === "environment" && `No key is saved here, so the ${preset.keyEnv} server environment variable is used. Save a key to override it. `}
                {state.keySource === "none" && "No key is set. "}
                Encrypted before it is stored.
              </p>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70"
            >
              {busy && busyLabel === "Saving…" ? "Saving…" : "Save provider"}
              <Save className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={testConnection}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-violet-900 bg-violet-300 border border-violet-400 hover:bg-violet-400/60 dark:bg-violet-500/35 dark:text-violet-100 dark:border-violet-400/60 dark:hover:bg-violet-500/50 disabled:opacity-70"
            >
              {busy && busyLabel !== "Saving…" ? "Testing…" : "Test connection"}
              <Plug className="w-4 h-4" />
            </button>
          </div>

          <AdminLLMShareSection embeddedProvider={provider} />
        </form>
      )}
    </section>
  );
}

export default function LLMConfigPage() {
  const [providerVersion, setProviderVersion] = useState(0);
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">AI Providers</span><ThemeToggle /></div></header>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">AI Providers</h1>
          <p className="text-gray-900 mt-1">
            Set up each provider once, then choose which provider and model each role uses. Course generation writes lesson text; image and illustration generation creates lesson visuals.
          </p>
        </div>

        <ProviderSection onSaved={() => setProviderVersion((version) => version + 1)} />

        {(Object.keys(LLM_ROLES) as LLMRole[]).map((role) => (
          <LLMRoleForm key={`${role}-${providerVersion}`} role={role} title={LLM_ROLES[role].label} description={LLM_ROLES[role].description} />
        ))}
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
