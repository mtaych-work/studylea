export const LOW_CREDIT_PERCENT = 20;

export type CreditQuota = { remainingPercentage: number; overage: number; canUse: boolean };

export function creditWarning(quota: CreditQuota | null): string | null {
  if (!quota) return null;
  if (!quota.canUse || quota.remainingPercentage <= 0) {
    return "Your GitHub Copilot premium requests are used up. This generation may fail or be billed as overage.";
  }
  if (quota.overage > 0) {
    return "You are past your included GitHub Copilot premium requests. This generation may be billed as overage.";
  }
  if (quota.remainingPercentage <= LOW_CREDIT_PERCENT) {
    return `Only ${Math.round(quota.remainingPercentage)}% of your GitHub Copilot premium requests remain. This generation may run you out of credits.`;
  }
  return null;
}

/** Returns false only when the user cancels a low-credit warning. Quota lookup failures never block generation. */
export async function confirmGenerationCredits(roles: Array<"text" | "image">): Promise<boolean> {
  const warnings: string[] = [];
  for (const role of Array.from(new Set(roles))) {
    try {
      const response = await fetch(`/api/llm-config/quota?role=${role}`, { cache: "no-store" });
      if (!response.ok) continue;
      const data = (await response.json()) as { quota: CreditQuota | null };
      const warning = creditWarning(data.quota);
      if (warning && !warnings.includes(warning)) warnings.push(warning);
    } catch {
      // Quota is advisory; a failed lookup should not block generation.
    }
  }
  if (warnings.length === 0) return true;
  return window.confirm(`${warnings.join("\n\n")}\n\nContinue with generation?`);
}
