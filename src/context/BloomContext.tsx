"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import {
  BloomState,
  Client,
  ContentEntry,
  ContentType,
  FileFolder,
  LibraryFile,
  PopColor,
  TodoTask,
  TaskPriority,
  UploadedCalendarPdf,
} from "@/types/bloom";
import { POP_COLOR_KEYS } from "@/lib/constants";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import {
  clearAccountLocalCaches,
  clearAllSavedAccounts,
  getSavedAccounts,
  removeSavedAccount,
  switchToSavedAccount,
  syncCurrentSessionToVault,
  type SavedAccount,
} from "@/lib/auth/multiAccount";

const DEFAULT_STATE: BloomState = {
  profile: {
    id: "",
    name: "",
    email: "",
    avatarUrl: null,
    isSignedIn: false,
  },
  clients: [],
  contentEntries: [],
  tasks: [],
  quickNotes: {},
  folders: [],
  files: [],
  calendarPdfs: [],
};

const SIGNED_URL_TTL = 60 * 60; // 1 hour

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_");
}

function collectDescendantFolderIds(
  folders: FileFolder[],
  rootId: string
): Set<string> {
  const toDelete = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const folder of folders) {
      if (
        folder.parentId &&
        toDelete.has(folder.parentId) &&
        !toDelete.has(folder.id)
      ) {
        toDelete.add(folder.id);
        added = true;
      }
    }
  }
  return toDelete;
}

interface BloomContextValue {
  state: BloomState;
  isHydrated: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  refreshData: () => Promise<void>;

  // Profile / Auth
  savedAccounts: SavedAccount[];
  updateProfileName: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutAllAccounts: () => Promise<void>;
  switchAccount: (
    userId: string
  ) => Promise<{ ok: boolean; expired?: boolean; error?: string }>;
  removeAccount: (userId: string) => Promise<void>;
  addAnotherAccount: () => Promise<void>;

  // Clients
  addClient: (name: string, logoFile?: File | null) => Promise<Client | null>;
  updateClient: (
    id: string,
    updates: { name?: string; logoFile?: File | null; removeLogo?: boolean }
  ) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;

  // Content Entries
  addContentEntry: (entry: {
    clientId: string;
    date: string;
    scheduledTime?: string | null;
    contentType: ContentType;
    idea: string;
    description: string;
  }) => Promise<ContentEntry | null>;
  updateContentEntry: (
    id: string,
    updates: Partial<
      Pick<
        ContentEntry,
        | "contentType"
        | "idea"
        | "description"
        | "date"
        | "scheduledTime"
        | "isPosted"
        | "postedAt"
        | "postedUrl"
      >
    >
  ) => Promise<void>;
  toggleContentPosted: (
    id: string,
    isPosted: boolean,
    details?: { postedAt?: string | null; postedUrl?: string | null }
  ) => Promise<void>;
  deleteContentEntry: (id: string) => Promise<void>;

  // Calendar PDFs (private calendar-pdfs bucket)
  uploadCalendarPdf: (
    clientId: string,
    file: File
  ) => Promise<UploadedCalendarPdf | null>;

  // Tasks (personal or per-client, never merged)
  addTask: (
    listId: "personal" | string,
    text: string,
    options?: { dueDate?: string | null; priority?: TaskPriority }
  ) => Promise<TodoTask | null>;
  updateTask: (
    id: string,
    text: string,
    options?: { dueDate?: string | null; priority?: TaskPriority }
  ) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  // Quick Notes (separate note per personal list and per client list)
  saveQuickNote: (
    listId: "personal" | string,
    content: string
  ) => Promise<void>;

  // Folders
  createFolder: (input: {
    name: string;
    clientId: string | null;
    parentId: string | null;
    color: PopColor;
  }) => Promise<FileFolder | null>;
  updateFolder: (
    id: string,
    updates: Partial<Pick<FileFolder, "name" | "color">>
  ) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  // Files (private client-files bucket)
  uploadFile: (input: {
    folderId: string;
    clientId: string | null;
    file: File;
  }) => Promise<LibraryFile | null>;
  renameFile: (id: string, name: string) => Promise<void>;
  moveFile: (
    id: string,
    targetFolderId: string,
    targetClientId: string | null
  ) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;
  getFreshFileUrl: (storagePath: string) => Promise<string | null>;
}

const BloomContext = createContext<BloomContextValue | null>(null);

