"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  BookOpen,
  Copy,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { PopColor } from "@/types/bloom";
import { POP_COLORS } from "@/lib/constants";
import {
  DEFAULT_RICH_CONTENT,
  DrawingBlock,
  migrateDrawingBlocksToPageStrokes,
  Notebook,
  NoteStroke,
} from "@/types/notes";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/types";
import { Modal } from "./Modal";
import { PopColorPicker } from "./PopColorPicker";

const NotebookEditor = dynamic(
  () =>
    import("./NotebookEditor").then((mod) => ({ default: mod.NotebookEditor })),
  {
    ssr: false,
    loading: () => (
      <div className="h-[520px] rounded-[22px] border-2 border-[#DDD3FC] bg-white animate-pulse" />
    ),
  }
);

interface NotesLibraryViewProps {
  /** When passed inside a Client Workspace, locks strictly to that client's notebooks */
  lockedClientId?: string;
}

function formatModifiedDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function NotesLibraryView({ lockedClientId }: NotesLibraryViewProps) {
  const { state } = useBloom();
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [selectedCollection, setSelectedCollection] = useState<string>(
    lockedClientId ?? "personal"
  );
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);
  const autoOpenedNotebookIdRef = React.useRef<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [notebookTitle, setNotebookTitle] = useState("");
  const [coverColor, setCoverColor] = useState<PopColor>("purple");
  const [savingModal, setSavingModal] = useState(false);

  const effectiveCollection = lockedClientId ?? selectedCollection;
  const isPersonal = effectiveCollection === "personal";
  const activeClient = isPersonal
    ? null
    : state.clients.find((c) => c.id === effectiveCollection) ?? null;

  const loadNotebooks = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);

    const query = supabase
      .from("notebooks")
      .select(
        "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
      )
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });

    const { data, error } = isPersonal
      ? await query.eq("scope", "personal").is("client_id", null)
      : await query.eq("scope", "client").eq("client_id", effectiveCollection);

    if (error) {
      setLoadError(
        error.message.toLowerCase().includes("notebooks")
          ? "Run supabase/migrations/0006_notes_notebooks.sql in Supabase SQL Editor to enable Notes."
          : error.message
      );
      setNotebooks([]);
      setLoading(false);
      return;
    }

    setNotebooks(
      (data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        scope: row.scope,
        clientId: row.client_id,
        title: row.title,
        coverColor: row.cover_color,
        isPinned: row.is_pinned,
        pageCount: row.page_count,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    );
    setLoading(false);
  }, [supabase, isPersonal, effectiveCollection]);

  useEffect(() => {
    void loadNotebooks();
  }, [loadNotebooks]);

  // Open a specific notebook directly when linked via `/notes?notebook=<id>` (e.g., from Dashboard)
  useEffect(() => {
    if (typeof window === "undefined" || loading || activeNotebook) return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get("notebook");
    if (!targetId || autoOpenedNotebookIdRef.current === targetId) return;

    const match = notebooks.find((n) => n.id === targetId);
    if (match) {
      autoOpenedNotebookIdRef.current = targetId;
      setActiveNotebook(match);
    }
  }, [notebooks, loading, activeNotebook]);

  const filteredNotebooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notebooks;
    return notebooks.filter((n) => n.title.toLowerCase().includes(q));
  }, [notebooks, searchQuery]);

  const openCreateModal = () => {
    setEditingNotebook(null);
    setNotebookTitle("");
    setCoverColor("purple");
    setModalOpen(true);
  };

  const openEditModal = (nb: Notebook) => {
    setEditingNotebook(nb);
    setNotebookTitle(nb.title);
    setCoverColor(nb.coverColor);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = notebookTitle.trim();
    if (!clean || !supabase || savingModal) return;

    setSavingModal(true);
    try {
      if (editingNotebook) {
        const { data, error } = await supabase
          .from("notebooks")
          .update({
            title: clean,
            cover_color: coverColor,
            version: editingNotebook.version + 1,
          })
          .eq("id", editingNotebook.id)
          .select(
            "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
          )
          .single();

        if (!error && data) {
          setNotebooks((prev) =>
            prev.map((n) =>
              n.id === data.id
                ? {
                    ...n,
                    title: data.title,
                    coverColor: data.cover_color,
                    version: data.version,
                    updatedAt: data.updated_at,
                  }
                : n
            )
          );
        }
      } else {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data: created, error } = await supabase
          .from("notebooks")
          .insert({
            user_id: user.id,
            scope: isPersonal ? "personal" : "client",
            client_id: isPersonal ? null : effectiveCollection,
            title: clean,
            cover_color: coverColor,
            is_pinned: false,
            page_count: 1,
          })
          .select(
            "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
          )
          .single();

        if (error || !created) {
          setLoadError(error?.message ?? "Could not create notebook.");
          return;
        }

        // Create default Page 1 (plain white paper)
        await supabase.from("notebook_pages").insert({
          notebook_id: created.id,
          user_id: user.id,
          page_order: 0,
          paper_style: "plain",
          rich_content: DEFAULT_RICH_CONTENT as unknown as Json,
          drawings: [] as unknown as Json,
          drawing_blocks: [] as unknown as Json,
        });

        const newNb: Notebook = {
          id: created.id,
          userId: created.user_id,
          scope: created.scope,
          clientId: created.client_id,
          title: created.title,
          coverColor: created.cover_color,
          isPinned: created.is_pinned,
          pageCount: created.page_count,
          version: created.version,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
        };
        setNotebooks((prev) => [newNb, ...prev]);
        setActiveNotebook(newNb);
      }

      setModalOpen(false);
    } finally {
      setSavingModal(false);
    }
  };

  const handleTogglePin = async (nb: Notebook) => {
    if (!supabase) return;
    const nextPinned = !nb.isPinned;
    const { error } = await supabase
      .from("notebooks")
      .update({ is_pinned: nextPinned })
      .eq("id", nb.id);
    if (!error) {
      setNotebooks((prev) =>
        [...prev.map((n) => (n.id === nb.id ? { ...n, isPinned: nextPinned } : n))].sort(
          (a, b) =>
            Number(b.isPinned) - Number(a.isPinned) ||
            b.updatedAt.localeCompare(a.updatedAt)
        )
      );
    }
  };

  const handleDuplicate = async (nb: Notebook) => {
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: sourcePages } = await supabase
      .from("notebook_pages")
      .select("page_order, paper_style, rich_content, drawings, drawing_blocks")
      .eq("notebook_id", nb.id)
      .order("page_order", { ascending: true });

    const { data: created, error } = await supabase
      .from("notebooks")
      .insert({
        user_id: user.id,
        scope: nb.scope,
        client_id: nb.clientId,
        title: `${nb.title} (Copy)`,
        cover_color: nb.coverColor,
        is_pinned: false,
        page_count: sourcePages?.length || 1,
      })
      .select(
        "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
      )
      .single();

    if (error || !created) return;

    if (sourcePages && sourcePages.length > 0) {
      await supabase.from("notebook_pages").insert(
        sourcePages.map((p) => {
          const { drawings } = migrateDrawingBlocksToPageStrokes(
            (p.drawings ?? []) as unknown as NoteStroke[],
            (p.drawing_blocks ?? []) as unknown as DrawingBlock[]
          );
          return {
            notebook_id: created.id,
            user_id: user.id,
            page_order: p.page_order,
            paper_style: p.paper_style,
            rich_content: p.rich_content,
            drawings: drawings as unknown as Json,
            drawing_blocks: [] as unknown as Json,
          };
        })
      );
    }

    await loadNotebooks();
  };

  const handleDelete = async (nb: Notebook) => {
    if (!supabase) return;
    const { error } = await supabase.from("notebooks").delete().eq("id", nb.id);
    if (!error) {
      setNotebooks((prev) => prev.filter((n) => n.id !== nb.id));
    }
  };

  // Show active Hybrid A4 Notebook Editor
  if (activeNotebook) {
    return (
      <NotebookEditor
        notebook={activeNotebook}
        onBack={() => {
          setActiveNotebook(null);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            if (url.searchParams.has("notebook")) {
              url.searchParams.delete("notebook");
              window.history.replaceState({}, "", url.pathname + url.search);
            }
          }
          void loadNotebooks();
        }}
        onNotebookUpdated={(updated) => {
          setActiveNotebook(updated);
          setNotebooks((prev) =>
            prev.map((n) => (n.id === updated.id ? updated : n))
          );
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {!lockedClientId && (
            <select
              value={effectiveCollection}
              onChange={(e) => setSelectedCollection(e.target.value)}
              aria-label="Select notes collection"
              className="h-12 min-w-[215px] rounded-[14px] border-2 border-[#DDD3FC] bg-white px-4 text-[19px] font-bold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
            >
              <option value="personal">Main Notes</option>
              {state.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 min-w-[200px] sm:w-[240px]">
            <Search className="w-4 h-4 text-[#8C869E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notebooks..."
              className="w-full h-12 rounded-[14px] border border-[#EAE7F2] bg-white pl-10 pr-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-12 px-5 rounded-[14px] bg-[#7547F5] text-white text-[18px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
        >
          <Plus className="w-[18px] h-[18px]" strokeWidth={2.5} />
          New Notebook
        </button>
      </div>

      {loadError && (
        <div className="rounded-[16px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-3 text-[16px] font-semibold text-[#9F2912]">
          {loadError}
        </div>
      )}

      {/* Notebooks Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-[210px] rounded-[22px] border-2 border-[#EAE7F2] bg-white"
            />
          ))}
        </div>
      ) : filteredNotebooks.length === 0 ? (
        <div className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-12 text-center space-y-3">
          <BookOpen className="w-9 h-9 text-[#7547F5] mx-auto" strokeWidth={1.8} />
          <h3 className="text-[26px] font-bold text-[#14121d]">
            {searchQuery.trim()
              ? "No matching notebooks"
              : activeClient
                ? `No notebooks for ${activeClient.name} yet`
                : "No personal notebooks yet"}
          </h3>
          <p className="text-[18px] font-normal text-[#656077] max-w-md mx-auto">
            {searchQuery.trim()
              ? "Try a different search term or create a new notebook."
              : "Create your first hybrid notebook for rich text, sketches, and A4 pages."}
          </p>
          {!searchQuery.trim() && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-2 h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              New Notebook
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredNotebooks.map((nb) => {
            const palette = POP_COLORS[nb.coverColor];
            return (
              <div
                key={nb.id}
                className="group relative rounded-[22px] p-5 min-h-[210px] flex flex-col justify-between cursor-pointer transition-transform hover:-translate-y-0.5"
                style={{
                  backgroundColor: palette.hex,
                  color: palette.textOnSolid,
                }}
                onClick={() => setActiveNotebook(nb)}
              >
                {/* Top Row: Pin badge + actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-[11px] bg-white/90 text-[#14121d] flex items-center justify-center shrink-0">
                    <BookOpen className="w-[18px] h-[18px]" strokeWidth={2.1} />
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleTogglePin(nb)}
                      title={nb.isPinned ? "Unpin" : "Pin"}
                      aria-label={nb.isPinned ? "Unpin notebook" : "Pin notebook"}
                      className={`w-8 h-8 rounded-[9px] bg-white text-[#14121d] flex items-center justify-center cursor-pointer ${
                        nb.isPinned ? "opacity-100" : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Pin
                        className="w-3.5 h-3.5"
                        strokeWidth={2.2}
                        fill={nb.isPinned ? "#14121d" : "none"}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(nb)}
                      title="Rename or change cover color"
                      aria-label="Edit notebook"
                      className="w-8 h-8 rounded-[9px] bg-white text-[#14121d] flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(nb)}
                      title="Duplicate notebook"
                      aria-label="Duplicate notebook"
                      className="w-8 h-8 rounded-[9px] bg-white text-[#14121d] flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(nb)}
                      title="Delete notebook"
                      aria-label="Delete notebook"
                      className="w-8 h-8 rounded-[9px] bg-white text-[#FF684A] flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </button>
                  </div>
                </div>

                {/* Bottom Metadata */}
                <div className="space-y-1 pt-6">
                  <h3 className="text-[24px] font-extrabold leading-tight break-words line-clamp-2">
                    {nb.title}
                  </h3>
                  <p className="text-[15px] font-semibold opacity-85">
                    {nb.pageCount} {nb.pageCount === 1 ? "page" : "pages"} ·{" "}
                    {formatModifiedDate(nb.updatedAt)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Customize Notebook Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNotebook ? "Customize Notebook" : "New Notebook"}
        borderColor="#DDD3FC"
      >
        <form onSubmit={handleSaveModal} className="space-y-5">
          <div>
            <label
              htmlFor="bloom-notebook-title"
              className="block text-[17px] font-bold text-[#14121d] mb-1.5"
            >
              Notebook Title
            </label>
            <input
              id="bloom-notebook-title"
              type="text"
              required
              value={notebookTitle}
              onChange={(e) => setNotebookTitle(e.target.value)}
              placeholder="e.g. Campaign Ideas"
              className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[17px] font-bold text-[#14121d] mb-2">
              Cover Color
            </span>
            <PopColorPicker value={coverColor} onChange={setCoverColor} />
          </div>

          {/* Live cover preview */}
          <div
            className="rounded-[18px] p-5 min-h-[110px] flex flex-col justify-end"
            style={{
              backgroundColor: POP_COLORS[coverColor].hex,
              color: POP_COLORS[coverColor].textOnSolid,
            }}
          >
            <p className="text-[22px] font-extrabold leading-tight truncate">
              {notebookTitle.trim() || "Untitled Notebook"}
            </p>
            <p className="text-[14px] font-semibold opacity-80">
              {editingNotebook
                ? `${editingNotebook.pageCount} pages`
                : "1 plain page"}
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingModal}
              className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-60"
            >
              {savingModal
                ? "Saving..."
                : editingNotebook
                  ? "Save Changes"
                  : "Create Notebook"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
