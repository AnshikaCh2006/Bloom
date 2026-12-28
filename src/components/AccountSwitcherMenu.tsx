"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  LogOut,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import {
  getAccountColor,
  getAccountInitials,
  isLightAvatarColor,
  type SavedAccount,
} from "@/lib/auth/multiAccount";

function AccountAvatar({
  name,
  email,
  avatarUrl,
  userId,
  size = 34,
}: {
  name: string;
  email: string;
  avatarUrl: string | null;
  userId: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const bg = getAccountColor(userId || email || "bloom");
  const isLight = isLightAvatarColor(bg);
  const initials = getAccountInitials(name, email);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || email || "Account avatar"}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 border border-[#EAE7F2]"
      />
    );
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color: isLight ? "#14121d" : "#FFFFFF",
        fontSize: Math.max(11, Math.round(size * 0.38)),
      }}
      className="rounded-full inline-flex items-center justify-center font-extrabold shrink-0 select-none"
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

interface AccountSwitcherMenuProps {
  variant: "sidebar" | "settings";
  collapsed?: boolean;
}

export function AccountSwitcherMenu({
  variant,
  collapsed = false,
}: AccountSwitcherMenuProps) {
  const {
    state,
    savedAccounts,
    switchAccount,
    removeAccount,
    addAnotherAccount,
    signOut,
    signOutAllAccounts,
  } = useBloom();

  const [menuOpen, setMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const activeUserId = state.profile.id;
  const activeName =
    state.profile.name ||
    (state.profile.email ? state.profile.email.split("@")[0] : "Bloom Account");
  const activeEmail = state.profile.email || "";

  // Ensure the active account is always represented in the displayed list
  const accountsList: SavedAccount[] = React.useMemo(() => {
    const list = [...savedAccounts];
    if (activeUserId && !list.some((a) => a.userId === activeUserId)) {
      list.unshift({
        userId: activeUserId,
        email: activeEmail,
        name: activeName,
        avatarUrl: state.profile.avatarUrl,
        provider: "email",
        lastActiveAt: new Date().toISOString(),
        accessToken: "",
        refreshToken: "",
        expiresAt: null,
        needsReauth: false,
      });
    }
    return list.sort((a, b) => {
      if (a.userId === activeUserId) return -1;
      if (b.userId === activeUserId) return 1;
      return (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? "");
    });
  }, [savedAccounts, activeUserId, activeEmail, activeName, state.profile.avatarUrl]);

  const handleSwitch = async (userId: string) => {
    if (busyAction || userId === activeUserId) {
      setMenuOpen(false);
      return;
    }
    setSwitchError(null);
    setBusyAction(`switch:${userId}`);
    const res = await switchAccount(userId);
    if (!res.ok) {
      setSwitchError(res.error ?? "Could not switch account.");
      setBusyAction(null);
    }
  };

  const handleRemove = async (userId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (busyAction) return;
    setSwitchError(null);
    setBusyAction(`remove:${userId}`);
    await removeAccount(userId);
    setBusyAction(null);
  };

  const handleAddAccount = async () => {
    if (busyAction) return;
    setBusyAction("add");
    await addAnotherAccount();
  };

  const handleSignOut = async () => {
    if (busyAction) return;
    setBusyAction("signout");
    await signOut();
  };

  const handleSignOutAll = async () => {
    if (busyAction) return;
    setBusyAction("signout-all");
    await signOutAllAccounts();
  };

  const renderMenuBody = () => (
    <div className="space-y-2">
      <div className="px-2 pt-1 pb-1.5 flex items-center justify-between gap-2">
        <span className="text-[13px] font-bold uppercase tracking-wide text-[#8C869E]">
          Saved Accounts
        </span>
        <span className="text-[12px] font-bold text-[#656077]">
          {accountsList.length}
        </span>
      </div>

      {switchError && (
        <div className="mx-1 rounded-[12px] border border-[#FFC7BA] bg-[#FFF2EF] px-3 py-2 text-[13px] font-semibold text-[#9F2912] flex items-start gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
          <span>{switchError}</span>
        </div>
      )}

      <div className="space-y-1 max-h-[240px] overflow-y-auto pr-0.5">
        {accountsList.map((account) => {
          const isActive = account.userId === activeUserId;
          const isSwitching = busyAction === `switch:${account.userId}`;
          const isRemoving = busyAction === `remove:${account.userId}`;
          const expired = Boolean(account.needsReauth) && !isActive;

          return (
            <div
              key={account.userId}
              className={`group flex items-center gap-2.5 rounded-[14px] px-2.5 py-2 border transition-colors ${
                isActive
                  ? "border-[#DDD3FC] bg-[#F4F0FE]"
                  : "border-transparent hover:bg-[#F9F8FC]"
              }`}
            >
              <button
                type="button"
                onClick={() => handleSwitch(account.userId)}
                disabled={Boolean(busyAction)}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer disabled:opacity-60"
              >
                <AccountAvatar
                  name={account.name}
                  email={account.email}
                  avatarUrl={account.avatarUrl}
                  userId={account.userId}
                  size={34}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[16px] font-bold text-[#14121d] truncate leading-tight">
                      {account.name || account.email.split("@")[0]}
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-[#7547F5] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none shrink-0">
                        Active
                      </span>
                    )}
                    {expired && (
                      <span className="rounded-full bg-[#FF684A] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none shrink-0">
                        Re-sign in
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] font-medium text-[#656077] truncate leading-tight mt-0.5">
                    {account.email}
                  </p>
                </div>
                {isSwitching ? (
                  <Loader2 className="w-4 h-4 text-[#7547F5] animate-spin shrink-0" />
                ) : isActive ? (
                  <Check
                    className="w-4 h-4 text-[#7547F5] shrink-0"
                    strokeWidth={2.6}
                  />
                ) : null}
              </button>

              {!isActive && (
                <button
                  type="button"
                  onClick={(e) => handleRemove(account.userId, e)}
                  disabled={Boolean(busyAction)}
                  aria-label={`Remove ${account.email} from this device`}
                  title="Remove from device"
                  className="p-1.5 rounded-[10px] text-[#8C869E] hover:text-[#FF684A] hover:bg-[#FFF2EF] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isRemoving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-[#EAE7F2] pt-2 space-y-1">
        <button
          type="button"
          onClick={handleAddAccount}
          disabled={Boolean(busyAction)}
          className="w-full flex items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[15px] font-bold text-[#7547F5] hover:bg-[#F4F0FE] transition-colors cursor-pointer disabled:opacity-60"
        >
          {busyAction === "add" ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <UserPlus className="w-4 h-4 shrink-0" strokeWidth={2.2} />
          )}
          <span>Add another account</span>
        </button>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={Boolean(busyAction)}
          className="w-full flex items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[15px] font-bold text-[#4E4861] hover:bg-[#FFF2EF] hover:text-[#C43B1F] transition-colors cursor-pointer disabled:opacity-60"
        >
          {busyAction === "signout" ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.1} />
          )}
          <span>Sign Out</span>
        </button>

        {accountsList.length > 1 && (
          <button
            type="button"
            onClick={handleSignOutAll}
            disabled={Boolean(busyAction)}
            className="w-full flex items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[15px] font-bold text-[#C43B1F] hover:bg-[#FFF2EF] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busyAction === "signout-all" ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.1} />
            )}
            <span>Sign Out All Accounts</span>
          </button>
        )}
      </div>
    </div>
  );

  if (variant === "settings") {
    return (
      <section className="rounded-[22px] border-2 border-[#FFD1C7] bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-[26px] font-bold text-[#14121d]">
              Accounts & Sessions
            </h2>
            <p className="text-[18px] font-normal text-[#656077] mt-0.5">
              Switch between saved Bloom accounts securely. Passwords are never stored.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddAccount}
            disabled={Boolean(busyAction)}
            className="h-10 px-4 rounded-[12px] border-2 border-[#DDD3FC] bg-white text-[#7547F5] text-[16px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#F4F0FE] transition-colors shrink-0 cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" strokeWidth={2.2} />
            Add account
          </button>
        </div>

        <div className="rounded-[16px] border border-[#EAE7F2] bg-white p-2.5">
          {renderMenuBody()}
        </div>
      </section>
    );
  }

  // Sidebar profile menu trigger + floating popover
  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setSwitchError(null);
          setMenuOpen((prev) => !prev);
        }}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title={collapsed ? `${activeName} (${activeEmail})` : "Switch account"}
        className={`w-full flex items-center gap-2.5 rounded-[14px] px-2.5 py-2 transition-colors border cursor-pointer ${
          collapsed ? "justify-center px-0" : ""
        } ${
          menuOpen
            ? "border-[#DDD3FC] bg-[#F4F0FE]"
            : "border-transparent hover:bg-[#F9F8FC]"
        }`}
      >
        <AccountAvatar
          name={activeName}
          email={activeEmail}
          avatarUrl={state.profile.avatarUrl}
          userId={activeUserId}
          size={34}
        />
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-[16px] font-bold text-[#14121d] truncate leading-tight">
                {activeName}
              </p>
              {activeEmail && (
                <p className="text-[13px] font-medium text-[#656077] truncate leading-tight mt-0.5">
                  {activeEmail}
                </p>
              )}
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[#656077] shrink-0 transition-transform ${
                menuOpen ? "rotate-180" : ""
              }`}
              strokeWidth={2.2}
            />
          </>
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className={`absolute z-50 w-[290px] rounded-[20px] border-2 border-[#DDD3FC] bg-white p-3 shadow-sm ${
            collapsed
              ? "left-[calc(100%+12px)] bottom-0"
              : "left-0 bottom-[calc(100%+10px)]"
          }`}
        >
          {renderMenuBody()}
        </div>
      )}
    </div>
  );
}