export function BloomProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<BloomState>(DEFAULT_STATE);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const clearSyncError = useCallback(() => setSyncError(null), []);

  const loadAllData = useCallback(async () => {
    if (!supabase) {
      setIsHydrated(true);
      return;
    }

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setState(DEFAULT_STATE);
        setIsHydrated(true);
        return;
      }

      const [
        profileRes,
        clientsRes,
        contentRes,
        tasksRes,
        notesRes,
        foldersRes,
        filesRes,
        pdfsRes,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("clients")
          .select("id, name, logo_path, created_at")
          .order("created_at", { ascending: true }),
        supabase
          .from("content_entries")
          .select(
            "id, client_id, scheduled_date, scheduled_time, content_type, content_idea, content_description, is_posted, posted_at, posted_url, created_at, updated_at"
          )
          .order("scheduled_date", { ascending: true }),
        supabase
          .from("tasks")
          .select("id, scope, client_id, text, completed, due_date, priority, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("quick_notes")
          .select("id, scope, client_id, content"),
        supabase
          .from("folders")
          .select(
            "id, name, client_id, parent_id, color, is_client_root, created_at"
          )
          .order("created_at", { ascending: true }),
        supabase
          .from("files")
          .select(
            "id, folder_id, client_id, name, storage_path, mime_type, size_bytes, created_at"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("calendar_pdfs")
          .select("id, client_id, file_name, storage_path, size_bytes, created_at")
          .order("created_at", { ascending: false }),
      ]);

      // Create signed URLs for client logos and library files in parallel
      const logoPaths = (clientsRes.data ?? [])
        .map((c) => c.logo_path)
        .filter((p): p is string => Boolean(p));
      const filePaths = (filesRes.data ?? []).map((f) => f.storage_path);
      const logoUrlMap = new Map<string, string>();
      const fileUrlMap = new Map<string, string>();

      const [signedLogosRes, signedFilesRes] = await Promise.all([
        logoPaths.length > 0
          ? supabase.storage
              .from("client-logos")
              .createSignedUrls(logoPaths, SIGNED_URL_TTL)
          : Promise.resolve({ data: null }),
        filePaths.length > 0
          ? supabase.storage
              .from("client-files")
              .createSignedUrls(filePaths, SIGNED_URL_TTL)
          : Promise.resolve({ data: null }),
      ]);

      signedLogosRes.data?.forEach((item) => {
        if (item.path && item.signedUrl) {
          logoUrlMap.set(item.path, item.signedUrl);
        }
      });

      signedFilesRes.data?.forEach((item) => {
        if (item.path && item.signedUrl) {
          fileUrlMap.set(item.path, item.signedUrl);
        }
      });

      const quickNotes: Record<string, string> = {};
      (notesRes.data ?? []).forEach((n) => {
        const key = n.scope === "personal" ? "personal" : n.client_id ?? "personal";
        quickNotes[key] = n.content;
      });

      const firstError =
        clientsRes.error ||
        contentRes.error ||
        tasksRes.error ||
        notesRes.error ||
        foldersRes.error ||
        filesRes.error ||
        pdfsRes.error;

      if (firstError) {
        setSyncError(
          `Database sync issue: ${firstError.message}. Confirm supabase/migrations/0001_initial_schema.sql has been run.`
        );
      } else {
        setSyncError(null);
      }

      const resolvedProfile = {
        id: user.id,
        name:
          profileRes.data?.full_name ??
          (user.user_metadata?.full_name as string | undefined) ??
          (user.user_metadata?.name as string | undefined) ??
          "",
        email: profileRes.data?.email ?? user.email ?? "",
        avatarUrl:
          profileRes.data?.avatar_url ??
          (user.user_metadata?.avatar_url as string | undefined) ??
          null,
        isSignedIn: true,
      };

      void syncCurrentSessionToVault(supabase, {
        name: resolvedProfile.name,
        avatarUrl: resolvedProfile.avatarUrl,
      }).then((nextAccounts) => setSavedAccounts(nextAccounts));

      setState({
        profile: resolvedProfile,
        clients: (clientsRes.data ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          logoPath: c.logo_path,
          logo: c.logo_path ? logoUrlMap.get(c.logo_path) : undefined,
          createdAt: c.created_at,
        })),
        contentEntries: (contentRes.data ?? []).map((e) => ({
          id: e.id,
          clientId: e.client_id,
          date: e.scheduled_date,
          scheduledTime: e.scheduled_time ?? null,
          contentType: e.content_type,
          idea: e.content_idea,
          description: e.content_description,
          isPosted: Boolean(e.is_posted),
          postedAt: e.posted_at ?? null,
          postedUrl: e.posted_url ?? null,
          createdAt: e.created_at,
          updatedAt: e.updated_at,
        })),
        tasks: (tasksRes.data ?? []).map((t) => ({
          id: t.id,
          listId: t.scope === "personal" ? "personal" : t.client_id ?? "personal",
          text: t.text,
          completed: t.completed,
          dueDate: t.due_date ?? null,
          priority: t.priority ?? "medium",
          createdAt: t.created_at,
        })),
        quickNotes,
        folders: (foldersRes.data ?? []).map((f) => ({
          id: f.id,
          name: f.name,
          clientId: f.client_id,
          parentId: f.parent_id,
          color: f.color,
          isClientRoot: f.is_client_root,
          createdAt: f.created_at,
        })),
        files: (filesRes.data ?? []).map((f) => ({
          id: f.id,
          name: f.name,
          folderId: f.folder_id,
          clientId: f.client_id,
          mimeType: f.mime_type,
          size: Number(f.size_bytes),
          storagePath: f.storage_path,
          signedUrl: fileUrlMap.get(f.storage_path) ?? "",
          createdAt: f.created_at,
        })),
        calendarPdfs: (pdfsRes.data ?? []).map((p) => ({
          id: p.id,
          clientId: p.client_id,
          fileName: p.file_name,
          storagePath: p.storage_path,
          size: Number(p.size_bytes),
          uploadedAt: p.created_at,
        })),
      });
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Failed to load data from Supabase."
      );
    } finally {
      setIsHydrated(true);
    }
  }, [supabase]);

  useEffect(() => {
    if (pathname === "/login") {
      setIsHydrated(true);
      return;
    }
    loadAllData();
  }, [pathname, loadAllData]);

  // Load saved accounts list on client mount (avoid SSR mismatch)
  useEffect(() => {
    setSavedAccounts(getSavedAccounts());
  }, []);

  // Listen for auth state changes (persistent session refresh / sign-out)
  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setState(DEFAULT_STATE);
      } else if (event === "SIGNED_IN") {
        void syncCurrentSessionToVault(supabase).then((next) =>
          setSavedAccounts(next)
        );
        loadAllData();
      } else if (event === "TOKEN_REFRESHED") {
        void syncCurrentSessionToVault(supabase).then((next) =>
          setSavedAccounts(next)
        );
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, loadAllData]);

  const requireUserId = useCallback(async (): Promise<string | null> => {
    if (state.profile.id) return state.profile.id;
    if (!supabase) return null;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  }, [state.profile.id, supabase]);

  const updateProfileName = useCallback(
    async (name: string) => {
      if (!supabase) return;
      const userId = await requireUserId();
      if (!userId) return;
      const cleanName = name.trim();
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: cleanName || null })
        .eq("id", userId);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, name: cleanName },
      }));
      const updated = await syncCurrentSessionToVault(supabase, {
        name: cleanName,
      });
      setSavedAccounts(updated);
    },
    [supabase, requireUserId]
  );

  const signOut = useCallback(async () => {
    const activeUserId = state.profile.id;
    if (activeUserId) {
      setSavedAccounts(removeSavedAccount(activeUserId));
    }
    clearAccountLocalCaches();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setState(DEFAULT_STATE);
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  }, [supabase, state.profile.id]);

  const signOutAllAccounts = useCallback(async () => {
    clearAllSavedAccounts();
    setSavedAccounts([]);
    clearAccountLocalCaches();
    if (supabase) {
      await supabase.auth.signOut({ scope: "global" });
    }
    setState(DEFAULT_STATE);
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  }, [supabase]);

  const switchAccount = useCallback(
    async (
      targetUserId: string
    ): Promise<{ ok: boolean; expired?: boolean; error?: string }> => {
      if (!supabase) {
        return { ok: false, error: "Authentication client unavailable." };
      }
      if (targetUserId === state.profile.id) {
        return { ok: true };
      }

      const result = await switchToSavedAccount(supabase, targetUserId);
      setSavedAccounts(getSavedAccounts());

      if (!result.ok) {
        if (result.expired && typeof window !== "undefined") {
          const emailParam = result.email
            ? `&email=${encodeURIComponent(result.email)}`
            : "";
          window.location.href = `/login?addAccount=1&reauth=1${emailParam}`;
        }
        return {
          ok: false,
          expired: result.expired,
          error: result.error,
        };
      }

      // Reset all in-memory state and reload so every route/view starts isolated
      setState(DEFAULT_STATE);
      if (typeof window !== "undefined") {
        window.location.href = "/";
      }
      return { ok: true };
    },
    [supabase, state.profile.id]
  );

  const removeAccount = useCallback(
    async (targetUserId: string) => {
      const next = removeSavedAccount(targetUserId);
      setSavedAccounts(next);
      if (targetUserId === state.profile.id) {
        clearAccountLocalCaches();
        if (supabase) {
          await supabase.auth.signOut();
        }
        setState(DEFAULT_STATE);
        if (typeof window !== "undefined") {
          window.location.href = "/login";
        }
      }
    },
    [supabase, state.profile.id]
  );

  const addAnotherAccount = useCallback(async () => {
    if (supabase) {
      const next = await syncCurrentSessionToVault(supabase, {
        name: state.profile.name,
        avatarUrl: state.profile.avatarUrl,
      });
      setSavedAccounts(next);
    }
    if (typeof window !== "undefined") {
      window.location.href = "/login?addAccount=1";
    }
  }, [supabase, state.profile.name, state.profile.avatarUrl]);

  const addClient = useCallback(
    async (name: string, logoFile?: File | null): Promise<Client | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;
      const cleanName = name.trim();
      if (!cleanName) return null;

      let logoPath: string | null = null;
      let signedLogoUrl: string | undefined;

      if (logoFile) {
        const path = `${userId}/logos/${Date.now()}_${sanitizeFileName(
          logoFile.name
        )}`;
        const { error: uploadError } = await supabase.storage
          .from("client-logos")
          .upload(path, logoFile, { upsert: true });
        if (uploadError) {
          setSyncError(`Logo upload failed: ${uploadError.message}`);
          return null;
        }
        logoPath = path;
        const { data: signed } = await supabase.storage
          .from("client-logos")
          .createSignedUrl(path, SIGNED_URL_TTL);
        signedLogoUrl = signed?.signedUrl;
      }

      const { data: clientRow, error } = await supabase
        .from("clients")
        .insert({
          user_id: userId,
          name: cleanName,
          logo_path: logoPath,
        })
        .select("id, name, logo_path, created_at")
        .single();

      if (error || !clientRow) {
        setSyncError(error?.message ?? "Failed to create client.");
        return null;
      }

      // Automatically create root folder for this client
      const autoColor = POP_COLOR_KEYS[state.clients.length % POP_COLOR_KEYS.length];
      const { data: folderRow, error: folderError } = await supabase
        .from("folders")
        .insert({
          user_id: userId,
          name: cleanName,
          client_id: clientRow.id,
          parent_id: null,
          color: autoColor,
          is_client_root: true,
        })
        .select(
          "id, name, client_id, parent_id, color, is_client_root, created_at"
        )
        .single();

      if (folderError) {
        setSyncError(folderError.message);
      }

      const newClient: Client = {
        id: clientRow.id,
        name: clientRow.name,
        logoPath: clientRow.logo_path,
        logo: signedLogoUrl,
        createdAt: clientRow.created_at,
      };

      setState((prev) => ({
        ...prev,
        clients: [...prev.clients, newClient],
        folders: folderRow
          ? [
              ...prev.folders,
              {
                id: folderRow.id,
                name: folderRow.name,
                clientId: folderRow.client_id,
                parentId: folderRow.parent_id,
                color: folderRow.color,
                isClientRoot: folderRow.is_client_root,
                createdAt: folderRow.created_at,
              },
            ]
          : prev.folders,
      }));

      return newClient;
    },
    [supabase, requireUserId, state.clients.length]
  );

  const updateClient = useCallback(
    async (
      id: string,
      updates: { name?: string; logoFile?: File | null; removeLogo?: boolean }
    ) => {
      if (!supabase) return;
      const userId = await requireUserId();
      if (!userId) return;

      const existing = state.clients.find((c) => c.id === id);
      let nextLogoPath: string | null | undefined = undefined;
      let nextSignedLogo: string | undefined = existing?.logo;

      if (updates.logoFile) {
        const path = `${userId}/logos/${Date.now()}_${sanitizeFileName(
          updates.logoFile.name
        )}`;
        const { error: uploadError } = await supabase.storage
          .from("client-logos")
          .upload(path, updates.logoFile, { upsert: true });
        if (uploadError) {
          setSyncError(`Logo upload failed: ${uploadError.message}`);
          return;
        }
        if (existing?.logoPath) {
          await supabase.storage
            .from("client-logos")
            .remove([existing.logoPath]);
        }
        nextLogoPath = path;
        const { data: signed } = await supabase.storage
          .from("client-logos")
          .createSignedUrl(path, SIGNED_URL_TTL);
        nextSignedLogo = signed?.signedUrl;
      } else if (updates.removeLogo) {
        if (existing?.logoPath) {
          await supabase.storage
            .from("client-logos")
            .remove([existing.logoPath]);
        }
        nextLogoPath = null;
        nextSignedLogo = undefined;
      }

      const payload: { name?: string; logo_path?: string | null } = {};
      if (updates.name !== undefined) payload.name = updates.name.trim();
      if (nextLogoPath !== undefined) payload.logo_path = nextLogoPath;

      const { error } = await supabase
        .from("clients")
        .update(payload)
        .eq("id", id);

      if (error) {
        setSyncError(error.message);
        return;
      }

      if (updates.name !== undefined) {
        await supabase
          .from("folders")
          .update({ name: updates.name.trim() })
          .eq("client_id", id)
          .eq("is_client_root", true);
      }

      setState((prev) => ({
        ...prev,
        clients: prev.clients.map((c) =>
          c.id === id
            ? {
                ...c,
                ...(updates.name !== undefined
                  ? { name: updates.name.trim() }
                  : {}),
                ...(nextLogoPath !== undefined
                  ? { logoPath: nextLogoPath, logo: nextSignedLogo }
                  : {}),
              }
            : c
        ),
        folders:
          updates.name !== undefined
            ? prev.folders.map((f) =>
                f.clientId === id && f.isClientRoot
                  ? { ...f, name: updates.name!.trim() }
                  : f
              )
            : prev.folders,
      }));
    },
    [supabase, requireUserId, state.clients]
  );

  const deleteClient = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const client = state.clients.find((c) => c.id === id);
      const clientFiles = state.files.filter((f) => f.clientId === id);
      const clientPdfs = state.calendarPdfs.filter((p) => p.clientId === id);

      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }

      // Clean up private storage objects
      if (client?.logoPath) {
        await supabase.storage.from("client-logos").remove([client.logoPath]);
      }
      if (clientFiles.length > 0) {
        await supabase.storage
          .from("client-files")
          .remove(clientFiles.map((f) => f.storagePath));
      }
      if (clientPdfs.length > 0) {
        await supabase.storage
          .from("calendar-pdfs")
          .remove(clientPdfs.map((p) => p.storagePath));
      }

      setState((prev) => {
        const remainingFolders = prev.folders.filter((f) => f.clientId !== id);
        const removedFolderIds = new Set(
          prev.folders.filter((f) => f.clientId === id).map((f) => f.id)
        );
        const nextQuickNotes = { ...prev.quickNotes };
        delete nextQuickNotes[id];

        return {
          ...prev,
          clients: prev.clients.filter((c) => c.id !== id),
          contentEntries: prev.contentEntries.filter((e) => e.clientId !== id),
          tasks: prev.tasks.filter((t) => t.listId !== id),
          quickNotes: nextQuickNotes,
          folders: remainingFolders,
          files: prev.files.filter(
            (f) => f.clientId !== id && !removedFolderIds.has(f.folderId)
          ),
          calendarPdfs: prev.calendarPdfs.filter((p) => p.clientId !== id),
        };
      });
    },
    [supabase, state.clients, state.files, state.calendarPdfs]
  );

  const addContentEntry = useCallback(
    async (entry: {
      clientId: string;
      date: string;
      scheduledTime?: string | null;
      contentType: ContentType;
      idea: string;
      description: string;
    }): Promise<ContentEntry | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;

      const { data, error } = await supabase
        .from("content_entries")
        .insert({
          user_id: userId,
          client_id: entry.clientId,
          scheduled_date: entry.date,
          scheduled_time: entry.scheduledTime?.trim() || null,
          content_type: entry.contentType,
          content_idea: entry.idea.trim(),
          content_description: entry.description.trim(),
          is_posted: false,
          posted_at: null,
          posted_url: null,
        })
        .select(
          "id, client_id, scheduled_date, scheduled_time, content_type, content_idea, content_description, is_posted, posted_at, posted_url, created_at, updated_at"
        )
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to save content entry.");
        return null;
      }

      const created: ContentEntry = {
        id: data.id,
        clientId: data.client_id,
        date: data.scheduled_date,
        scheduledTime: data.scheduled_time ?? null,
        contentType: data.content_type,
        idea: data.content_idea,
        description: data.content_description,
        isPosted: Boolean(data.is_posted),
        postedAt: data.posted_at ?? null,
        postedUrl: data.posted_url ?? null,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };

      setState((prev) => ({
        ...prev,
        contentEntries: [...prev.contentEntries, created],
      }));
      return created;
    },
    [supabase, requireUserId]
  );

  const updateContentEntry = useCallback(
    async (
      id: string,
      updates: Partial<
        Pick<
          ContentEntry,
          | "contentType"
          | "idea"
          | "description"
          | "date"
          | "scheduledTime"
          | "isPosted"
          | "postedAt"
          | "postedUrl"
        >
      >
    ) => {
      if (!supabase) return;
      const payload: {
        content_type?: ContentType;
        content_idea?: string;
        content_description?: string;
        scheduled_date?: string;
        scheduled_time?: string | null;
        is_posted?: boolean;
        posted_at?: string | null;
        posted_url?: string | null;
      } = {};
      if (updates.contentType !== undefined)
        payload.content_type = updates.contentType;
      if (updates.idea !== undefined)
        payload.content_idea = updates.idea.trim();
      if (updates.description !== undefined)
        payload.content_description = updates.description.trim();
      if (updates.date !== undefined) payload.scheduled_date = updates.date;
      if (updates.scheduledTime !== undefined)
        payload.scheduled_time = updates.scheduledTime?.trim() || null;
      if (updates.isPosted !== undefined) payload.is_posted = updates.isPosted;
      if (updates.postedAt !== undefined) payload.posted_at = updates.postedAt;
      if (updates.postedUrl !== undefined)
        payload.posted_url = updates.postedUrl?.trim() || null;

      const { data, error } = await supabase
        .from("content_entries")
        .update(payload)
        .eq("id", id)
        .select(
          "id, client_id, scheduled_date, scheduled_time, content_type, content_idea, content_description, is_posted, posted_at, posted_url, created_at, updated_at"
        )
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to update content entry.");
        return;
      }

      setState((prev) => ({
        ...prev,
        contentEntries: prev.contentEntries.map((item) =>
          item.id === id
            ? {
                id: data.id,
                clientId: data.client_id,
                date: data.scheduled_date,
                scheduledTime: data.scheduled_time ?? null,
                contentType: data.content_type,
                idea: data.content_idea,
                description: data.content_description,
                isPosted: Boolean(data.is_posted),
                postedAt: data.posted_at ?? null,
                postedUrl: data.posted_url ?? null,
                createdAt: data.created_at,
                updatedAt: data.updated_at,
              }
            : item
        ),
      }));
    },
    [supabase]
  );

  const toggleContentPosted = useCallback(
    async (
      id: string,
      isPosted: boolean,
      details?: { postedAt?: string | null; postedUrl?: string | null }
    ) => {
      await updateContentEntry(id, {
        isPosted,
        postedAt: isPosted
          ? details?.postedAt || new Date().toISOString()
          : null,
        postedUrl: isPosted ? details?.postedUrl?.trim() || null : null,
      });
    },
    [updateContentEntry]
  );

  const deleteContentEntry = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const { error } = await supabase
        .from("content_entries")
        .delete()
        .eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        contentEntries: prev.contentEntries.filter((item) => item.id !== id),
      }));
    },
    [supabase]
  );

  const uploadCalendarPdf = useCallback(
    async (
      clientId: string,
      file: File
    ): Promise<UploadedCalendarPdf | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;

      const storagePath = `${userId}/${clientId}/${Date.now()}_${sanitizeFileName(
        file.name
      )}`;
      const { error: uploadError } = await supabase.storage
        .from("calendar-pdfs")
        .upload(storagePath, file, { contentType: "application/pdf" });

      if (uploadError) {
        setSyncError(`PDF upload failed: ${uploadError.message}`);
        return null;
      }

      const { data, error } = await supabase
        .from("calendar_pdfs")
        .insert({
          user_id: userId,
          client_id: clientId,
          file_name: file.name,
          storage_path: storagePath,
          size_bytes: file.size,
        })
        .select("id, client_id, file_name, storage_path, size_bytes, created_at")
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to record uploaded PDF.");
        return null;
      }

      const pdf: UploadedCalendarPdf = {
        id: data.id,
        clientId: data.client_id,
        fileName: data.file_name,
        storagePath: data.storage_path,
        size: Number(data.size_bytes),
        uploadedAt: data.created_at,
      };

      setState((prev) => ({
        ...prev,
        calendarPdfs: [pdf, ...prev.calendarPdfs],
      }));
      return pdf;
    },
    [supabase, requireUserId]
  );

  const addTask = useCallback(
    async (
      listId: "personal" | string,
      text: string,
      options?: { dueDate?: string | null; priority?: TaskPriority }
    ): Promise<TodoTask | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;

      const isPersonal = listId === "personal";
      const dueDate = options?.dueDate?.trim() || null;
      const priority: TaskPriority = options?.priority ?? "medium";
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: userId,
          scope: isPersonal ? "personal" : "client",
          client_id: isPersonal ? null : listId,
          text: text.trim(),
          completed: false,
          due_date: dueDate,
          priority,
        })
        .select("id, scope, client_id, text, completed, due_date, priority, created_at")
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to add task.");
        return null;
      }

      const newTask: TodoTask = {
        id: data.id,
        listId:
          data.scope === "personal" ? "personal" : data.client_id ?? "personal",
        text: data.text,
        completed: data.completed,
        dueDate: data.due_date ?? null,
        priority: data.priority ?? "medium",
        createdAt: data.created_at,
      };

      setState((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
      }));
      return newTask;
    },
    [supabase, requireUserId]
  );

  const updateTask = useCallback(
    async (
      id: string,
      text: string,
      options?: { dueDate?: string | null; priority?: TaskPriority }
    ) => {
      if (!supabase) return;
      const clean = text.trim();
      const patch: {
        text: string;
        due_date?: string | null;
        priority?: TaskPriority;
      } = { text: clean };

      if (options && "dueDate" in options) {
        patch.due_date = options.dueDate?.trim() || null;
      }
      if (options?.priority) {
        patch.priority = options.priority;
      }

      const { error } = await supabase
        .from("tasks")
        .update(patch)
        .eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                text: clean,
                ...(options && "dueDate" in options
                  ? { dueDate: options.dueDate?.trim() || null }
                  : {}),
                ...(options?.priority ? { priority: options.priority } : {}),
              }
            : t
        ),
      }));
    },
    [supabase]
  );

  const toggleTask = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const existing = state.tasks.find((t) => t.id === id);
      if (!existing) return;
      const nextCompleted = !existing.completed;

      // Optimistic update
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id ? { ...t, completed: nextCompleted } : t
        ),
      }));

      const { error } = await supabase
        .from("tasks")
        .update({ completed: nextCompleted })
        .eq("id", id);

      if (error) {
        setSyncError(error.message);
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === id ? { ...t, completed: existing.completed } : t
          ),
        }));
      }
    },
    [supabase, state.tasks]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
    },
    [supabase]
  );

  const saveQuickNote = useCallback(
    async (listId: "personal" | string, content: string) => {
      setState((prev) => ({
        ...prev,
        quickNotes: {
          ...prev.quickNotes,
          [listId]: content,
        },
      }));

      if (!supabase) return;
      const userId = await requireUserId();
      if (!userId) return;

      const isPersonal = listId === "personal";
      const matchQuery = isPersonal
        ? supabase
            .from("quick_notes")
            .select("id")
            .eq("user_id", userId)
            .eq("scope", "personal")
            .is("client_id", null)
            .maybeSingle()
        : supabase
            .from("quick_notes")
            .select("id")
            .eq("user_id", userId)
            .eq("scope", "client")
            .eq("client_id", listId)
            .maybeSingle();

      const { data: existing } = await matchQuery;

      if (existing?.id) {
        const { error } = await supabase
          .from("quick_notes")
          .update({ content })
          .eq("id", existing.id);
        if (error) setSyncError(error.message);
      } else {
        const { error } = await supabase.from("quick_notes").insert({
          user_id: userId,
          scope: isPersonal ? "personal" : "client",
          client_id: isPersonal ? null : listId,
          content,
        });
        if (error) setSyncError(error.message);
      }
    },
    [supabase, requireUserId]
  );

  const createFolder = useCallback(
    async (input: {
      name: string;
      clientId: string | null;
      parentId: string | null;
      color: PopColor;
    }): Promise<FileFolder | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;

      const { data, error } = await supabase
        .from("folders")
        .insert({
          user_id: userId,
          name: input.name.trim(),
          client_id: input.clientId,
          parent_id: input.parentId,
          color: input.color,
          is_client_root: false,
        })
        .select(
          "id, name, client_id, parent_id, color, is_client_root, created_at"
        )
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to create folder.");
        return null;
      }

      const folder: FileFolder = {
        id: data.id,
        name: data.name,
        clientId: data.client_id,
        parentId: data.parent_id,
        color: data.color,
        isClientRoot: data.is_client_root,
        createdAt: data.created_at,
      };

      setState((prev) => ({
        ...prev,
        folders: [...prev.folders, folder],
      }));
      return folder;
    },
    [supabase, requireUserId]
  );

  const updateFolder = useCallback(
    async (
      id: string,
      updates: Partial<Pick<FileFolder, "name" | "color">>
    ) => {
      if (!supabase) return;
      const payload: { name?: string; color?: PopColor } = {};
      if (updates.name !== undefined) payload.name = updates.name.trim();
      if (updates.color !== undefined) payload.color = updates.color;

      const { error } = await supabase
        .from("folders")
        .update(payload)
        .eq("id", id);

      if (error) {
        setSyncError(error.message);
        return;
      }

      setState((prev) => ({
        ...prev,
        folders: prev.folders.map((f) =>
          f.id === id
            ? {
                ...f,
                ...(updates.name !== undefined
                  ? { name: updates.name.trim() }
                  : {}),
                ...(updates.color !== undefined ? { color: updates.color } : {}),
              }
            : f
        ),
      }));
    },
    [supabase]
  );

  const deleteFolder = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const idsToDelete = collectDescendantFolderIds(state.folders, id);
      const filesToRemove = state.files.filter((f) =>
        idsToDelete.has(f.folderId)
      );

      const { error } = await supabase.from("folders").delete().eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }

      if (filesToRemove.length > 0) {
        await supabase.storage
          .from("client-files")
          .remove(filesToRemove.map((f) => f.storagePath));
      }

      setState((prev) => ({
        ...prev,
        folders: prev.folders.filter((f) => !idsToDelete.has(f.id)),
        files: prev.files.filter((file) => !idsToDelete.has(file.folderId)),
      }));
    },
    [supabase, state.folders, state.files]
  );

  const uploadFile = useCallback(
    async (input: {
      folderId: string;
      clientId: string | null;
      file: File;
    }): Promise<LibraryFile | null> => {
      if (!supabase) return null;
      const userId = await requireUserId();
      if (!userId) return null;

      const storagePath = `${userId}/${input.folderId}/${Date.now()}_${sanitizeFileName(
        input.file.name
      )}`;

      const { error: uploadError } = await supabase.storage
        .from("client-files")
        .upload(storagePath, input.file, {
          contentType: input.file.type || "application/octet-stream",
        });

      if (uploadError) {
        setSyncError(`File upload failed: ${uploadError.message}`);
        return null;
      }

      const { data, error } = await supabase
        .from("files")
        .insert({
          user_id: userId,
          folder_id: input.folderId,
          client_id: input.clientId,
          name: input.file.name,
          storage_path: storagePath,
          mime_type: input.file.type || "application/octet-stream",
          size_bytes: input.file.size,
        })
        .select(
          "id, folder_id, client_id, name, storage_path, mime_type, size_bytes, created_at"
        )
        .single();

      if (error || !data) {
        setSyncError(error?.message ?? "Failed to save file metadata.");
        return null;
      }

      const { data: signed } = await supabase.storage
        .from("client-files")
        .createSignedUrl(storagePath, SIGNED_URL_TTL);

      const created: LibraryFile = {
        id: data.id,
        name: data.name,
        folderId: data.folder_id,
        clientId: data.client_id,
        mimeType: data.mime_type,
        size: Number(data.size_bytes),
        storagePath: data.storage_path,
        signedUrl: signed?.signedUrl ?? "",
        createdAt: data.created_at,
      };

      setState((prev) => ({
        ...prev,
        files: [created, ...prev.files],
      }));
      return created;
    },
    [supabase, requireUserId]
  );

  const renameFile = useCallback(
    async (id: string, name: string) => {
      if (!supabase) return;
      const clean = name.trim();
      const { error } = await supabase
        .from("files")
        .update({ name: clean })
        .eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        files: prev.files.map((f) => (f.id === id ? { ...f, name: clean } : f)),
      }));
    },
    [supabase]
  );

  const moveFile = useCallback(
    async (
      id: string,
      targetFolderId: string,
      targetClientId: string | null
    ) => {
      if (!supabase) return;
      const { error } = await supabase
        .from("files")
        .update({
          folder_id: targetFolderId,
          client_id: targetClientId,
        })
        .eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      setState((prev) => ({
        ...prev,
        files: prev.files.map((f) =>
          f.id === id
            ? { ...f, folderId: targetFolderId, clientId: targetClientId }
            : f
        ),
      }));
    },
    [supabase]
  );

  const deleteFile = useCallback(
    async (id: string) => {
      if (!supabase) return;
      const target = state.files.find((f) => f.id === id);
      const { error } = await supabase.from("files").delete().eq("id", id);
      if (error) {
        setSyncError(error.message);
        return;
      }
      if (target?.storagePath) {
        await supabase.storage
          .from("client-files")
          .remove([target.storagePath]);
      }
      setState((prev) => ({
        ...prev,
        files: prev.files.filter((f) => f.id !== id),
      }));
    },
    [supabase, state.files]
  );

  const getFreshFileUrl = useCallback(
    async (storagePath: string): Promise<string | null> => {
      if (!supabase) return null;
      const { data } = await supabase.storage
        .from("client-files")
        .createSignedUrl(storagePath, SIGNED_URL_TTL);
      return data?.signedUrl ?? null;
    },
    [supabase]
  );

  const value = useMemo<BloomContextValue>(
    () => ({
      state,
      isHydrated,
      syncError,
      clearSyncError,
      refreshData: loadAllData,
      savedAccounts,
      updateProfileName,
      signOut,
      signOutAllAccounts,
      switchAccount,
      removeAccount,
      addAnotherAccount,
      addClient,
      updateClient,
      deleteClient,
      addContentEntry,
      updateContentEntry,
      toggleContentPosted,
      deleteContentEntry,
      uploadCalendarPdf,
      addTask,
      updateTask,
      toggleTask,
      deleteTask,
      saveQuickNote,
      createFolder,
      updateFolder,
      deleteFolder,
      uploadFile,
      renameFile,
      moveFile,
      deleteFile,
      getFreshFileUrl,
    }),
    [
      state,
      isHydrated,
      syncError,
      clearSyncError,
      loadAllData,
      savedAccounts,
      updateProfileName,
      signOut,
      signOutAllAccounts,
      switchAccount,
      removeAccount,
      addAnotherAccount,
      addClient,
      updateClient,
      deleteClient,
      addContentEntry,
      updateContentEntry,
      toggleContentPosted,
      deleteContentEntry,
      uploadCalendarPdf,
      addTask,
      updateTask,
      toggleTask,
      deleteTask,
      saveQuickNote,
      createFolder,
      updateFolder,
      deleteFolder,
      uploadFile,
      renameFile,
      moveFile,
      deleteFile,
      getFreshFileUrl,
    ]
  );

  return (
    <BloomContext.Provider value={value}>{children}</BloomContext.Provider>
  );
}

export function useBloom(): BloomContextValue {
  const ctx = useContext(BloomContext);
  if (!ctx) {
    throw new Error("useBloom must be used within a BloomProvider");
  }
  return ctx;
}
