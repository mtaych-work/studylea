"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { LLMRole } from "@/lib/llm-providers";

type SettingsResponse = {
  settings: { provider: string; inherited: boolean };
  presets: Record<string, { label: string }>;
};

/** Read-only label showing which provider and model a generation box will use. */
export default function ActiveModelNote({ role }: { role: LLMRole }) {
  const [info, setInfo] = useState<{ label: string; inherited: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/llm-config?role=${role}`)
      .then((response) => (response.ok ? (response.json() as Promise<SettingsResponse>) : null))
      .then((data) => {
        if (cancelled || !data) return;
        setInfo({
          label: data.presets[data.settings.provider]?.label ?? data.settings.provider,
          inherited: data.settings.inherited,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [role]);

  if (!info) return null;

  const prefix = role === "image" ? "Image provider" : "Provider";
  const inherited = role === "image" && info.inherited ? " (course-generation settings)" : "";

  return (
    <p className="self-center text-xs text-slate-600 dark:text-slate-400">
      {prefix}: <span className="font-semibold text-slate-800 dark:text-slate-200">{info.label}</span>
      {inherited}
      {" · "}
      <Link href="/admin/llm-config" className="underline hover:text-slate-900 dark:hover:text-white">change</Link>
    </p>
  );
}
