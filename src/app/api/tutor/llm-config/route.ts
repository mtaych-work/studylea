import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { LLM_ROLES, PROVIDER_PRESETS, isLLMRole, isProviderId, type LLMRole } from "@/lib/llm-providers";
import {
  getSharedSystemProvidersForTutor,
  getTutorPrivateProviderStates,
  getTutorRoleAssignment,
  hiddenTutorProviders,
  saveTutorRoleAssignment,
  type TutorLLMSource,
} from "@/lib/tutor-llm";

async function tutorOnlySession() {
  const session = await getActiveSession();
  // Strictly TUTOR only: Admins cannot access a tutor's private LLM settings.
  if (!session || session.user.role !== "TUTOR") return null;
  return session;
}

function roleFrom(value: unknown): LLMRole {
  return isLLMRole(value) ? value : "text";
}

export async function GET(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const roleParam = new URL(req.url).searchParams.get("role");
  const [providers, sharedSystemProviders, textAssignment, imageAssignment] = await Promise.all([
    getTutorPrivateProviderStates(session.user.id),
    getSharedSystemProvidersForTutor(session.user.id),
    getTutorRoleAssignment(session.user.id, "text"),
    getTutorRoleAssignment(session.user.id, "image"),
  ]);

  return NextResponse.json({
    assignment: roleParam
      ? roleFrom(roleParam) === "image"
        ? imageAssignment
        : textAssignment
      : undefined,
    assignments: { text: textAssignment, image: imageAssignment },
    providers,
    sharedSystemProviders,
    presets: PROVIDER_PRESETS,
    roles: LLM_ROLES,
    hiddenProviders: hiddenTutorProviders(),
  });
}

export async function POST(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await req.json();
    const role = roleFrom(body.role);
    const source: TutorLLMSource = body.source === "system" ? "system" : "private";
    const provider = body.provider;
    const model = typeof body.model === "string" ? body.model.trim() : "";
    const reviewModel = typeof body.reviewModel === "string" ? body.reviewModel.trim() : "";

    if (!isProviderId(provider) || hiddenTutorProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid LLM provider." }, { status: 400 });
    }
    if (!model) {
      return NextResponse.json({ error: "Model name is required." }, { status: 400 });
    }

    const saved = await saveTutorRoleAssignment(session.user.id, {
      role,
      source,
      provider,
      model,
      reviewModel,
    });
    return NextResponse.json({ assignment: saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save LLM model selection.";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
