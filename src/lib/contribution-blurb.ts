/**
 * Contribution blurb configuration and display logic.
 * The blurb appears on the login page with a configurable random chance.
 * Once shown to a user, it won't appear again for the configured interval.
 *
 * Change history:
 * - Created: client-side config fetch, random chance, and localStorage interval tracking.
 */

export interface ContributionBlurbConfig {
  voluntaryContributionEnabled: boolean;
  enabled: boolean;
  intervalDays: number;
  chance: number; // 0-100 percentage
}

const STORAGE_KEY = "mindvault:contribution-blurb:last-shown";

/**
 * Fetches the contribution blurb configuration from the server.
 * This is a public endpoint that doesn't require authentication.
 */
export async function fetchContributionBlurbConfig(): Promise<ContributionBlurbConfig> {
  try {
    const response = await fetch("/api/admin/settings/contribution-blurb", { cache: "no-store" });
    if (!response.ok) throw new Error("Failed to fetch config");
    return await response.json();
  } catch {
    // Return defaults if fetch fails
    return { voluntaryContributionEnabled: false, enabled: true, intervalDays: 7, chance: 30 };
  }
}

/**
 * Checks if the blurb should be shown to the current user.
 * Returns true if:
 * - Voluntary contributions are enabled globally
 * - The login blurb is enabled
 * - Random chance succeeds
 * - The user hasn't seen it within the interval period
 */
export function shouldShowContributionBlurb(config: ContributionBlurbConfig): boolean {
  if (!config.voluntaryContributionEnabled) return false;
  if (!config.enabled) return false;
  if (config.chance <= 0) return false;
  if (config.chance < 100 && Math.random() * 100 >= config.chance) return false;

  const lastShown = localStorage.getItem(STORAGE_KEY);
  if (lastShown) {
    const lastShownDate = new Date(lastShown);
    const intervalMs = config.intervalDays * 24 * 60 * 60 * 1000;
    if (Date.now() - lastShownDate.getTime() < intervalMs) {
      return false;
    }
  }
  return true;
}

/**
 * Records that the blurb was shown to the user.
 * Call this when the blurb is rendered.
 */
export function recordContributionBlurbShown(): void {
  localStorage.setItem(STORAGE_KEY, new Date().toISOString());
}

/**
 * Clears the stored timestamp (useful for testing).
 */
export function clearContributionBlurbHistory(): void {
  localStorage.removeItem(STORAGE_KEY);
}