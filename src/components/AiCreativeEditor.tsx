"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import UnderlineExt from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  BookPlus,
  Check,
  Copy,
  FileDown,
  FolderPlus,
  Heading1,
  Heading2,
  History,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Redo2,
  Sparkles,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/types";
import { useBloom } from "@/context/BloomContext";
import {
  buildDocxBlob,
  exportDocument,
  type ExportFormat,
} from "@/lib/ai/exportDocument";
import { textToTiptapNodes } from "@/lib/ai/agentTools";

interface AiCreativeEditorProps {
  initialTitle: string;
  initialMarkdown: string;
  conversationId: string | null;
  clientId: string | null;
  clientName: string | null;
  onClose: () => void;
}

interface DocVersionRow {
  id: string;
  version: number;
  title: string;
  content_markdown: string;
  created_at: string;
}

const AI_EDIT_ACTIONS = [
  { id: "rewrite", label: "Rewrite" },
  { id: "shorten", label: "Shorten" },
  { id: "expand", label: "Expand" },
  { id: "grammar", label: "Grammar" },
  { id: "tone", label: "Tone" },
  { id: "professional", label: "Professional" },
  { id: "engaging", label: "Engaging" },
  { id: "translate", label: "Translate" },
] as const;

function markdownToTiptapDoc(md: string): Record<string, unknown> {
  const nodes: Array<Record<string, unknown>> = [];
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const hm = /^(#{1,3})\s+(.*)$/.exec(line);
    if (hm) {
      nodes.push({
        type: "heading",
        attrs: { level: hm[1].length },
        content: [{ type: "text", text: hm[2] }],
      });
    } else {
      nodes.push({
        type: "paragraph",
        content: [{ type: "text", text: line.replace(/\*\*([^*]+)\*\*/g, "$1") }],
      });
    }
  }
  return {
    type: "doc",
    content: nodes.length > 0 ? nodes : [{ type: "paragraph" }],
  };
}

