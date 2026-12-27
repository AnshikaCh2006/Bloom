import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { isValidUuid } from "@/lib/ai/agentTools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { actionRecordId?: unknown };
  try {
    body = (await request.json()) as { actionRecordId?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isValidUuid(body.actionRecordId)) {
    return NextResponse.json(
      { error: "Valid actionRecordId is required for undo." },
      { status: 400 }
    );
  }

  const { data: action, error } = await supabase
    .from("ai_agent_actions")
    .select("*")
    .eq("id", body.actionRecordId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !action) {
    return NextResponse.json(
      { error: "Action record not found or access denied." },
      { status: 404 }
    );
  }

  if (action.status !== "executed") {
    return NextResponse.json(
      { error: "Only executed actions can be undone." },
      { status: 400 }
    );
  }

  try {
    if (action.tool_name === "create_calendar_entry" && action.created_record_id) {
      await supabase
        .from("content_entries")
        .delete()
        .eq("id", action.created_record_id)
        .eq("user_id", user.id);
    } else if (action.tool_name === "create_task" && action.created_record_id) {
      await supabase
        .from("tasks")
        .delete()
        .eq("id", action.created_record_id)
        .eq("user_id", user.id);
    } else if (action.tool_name === "create_notebook" && action.created_record_id) {
      await supabase
        .from("notebooks")
        .delete()
        .eq("id", action.created_record_id)
        .eq("user_id", user.id);
    } else if (action.tool_name === "create_folder" && action.created_record_id) {
      await supabase
        .from("folders")
        .delete()
        .eq("id", action.created_record_id)
        .eq("user_id", user.id);
    } else if (
      action.tool_name === "update_calendar_entry" &&
      action.previous_snapshot &&
      typeof action.previous_snapshot === "object"
    ) {
      const snap = action.previous_snapshot as {
        id: string;
        scheduled_date: string;
        content_type: "Single Post" | "Carousel" | "Reel";
        content_idea: string;
        content_description: string;
      };
      await supabase
        .from("content_entries")
        .update({
          scheduled_date: snap.scheduled_date,
          content_type: snap.content_type,
          content_idea: snap.content_idea,
          content_description: snap.content_description,
        })
        .eq("id", snap.id)
        .eq("user_id", user.id);
    } else if (
      action.tool_name === "complete_task" &&
      action.previous_snapshot &&
      typeof action.previous_snapshot === "object"
    ) {
      const snap = action.previous_snapshot as { id: string; completed: boolean };
      await supabase
        .from("tasks")
        .update({ completed: snap.completed })
        .eq("id", snap.id)
        .eq("user_id", user.id);
    } else if (
      action.tool_name === "append_note_to_notebook" &&
      action.previous_snapshot &&
      typeof action.previous_snapshot === "object"
    ) {
      const snap = action.previous_snapshot as {
        page_id: string;
        rich_content: Json;
      };
      await supabase
        .from("notebook_pages")
        .update({ rich_content: snap.rich_content })
        .eq("id", snap.page_id)
        .eq("user_id", user.id);
    } else if (
      action.tool_name === "update_brand_kit" &&
      action.client_id &&
      action.previous_snapshot &&
      typeof action.previous_snapshot === "object"
    ) {
      const snap = action.previous_snapshot as Record<string, unknown>;
      await supabase
        .from("client_brand_kits")
        .upsert(snap as never, { onConflict: "client_id" });
    } else {
      return NextResponse.json(
        { error: "This action cannot be undone automatically." },
        { status: 400 }
      );
    }

    await supabase
      .from("ai_agent_actions")
      .update({ status: "undone", result_summary: `${action.result_summary} (Undone)` })
      .eq("id", action.id)
      .eq("user_id", user.id);

    return NextResponse.json({ status: "undone" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Undo failed." },
      { status: 500 }
    );
  }
}
