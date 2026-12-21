"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function SmartBackButton({
  fallbackHref = "/",
  fallbackLabel = "Back",
}: {
  fallbackHref?: string;
  fallbackLabel?: string;
}) {
  const router = useRouter();

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      const ref = document.referrer;
      if (ref && ref.startsWith(window.location.origin)) {
        router.back();
        return;
      }
    }
    router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
    >
      <ArrowLeft className="h-4 w-4" /> {fallbackLabel}
    </button>
  );
}