export function AiCreativeEditor({
  initialTitle,
  initialMarkdown,
  conversationId,
  clientId,
  clientName,
  onClose,
}: AiCreativeEditorProps) {
  const { state, uploadFile, createFolder } = useBloom();
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [docId, setDocId] = useState<string | null>(null);
  const [title, setTitle] = useState(initialTitle || "Untitled Document");
  const [version, setVersion] = useState(1);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // AI selection edit state
  const [aiEditing, setAiEditing] = useState(false);
  const [customInstruction, setCustomInstruction] = useState("");
  const [proposal, setProposal] = useState<{
    original: string;
    replacement: string;
    from: number;
    to: number;
  } | null>(null);

  // Version history state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<DocVersionRow[]>([]);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [savingToWorkspace, setSavingToWorkspace] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      UnderlineExt,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: markdownToTiptapDoc(initialMarkdown),
    onUpdate: () => {
      dirtyRef.current = true;
      scheduleAutosave();
    },
  });

  // Unsaved-changes guard
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const persistDocument = useCallback(
    async (currentTitle: string, currentMd: string, richJson: Json) => {
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      setSaveState("saving");
      try {
        if (!docId) {
          const { data, error } = await supabase
            .from("ai_documents")
            .insert({
              user_id: user.id,
              conversation_id: conversationId,
              client_id: clientId,
              title: currentTitle.trim() || "Untitled Document",
              content_markdown: currentMd,
              rich_content: richJson,
              version: 1,
            })
            .select("id, version")
            .single();

          if (error || !data) {
            setSaveState("error");
            return;
          }
          setDocId(data.id);
          setVersion(data.version);
          dirtyRef.current = false;
          setSaveState("saved");

          await supabase.from("ai_document_versions").insert({
            document_id: data.id,
            user_id: user.id,
            version: data.version,
            title: currentTitle.trim() || "Untitled Document",
            content_markdown: currentMd,
            rich_content: richJson,
          });
        } else {
          const nextVer = version + 1;
          const { data, error } = await supabase
            .from("ai_documents")
            .update({
              title: currentTitle.trim() || "Untitled Document",
              content_markdown: currentMd,
              rich_content: richJson,
              version: nextVer,
            })
            .eq("id", docId)
            .eq("user_id", user.id)
            .select("version")
            .single();

          if (error || !data) {
            setSaveState("error");
            return;
          }
          setVersion(data.version);
          dirtyRef.current = false;
          setSaveState("saved");

          await supabase.from("ai_document_versions").insert({
            document_id: docId,
            user_id: user.id,
            version: data.version,
            title: currentTitle.trim() || "Untitled Document",
            content_markdown: currentMd,
            rich_content: richJson,
          });
        }
      } catch {
        setSaveState("error");
      }
    },
    [supabase, docId, conversationId, clientId, version]
  );

  const scheduleAutosave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      if (!editor) return;
      const md = editor.getText({ blockSeparator: "\n\n" });
      const json = editor.getJSON() as unknown as Json;
      void persistDocument(title, md, json);
    }, 1200);
  }, [editor, title, persistDocument]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const loadVersions = async () => {
    setHistoryOpen((v) => !v);
    if (!supabase || !docId) return;
    const { data } = await supabase
      .from("ai_document_versions")
      .select("id, version, title, content_markdown, created_at")
      .eq("document_id", docId)
      .order("version", { ascending: false })
      .limit(20);
    if (data) setVersions(data);
  };

  const handleRestoreVersion = (ver: DocVersionRow) => {
    if (!editor) return;
    setTitle(ver.title);
    editor.commands.setContent(markdownToTiptapDoc(ver.content_markdown), {
      emitUpdate: true,
    });
    setHistoryOpen(false);
    setToast(`Restored version v${ver.version}`);
  };

  const handleAiEdit = async (mode: string) => {
    if (!editor || aiEditing) return;
    const { from, to } = editor.state.selection;
    const selectedText = editor.state.doc.textBetween(from, to, "\n").trim();

    if (!selectedText) {
      setToast("Select a phrase or paragraph in the editor first.");
      return;
    }

    setAiEditing(true);
    setToast(null);
    try {
      const res = await fetch("/api/ai/editor/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectedText,
          mode,
          customInstruction:
            mode === "custom" ? customInstruction.trim() : undefined,
        }),
      });
      const data = (await res.json()) as { editedText?: string; error?: string };
      if (!res.ok || !data.editedText) {
        setToast(data.error || "Could not edit selected text.");
        return;
      }
      setProposal({
        original: selectedText,
        replacement: data.editedText,
        from,
        to,
      });
      if (mode === "custom") setCustomInstruction("");
    } catch {
      setToast("Network error during AI edit.");
    } finally {
      setAiEditing(false);
    }
  };

  const handleAcceptProposal = () => {
    if (!editor || !proposal) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: proposal.from, to: proposal.to }, proposal.replacement)
      .run();
    setProposal(null);
    setToast("Applied AI revision.");
  };

  const handleCopyAll = async () => {
    if (!editor) return;
    try {
      await navigator.clipboard.writeText(
        `${title}\n\n${editor.getText({ blockSeparator: "\n\n" })}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (!editor || exportingFormat) return;
    setExportingFormat(format);
    setToast(null);
    try {
      const md = editor.getText({ blockSeparator: "\n\n" });
      const res = await exportDocument(format, title, md);
      setToast(res.message);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!editor || savingToWorkspace) return;
    setSavingToWorkspace(true);
    try {
      const md = editor.getText({ blockSeparator: "\n\n" });
      const blob = await buildDocxBlob(title, md);
      const safeName = `${title.trim().replace(/[^a-zA-Z0-9_-]+/g, "_") || "Bloom_Doc"}.docx`;
      const file = new File([blob], safeName, {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      const targetFolder = clientId
        ? state.folders.find((f) => f.clientId === clientId && f.isClientRoot)
        : state.folders.find((f) => !f.clientId && f.parentId === null);

      const folderId =
        targetFolder?.id ??
        (
          await createFolder({
            name: clientName || "AI Documents",
            clientId,
            parentId: null,
            color: "purple",
          })
        )?.id;
      if (!folderId) {
        setToast("Could not resolve target File Library folder.");
        return;
      }
      await uploadFile({ folderId, clientId, file });
      setToast(`Saved "${safeName}" to File Library.`);
    } catch {
      setToast("Could not save to File Library.");
    } finally {
      setSavingToWorkspace(false);
    }
  };

  const handleSaveToNotes = async () => {
    if (!editor || !supabase || savingToWorkspace) return;
    setSavingToWorkspace(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const md = editor.getText({ blockSeparator: "\n\n" });
      const { data: nb, error } = await supabase
        .from("notebooks")
        .insert({
          user_id: user.id,
          scope: clientId ? "client" : "personal",
          client_id: clientId,
          title: title.trim() || "AI Document",
          cover_color: "purple",
          is_pinned: false,
          page_count: 1,
        })
        .select("id")
        .single();

      if (error || !nb) {
        setToast("Could not create notebook.");
        return;
      }

      await supabase.from("notebook_pages").insert({
        notebook_id: nb.id,
        user_id: user.id,
        page_order: 0,
        paper_style: "plain",
        rich_content: {
          type: "doc",
          content: textToTiptapNodes("", md),
        } as unknown as Json,
        drawings: [] as unknown as Json,
        drawing_blocks: [] as unknown as Json,
      });
      setToast(`Saved to Notes notebook "${title}".`);
    } finally {
      setSavingToWorkspace(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!docId || !supabase) {
      onClose();
      return;
    }
    await supabase.from("ai_documents").delete().eq("id", docId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 md:static md:inset-auto md:z-auto md:w-[46%] md:min-w-[340px] md:max-w-[600px] md:border-l border-[#EAE7F2] bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:pt-0 md:pb-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#EAE7F2] bg-white shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to chat"
          className="h-8 px-2 rounded-[9px] border border-[#EAE7F2] text-[14px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="md:hidden">Chat</span>
        </button>

        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            dirtyRef.current = true;
            scheduleAutosave();
          }}
          aria-label="Document title"
          className="flex-1 min-w-0 text-[18px] font-extrabold text-[#14121d] bg-transparent border border-transparent focus:border-[#DDD3FC] rounded-[8px] px-2 py-0.5 focus:outline-none truncate"
        />

        <div className="flex items-center gap-1 shrink-0">
          {saveState === "saving" && (
            <Loader2 className="w-4 h-4 text-[#7547F5] animate-spin" />
          )}
          {saveState === "saved" && (
            <span className="text-[12px] font-bold text-[#568808]">v{version}</span>
          )}
          <button
            type="button"
            onClick={() => void loadVersions()}
            title="Version history"
            aria-label="Version history"
            className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] flex items-center justify-center text-[#656077] hover:text-[#14121d] cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDeleteDoc}
            title="Close & discard"
            aria-label="Delete document"
            className="w-8 h-8 rounded-[9px] border border-[#FFD1C7] flex items-center justify-center text-[#FF684A] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close editor"
            aria-label="Close editor"
            className="hidden md:flex w-8 h-8 rounded-[9px] border border-[#EAE7F2] items-center justify-center text-[#656077] hover:text-[#14121d] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      {editor && (
        <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-[#EAE7F2] bg-[#FAF9FE] shrink-0">
          {[
            { icon: Heading1, action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), label: "H1" },
            { icon: Heading2, action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), label: "H2" },
            { icon: Bold, action: () => editor.chain().focus().toggleBold().run(), label: "Bold" },
            { icon: Italic, action: () => editor.chain().focus().toggleItalic().run(), label: "Italic" },
            { icon: Underline, action: () => editor.chain().focus().toggleUnderline().run(), label: "Underline" },
            { icon: Strikethrough, action: () => editor.chain().focus().toggleStrike().run(), label: "Strike" },
            { icon: List, action: () => editor.chain().focus().toggleBulletList().run(), label: "Bullet list" },
            { icon: ListOrdered, action: () => editor.chain().focus().toggleOrderedList().run(), label: "Numbered list" },
            { icon: AlignLeft, action: () => editor.chain().focus().setTextAlign("left").run(), label: "Align left" },
            { icon: AlignCenter, action: () => editor.chain().focus().setTextAlign("center").run(), label: "Align center" },
            { icon: AlignRight, action: () => editor.chain().focus().setTextAlign("right").run(), label: "Align right" },
            { icon: Undo2, action: () => editor.chain().focus().undo().run(), label: "Undo" },
            { icon: Redo2, action: () => editor.chain().focus().redo().run(), label: "Redo" },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onClick={btn.action}
                title={btn.label}
                aria-label={btn.label}
                className="w-7 h-7 rounded-[7px] border border-[#EAE7F2] bg-white flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      )}

      {/* AI-Assisted Selection Edit Bar */}
      <div className="px-3 py-2 border-b border-[#EAE7F2] bg-white space-y-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#7547F5] mr-1">
            <Sparkles className="w-3.5 h-3.5" />
            Edit selection:
          </span>
          {AI_EDIT_ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={aiEditing}
              onClick={() => void handleAiEdit(a.id)}
              className="h-6 px-2 rounded-full border border-[#DDD3FC] bg-[#F4F0FE] text-[12px] font-bold text-[#5B32D4] hover:bg-[#7547F5] hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={customInstruction}
            onChange={(e) => setCustomInstruction(e.target.value)}
            placeholder="Custom edit instruction for selected text..."
            className="flex-1 h-8 rounded-[9px] border border-[#EAE7F2] px-2.5 text-[13px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
          />
          <button
            type="button"
            disabled={aiEditing || !customInstruction.trim()}
            onClick={() => void handleAiEdit("custom")}
            className="h-8 px-3 rounded-[9px] bg-[#7547F5] text-white text-[13px] font-bold disabled:opacity-45 cursor-pointer"
          >
            {aiEditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="px-3 py-1.5 bg-[#FFFBE6] border-b border-[#FCEBB0] text-[13px] font-bold text-[#14121d] flex items-center justify-between gap-2 shrink-0">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Proposed AI Selection Revision (Accept / Reject) */}
      {proposal && (
        <div className="mx-3 mt-3 rounded-[14px] border-2 border-[#7547F5] bg-[#F4F0FE] p-3 space-y-2 shrink-0">
          <p className="text-[12px] font-bold uppercase text-[#5B32D4]">
            Proposed Revision
          </p>
          <p className="text-[13px] text-[#656077] line-through max-h-16 overflow-y-auto">
            {proposal.original}
          </p>
          <p className="text-[14px] font-semibold text-[#14121d] bg-white rounded-[8px] p-2 max-h-28 overflow-y-auto">
            {proposal.replacement}
          </p>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setProposal(null)}
              className="h-7 px-3 rounded-[8px] border border-[#FFD1C7] bg-white text-[13px] font-bold text-[#FF684A] cursor-pointer"
            >
              Reject
            </button>
            <button
              type="button"
              onClick={handleAcceptProposal}
              className="h-7 px-3 rounded-[8px] bg-[#7547F5] text-white text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Accept
            </button>
          </div>
        </div>
      )}

      {/* Version History Drawer */}
      {historyOpen && (
        <div className="mx-3 mt-3 rounded-[14px] border border-[#EAE7F2] bg-[#FAF9FE] p-3 max-h-48 overflow-y-auto space-y-1.5 shrink-0">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-bold text-[#14121d]">Version History</p>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-[12px] font-bold text-[#656077] cursor-pointer"
            >
              Close
            </button>
          </div>
          {versions.length === 0 ? (
            <p className="text-[13px] text-[#656077]">
              Versions appear after the first autosave.
            </p>
          ) : (
            versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-2 bg-white rounded-[8px] border border-[#EAE7F2] px-2.5 py-1.5"
              >
                <span className="text-[13px] font-bold text-[#14121d] truncate">
                  v{v.version} · {v.title}
                </span>
                <button
                  type="button"
                  onClick={() => handleRestoreVersion(v)}
                  className="text-[12px] font-bold text-[#7547F5] cursor-pointer shrink-0"
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Editable Rich Text Area */}
      <div className="flex-1 overflow-y-auto p-4 bloom-editor">
        <EditorContent editor={editor} />
      </div>

      {/* Bottom Export & Workspace Actions */}
      <div className="border-t border-[#EAE7F2] bg-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={handleCopyAll}
            className="h-8 px-2.5 rounded-[9px] border border-[#EAE7F2] text-[12px] font-bold text-[#14121d] inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#568808]" /> : <Copy className="w-3.5 h-3.5" />}
            Copy
          </button>
          <button
            type="button"
            onClick={() => void handleSaveToLibrary()}
            disabled={savingToWorkspace}
            className="h-8 px-2.5 rounded-[9px] border border-[#FCEBB0] bg-[#FFFBE6] text-[12px] font-bold text-[#14121d] inline-flex items-center gap-1 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Files
          </button>
          <button
            type="button"
            onClick={() => void handleSaveToNotes()}
            disabled={savingToWorkspace}
            className="h-8 px-2.5 rounded-[9px] border border-[#DDD3FC] bg-[#F4F0FE] text-[12px] font-bold text-[#5B32D4] inline-flex items-center gap-1 cursor-pointer"
          >
            <BookPlus className="w-3.5 h-3.5" />
            Notes
          </button>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {(["pdf", "docx", "xlsx", "txt"] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport(fmt)}
              className="h-8 px-2.5 rounded-[9px] bg-[#7547F5] text-white text-[12px] font-bold uppercase inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {exportingFormat === fmt ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <FileDown className="w-3 h-3" />
              )}
              {fmt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
