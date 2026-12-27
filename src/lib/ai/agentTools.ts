export const ALLOWLISTED_AGENT_TOOLS = [
  "create_calendar_entry",
  "update_calendar_entry",
  "create_task",
  "complete_task",
  "create_notebook",
  "append_note_to_notebook",
  "create_folder",
  "update_brand_kit",
] as const;

export type AgentToolName = (typeof ALLOWLISTED_AGENT_TOOLS)[number];

export type AgentActionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executed"
  | "failed"
  | "undone";

export interface AgentActionProposal {
  idempotencyKey: string;
  toolName: AgentToolName;
  summary: string;
  targetWorkspace: string;
  clientId: string | null;
  isDestructive: boolean;
  conflictWarning?: string;
  payload: Record<string, unknown>;
  status: AgentActionStatus;
  resultSummary?: string;
  actionRecordId?: string;
  canUndo?: boolean;
}

export const AGENT_TOOL_LABELS: Record<AgentToolName, string> = {
  create_calendar_entry: "Add Calendar Entry",
  update_calendar_entry: "Update Calendar Entry",
  create_task: "Create Task",
  complete_task: "Toggle Task Complete",
  create_notebook: "Create Notebook",
  append_note_to_notebook: "Add Note to Notebook",
  create_folder: "Create File Folder",
  update_brand_kit: "Update Brand Kit",
};

