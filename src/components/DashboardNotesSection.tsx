"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  MoreVertical,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from "lucide-react";
import { PopColor } from "@/types/bloom";
import { POP_COLORS } from "@/lib/constants";
import { DEFAULT_RICH_CONTENT, Notebook } from "@/types/notes";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/types";
import { Modal } from "./Modal";
import { PopColorPicker } from "./PopColorPicker";

function formatModifiedDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function sortNotebooks(list: Notebook[]): Notebook[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function DashboardNotesSection() {
  const router = useRouter();
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLUListElement | null>(null);

  // Create / Rename modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [notebookTitle, setNotebookTitle] = useState("");
  const [coverColor, setCoverColor] = useState<PopColor>("purple");
  const [savingModal, setSavingModal] = useState(false);

  const loadNotebooks = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);

    const { data, error } = await supabase
      .from("notebooks")
      .select(
        "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
      )
      .eq("scope", "personal")
      .is("client_id", null)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });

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
      sortNotebooks(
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
      )
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadNotebooks();
  }, [loadNotebooks]);

  // Close three-dot menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!openMenuId) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuContainerRef.current && !menuContainerRef.current.contains(target)) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuId(null);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuId]);

  const openCreateModal = () => {
    setOpenMenuId(null);
    setEditingNotebook(null);
    setNotebookTitle("");
    setCoverColor("purple");
    setModalOpen(true);
  };

  const openRenameModal = (nb: Notebook) => {
    setOpenMenuId(null);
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
            sortNotebooks(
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
            )
          );
          setModalOpen(false);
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
            scope: "personal",
            client_id: null,
            title: clean,
            cover_color: coverColor,
            is_pinned: false,
            page_count: 1,
          })
          .select(
            "id, user_id, scope, client_id, title, cover_color, is_pinned, page_count, version, created_at, updated_at"
          )
          .single();

        if (!error && created) {
          await supabase.from("notebook_pages").insert({
            notebook_id: created.id,
            user_id: user.id,
            page_order: 0,
            paper_style: "plain",
            rich_content: DEFAULT_RICH_CONTENT as unknown as Json,
            drawings: [] as unknown as Json,
            drawing_blocks: [] as unknown as Json,
          });

          setModalOpen(false);
          router.push(`/notes?notebook=${encodeURIComponent(created.id)}`);
        }
      }
    } finally {
      setSavingModal(false);
    }
  };

  const handleTogglePin = async (nb: Notebook) => {
    setOpenMenuId(null);
    if (!supabase) return;
    const { data, error } = await supabase
      .from("notebooks")
      .update({ is_pinned: !nb.isPinned })
      .eq("id", nb.id)
      .select("id, is_pinned, updated_at")
      .single();

    if (!error && data) {
      setNotebooks((prev) =>
        sortNotebooks(
          prev.map((n) =>
            n.id === data.id
              ? { ...n, isPinned: data.is_pinned, updatedAt: data.updated_at }
              : n
          )
        )
      );
    }
  };

  const handleDelete = async (nb: Notebook) => {
    setOpenMenuId(null);
    if (!supabase) return;
    const { error } = await supabase.from("notebooks").delete().eq("id", nb.id);
    if (!error) {
      setNotebooks((prev) => prev.filter((n) => n.id !== nb.id));
    }
  };

  return (
    <section className="space-y-3">
      {/* Section Header matching Personal To-Do & Upcoming Deadlines */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[31px] font-bold leading-tight text-[#14121d]">
          My Notes
        </h2>
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={openCreateModal}
            className="h-10 px-4 rounded-[12px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
            <span>Add to Notes</span>
          </button>
          <Link
            href="/notes"
            className="inline-flex items-center gap-1 text-[18px] font-bold text-[#656077] hover:text-[#14121d] transition-colors whitespace-nowrap"
          >
            View All Notes
            <ArrowUpRight className="w-4 h-4" strokeWidth={2.2} />
          </Link>
        </div>
      </div>

      {/* Full-sized Notes List Container matching TaskListPanel */}
      <div className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-5 sm:p-6">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[68px] rounded-[14px] border border-[#EAE7F2] bg-[#FAF9FE] animate-pulse"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="py-10 text-center space-y-2">
            <BookOpen
              className="w-7 h-7 text-[#7547F5] mx-auto"
              strokeWidth={1.8}
            />
            <p className="text-[19px] font-semibold text-[#14121d]">
              Notes table not ready yet
            </p>
            <p className="text-[17px] font-normal text-[#656077] max-w-md mx-auto">
              {loadError}
            </p>
          </div>
        ) : notebooks.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <BookOpen
              className="w-7 h-7 text-[#7547F5] mx-auto"
              strokeWidth={1.8}
            />
            <p className="text-[20px] font-normal text-[#656077]">
              No personal notebooks yet.
            </p>
            <p className="text-[17px] font-normal text-[#9892AC]">
              Click &ldquo;Add to Notes&rdquo; above to create your first Main Notes notebook.
            </p>
          </div>
        ) : (
          <ul ref={menuContainerRef} className="space-y-2.5">
            {notebooks.map((nb) => {
              const colorDef = POP_COLORS[nb.coverColor] ?? POP_COLORS.purple;
              const isMenuOpen = openMenuId === nb.id;
              const pageLabel = `${nb.pageCount} ${
                nb.pageCount === 1 ? "page" : "pages"
              }`;

              return (
                <li
                  key={nb.id}
                  className="relative flex items-center gap-3 rounded-[14px] border border-[#EAE7F2] bg-white px-3.5 py-3 transition-colors hover:border-[#DDD3FC]"
                >
                  <Link
                    href={`/notes?notebook=${encodeURIComponent(nb.id)}`}
                    className="flex flex-1 min-w-0 items-center gap-3.5"
                  >
                    {/* Notebook Cover Color Swatch */}
                    <span
                      className="w-10 h-11 rounded-[9px] shrink-0 flex items-center justify-center border border-black/10"
                      style={{ backgroundColor: colorDef.hex }}
                      aria-hidden="true"
                    >
                      <BookOpen
                        className="w-4 h-4"
                        strokeWidth={2.2}
                        style={{ color: colorDef.textOnSolid }}
                      />
                    </span>

                    {/* Notebook Title + Meta */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-[21px] font-bold text-[#14121d] leading-tight truncate">
                          {nb.title}
                        </p>
                        {nb.isPinned && (
                          <Pin
                            className="w-3.5 h-3.5 text-[#7547F5] shrink-0 fill-[#7547F5]"
                            strokeWidth={2.2}
                            aria-label="Pinned"
                          />
                        )}
                      </div>
                      <p className="text-[17px] font-medium text-[#656077] mt-0.5 truncate">
                        {pageLabel} · Edited {formatModifiedDate(nb.updatedAt)}
                      </p>
                    </div>
                  </Link>

                  {/* Three-dot Menu */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(isMenuOpen ? null : nb.id);
                      }}
                      aria-label={`Options for ${nb.title}`}
                      aria-expanded={isMenuOpen}
                      className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[#656077] hover:bg-[#F4F0FE] hover:text-[#14121d] transition-colors cursor-pointer"
                    >
                      <MoreVertical className="w-5 h-5" strokeWidth={2} />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-10 z-30 w-44 rounded-[14px] border-2 border-[#EAE7F2] bg-white p-1.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openRenameModal(nb)}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[17px] font-semibold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 text-[#656077]" strokeWidth={2} />
                          Rename
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleTogglePin(nb)}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[17px] font-semibold text-[#14121d] hover:bg-[#F4F0FE] text-left cursor-pointer"
                        >
                          <Pin className="w-4 h-4 text-[#7547F5]" strokeWidth={2} />
                          {nb.isPinned ? "Unpin" : "Pin"}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleDelete(nb)}
                          className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[17px] font-semibold text-[#FF684A] hover:bg-[#FFF1EE] text-left cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 text-[#FF684A]" strokeWidth={2} />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Create / Rename Notebook Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNotebook ? "Rename Notebook" : "Add to Notes"}
        subtitle="Personal Main Notes notebook"
        maxWidthClass="max-w-[440px]"
      >
        <form onSubmit={handleSaveModal} className="space-y-5">
          <div>
            <label
              htmlFor="dashboard-notebook-title"
              className="block text-[17px] font-bold text-[#14121d] mb-1.5"
            >
              Notebook Name
            </label>
            <input
              id="dashboard-notebook-title"
              type="text"
              required
              autoFocus
              value={notebookTitle}
              onChange={(e) => setNotebookTitle(e.target.value)}
              placeholder="e.g., Content Ideas, Brand Strategy..."
              className="w-full h-12 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[19px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[17px] font-bold text-[#14121d] mb-2">
              Cover Color
            </span>
            <PopColorPicker value={coverColor} onChange={setCoverColor} />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-11 px-4 rounded-[12px] border border-[#EAE7F2] bg-white text-[17px] font-bold text-[#656077] hover:text-[#14121d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingModal || !notebookTitle.trim()}
              className="h-11 px-5 rounded-[12px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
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
    </section>
  );
}
