import { NextResponse, type NextRequest } from "next/server";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import {
  ALLOWLISTED_AGENT_TOOLS,
  isAllowlistedTool,
  isValidUuid,
  validateToolPayload,
  type AgentActionProposal,
} from "@/lib/ai/agentTools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ACTIONS_PER_PLAN = 10;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  let body: { prompt?: unknown; clientId?: unknown; conversationContext?: unknown };
  try {
    body = (await request.json()) as {
      prompt?: unknown;
      clientId?: unknown;
      conversationContext?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const prompt =
    typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  // Strictly verify client ownership server-side if a clientId was provided
  let verifiedClient: { id: string; name: string } | null = null;
  if (typeof body.clientId === "string" && isValidUuid(body.clientId)) {
    const { data: ownedClient } = await supabase
      .from("clients")
      .select("id, name")
      .eq("id", body.clientId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!ownedClient) {
      return NextResponse.json(
        { error: "Client not found or access denied." },
        { status: 403 }
      );
    }
    verifiedClient = ownedClient;
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  // Gather minimal existing record IDs so updates/appends reference real records
  let existingSummary = `Today's date: ${todayIso}\nActive workspace: ${
    verifiedClient ? `Client "${verifiedClient.name}"` : "Personal (General AI)"
  }`;
  const existingCalendarDates = new Map<string, string[]>();

  if (verifiedClient) {
    const [{ data: cal }, { data: nbs }] = await Promise.all([
      supabase
        .from("content_entries")
        .select("id, scheduled_date, content_type, content_idea")
        .eq("user_id", user.id)
        .eq("client_id", verifiedClient.id)
        .gte("scheduled_date", todayIso)
        .order("scheduled_date", { ascending: true })
        .limit(12),
      supabase
        .from("notebooks")
        .select("id, title")
        .eq("user_id", user.id)
        .eq("scope", "client")
        .eq("client_id", verifiedClient.id)
        .order("updated_at", { ascending: false })
        .limit(6),
    ]);

    if (cal && cal.length > 0) {
      for (const e of cal) {
        const list = existingCalendarDates.get(e.scheduled_date) ?? [];
        list.push(`${e.content_type}: ${e.content_idea}`);
        existingCalendarDates.set(e.scheduled_date, list);
      }
      existingSummary += `\nExisting upcoming calendar entries:\n${cal
        .map((e) => `- id=${e.id} | ${e.scheduled_date} [${e.content_type}] ${e.content_idea}`)
        .join("\n")}`;
    }
    if (nbs && nbs.length > 0) {
      existingSummary += `\nExisting notebooks:\n${nbs
        .map((n) => `- id=${n.id} | "${n.title}"`)
        .join("\n")}`;
    }
  } else {
    const { data: nbs } = await supabase
      .from("notebooks")
      .select("id, title")
      .eq("user_id", user.id)
      .eq("scope", "personal")
      .is("client_id", null)
      .order("updated_at", { ascending: false })
      .limit(6);

    if (nbs && nbs.length > 0) {
      existingSummary += `\nExisting personal notebooks:\n${nbs
        .map((n) => `- id=${n.id} | "${n.title}"`)
        .join("\n")}`;
    }
  }

  const systemPrompt = [
    "You are Bloom AI's structured action planner.",
    "Convert the user's request into a JSON object matching: { \"explanation\": string, \"actions\": Array<{ \"toolName\": string, \"summary\": string, \"payload\": object }> }.",
    `Allowlisted toolName values ONLY: ${ALLOWLISTED_AGENT_TOOLS.join(", ")}.`,
    "Tool payload schemas:",
    '- create_calendar_entry (client workspace only): { scheduled_date: "YYYY-MM-DD", content_type: "Single Post"|"Carousel"|"Reel", content_idea: string, content_description: string }',
    '- update_calendar_entry (client workspace only): { entry_id: uuid, scheduled_date?, content_type?, content_idea?, content_description? }',
    '- create_task: { scope: "personal"|"client", text: string }',
    '- complete_task: { task_id: uuid, completed: boolean }',
    '- create_notebook: { scope: "personal"|"client", title: string, cover_color: "purple"|"yellow"|"orange"|"green"|"pink", content_text: string }',
    '- append_note_to_notebook: { notebook_id: uuid, heading: string, content_text: string }',
    '- create_folder (client workspace only): { name: string, color: "purple"|"yellow"|"orange"|"green"|"pink" }',
    '- update_brand_kit (client workspace only): subset of { business_description, industry, products_services, target_audience, brand_personality, tone_of_voice, brand_typography, preferred_content_styles, social_handles, website, competitors, words_to_avoid, custom_ai_instructions }',
    "RULES:",
    "- Never propose actions requiring SQL, shell commands, arbitrary code, or publishing to social media.",
    "- If in Personal workspace, do NOT propose create_calendar_entry, update_calendar_entry, create_folder, or update_brand_kit (set actions=[] and explain that a client workspace should be selected).",
    "- Keep plans concise (at most 10 actions). Return strict valid JSON only, no markdown fences.",
    existingSummary,
  ].join("\n");

  const ai = new GoogleGenAI({ apiKey });
  let rawText = "";

  try {
    const res = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
        typeof body.conversationContext === "string" && body.conversationContext.trim()
          ? `Recent chat context (reference only):\n${body.conversationContext.slice(0, 1800)}\n\nUser action request:\n${prompt}`
          : prompt,
      ],
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
      },
    });
    rawText = res.text ?? "";
  } catch {
    return NextResponse.json(
      { error: "Could not generate an action plan right now. Please try again." },
      { status: 503 }
    );
  }

  let parsed: {
    explanation?: string;
    actions?: Array<{ toolName?: unknown; summary?: unknown; payload?: unknown }>;
  };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Agent returned an invalid plan format. Please rephrase your request." },
      { status: 502 }
    );
  }

  const proposals: AgentActionProposal[] = [];
  const rawActions = Array.isArray(parsed.actions)
    ? parsed.actions.slice(0, MAX_ACTIONS_PER_PLAN)
    : [];

  for (const raw of rawActions) {
    if (!isAllowlistedTool(raw.toolName)) continue;

    // Enforce workspace isolation: client-only tools cannot run without verifiedClient
    const isClientOnly =
      raw.toolName === "create_calendar_entry" ||
      raw.toolName === "update_calendar_entry" ||
      raw.toolName === "create_folder" ||
      raw.toolName === "update_brand_kit";

    if (isClientOnly && !verifiedClient) continue;

    const payloadObj =
      raw.payload && typeof raw.payload === "object"
        ? { ...(raw.payload as Record<string, unknown>) }
        : {};

    if (raw.toolName === "create_task" || raw.toolName === "create_notebook") {
      payloadObj.scope = verifiedClient ? "client" : "personal";
    }

    const validation = validateToolPayload(raw.toolName, payloadObj);
    if (!validation.valid || !validation.sanitizedPayload) continue;

    // Detect scheduling conflicts on create_calendar_entry
    let conflictWarning: string | undefined;
    if (raw.toolName === "create_calendar_entry") {
      const targetDate = validation.sanitizedPayload.scheduled_date as string;
      const existingOnDate = existingCalendarDates.get(targetDate);
      if (existingOnDate && existingOnDate.length > 0) {
        conflictWarning = `Already scheduled on ${targetDate}: ${existingOnDate.join(", ")}`;
      }
    }

    proposals.push({
      idempotencyKey: crypto.randomUUID(),
      toolName: raw.toolName,
      summary:
        typeof raw.summary === "string" && raw.summary.trim()
          ? raw.summary.trim().slice(0, 180)
          : raw.toolName,
      targetWorkspace: verifiedClient ? verifiedClient.name : "Personal",
      clientId: verifiedClient ? verifiedClient.id : null,
      isDestructive: false,
      conflictWarning,
      payload: validation.sanitizedPayload,
      status: "pending",
      canUndo: true,
    });
  }

  return NextResponse.json({
    explanation:
      typeof parsed.explanation === "string"
        ? parsed.explanation.trim().slice(0, 500)
        : "Review the proposed actions below before approving.",
    targetWorkspace: verifiedClient ? verifiedClient.name : "Personal",
    actions: proposals,
  });
}
