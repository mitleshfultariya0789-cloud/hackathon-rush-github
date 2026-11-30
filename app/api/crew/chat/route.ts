import { NextResponse } from "next/server";
import { CrewChatRequestSchema } from "@/data/schemas";
import { generateChatMessages, generateSuggestion } from "@/lib/crewAI";
import { rewriteBatch } from "@/lib/llm";
import { DEFAULT_CREW } from "@/lib/crew";
import { getClientIP } from "@/lib/rateLimit";
import {
  checkRouteRateLimit,
  methodNotAllowed,
  parseValidatedBody,
  verifySameOrigin,
} from "@/lib/apiHelpers";

export async function POST(request: Request) {
  try {
    const originBlock = verifySameOrigin(request);
    if (originBlock) return originBlock;

    const limited = checkRouteRateLimit(request, "llm-chat", 40);
    if (limited) return limited;

    const validated = await parseValidatedBody(request, CrewChatRequestSchema);
    if (!validated.ok) return validated.response;

    const { stateSummary, trigger, crew } = validated.data;
    const activeCrew = crew && crew.length > 0 ? crew : DEFAULT_CREW;
    const seed = Date.now();
    const clientIp = getClientIP(request);

    const messages = generateChatMessages(
      activeCrew,
      stateSummary,
      trigger,
      seed
    );

    const suggestion = generateSuggestion(activeCrew, stateSummary, seed + 1);

    const rewritten = await rewriteBatch(
      messages.map((m) => ({
        text: m.text,
        context: `Hackathon teammate (${m.senderRole}) message during ${stateSummary.phase} phase`,
      })),
      clientIp
    );
    for (let i = 0; i < messages.length; i++) {
      messages[i].text = rewritten[i];
    }

    return NextResponse.json({ messages, suggestion });
  } catch (err) {
    console.error("[API] /api/crew/chat:", err instanceof Error ? err.name : "Error");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export function GET() {
  return methodNotAllowed("POST");
}
export function PUT() {
  return methodNotAllowed("POST");
}
export function DELETE() {
  return methodNotAllowed("POST");
}
export function PATCH() {
  return methodNotAllowed("POST");
}
