import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export const SAVED_ACCOUNTS_KEY = "bloom_saved_accounts_v1";

export interface SavedAccount {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  provider: "google" | "email";
  lastActiveAt: string;
  refreshToken: string;
  accessToken: string;
  expiresAt: number | null;
  needsReauth?: boolean;
}

const AVATAR_COLORS = [
  "#7547F5",
  "#FF684A",
  "#FF85B3",
  "#FFD84D",
  "#B9E85B",
];

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function getAccountInitials(name?: string | null, email?: string | null): string {
  const cleanName = (name ?? "").trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email ?? "").trim();
  if (cleanEmail) {
    return cleanEmail.slice(0, 2).toUpperCase();
  }
  return "BL";
}

export function getAccountColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function isLightAvatarColor(hex: string): boolean {
  return hex === "#FFD84D" || hex === "#B9E85B" || hex === "#FF85B3";
}

export function getSavedAccounts(): SavedAccount[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAccount =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SavedAccount).userId === "string" &&
          typeof (item as SavedAccount).email === "string"
      )
      .sort((a, b) => (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? ""));
  } catch {
    return [];
  }
}

function writeSavedAccounts(accounts: SavedAccount[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSavedAccount(account: SavedAccount): SavedAccount[] {
  const existing = getSavedAccounts().filter((a) => a.userId !== account.userId);
  const next = [account, ...existing];
  writeSavedAccounts(next);
  return next;
}

export function removeSavedAccount(userId: string): SavedAccount[] {
  const next = getSavedAccounts().filter((a) => a.userId !== userId);
  writeSavedAccounts(next);
  return next;
}

export function markAccountNeedsReauth(userId: string): SavedAccount[] {
  const next = getSavedAccounts().map((a) =>
    a.userId === userId
      ? {
          ...a,
          accessToken: "",
          refreshToken: "",
          expiresAt: null,
          needsReauth: true,
        }
      : a
  );
  writeSavedAccounts(next);
  return next;
}

export function clearAllSavedAccounts(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(SAVED_ACCOUNTS_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Clears account-specific client caches from localStorage/sessionStorage
 * while preserving the saved-accounts vault itself.
 */
export function clearAccountLocalCaches(): void {
  if (!isBrowser()) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (key === SAVED_ACCOUNTS_KEY) continue;
      if (key.startsWith("sb-")) continue;
      if (key.toLowerCase().includes("bloom")) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore
  }
}

/**
 * Saves or refreshes the currently active Supabase session in the local
 * multi-account vault. Never stores user passwords.
 */
export async function syncCurrentSessionToVault(
  supabase: SupabaseClient<Database>,
  profileOverride?: { name?: string | null; avatarUrl?: string | null }
): Promise<SavedAccount[]> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user || !session.refresh_token || !session.access_token) {
      return getSavedAccounts();
    }

    const user = session.user;
    const prev = getSavedAccounts().find((a) => a.userId === user.id);
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;

    const resolvedName =
      (profileOverride?.name ?? "").trim() ||
      (typeof meta.full_name === "string" ? meta.full_name.trim() : "") ||
      (typeof meta.name === "string" ? meta.name.trim() : "") ||
      prev?.name ||
      (user.email ? user.email.split("@")[0] : "Bloom User");

    const resolvedAvatar =
      profileOverride?.avatarUrl ??
      (typeof meta.avatar_url === "string" ? meta.avatar_url : null) ??
      (typeof meta.picture === "string" ? meta.picture : null) ??
      prev?.avatarUrl ??
      null;

    const provider: "google" | "email" =
      appMeta.provider === "google" ? "google" : "email";

    const entry: SavedAccount = {
      userId: user.id,
      email: user.email ?? prev?.email ?? "",
      name: resolvedName,
      avatarUrl: resolvedAvatar,
      provider,
      lastActiveAt: new Date().toISOString(),
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at ?? null,
      needsReauth: false,
    };

    return upsertSavedAccount(entry);
  } catch {
    return getSavedAccounts();
  }
}

export type SwitchAccountResult =
  | { ok: true; userId: string }
  | { ok: false; expired: true; email: string; error?: string }
  | { ok: false; expired: false; error: string };

/**
 * Switches the active Supabase SSR session to another saved account without
 * revoking the previous account's refresh token.
 */
export async function switchToSavedAccount(
  supabase: SupabaseClient<Database>,
  targetUserId: string
): Promise<SwitchAccountResult> {
  // 1. Preserve the current account's latest tokens first.
  await syncCurrentSessionToVault(supabase);

  const target = getSavedAccounts().find((a) => a.userId === targetUserId);
  if (!target) {
    return {
      ok: false,
      expired: false,
      error: "Account not found on this device.",
    };
  }

  if (target.needsReauth || !target.refreshToken) {
    return {
      ok: false,
      expired: true,
      email: target.email,
      error: "Your saved session expired. Please sign in again.",
    };
  }

  try {
    const { data, error } = await supabase.auth.setSession({
      access_token: target.accessToken,
      refresh_token: target.refreshToken,
    });

    if (error || !data.session?.user) {
      markAccountNeedsReauth(targetUserId);
      return {
        ok: false,
        expired: true,
        email: target.email,
        error: "Your saved session expired. Please sign in again.",
      };
    }

    // Store rotated tokens returned by Supabase.
    upsertSavedAccount({
      ...target,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
      lastActiveAt: new Date().toISOString(),
      needsReauth: false,
    });

    clearAccountLocalCaches();
    return { ok: true, userId: data.session.user.id };
  } catch (err) {
    markAccountNeedsReauth(targetUserId);
    return {
      ok: false,
      expired: true,
      email: target.email,
      error:
        err instanceof Error
          ? err.message
          : "Your saved session expired. Please sign in again.",
    };
  }
}