const VALID_CONTENT_TYPES = new Set(["Single Post", "Carousel", "Reel"]);
const VALID_COLORS = new Set(["purple", "yellow", "orange", "green", "pink"]);
const ALLOWED_BRAND_KIT_FIELDS = new Set([
  "business_description",
  "industry",
  "products_services",
  "target_audience",
  "brand_personality",
  "tone_of_voice",
  "brand_typography",
  "preferred_content_styles",
  "social_handles",
  "website",
  "competitors",
  "words_to_avoid",
  "custom_ai_instructions",
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isAllowlistedTool(name: unknown): name is AgentToolName {
  return (
    typeof name === "string" &&
    (ALLOWLISTED_AGENT_TOOLS as readonly string[]).includes(name)
  );
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  sanitizedPayload?: Record<string, unknown>;
}

/**
 * Strictly validates every argument for allowlisted agent tools before execution.
 * Rejects unknown tools, invalid UUIDs, malformed dates, oversized strings, and
 * unauthorized fields.
 */
export function validateToolPayload(
  toolName: AgentToolName,
  rawPayload: unknown
): ValidationResult {
  if (!rawPayload || typeof rawPayload !== "object") {
    return { valid: false, error: "Payload must be an object." };
  }
  const p = rawPayload as Record<string, unknown>;

  if (toolName === "create_calendar_entry") {
    if (!isValidIsoDate(p.scheduled_date)) {
      return { valid: false, error: "scheduled_date must be YYYY-MM-DD." };
    }
    const contentType =
      typeof p.content_type === "string" && VALID_CONTENT_TYPES.has(p.content_type)
        ? p.content_type
        : null;
    if (!contentType) {
      return {
        valid: false,
        error: "content_type must be Single Post, Carousel, or Reel.",
      };
    }
    const idea =
      typeof p.content_idea === "string" ? p.content_idea.trim().slice(0, 140) : "";
    if (!idea) {
      return { valid: false, error: "content_idea is required." };
    }
    const desc =
      typeof p.content_description === "string"
        ? p.content_description.trim().slice(0, 2000)
        : "";
    return {
      valid: true,
      sanitizedPayload: {
        scheduled_date: p.scheduled_date,
        content_type: contentType,
        content_idea: idea,
        content_description: desc,
      },
    };
  }

  if (toolName === "update_calendar_entry") {
    if (!isValidUuid(p.entry_id)) {
      return { valid: false, error: "Valid entry_id UUID is required." };
    }
    const sanitized: Record<string, unknown> = { entry_id: p.entry_id };
    if (p.scheduled_date !== undefined) {
      if (!isValidIsoDate(p.scheduled_date)) {
        return { valid: false, error: "scheduled_date must be YYYY-MM-DD." };
      }
      sanitized.scheduled_date = p.scheduled_date;
    }
    if (p.content_type !== undefined) {
      if (
        typeof p.content_type !== "string" ||
        !VALID_CONTENT_TYPES.has(p.content_type)
      ) {
        return { valid: false, error: "Invalid content_type." };
      }
      sanitized.content_type = p.content_type;
    }
    if (typeof p.content_idea === "string" && p.content_idea.trim()) {
      sanitized.content_idea = p.content_idea.trim().slice(0, 140);
    }
    if (typeof p.content_description === "string") {
      sanitized.content_description = p.content_description.trim().slice(0, 2000);
    }
    return { valid: true, sanitizedPayload: sanitized };
  }

  if (toolName === "create_task") {
    const scope = p.scope === "client" ? "client" : "personal";
    const text = typeof p.text === "string" ? p.text.trim().slice(0, 300) : "";
    if (!text) {
      return { valid: false, error: "Task text is required." };
    }
    return { valid: true, sanitizedPayload: { scope, text } };
  }

  if (toolName === "complete_task") {
    if (!isValidUuid(p.task_id)) {
      return { valid: false, error: "Valid task_id UUID is required." };
    }
    return {
      valid: true,
      sanitizedPayload: { task_id: p.task_id, completed: Boolean(p.completed) },
    };
  }

  if (toolName === "create_notebook") {
    const scope = p.scope === "client" ? "client" : "personal";
    const title = typeof p.title === "string" ? p.title.trim().slice(0, 120) : "";
    if (!title) {
      return { valid: false, error: "Notebook title is required." };
    }
    const coverColor =
      typeof p.cover_color === "string" && VALID_COLORS.has(p.cover_color)
        ? p.cover_color
        : "purple";
    const contentText =
      typeof p.content_text === "string"
        ? p.content_text.trim().slice(0, 8000)
        : "";
    return {
      valid: true,
      sanitizedPayload: { scope, title, cover_color: coverColor, content_text: contentText },
    };
  }

  if (toolName === "append_note_to_notebook") {
    if (!isValidUuid(p.notebook_id)) {
      return { valid: false, error: "Valid notebook_id UUID is required." };
    }
    const contentText =
      typeof p.content_text === "string"
        ? p.content_text.trim().slice(0, 8000)
        : "";
    if (!contentText) {
      return { valid: false, error: "content_text is required." };
    }
    const heading =
      typeof p.heading === "string" ? p.heading.trim().slice(0, 120) : "";
    return {
      valid: true,
      sanitizedPayload: { notebook_id: p.notebook_id, heading, content_text: contentText },
    };
  }

  if (toolName === "create_folder") {
    const name = typeof p.name === "string" ? p.name.trim().slice(0, 80) : "";
    if (!name) {
      return { valid: false, error: "Folder name is required." };
    }
    const color =
      typeof p.color === "string" && VALID_COLORS.has(p.color) ? p.color : "yellow";
    return { valid: true, sanitizedPayload: { name, color } };
  }

  if (toolName === "update_brand_kit") {
    const updates: Record<string, string> = {};
    for (const [key, val] of Object.entries(p)) {
      if (!ALLOWED_BRAND_KIT_FIELDS.has(key)) continue;
      if (typeof val === "string" && val.trim()) {
        updates[key] = val.trim().slice(0, 1000);
      }
    }
    if (Object.keys(updates).length === 0) {
      return {
        valid: false,
        error: "At least one valid Brand Kit field update is required.",
      };
    }
    return { valid: true, sanitizedPayload: updates };
  }

  return { valid: false, error: `Tool "${toolName}" is not allowlisted.` };
}

/**
 * Converts plain text lines into safe Tiptap JSON paragraph/heading nodes.
 */
export function textToTiptapNodes(
  heading: string,
  contentText: string
): Array<Record<string, unknown>> {
  const nodes: Array<Record<string, unknown>> = [];
  if (heading.trim()) {
    nodes.push({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: heading.trim() }],
    });
  }
  const paragraphs = contentText.replace(/\r\n/g, "\n").split(/\n+/);
  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) continue;
    nodes.push({
      type: "paragraph",
      content: [{ type: "text", text: clean }],
    });
  }
  if (nodes.length === 0) {
    nodes.push({ type: "paragraph" });
  }
  return nodes;
}
