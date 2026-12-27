import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  ContentTypeEnum,
  Database,
  FolderColorEnum,
  Json,
} from "@/lib/supabase/types";
import {
  isAllowlistedTool,
  isValidUuid,
  textToTiptapNodes,
  validateToolPayload,
} from "@/lib/ai/agentTools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Fast in-memory guard complementing the unique (user_id, idempotency_key) DB constraint
const inMemoryExecutedKeys = new Map<string, { resultSummary: string; actionRecordId?: string }>();

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    idempotencyKey?: unknown;
    toolName?: unknown;
    payload?: unknown;
    clientId?: unknown;
    conversationId?: unknown;
    approved?: unknown;
    confirmDestructive?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // 1. Explicit approval is MANDATORY before any write operation
  if (body.approved !== true) {
    return NextResponse.json(
      { error: "Explicit user approval is required before executing actions." },
      { status: 403 }
    );
  }

  const idempotencyKey =
    typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!idempotencyKey || idempotencyKey.length > 120) {
    return NextResponse.json(
      { error: "Valid idempotencyKey is required." },
      { status: 400 }
    );
  }

  if (!isAllowlistedTool(body.toolName)) {
    return NextResponse.json(
      { error: "Requested tool is not allowlisted." },
      { status: 400 }
    );
  }

  const toolName = body.toolName;
  const validation = validateToolPayload(toolName, body.payload);
  if (!validation.valid || !validation.sanitizedPayload) {
    return NextResponse.json(
      { error: validation.error || "Invalid tool arguments." },
      { status: 400 }
    );
  }
  const payload = validation.sanitizedPayload;

  // 2. Duplicate execution prevention (in-memory + DB unique constraint check)
  const scopedKey = `${user.id}:${idempotencyKey}`;
  const memHit = inMemoryExecutedKeys.get(scopedKey);
  if (memHit) {
    return NextResponse.json({
      status: "executed",
      duplicate: true,
      resultSummary: memHit.resultSummary,
      actionRecordId: memHit.actionRecordId,
    });
  }

  try {
    const { data: existingAction } = await supabase
      .from("ai_agent_actions")
      .select("id, status, result_summary")
      .eq("user_id", user.id)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existingAction && existingAction.status === "executed") {
      return NextResponse.json({
        status: "executed",
        duplicate: true,
        resultSummary: existingAction.result_summary,
        actionRecordId: existingAction.id,
      });
    }
  } catch {
    // Migration 0011 may not be applied yet — rely on in-memory guard cleanly
  }

  // 3. Verify client ownership if clientId is provided
  let verifiedClientId: string | null = null;
  let targetWorkspace = "Personal";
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
    verifiedClientId = ownedClient.id;
    targetWorkspace = ownedClient.name;
  }

  let createdRecordId: string | null = null;
  let previousSnapshot: Record<string, unknown> | null = null;
  let resultSummary = "";

  try {
    // 4. Execute allowlisted tool using authenticated user's Supabase client (RLS enforced)
    if (toolName === "create_calendar_entry") {
      if (!verifiedClientId) {
        return NextResponse.json(
          { error: "Client workspace required to create calendar entries." },
          { status: 400 }
        );
      }
      const { data, error } = await supabase
        .from("content_entries")
        .insert({
          user_id: user.id,
          client_id: verifiedClientId,
          scheduled_date: payload.scheduled_date as string,
          content_type: payload.content_type as ContentTypeEnum,
          content_idea: payload.content_idea as string,
          content_description: (payload.content_description as string) || "",
        })
        .select("id")
        .single();

      if (error || !data) throw new Error(error?.message || "Failed to add calendar entry.");
      createdRecordId = data.id;
      resultSummary = `Added ${payload.content_type} "${payload.content_idea}" on ${payload.scheduled_date}.`;
    } else if (toolName === "update_calendar_entry") {
      const entryId = payload.entry_id as string;
      const { data: before } = await supabase
        .from("content_entries")
        .select("id, scheduled_date, content_type, content_idea, content_description")
        .eq("id", entryId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!before) {
        return NextResponse.json(
          { error: "Calendar entry not found or access denied." },
          { status: 404 }
        );
      }
      previousSnapshot = { ...before };

      const updates: Database["public"]["Tables"]["content_entries"]["Update"] = {};
      if (typeof payload.scheduled_date === "string")
        updates.scheduled_date = payload.scheduled_date;
      if (typeof payload.content_type === "string")
        updates.content_type = payload.content_type as ContentTypeEnum;
      if (typeof payload.content_idea === "string")
        updates.content_idea = payload.content_idea;
      if (typeof payload.content_description === "string")
        updates.content_description = payload.content_description;

      const { error } = await supabase
        .from("content_entries")
        .update(updates)
        .eq("id", entryId)
        .eq("user_id", user.id);

      if (error) throw new Error(error.message);
      resultSummary = `Updated calendar entry "${payload.content_idea || before.content_idea}".`;
    } else if (toolName === "create_task") {
      const scope = verifiedClientId && payload.scope === "client" ? "client" : "personal";
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: user.id,
          scope,
          client_id: scope === "client" ? verifiedClientId : null,
          text: payload.text as string,
          completed: false,
        })
        .select("id")
        .single();

      if (error || !data) throw new Error(error?.message || "Failed to create task.");
      createdRecordId = data.id;
      resultSummary = `Created ${scope} task "${payload.text}".`;
    } else if (toolName === "complete_task") {
      const taskId = payload.task_id as string;
      const { data: before } = await supabase
        .from("tasks")
        .select("id, text, completed")
        .eq("id", taskId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!before) {
        return NextResponse.json(
          { error: "Task not found or access denied." },
          { status: 404 }
        );
      }
      previousSnapshot = { ...before };

      const { error } = await supabase
        .from("tasks")
        .update({ completed: Boolean(payload.completed) })
        .eq("id", taskId)
        .eq("user_id", user.id);

      if (error) throw new Error(error.message);
      resultSummary = `Marked task "${before.text}" as ${payload.completed ? "complete" : "incomplete"}.`;
    } else if (toolName === "create_notebook") {
      const scope = verifiedClientId && payload.scope === "client" ? "client" : "personal";
      const { data: nb, error: nbErr } = await supabase
        .from("notebooks")
        .insert({
          user_id: user.id,
          scope,
          client_id: scope === "client" ? verifiedClientId : null,
          title: payload.title as string,
          cover_color: (payload.cover_color as FolderColorEnum) || "purple",
          is_pinned: false,
          page_count: 1,
        })
        .select("id")
        .single();

      if (nbErr || !nb) throw new Error(nbErr?.message || "Failed to create notebook.");
      createdRecordId = nb.id;

      const contentText = (payload.content_text as string) || "";
      const richContent = {
        type: "doc",
        content: textToTiptapNodes("", contentText),
      };

      await supabase.from("notebook_pages").insert({
        notebook_id: nb.id,
        user_id: user.id,
        page_order: 0,
        paper_style: "plain",
        rich_content: richContent as unknown as Json,
        drawings: [] as unknown as Json,
        drawing_blocks: [] as unknown as Json,
      });

      resultSummary = `Created notebook "${payload.title}".`;
    } else if (toolName === "append_note_to_notebook") {
      const notebookId = payload.notebook_id as string;
      const { data: nb } = await supabase
        .from("notebooks")
        .select("id, title")
        .eq("id", notebookId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!nb) {
        return NextResponse.json(
          { error: "Notebook not found or access denied." },
          { status: 404 }
        );
      }

      const { data: lastPage } = await supabase
        .from("notebook_pages")
        .select("id, rich_content, version")
        .eq("notebook_id", nb.id)
        .eq("user_id", user.id)
        .order("page_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!lastPage) {
        throw new Error("Notebook has no pages to append to.");
      }
      previousSnapshot = {
        page_id: lastPage.id,
        rich_content: lastPage.rich_content,
      };

      const existingDoc =
        lastPage.rich_content && typeof lastPage.rich_content === "object"
          ? (lastPage.rich_content as { type?: string; content?: unknown[] })
          : { type: "doc", content: [] };
      const appendedNodes = textToTiptapNodes(
        (payload.heading as string) || "",
        payload.content_text as string
      );
      const nextDoc = {
        type: "doc",
        content: [...(existingDoc.content ?? []), ...appendedNodes],
      };

      // Preserves drawings, drawing_blocks, and paper_style untouched!
      const { error } = await supabase
        .from("notebook_pages")
        .update({
          rich_content: nextDoc as unknown as Json,
          version: (lastPage.version || 1) + 1,
        })
        .eq("id", lastPage.id)
        .eq("user_id", user.id);

      if (error) throw new Error(error.message);
      resultSummary = `Appended note to "${nb.title}".`;
    } else if (toolName === "create_folder") {
      if (!verifiedClientId) {
        return NextResponse.json(
          { error: "Client workspace required to create client folder." },
          { status: 400 }
        );
      }
      const { data: rootFolder } = await supabase
        .from("folders")
        .select("id")
        .eq("user_id", user.id)
        .eq("client_id", verifiedClientId)
        .eq("is_client_root", true)
        .maybeSingle();

      const { data, error } = await supabase
        .from("folders")
        .insert({
          user_id: user.id,
          client_id: verifiedClientId,
          parent_id: rootFolder?.id ?? null,
          name: payload.name as string,
          color: (payload.color as FolderColorEnum) || "yellow",
          is_client_root: false,
        })
        .select("id")
        .single();

      if (error || !data) throw new Error(error?.message || "Failed to create folder.");
      createdRecordId = data.id;
      resultSummary = `Created folder "${payload.name}" in ${targetWorkspace}.`;
    } else if (toolName === "update_brand_kit") {
      if (!verifiedClientId) {
        return NextResponse.json(
          { error: "Client workspace required to update Brand Kit." },
          { status: 400 }
        );
      }
      const { data: before } = await supabase
        .from("client_brand_kits")
        .select("*")
        .eq("client_id", verifiedClientId)
        .eq("user_id", user.id)
        .maybeSingle();

      previousSnapshot = before ? { ...before } : null;

      const { error } = await supabase.from("client_brand_kits").upsert(
        {
          client_id: verifiedClientId,
          user_id: user.id,
          ...payload,
        },
        { onConflict: "client_id" }
      );
      if (error) throw new Error(error.message);
      resultSummary = `Updated Brand Kit for ${targetWorkspace} (${Object.keys(payload).join(", ")}).`;
    }

    // 5. Persist execution audit log in `ai_agent_actions` (best-effort if migration 0011 pending)
    let actionRecordId: string | undefined;
    try {
      const { data: logged } = await supabase
        .from("ai_agent_actions")
        .upsert(
          {
            user_id: user.id,
            conversation_id:
              typeof body.conversationId === "string" && isValidUuid(body.conversationId)
                ? body.conversationId
                : null,
            client_id: verifiedClientId,
            idempotency_key: idempotencyKey,
            tool_name: toolName,
            target_workspace: targetWorkspace,
            status: "executed",
            is_destructive: false,
            payload: payload as unknown as Json,
            previous_snapshot: previousSnapshot as unknown as Json,
            created_record_id: createdRecordId,
            result_summary: resultSummary,
            executed_at: new Date().toISOString(),
          },
          { onConflict: "user_id,idempotency_key" }
        )
        .select("id")
        .single();
      actionRecordId = logged?.id;
    } catch {
      // Migration 0011 may not be executed yet
    }

    inMemoryExecutedKeys.set(scopedKey, { resultSummary, actionRecordId });

    return NextResponse.json({
      status: "executed",
      duplicate: false,
      resultSummary,
      actionRecordId,
      createdRecordId,
      canUndo: Boolean(createdRecordId || previousSnapshot),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "failed",
        error: err instanceof Error ? err.message : "Action execution failed.",
      },
      { status: 500 }
    );
  }
}
