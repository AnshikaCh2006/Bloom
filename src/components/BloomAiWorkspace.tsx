"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Archive,
  ArchiveRestore,
  ArrowUp,
  Camera,
  Check,
  Clapperboard,
  Copy,
  FileEdit,
  FileText,
  FlaskConical,
  FolderOpen,
  Globe,
  Hash,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  MoreVertical,
  PanelLeft,
  Paperclip,
  Pencil,
  PenLine,
  Pin,
  RefreshCw,
  RotateCcw,
  Search,
  Sheet,
  Sparkles,
  Square,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { BloomLogo } from "./BloomLogo";
import { AiMarkdown } from "./AiMarkdown";
import { AiActionPlanCard } from "./AiActionPlanCard";
import { AiReadAloudButton } from "./AiReadAloudButton";

const AiCreativeEditor = dynamic(
  () =>
    import("./AiCreativeEditor").then((mod) => ({
      default: mod.AiCreativeEditor,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 z-50 md:static md:w-[46%] md:min-w-[340px] md:border-l border-[#EAE7F2] bg-white flex items-center justify-center p-6 text-[#656077]">
        <Loader2 className="w-5 h-5 text-[#7547F5] animate-spin mr-2" />
        <span className="text-[16px] font-semibold">Loading Creative Editor…</span>
      </div>
    ),
  }
);
import {
  AiLibraryPickerModal,
  type LibraryPickedFile,
} from "./AiLibraryPickerModal";
import { Modal } from "./Modal";
import { useBloom } from "@/context/BloomContext";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { AiResponseStatusEnum, Json } from "@/lib/supabase/types";
import type { WebCitation } from "@/lib/ai/webSearch";
import type { AgentActionProposal } from "@/lib/ai/agentTools";
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  formatBytes,
  inferMimeType,
  isImageMime,
  isSupportedAttachmentMime,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  type AttachmentPayload,
} from "@/lib/ai/attachments";
import {
  extractPdfTextWithPages,
  fileToBase64,
} from "@/lib/ai/pdfExtractClient";

interface ComposerAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sourceType: "upload" | "library";
  libraryFileId?: string;
  file?: File;
  previewUrl?: string;
  base64Data?: string;
  extractedText?: string;
  processing?: boolean;
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AiConversation {
  id: string;
  userId: string;
  clientId: string | null;
  title: string;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  sources?: string[];
  citations?: WebCitation[];
  searchNotice?: string;
  actionPlan?: {
    explanation: string;
    targetWorkspace: string;
    actions: AgentActionProposal[];
  };
  status?: AiResponseStatusEnum;
  error?: string;
  persisted?: boolean;
}

interface QuickAction {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    style?: React.CSSProperties;
  }>;
  bg: string;
  border: string;
  iconBg: string;
  iconColor: string;
  prompt: (clientName: string | null) => string;
}

const MAX_CONTEXT_MESSAGES = 12;

const QUICK_ACTIONS: QuickAction[] = [
  {
    id: "caption",
    label: "Write a caption",
    description: "Draft scroll-stopping social copy",
    icon: PenLine,
    bg: "#FFFFFF",
    border: "#FFD4E5",
    iconBg: "#FF85B3",
    iconColor: "#14121d",
    prompt: (client) =>
      `Write 3 engaging Instagram caption options${client ? ` for ${client}` : ""} about [topic]. Keep the tone warm, concise, and include a clear call to action.`,
  },
  {
    id: "reel-script",
    label: "Generate a reel script",
    description: "Hook, scenes, and CTA outline",
    icon: Clapperboard,
    bg: "#FFFFFF",
    border: "#DDD3FC",
    iconBg: "#7547F5",
    iconColor: "#FFFFFF",
    prompt: (client) =>
      `Create a 30-second Instagram Reel script${client ? ` for ${client}` : ""} about [topic]. Include a strong opening hook, scene-by-scene cues, on-screen text, and a CTA.`,
  },
  {
    id: "brainstorm",
    label: "Brainstorm ideas",
    description: "Fresh content angles and hooks",
    icon: Lightbulb,
    bg: "#FFFFFF",
    border: "#FCEBB0",
    iconBg: "#FFD84D",
    iconColor: "#14121d",
    prompt: (client) =>
      `Brainstorm 10 creative content ideas${client ? ` for ${client}` : ""} split across Single Posts, Carousels, and Reels targeting [audience].`,
  },
  {
    id: "hashtags",
    label: "Generate hashtags",
    description: "Balanced niche and reach tags",
    icon: Hash,
    bg: "#FFFFFF",
    border: "#DCF0B4",
    iconBg: "#B9E85B",
    iconColor: "#14121d",
    prompt: (client) =>
      `Generate a balanced set of 15 relevant Instagram hashtags${client ? ` for ${client}` : ""} for a post about [topic], grouped by niche, mid-size, and broad reach.`,
  },
  {
    id: "trends",
    label: "Research trends",
    description: "Explore current formats and audio",
    icon: TrendingUp,
    bg: "#FFFFFF",
    border: "#FFD1C7",
    iconBg: "#FF684A",
    iconColor: "#FFFFFF",
    prompt: (client) =>
      `Suggest current social media formats and trend angles${client ? ` for ${client}` : ""} in the [industry/niche] space that we can adapt authentically this month.`,
  },
  {
    id: "campaign",
    label: "Plan a campaign",
    description: "Outline goals, phases, and posts",
    icon: Target,
    bg: "#FFFFFF",
    border: "#DDD3FC",
    iconBg: "#F4F0FE",
    iconColor: "#7547F5",
    prompt: (client) =>
      `Plan a 2-week social media launch campaign${client ? ` for ${client}` : ""} promoting [offer/product]. Include key messaging pillars, post schedule, and KPIs to track.`,
  },
];

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function deriveConversationTitle(firstPrompt: string): string {
  const cleaned = firstPrompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  if (cleaned.length <= 48) return cleaned;
  const sliced = cleaned.slice(0, 48);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function sortConversations(list: AiConversation[]): AiConversation[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function formatConversationDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function isMissingTableError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("ai_conversations") ||
    lower.includes("ai_messages") ||
    lower.includes("relation") && lower.includes("does not exist")
  );
}

