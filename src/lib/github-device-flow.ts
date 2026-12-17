// GitHub device flow for the Copilot provider. A GitHub App's Client ID is public, so no client secret is involved.

const DEVICE_CODE_URL = "https://github.com/login/device/code";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code";
const REQUEST_TIMEOUT_MS = 15_000;

export interface DeviceCodeStart {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  interval: number;
}

export type DevicePollResult =
  | { status: "pending"; interval: number }
  | { status: "token"; token: string }
  | { status: "error"; message: string };

function clientId(): string {
  const id = process.env.GITHUB_APP_CLIENT_ID?.trim();
  if (!id) {
    throw new Error("GITHUB_APP_CLIENT_ID is not set on the server. Add the GitHub App Client ID to the environment and restart.");
  }
  return id;
}

async function postForm(url: string, fields: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId(), ...fields }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return res.json().catch(() => ({}));
}

export async function startGitHubDeviceFlow(): Promise<DeviceCodeStart> {
  const data = await postForm(DEVICE_CODE_URL, {});
  if (typeof data.device_code !== "string") {
    throw new Error(String(data.error_description ?? "GitHub did not start the sign-in. Check that device flow is enabled on the GitHub App."));
  }
  return {
    deviceCode: data.device_code,
    userCode: String(data.user_code ?? ""),
    verificationUri: String(data.verification_uri ?? "https://github.com/login/device"),
    interval: typeof data.interval === "number" ? data.interval : 5,
  };
}

export async function pollGitHubDeviceFlow(deviceCode: string): Promise<DevicePollResult> {
  const data = await postForm(ACCESS_TOKEN_URL, { device_code: deviceCode, grant_type: DEVICE_GRANT_TYPE });
  if (typeof data.access_token === "string") return { status: "token", token: data.access_token };
  if (data.error === "authorization_pending") return { status: "pending", interval: 5 };
  if (data.error === "slow_down") return { status: "pending", interval: typeof data.interval === "number" ? data.interval : 10 };
  return { status: "error", message: String(data.error_description ?? "GitHub sign-in failed. Start again.") };
}