export function BloomAiWorkspace() {
  const { state } = useBloom();
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [selectedWorkspace, setSelectedWorkspace] = useState<string>("general");
  const [useWorkspaceContext, setUseWorkspaceContext] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [promptText, setPromptText] = useState("");

  // Supabase-synced conversations & active conversation state
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [syncState, setSyncState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Rename & Delete confirmation modals
  const [renamingConv, setRenamingConv] = useState<AiConversation | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deletingConv, setDeletingConv] = useState<AiConversation | null>(null);
  const [mutatingConv, setMutatingConv] = useState(false);

  // Messages for the active conversation
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Phase 5: Attachments & Drag-and-Drop
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);

  // Phase 5: Voice Input (Speech-to-Text)
  const [isListening, setIsListening] = useState(false);
  const [speechLang, setSpeechLang] = useState<"en-IN" | "hi-IN" | "en-US">("en-IN");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Phase 6: Web Search & Research Mode
  const [searchMode, setSearchMode] = useState<"auto" | "web" | "research">("auto");
  // Phase 7: Multi-step Agent Plan state
  const [planningAction, setPlanningAction] = useState(false);
  // Phase 8: Split-screen Creative Editor state
  const [editorDoc, setEditorDoc] = useState<{
    title: string;
    markdown: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sendingLockRef = useRef(false);
  const historyListRef = useRef<HTMLDivElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const deviceFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedClient = useMemo(() => {
    if (selectedWorkspace === "general") return null;
    return state.clients.find((c) => c.id === selectedWorkspace) ?? null;
  }, [selectedWorkspace, state.clients]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  // Load conversations from Supabase
  const loadConversations = useCallback(async () => {
    if (!supabase) {
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    setHistoryError(null);

    const { data, error } = await supabase
      .from("ai_conversations")
      .select(
        "id, user_id, client_id, title, is_pinned, is_archived, created_at, updated_at"
      )
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) {
      setHistoryError(
        isMissingTableError(error.message)
          ? "Run supabase/migrations/0007_bloom_ai_history.sql in Supabase SQL Editor to enable saved chat history."
          : error.message
      );
      setConversations([]);
      setLoadingHistory(false);
      return;
    }

    setConversations(
      sortConversations(
        (data ?? []).map((row) => ({
          id: row.id,
          userId: row.user_id,
          clientId: row.client_id,
          title: row.title,
          isPinned: row.is_pinned,
          isArchived: row.is_archived,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }))
      )
    );
    setLoadingHistory(false);
  }, [supabase]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Close row dropdown menu on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        historyListRef.current &&
        !historyListRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  // Auto-expand textarea height up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(180, Math.max(48, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [promptText]);

  // Keep latest streamed content in view
  useEffect(() => {
    if (messages.length === 0) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming]);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStopGenerating = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    sendingLockRef.current = false;
    setIsStreaming(false);
  };

  const handleOpenConversation = async (conv: AiConversation) => {
    handleStopGenerating();
    setOpenMenuId(null);
    setMobileHistoryOpen(false);
    setActiveConversationId(conv.id);
    setSelectedWorkspace(conv.clientId ?? "general");
    setPromptText("");

    if (!supabase) return;
    setLoadingMessages(true);

    const { data, error } = await supabase
      .from("ai_messages")
      .select("id, role, content, model, response_status, citations, created_at")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: true });

    if (error) {
      setSyncState("error");
      setHistoryError(error.message);
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    setMessages(
      (data ?? []).map((row) => ({
        id: row.id,
        role: row.role,
        content: row.content,
        model: row.model ?? undefined,
        citations: Array.isArray(row.citations)
          ? (row.citations as unknown as WebCitation[])
          : undefined,
        status: row.response_status,
        error:
          row.response_status === "error"
            ? row.content || "Previous response failed. Click Retry to try again."
            : undefined,
        persisted: true,
      }))
    );
    setLoadingMessages(false);
  };

  const handleNewChat = () => {
    handleStopGenerating();
    setActiveConversationId(null);
    setMessages([]);
    setPromptText("");
    setMobileHistoryOpen(false);
    setOpenMenuId(null);
    textareaRef.current?.focus();
  };

  const handleWorkspaceChange = (nextWorkspace: string) => {
    if (nextWorkspace === selectedWorkspace) return;
    setSelectedWorkspace(nextWorkspace);
    // Keep client and General AI conversations strictly separated
    if (activeConversationId) {
      handleNewChat();
    }
  };

  const handleQuickAction = (action: QuickAction) => {
    const starter = action.prompt(selectedClient?.name ?? null);
    setPromptText(starter);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      const len = starter.length;
      textareaRef.current?.setSelectionRange(len, len);
    });
  };

  // Persist helper: create conversation on first turn
  const ensureConversation = async (
    firstPrompt: string
  ): Promise<string | null> => {
    if (activeConversationId) return activeConversationId;
    if (!supabase || historyError) return null;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    setSyncState("saving");
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({
        user_id: user.id,
        client_id: selectedClient?.id ?? null,
        title: deriveConversationTitle(firstPrompt),
        is_pinned: false,
        is_archived: false,
      })
      .select(
        "id, user_id, client_id, title, is_pinned, is_archived, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      setSyncState("error");
      return null;
    }

    const created: AiConversation = {
      id: data.id,
      userId: data.user_id,
      clientId: data.client_id,
      title: data.title,
      isPinned: data.is_pinned,
      isArchived: data.is_archived,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    setActiveConversationId(created.id);
    setConversations((prev) => sortConversations([created, ...prev]));
    return created.id;
  };

  const persistUserMessage = async (
    conversationId: string,
    content: string
  ): Promise<string | null> => {
    if (!supabase) return null;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "user",
        content,
        response_status: "completed",
      })
      .select("id")
      .single();

    if (error || !data) {
      setSyncState("error");
      return null;
    }

    // Touch conversation updated_at
    const nowIso = new Date().toISOString();
    await supabase
      .from("ai_conversations")
      .update({ updated_at: nowIso })
      .eq("id", conversationId);

    setConversations((prev) =>
      sortConversations(
        prev.map((c) =>
          c.id === conversationId ? { ...c, updatedAt: nowIso } : c
        )
      )
    );
    return data.id;
  };

  const persistAssistantMessage = async (
    conversationId: string,
    existingPersistedId: string | null,
    content: string,
    model: string | undefined,
    status: AiResponseStatusEnum,
    citations?: WebCitation[]
  ): Promise<string | null> => {
    if (!supabase) return null;

    setSyncState("saving");
    const citationsJson = (citations ?? []) as unknown as Json;
    if (existingPersistedId) {
      // Update existing row on retry/regenerate so duplicates are never created
      const { error } = await supabase
        .from("ai_messages")
        .update({
          content,
          model: model ?? null,
          response_status: status,
          citations: citationsJson,
        })
        .eq("id", existingPersistedId);

      if (error) {
        setSyncState("error");
        return existingPersistedId;
      }
      setSyncState("saved");
      return existingPersistedId;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSyncState("error");
      return null;
    }

    const { data, error } = await supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content,
        model: model ?? null,
        response_status: status,
        citations: citationsJson,
      })
      .select("id")
      .single();

    if (error || !data) {
      setSyncState("error");
      return null;
    }

    const nowIso = new Date().toISOString();
    await supabase
      .from("ai_conversations")
      .update({ updated_at: nowIso })
      .eq("id", conversationId);

    setConversations((prev) =>
      sortConversations(
        prev.map((c) =>
          c.id === conversationId ? { ...c, updatedAt: nowIso } : c
        )
      )
    );
    setSyncState("saved");
    return data.id;
  };

  const streamCompletion = async (
    historyForApi: ChatMessage[],
    conversationId: string | null,
    replaceAssistantTarget?: { id: string; persisted: boolean },
    attachmentPayloads?: AttachmentPayload[]
  ) => {
    if (sendingLockRef.current) return;
    sendingLockRef.current = true;
    setIsStreaming(true);

    const assistantId = replaceAssistantTarget?.id ?? makeId("assistant");
    const existingPersistedId = replaceAssistantTarget?.persisted
      ? replaceAssistantTarget.id
      : null;

    setMessages([
      ...historyForApi,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        persisted: Boolean(existingPersistedId),
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = "";
    let modelUsed: string | undefined;

    try {
      const apiMessages = historyForApi
        .filter((m) => !m.error && m.content.trim())
        .slice(-MAX_CONTEXT_MESSAGES)
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          clientId: selectedClient?.id ?? null,
          useWorkspaceContext: Boolean(selectedClient && useWorkspaceContext),
          currentConversationId: conversationId,
          searchMode,
          attachments:
            attachmentPayloads && attachmentPayloads.length > 0
              ? attachmentPayloads
              : undefined,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMsg = `Request failed (${response.status}). Please try again.`;
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) errorMsg = data.error;
        } catch {
          // Keep fallback message
        }

        let persistedId = existingPersistedId;
        if (conversationId) {
          persistedId = await persistAssistantMessage(
            conversationId,
            existingPersistedId,
            errorMsg,
            undefined,
            "error"
          );
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  id: persistedId ?? assistantId,
                  content: "",
                  status: "error",
                  error: errorMsg,
                  persisted: Boolean(persistedId),
                }
              : m
          )
        );
        return;
      }

      modelUsed = response.headers.get("X-Bloom-AI-Model") ?? undefined;
      const rawSources = response.headers.get("X-Bloom-AI-Sources") ?? "";
      const usedSources = rawSources
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      let citations: WebCitation[] = [];
      const rawCitations = response.headers.get("X-Bloom-AI-Citations");
      if (rawCitations) {
        try {
          citations = JSON.parse(decodeURIComponent(rawCitations)) as WebCitation[];
        } catch {
          citations = [];
        }
      }
      const rawSearchNotice = response.headers.get("X-Bloom-AI-Search-Notice");
      const searchNotice = rawSearchNotice
        ? decodeURIComponent(rawSearchNotice)
        : undefined;
      const reader = response.body?.getReader();
      if (!reader) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  status: "error",
                  error: "Streaming response was unavailable.",
                }
              : m
          )
        );
        return;
      }

      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          accumulated += decoder.decode(value, { stream: true });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: accumulated,
                    model: modelUsed,
                    sources: usedSources,
                    citations,
                    searchNotice,
                  }
                : m
            )
          );
        }
      }
      accumulated += decoder.decode();

      const finalStatus: AiResponseStatusEnum = accumulated.trim()
        ? "completed"
        : "error";
      let persistedId = existingPersistedId;
      if (conversationId && accumulated.trim()) {
        persistedId = await persistAssistantMessage(
          conversationId,
          existingPersistedId,
          accumulated,
          modelUsed,
          finalStatus,
          citations
        );
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                id: persistedId ?? assistantId,
                content: accumulated,
                model: modelUsed,
                sources: usedSources,
                citations,
                searchNotice,
                status: finalStatus,
                error: accumulated.trim()
                  ? undefined
                  : "No response received. Please try again.",
                persisted: Boolean(persistedId),
              }
            : m
        )
      );
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        if (accumulated.trim() && conversationId) {
          const persistedId = await persistAssistantMessage(
            conversationId,
            existingPersistedId,
            accumulated,
            modelUsed,
            "stopped"
          );
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    id: persistedId ?? assistantId,
                    content: accumulated,
                    model: modelUsed,
                    status: "stopped",
                    persisted: Boolean(persistedId),
                  }
                : m
            )
          );
        } else {
          setMessages((prev) =>
            prev.filter((m) => !(m.id === assistantId && !m.content.trim()))
          );
        }
        return;
      }

      const netErr =
        "Network error while contacting Bloom AI. Check your connection and retry.";
      let persistedId = existingPersistedId;
      if (conversationId) {
        persistedId = await persistAssistantMessage(
          conversationId,
          existingPersistedId,
          accumulated.trim() ? accumulated : netErr,
          modelUsed,
          accumulated.trim() ? "stopped" : "error"
        );
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                id: persistedId ?? assistantId,
                status: "error",
                error: netErr,
                persisted: Boolean(persistedId),
              }
            : m
        )
      );
    } finally {
      abortRef.current = null;
      sendingLockRef.current = false;
      setIsStreaming(false);
    }
  };

  // Process uploaded device/image/camera files
  const processIncomingFiles = async (fileList: FileList | File[]) => {
    setAttachMenuOpen(false);
    setPhaseNotice(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS_PER_MESSAGE - attachments.length;
    if (remainingSlots <= 0) {
      setPhaseNotice(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message.`);
      return;
    }

    const batch = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      setPhaseNotice(`Only the first ${remainingSlots} file(s) were added (max ${MAX_ATTACHMENTS_PER_MESSAGE}).`);
    }

    for (const file of batch) {
      const mimeType = inferMimeType(file.name, file.type);
      if (!isSupportedAttachmentMime(mimeType)) {
        setPhaseNotice(
          `Unsupported file "${file.name}". Allowed: JPG, PNG, WEBP, PDF, DOCX, XLSX, CSV, TXT.`
        );
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setPhaseNotice(`"${file.name}" exceeds the 15 MB limit.`);
        continue;
      }

      const id = makeId("att");
      const previewUrl = isImageMime(mimeType)
        ? URL.createObjectURL(file)
        : undefined;

      setAttachments((prev) => [
        ...prev,
        {
          id,
          name: file.name,
          mimeType,
          size: file.size,
          sourceType: "upload",
          file,
          previewUrl,
          processing: true,
        },
      ]);

      try {
        const base64Data = await fileToBase64(file);
        let extractedText = "";
        if (mimeType === "application/pdf") {
          const buf = await file.arrayBuffer();
          extractedText = await extractPdfTextWithPages(buf);
        }
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === id
              ? { ...a, base64Data, extractedText, processing: false }
              : a
          )
        );
      } catch {
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === id
              ? { ...a, processing: false, error: "Failed to read file." }
              : a
          )
        );
      }
    }
  };

  const handleLibraryFilePicked = (file: LibraryPickedFile) => {
    setPhaseNotice(null);
    if (attachments.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      setPhaseNotice(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message.`);
      return;
    }
    if (attachments.some((a) => a.libraryFileId === file.id)) return;
    setAttachments((prev) => [
      ...prev,
      {
        id: makeId("lib"),
        name: file.name,
        mimeType: file.mimeType,
        size: file.size,
        sourceType: "library",
        libraryFileId: file.id,
        processing: false,
      },
    ]);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  // Persist device attachments to private `ai-attachments` storage bucket
  const persistUploadedAttachments = async (
    convId: string,
    sentAttachments: ComposerAttachment[]
  ) => {
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    for (const att of sentAttachments) {
      try {
        if (att.sourceType === "upload" && att.file) {
          const safeName = att.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
          const storagePath = `${user.id}/${convId}/${Date.now()}_${safeName}`;
          const { error: upErr } = await supabase.storage
            .from("ai-attachments")
            .upload(storagePath, att.file, { contentType: att.mimeType });
          if (!upErr) {
            await supabase.from("ai_attachments").insert({
              user_id: user.id,
              conversation_id: convId,
              client_id: selectedClient?.id ?? null,
              file_name: att.name,
              mime_type: att.mimeType,
              file_size: att.size,
              storage_path: storagePath,
              source_type: "upload",
              extracted_summary: (att.extractedText ?? "").slice(0, 500),
            });
          }
        } else if (att.sourceType === "library" && att.libraryFileId) {
          await supabase.from("ai_attachments").insert({
            user_id: user.id,
            conversation_id: convId,
            client_id: selectedClient?.id ?? null,
            file_name: att.name,
            mime_type: att.mimeType,
            file_size: att.size,
            storage_path: `library:${att.libraryFileId}`,
            source_type: "library",
          });
        }
      } catch {
        // Migration 0009 may not be applied yet — degrade gracefully
      }
    }
  };

  // Voice Input using free browser / WebView SpeechRecognition API
  const toggleVoiceInput = () => {
    setPhaseNotice(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setPhaseNotice(
        "Voice input is not supported on this browser or device. Try Chrome on desktop or Android."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (event) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            transcript += event.results[i][0].transcript;
          }
        }
        const clean = transcript.trim();
        if (clean) {
          setPromptText((prev) => (prev ? `${prev} ${clean}` : clean));
          textareaRef.current?.focus();
        }
      };
      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed") {
          setPhaseNotice(
            "Microphone permission denied. Allow microphone access in your browser or Android settings."
          );
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setPhaseNotice(`Voice input error: ${event.error}`);
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setPhaseNotice("Could not start microphone recognition.");
    }
  };

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!attachMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [attachMenuOpen]);

  const handleSend = async () => {
    const readyAttachments = attachments.filter((a) => !a.processing && !a.error);
    const hasProcessing = attachments.some((a) => a.processing);
    if (hasProcessing) {
      setPhaseNotice("Please wait for attachments to finish processing.");
      return;
    }

    const clean = promptText.trim();
    const effectivePrompt =
      clean ||
      (readyAttachments.length > 0
        ? `Please analyze the attached file${readyAttachments.length > 1 ? "s" : ""}: ${readyAttachments.map((a) => a.name).join(", ")}.`
        : "");

    if (!effectivePrompt || isStreaming || sendingLockRef.current) return;

    const payloads: AttachmentPayload[] = readyAttachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
      base64Data: a.base64Data,
      extractedText: a.extractedText,
      libraryFileId: a.libraryFileId,
    }));

    const attachedNamesLabel =
      readyAttachments.length > 0
        ? `\n\n[Attached: ${readyAttachments.map((a) => a.name).join(", ")}]`
        : "";

    setPromptText("");
    setAttachments((prev) => {
      for (const a of prev) {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      }
      return [];
    });
    setPhaseNotice(null);

    const tempUserId = makeId("user");
    const userMsg: ChatMessage = {
      id: tempUserId,
      role: "user",
      content: `${effectivePrompt}${attachedNamesLabel}`,
      status: "completed",
      persisted: false,
    };

    const nextHistory = [...messages.filter((m) => !m.error), userMsg];
    setMessages(nextHistory);

    const convId = await ensureConversation(effectivePrompt);
    if (convId) {
      const savedUserId = await persistUserMessage(convId, userMsg.content);
      if (savedUserId) {
        userMsg.id = savedUserId;
        userMsg.persisted = true;
      }
      if (readyAttachments.length > 0) {
        void persistUploadedAttachments(convId, readyAttachments);
      }
    }

    void streamCompletion(nextHistory, convId, undefined, payloads);
  };

  const handleRegenerate = (assistantIndex: number) => {
    if (isStreaming || sendingLockRef.current) return;
    const targetMsg = messages[assistantIndex];
    const historyUpToUser = messages
      .slice(0, assistantIndex)
      .filter((m) => !m.error && m.content.trim());

    if (
      historyUpToUser.length === 0 ||
      historyUpToUser[historyUpToUser.length - 1].role !== "user"
    ) {
      return;
    }

    void streamCompletion(
      historyUpToUser,
      activeConversationId,
      targetMsg
        ? { id: targetMsg.id, persisted: Boolean(targetMsg.persisted) }
        : undefined
    );
  };

  const handlePlanActions = async () => {
    const clean = promptText.trim();
    if (!clean || planningAction || isStreaming || sendingLockRef.current) return;

    setPlanningAction(true);
    setPhaseNotice(null);
    setPromptText("");

    const userMsg: ChatMessage = {
      id: makeId("user"),
      role: "user",
      content: clean,
      status: "completed",
      persisted: false,
    };
    const planMsgId = makeId("plan");
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: planMsgId, role: "assistant", content: "" },
    ]);

    try {
      const recentContext = messages
        .slice(-4)
        .filter((m) => m.content.trim())
        .map((m) => `${m.role}: ${m.content.slice(0, 400)}`)
        .join("\n");

      const res = await fetch("/api/ai/agent/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: clean,
          clientId: selectedClient?.id ?? null,
          conversationContext: recentContext || undefined,
        }),
      });
      const data = (await res.json()) as {
        explanation?: string;
        targetWorkspace?: string;
        actions?: AgentActionProposal[];
        error?: string;
      };

      if (!res.ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === planMsgId
              ? { ...m, error: data.error || "Could not create action plan." }
              : m
          )
        );
        return;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === planMsgId
            ? {
                ...m,
                content: data.explanation || "Review proposed actions below.",
                actionPlan: {
                  explanation: data.explanation || "Review proposed actions below.",
                  targetWorkspace:
                    data.targetWorkspace || selectedClient?.name || "Personal",
                  actions: data.actions ?? [],
                },
              }
            : m
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === planMsgId
            ? { ...m, error: "Network error while generating action plan." }
            : m
        )
      );
    } finally {
      setPlanningAction(false);
    }
  };

  const handleCopyMessage = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Conversation actions: Rename, Pin/Unpin, Archive/Restore, Delete
  const handleTogglePin = async (conv: AiConversation) => {
    setOpenMenuId(null);
    if (!supabase) return;
    const { data, error } = await supabase
      .from("ai_conversations")
      .update({ is_pinned: !conv.isPinned })
      .eq("id", conv.id)
      .select("id, is_pinned, updated_at")
      .single();

    if (!error && data) {
      setConversations((prev) =>
        sortConversations(
          prev.map((c) =>
            c.id === data.id
              ? { ...c, isPinned: data.is_pinned, updatedAt: data.updated_at }
              : c
          )
        )
      );
    }
  };

  const handleToggleArchive = async (conv: AiConversation) => {
    setOpenMenuId(null);
    if (!supabase) return;
    const nextArchived = !conv.isArchived;
    const { data, error } = await supabase
      .from("ai_conversations")
      .update({ is_archived: nextArchived, is_pinned: nextArchived ? false : conv.isPinned })
      .eq("id", conv.id)
      .select("id, is_archived, is_pinned, updated_at")
      .single();

    if (!error && data) {
      setConversations((prev) =>
        sortConversations(
          prev.map((c) =>
            c.id === data.id
              ? {
                  ...c,
                  isArchived: data.is_archived,
                  isPinned: data.is_pinned,
                  updatedAt: data.updated_at,
                }
              : c
          )
        )
      );
      if (activeConversationId === conv.id && nextArchived && !showArchived) {
        handleNewChat();
      }
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = renameDraft.trim();
    if (!clean || !renamingConv || !supabase || mutatingConv) return;

    setMutatingConv(true);
    try {
      const { data, error } = await supabase
        .from("ai_conversations")
        .update({ title: clean })
        .eq("id", renamingConv.id)
        .select("id, title, updated_at")
        .single();

      if (!error && data) {
        setConversations((prev) =>
          sortConversations(
            prev.map((c) =>
              c.id === data.id
                ? { ...c, title: data.title, updatedAt: data.updated_at }
                : c
            )
          )
        );
        setRenamingConv(null);
      }
    } finally {
      setMutatingConv(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingConv || !supabase || mutatingConv) return;
    setMutatingConv(true);
    try {
      const { error } = await supabase
        .from("ai_conversations")
        .delete()
        .eq("id", deletingConv.id);

      if (!error) {
        setConversations((prev) =>
          prev.filter((c) => c.id !== deletingConv.id)
        );
        if (activeConversationId === deletingConv.id) {
          handleNewChat();
        }
        setDeletingConv(null);
      }
    } finally {
      setMutatingConv(false);
    }
  };

  // Group history into General AI and individual client folders
  const groupedHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const visible = conversations.filter((c) => {
      if (c.isArchived !== showArchived) return false;
      if (q && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });

    const general = visible.filter((c) => c.clientId === null);
    const byClient = new Map<string, AiConversation[]>();

    for (const conv of visible) {
      if (!conv.clientId) continue;
      const list = byClient.get(conv.clientId) ?? [];
      list.push(conv);
      byClient.set(conv.clientId, list);
    }

    const clientGroups = state.clients
      .map((client) => ({
        client,
        items: sortConversations(byClient.get(client.id) ?? []),
      }))
      .filter((g) => g.items.length > 0);

    return {
      general: sortConversations(general),
      clientGroups,
      totalCount: visible.length,
    };
  }, [conversations, searchQuery, showArchived, state.clients]);

  const archivedCount = useMemo(
    () => conversations.filter((c) => c.isArchived).length,
    [conversations]
  );

  const renderConversationRow = (conv: AiConversation, onCloseMobile?: () => void) => {
    const isActive = conv.id === activeConversationId;
    const isMenuOpen = openMenuId === conv.id;

    return (
      <div
        key={conv.id}
        className={`relative group flex items-center gap-1.5 rounded-[11px] px-2.5 py-2 border transition-colors ${
          isActive
            ? "bg-[#F4F0FE] border-[#DDD3FC] text-[#14121d]"
            : "bg-white border-transparent hover:bg-[#F9F8FC] text-[#14121d]"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            void handleOpenConversation(conv);
            onCloseMobile?.();
          }}
          className="flex-1 min-w-0 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {conv.isPinned && (
              <Pin
                className="w-3 h-3 text-[#7547F5] shrink-0 fill-[#7547F5]"
                strokeWidth={2.2}
                aria-label="Pinned"
              />
            )}
            <span className="text-[15px] font-bold truncate leading-tight">
              {conv.title}
            </span>
          </div>
          <span className="block text-[12px] font-medium text-[#656077] mt-0.5">
            {formatConversationDate(conv.updatedAt)}
          </span>
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenuId(isMenuOpen ? null : conv.id);
            }}
            aria-label={`Options for ${conv.title}`}
            className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#656077] hover:bg-white hover:text-[#14121d] cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" strokeWidth={2} />
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-8 z-40 w-40 rounded-[12px] border-2 border-[#EAE7F2] bg-white p-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null);
                  setRenamingConv(conv);
                  setRenameDraft(conv.title);
                }}
                className="w-full flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#656077]" />
                Rename
              </button>
              {!conv.isArchived && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleTogglePin(conv)}
                  className="w-full flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 text-[#7547F5]" />
                  {conv.isPinned ? "Unpin" : "Pin"}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => handleToggleArchive(conv)}
                className="w-full flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
              >
                {conv.isArchived ? (
                  <>
                    <ArchiveRestore className="w-3.5 h-3.5 text-[#568808]" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5 text-[#656077]" />
                    Archive
                  </>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null);
                  setDeletingConv(conv);
                }}
                className="w-full flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] font-bold text-[#FF684A] hover:bg-[#FFF1EE] text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#FF684A]" />
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHistoryContent = (onCloseMobile?: () => void) => (
    <div className="flex flex-col h-full bg-white" ref={historyListRef}>
      <div className="p-3.5 border-b border-[#EAE7F2] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              handleNewChat();
              onCloseMobile?.();
            }}
            className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" strokeWidth={2.2} />
            New Chat
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close chat history"
              className="w-10 h-10 rounded-[12px] border border-[#EAE7F2] flex items-center justify-center text-[#656077] hover:text-[#14121d] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={2.2} />
            </button>
          )}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-[#9892AC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={2}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search chats"
            className="w-full h-9 rounded-[11px] border border-[#EAE7F2] bg-white pl-9 pr-3 text-[15px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        {/* Active vs Archived toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-[#EAE7F2] p-0.5 bg-[#FAF9FE]">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`h-7 rounded-[8px] text-[13px] font-bold cursor-pointer transition-colors ${
              !showArchived
                ? "bg-white text-[#14121d] border border-[#EAE7F2]"
                : "text-[#656077]"
            }`}
          >
            Active
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`h-7 rounded-[8px] text-[13px] font-bold cursor-pointer transition-colors ${
              showArchived
                ? "bg-white text-[#14121d] border border-[#EAE7F2]"
                : "text-[#656077]"
            }`}
          >
            Archived{archivedCount > 0 ? ` (${archivedCount})` : ""}
          </button>
        </div>
      </div>

      {/* Grouped History List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
        {loadingHistory ? (
          <div className="space-y-2 p-1">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-12 rounded-[11px] bg-[#FAF9FE] border border-[#EAE7F2] animate-pulse"
              />
            ))}
          </div>
        ) : historyError ? (
          <div className="p-3 rounded-[14px] border border-[#FCEBB0] bg-[#FFFBE6] text-[14px] font-medium text-[#14121d] space-y-2">
            <p className="font-bold">History sync unavailable</p>
            <p className="text-[#656077] leading-snug">{historyError}</p>
            <button
              type="button"
              onClick={() => void loadConversations()}
              className="text-[13px] font-bold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : groupedHistory.totalCount === 0 ? (
          <div className="py-10 px-3 flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-[13px] bg-[#F4F0FE] text-[#7547F5] flex items-center justify-center mb-2.5">
              <Sparkles className="w-4 h-4" strokeWidth={2} />
            </div>
            <p className="text-[16px] font-bold text-[#14121d]">
              {showArchived ? "No archived chats" : "No conversations yet"}
            </p>
            <p className="text-[14px] font-normal text-[#656077] mt-1 leading-snug">
              {searchQuery.trim()
                ? "Try a different search term."
                : showArchived
                  ? "Archived conversations appear here."
                  : "Send a message to start a saved chat."}
            </p>
          </div>
        ) : (
          <>
            {/* General AI group */}
            {groupedHistory.general.length > 0 && (
              <div className="space-y-1">
                <p className="px-2 pb-1 text-[12px] font-bold uppercase tracking-wider text-[#656077] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#7547F5]" />
                  General AI
                </p>
                {groupedHistory.general.map((c) =>
                  renderConversationRow(c, onCloseMobile)
                )}
              </div>
            )}

            {/* Client folders */}
            {groupedHistory.clientGroups.map(({ client, items }) => (
              <div key={client.id} className="space-y-1">
                <p className="px-2 pb-1 text-[12px] font-bold uppercase tracking-wider text-[#656077] flex items-center gap-1.5 truncate">
                  <FolderOpen className="w-3.5 h-3.5 text-[#FF684A] shrink-0" />
                  <span className="truncate">{client.name}</span>
                </p>
                {items.map((c) => renderConversationRow(c, onCloseMobile))}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );

  const renderSyncPill = () => {
    if (syncState === "saving") {
      return (
        <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#7547F5]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Saving
        </span>
      );
    }
    if (syncState === "error") {
      return (
        <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#FF684A]">
          Sync error
        </span>
      );
    }
    if (activeConversation && syncState === "saved") {
      return (
        <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#568808]">
          <Check className="w-3.5 h-3.5" />
          Saved
        </span>
      );
    }
    return null;
  };

  return (
    <div className="relative flex rounded-[22px] border-2 border-[#DDD3FC] bg-white overflow-hidden h-[calc(100dvh-184px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:h-[calc(100dvh-72px)] min-h-[540px]">
      {/* Desktop Collapsible Chat History Panel */}
      <aside
        aria-label="Chat history"
        className={`hidden md:flex flex-col shrink-0 border-r border-[#EAE7F2] bg-white transition-[width] duration-200 ease-in-out overflow-hidden ${
          historyOpen ? "w-[270px]" : "w-0 border-r-0"
        }`}
      >
        <div className="w-[270px] h-full">{renderHistoryContent()}</div>
      </aside>

      {/* Mobile Slide-Over Chat History Drawer */}
      {mobileHistoryOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/30 flex"
          onClick={() => setMobileHistoryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Chat history drawer"
        >
          <div
            className="w-[82vw] max-w-[300px] h-full bg-white border-r border-[#EAE7F2] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderHistoryContent(() => setMobileHistoryOpen(false))}
          </div>
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex-1 min-w-0 flex flex-col bg-white">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 sm:px-5 py-3 border-b border-[#EAE7F2] bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label={historyOpen ? "Hide chat history" : "Show chat history"}
              title={historyOpen ? "Hide chat history" : "Show chat history"}
              className="hidden md:flex w-9 h-9 rounded-[11px] border border-[#EAE7F2] items-center justify-center text-[#656077] hover:text-[#14121d] hover:bg-[#F4F0FE] transition-colors shrink-0 cursor-pointer"
            >
              <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </button>
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label="Open chat history"
              className="md:hidden flex w-9 h-9 rounded-[11px] border border-[#EAE7F2] items-center justify-center text-[#656077] hover:text-[#14121d] shrink-0 cursor-pointer"
            >
              <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </button>

            <div className="min-w-0">
              <label htmlFor="bloom-ai-workspace" className="sr-only">
                Select AI workspace
              </label>
              <select
                id="bloom-ai-workspace"
                value={selectedWorkspace}
                onChange={(e) => handleWorkspaceChange(e.target.value)}
                className="h-9 max-w-[200px] sm:max-w-[260px] rounded-[11px] border border-[#DDD3FC] bg-white px-3 text-[17px] font-bold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer truncate"
              >
                <option value="general">General AI</option>
                {state.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {renderSyncPill()}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCF0B4] bg-[#F5FCE6] px-3 py-1 text-[14px] font-bold text-[#416607]">
              <Sparkles className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span className="hidden sm:inline">Gemini Free Tier</span>
              <span className="sm:hidden">Live</span>
            </span>
          </div>
        </header>

        {/* Conversation Area / Welcome Screen */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8"
          aria-live="polite"
        >
          {loadingMessages ? (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-[#656077]">
              <Loader2 className="w-6 h-6 text-[#7547F5] animate-spin" />
              <p className="text-[17px] font-medium">Loading conversation...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto w-full max-w-[820px] h-full flex flex-col justify-center">
              <div className="space-y-7 my-auto py-4">
                <div className="text-center space-y-2.5">
                  <div className="flex justify-center">
                    <BloomLogo size={48} showWordmark={false} />
                  </div>
                  <h1 className="text-[36px] sm:text-[46px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
                    Let&apos;s make something bloom.
                  </h1>
                  <p className="text-[20px] sm:text-[22px] font-normal text-[#656077]">
                    Your personal creative companion.
                  </p>
                  {selectedClient && (
                    <p className="text-[16px] font-bold text-[#7547F5] pt-0.5">
                      Folder: {selectedClient.name}
                    </p>
                  )}
                </div>

                {/* Six Colorful Quick-Action Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {QUICK_ACTIONS.map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => handleQuickAction(action)}
                        className="group text-left rounded-[18px] border-2 p-4 transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer"
                        style={{
                          backgroundColor: action.bg,
                          borderColor: action.border,
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: action.iconBg,
                              color: action.iconColor,
                            }}
                          >
                            <Icon
                              className="w-[18px] h-[18px]"
                              strokeWidth={2.1}
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[19px] font-bold text-[#14121d] leading-tight">
                              {action.label}
                            </p>
                            <p className="text-[15px] font-normal text-[#656077] mt-0.5 leading-snug">
                              {action.description}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[820px] space-y-5 pb-4">
              {messages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const isLastMessage = idx === messages.length - 1;
                const isGeneratingThis =
                  !isUser && isLastMessage && isStreaming;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-[20px] bg-[#7547F5] text-white px-4 py-3 text-[18px] leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-[10px] border border-[#DDD3FC] bg-white flex items-center justify-center shrink-0 mt-0.5">
                      <BloomLogo size={20} showWordmark={false} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      {msg.error ? (
                        <div className="rounded-[16px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-3 space-y-2.5">
                          <p className="text-[17px] font-semibold text-[#9F2912]">
                            {msg.error}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            disabled={isStreaming}
                            className="h-8 px-3 rounded-[10px] bg-[#FF684A] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                        </div>
                      ) : !msg.content && isGeneratingThis ? (
                        <div className="inline-flex items-center gap-2 rounded-[16px] border border-[#EAE7F2] bg-[#FAF9FE] px-4 py-2.5 text-[16px] font-semibold text-[#656077]">
                          <span className="inline-flex gap-1">
                            <span className="w-2 h-2 rounded-full bg-[#7547F5] animate-bounce" />
                            <span
                              className="w-2 h-2 rounded-full bg-[#FF85B3] animate-bounce"
                              style={{ animationDelay: "120ms" }}
                            />
                            <span
                              className="w-2 h-2 rounded-full bg-[#FFD84D] animate-bounce"
                              style={{ animationDelay: "240ms" }}
                            />
                          </span>
                          {searchMode === "research"
                            ? "Researching sources…"
                            : searchMode === "web"
                              ? "Searching the web…"
                              : "Thinking..."}
                        </div>
                      ) : (
                        <>
                          {msg.searchNotice && (
                            <div className="rounded-[12px] border border-[#FCEBB0] bg-[#FFFBE6] px-3 py-2 text-[13px] font-medium text-[#14121d]">
                              {msg.searchNotice}
                            </div>
                          )}

                          {msg.actionPlan ? (
                            <AiActionPlanCard
                              explanation={msg.actionPlan.explanation}
                              targetWorkspace={msg.actionPlan.targetWorkspace}
                              actions={msg.actionPlan.actions}
                              conversationId={activeConversationId}
                              onActionsUpdated={(nextActions) =>
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id && m.actionPlan
                                      ? {
                                          ...m,
                                          actionPlan: {
                                            ...m.actionPlan,
                                            actions: nextActions,
                                          },
                                        }
                                      : m
                                  )
                                )
                              }
                            />
                          ) : (
                            <AiMarkdown content={msg.content} citations={msg.citations} />
                          )}

                          {/* Sources card section below researched / searched responses */}
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="rounded-[14px] border border-[#EAE7F2] bg-[#FAF9FE] p-3 space-y-2">
                              <p className="text-[12px] font-bold uppercase tracking-wider text-[#656077]">
                                Sources ({msg.citations.length})
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {msg.citations.map((cit) => (
                                  <a
                                    key={cit.id}
                                    href={cit.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-start gap-2 rounded-[10px] border border-[#EAE7F2] bg-white px-2.5 py-2 hover:border-[#7547F5] transition-colors"
                                  >
                                    <span className="w-5 h-5 rounded-full bg-[#F4F0FE] text-[#5B32D4] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                      {cit.id}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block text-[13px] font-bold text-[#14121d] truncate">
                                        {cit.title}
                                      </span>
                                      <span className="block text-[11px] font-medium text-[#656077] truncate">
                                        {cit.domain}
                                        {cit.publishedDate ? ` · ${cit.publishedDate}` : ""}
                                        {` · ${cit.provider}`}
                                      </span>
                                    </span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {!isGeneratingThis && msg.content.trim() && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyMessage(msg.id, msg.content)
                                }
                                className="h-7 px-2.5 rounded-[8px] border border-[#EAE7F2] bg-white text-[13px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[#568808]" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    Copy
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                disabled={isStreaming}
                                className="h-7 px-2.5 rounded-[8px] border border-[#EAE7F2] bg-white text-[13px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Regenerate
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditorDoc({
                                    title: deriveConversationTitle(msg.content),
                                    markdown: msg.content,
                                  })
                                }
                                title="Open in Creative Editor"
                                className="h-7 px-2.5 rounded-[8px] border border-[#DDD3FC] bg-[#F4F0FE] text-[13px] font-bold text-[#5B32D4] hover:bg-[#7547F5] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                                Open in Editor
                              </button>
                              <AiReadAloudButton text={msg.content} />
                              {msg.status === "stopped" && (
                                <span className="text-[12px] font-bold text-[#FF684A] ml-1">
                                  Stopped
                                </span>
                              )}
                              {msg.sources && msg.sources.length > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD3FC] bg-[#F4F0FE] px-2.5 py-0.5 text-[12px] font-bold text-[#5B32D4]">
                                  <Layers className="w-3 h-3" />
                                  {msg.sources.join(" · ")}
                                </span>
                              )}
                              {msg.model && (
                                <span className="text-[12px] font-semibold text-[#9892AC] ml-1">
                                  {msg.model}
                                </span>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Message Composer (with Drag-and-Drop, Attachments, Voice Input) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void processIncomingFiles(e.dataTransfer.files);
            }
          }}
          className={`border-t border-[#EAE7F2] px-3.5 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shrink-0 transition-colors ${
            isDragging ? "bg-[#F4F0FE]" : "bg-white"
          }`}
        >
          <div className="mx-auto w-full max-w-[820px] space-y-2">
            {/* Hidden file inputs */}
            <input
              ref={deviceFileInputRef}
              type="file"
              multiple
              accept={ALLOWED_ATTACHMENT_ACCEPT}
              onChange={(e) => {
                if (e.target.files) void processIncomingFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <input
              ref={imageFileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                if (e.target.files) void processIncomingFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <input
              ref={cameraFileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                if (e.target.files) void processIncomingFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            {phaseNotice && (
              <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[#FFD1C7] bg-[#FFF2EF] px-3 py-2 text-[14px] font-semibold text-[#9F2912]">
                <span>{phaseNotice}</span>
                <button
                  type="button"
                  onClick={() => setPhaseNotice(null)}
                  className="text-[#9F2912] cursor-pointer"
                  aria-label="Dismiss notice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Attachment Preview Strip */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => {
                  const isImg = isImageMime(att.mimeType);
                  const isSheet =
                    att.mimeType.includes("sheet") || att.mimeType === "text/csv";
                  return (
                    <div
                      key={att.id}
                      className={`flex items-center gap-2 rounded-[12px] border px-2.5 py-1.5 bg-white max-w-[230px] ${
                        att.error ? "border-[#FF684A]" : "border-[#DDD3FC]"
                      }`}
                    >
                      {att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-8 h-8 rounded-[7px] object-cover shrink-0 border border-[#EAE7F2]"
                        />
                      ) : (
                        <span className="w-8 h-8 rounded-[7px] bg-[#F4F0FE] text-[#7547F5] flex items-center justify-center shrink-0">
                          {att.processing ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : isImg ? (
                            <ImageIcon className="w-4 h-4" />
                          ) : isSheet ? (
                            <Sheet className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold text-[#14121d] truncate leading-tight">
                          {att.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#656077]">
                          {att.error
                            ? att.error
                            : att.processing
                              ? "Processing..."
                              : formatBytes(att.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Remove ${att.name}`}
                        className="text-[#656077] hover:text-[#FF684A] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="rounded-[20px] border-2 border-[#DDD3FC] bg-white px-3.5 pt-2.5 pb-2 focus-within:border-[#7547F5] transition-colors">
              <textarea
                ref={textareaRef}
                rows={1}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  isDragging
                    ? "Drop files here to attach..."
                    : selectedClient
                      ? `Ask Bloom AI about ${selectedClient.name}...`
                      : "Message Bloom AI..."
                }
                aria-label="Message Bloom AI"
                className="w-full resize-none bg-transparent text-[19px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:outline-none leading-snug max-h-[180px]"
              />

              <div className="flex items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {selectedClient && (
                    <button
                      type="button"
                      onClick={() => setUseWorkspaceContext((v) => !v)}
                      title={
                        useWorkspaceContext
                          ? `Disable workspace context for ${selectedClient.name}`
                          : `Enable workspace context for ${selectedClient.name}`
                      }
                      aria-pressed={useWorkspaceContext}
                      className={`h-9 px-2.5 rounded-[11px] border text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        useWorkspaceContext
                          ? "border-[#7547F5] bg-[#F4F0FE] text-[#5B32D4]"
                          : "border-[#EAE7F2] bg-white text-[#656077]"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" strokeWidth={2.1} />
                      <span className="hidden sm:inline max-w-[130px] truncate">
                        {useWorkspaceContext
                          ? selectedClient.name
                          : "Context off"}
                      </span>
                    </button>
                  )}

                  {/* Attachment Popover Menu */}
                  <div className="relative" ref={attachMenuRef}>
                    <button
                      type="button"
                      onClick={() => setAttachMenuOpen((v) => !v)}
                      title="Attach files or images"
                      aria-label="Attach files or images"
                      aria-expanded={attachMenuOpen}
                      className={`w-9 h-9 rounded-[11px] border flex items-center justify-center cursor-pointer transition-colors ${
                        attachMenuOpen || attachments.length > 0
                          ? "border-[#7547F5] bg-[#F4F0FE] text-[#7547F5]"
                          : "border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
                      }`}
                    >
                      <Paperclip className="w-[17px] h-[17px]" strokeWidth={1.9} />
                    </button>

                    {attachMenuOpen && (
                      <div
                        role="menu"
                        className="absolute bottom-11 left-0 z-40 w-56 rounded-[14px] border-2 border-[#EAE7F2] bg-white p-1.5 space-y-0.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            deviceFileInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[15px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <Upload className="w-4 h-4 text-[#7547F5]" />
                          Upload from device
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            setLibraryPickerOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[15px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <FolderOpen className="w-4 h-4 text-[#FFD84D]" />
                          Choose from File Library
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            imageFileInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[15px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4 text-[#FF85B3]" />
                          Upload image
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            cameraFileInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[15px] font-bold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#FF684A]" />
                          Take photo using camera
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Voice Input (Speech-to-Text) */}
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    title={isListening ? "Stop voice input" : "Voice input (English / Hindi / Hinglish)"}
                    aria-label={isListening ? "Stop voice input" : "Voice input"}
                    className={`h-9 px-2.5 rounded-[11px] border flex items-center gap-1 cursor-pointer transition-colors ${
                      isListening
                        ? "border-[#FF684A] bg-[#FFF2EF] text-[#FF684A]"
                        : "border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-[17px] h-[17px]" strokeWidth={2} />
                    ) : (
                      <Mic className="w-[17px] h-[17px]" strokeWidth={1.9} />
                    )}
                    {isListening && (
                      <span className="text-[12px] font-bold">Listening…</span>
                    )}
                  </button>

                  <select
                    value={speechLang}
                    onChange={(e) =>
                      setSpeechLang(e.target.value as "en-IN" | "hi-IN" | "en-US")
                    }
                    aria-label="Voice input language"
                    className="h-9 rounded-[11px] border border-[#EAE7F2] bg-white px-2 text-[12px] font-bold text-[#656077] cursor-pointer"
                  >
                    <option value="en-IN">Hinglish</option>
                    <option value="hi-IN">Hindi</option>
                    <option value="en-US">English</option>
                  </select>

                  {/* Web Search & Research Mode toggles */}
                  <button
                    type="button"
                    onClick={() =>
                      setSearchMode((prev) => (prev === "web" ? "auto" : "web"))
                    }
                    title="Toggle manual Web Search"
                    aria-pressed={searchMode === "web"}
                    className={`h-9 px-2.5 rounded-[11px] border inline-flex items-center gap-1 text-[13px] font-bold cursor-pointer transition-colors ${
                      searchMode === "web"
                        ? "border-[#7547F5] bg-[#F4F0FE] text-[#5B32D4]"
                        : "border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
                    }`}
                  >
                    <Globe className="w-[16px] h-[16px]" strokeWidth={1.9} />
                    <span className="hidden md:inline">Search</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSearchMode((prev) =>
                        prev === "research" ? "auto" : "research"
                      )
                    }
                    title="Toggle multi-step Research report mode"
                    aria-pressed={searchMode === "research"}
                    className={`h-9 px-2.5 rounded-[11px] border inline-flex items-center gap-1 text-[13px] font-bold cursor-pointer transition-colors ${
                      searchMode === "research"
                        ? "border-[#FF85B3] bg-[#FFF2F7] text-[#14121d]"
                        : "border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
                    }`}
                  >
                    <FlaskConical className="w-[16px] h-[16px]" strokeWidth={1.9} />
                    <span className="hidden md:inline">Research</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePlanActions()}
                    disabled={!promptText.trim() || planningAction || isStreaming}
                    title="Plan workspace actions (requires approval before executing)"
                    className="h-9 px-2.5 rounded-[11px] border border-[#DCF0B4] bg-[#F5FCE6] text-[#416607] inline-flex items-center gap-1 text-[13px] font-bold hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    {planningAction ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-[15px] h-[15px]" strokeWidth={2.1} />
                    )}
                    <span className="hidden md:inline">Actions</span>
                  </button>
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    aria-label="Stop generating"
                    className="h-9 px-3.5 rounded-[12px] bg-[#FF684A] text-white text-[16px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!promptText.trim() && attachments.length === 0}
                    aria-label="Send message"
                    className="h-9 px-3.5 rounded-[12px] bg-[#7547F5] text-white text-[16px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-center text-[13px] font-medium text-[#656077]">
              {attachments.length > 0
                ? "Attached files/images are sent to Gemini for analysis."
                : selectedClient && useWorkspaceContext
                  ? `Relevant ${selectedClient.name} workspace info is sent to Gemini.`
                  : "Workspace context is off. Only your message and AI preferences are sent."}
            </p>
          </div>
        </div>
      </div>

      {/* File Library Picker Modal */}
      <AiLibraryPickerModal
        open={libraryPickerOpen}
        onClose={() => setLibraryPickerOpen(false)}
        clientId={selectedClient?.id ?? null}
        onSelect={handleLibraryFilePicked}
      />

      {/* Split-Screen (Desktop) / Fullscreen (Mobile) Creative Editor */}
      {editorDoc && (
        <AiCreativeEditor
          initialTitle={editorDoc.title}
          initialMarkdown={editorDoc.markdown}
          conversationId={activeConversationId}
          clientId={selectedClient?.id ?? null}
          clientName={selectedClient?.name ?? null}
          onClose={() => setEditorDoc(null)}
        />
      )}

      {/* Rename Conversation Modal */}
      <Modal
        open={Boolean(renamingConv)}
        onClose={() => setRenamingConv(null)}
        title="Rename Conversation"
        maxWidthClass="max-w-[420px]"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <input
            type="text"
            required
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            placeholder="Conversation title"
            className="w-full h-12 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenamingConv(null)}
              className="h-10 px-4 rounded-[12px] border border-[#EAE7F2] text-[16px] font-bold text-[#656077] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutatingConv || !renameDraft.trim()}
              className="h-10 px-5 rounded-[12px] bg-[#7547F5] text-white text-[16px] font-bold disabled:opacity-50 cursor-pointer"
            >
              {mutatingConv ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingConv)}
        onClose={() => setDeletingConv(null)}
        title="Delete Conversation?"
        subtitle={
          deletingConv
            ? `This will permanently delete "${deletingConv.title}" and all its messages.`
            : undefined
        }
        maxWidthClass="max-w-[420px]"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeletingConv(null)}
            className="h-10 px-4 rounded-[12px] border border-[#EAE7F2] text-[16px] font-bold text-[#656077] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDelete()}
            disabled={mutatingConv}
            className="h-10 px-5 rounded-[12px] bg-[#FF684A] text-white text-[16px] font-bold disabled:opacity-50 cursor-pointer"
          >
            {mutatingConv ? "Deleting..." : "Delete"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
