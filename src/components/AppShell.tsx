"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  FolderOpen,
  LayoutDashboard,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { BloomLogo } from "./BloomLogo";
import { AccountSwitcherMenu } from "./AccountSwitcherMenu";
import { useBloom } from "@/context/BloomContext";

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, accent: "#7547F5", border: "#DDD3FC" },
  { href: "/clients", label: "My Clients", icon: Users, accent: "#FF684A", border: "#FFD1C7" },
  { href: "/ai", label: "Bloom AI", icon: Sparkles, accent: "#7547F5", border: "#DDD3FC" },
  { href: "/calendar", label: "Content Calendar", icon: CalendarDays, accent: "#FF85B3", border: "#FFD4E5" },
  { href: "/todos", label: "To-Do List", icon: CheckSquare, accent: "#B9E85B", border: "#DCF0B4" },
  { href: "/notes", label: "Notes", icon: BookOpen, accent: "#7547F5", border: "#DDD3FC" },
  { href: "/files", label: "File Library", icon: FolderOpen, accent: "#FFD84D", border: "#FCEBB0" },
];

const MOBILE_NAV_ITEMS = [
  { href: "/", shortLabel: "Home", icon: LayoutDashboard, accent: "#7547F5", featured: false },
  { href: "/clients", shortLabel: "Clients", icon: Users, accent: "#FF684A", featured: false },
  { href: "/ai", shortLabel: "Bloom AI", icon: Sparkles, accent: "#7547F5", featured: true },
  { href: "/calendar", shortLabel: "Calendar", icon: CalendarDays, accent: "#FF85B3", featured: false },
];

const SETTINGS_ITEM = {
  href: "/settings",
  label: "Settings",
  icon: Settings,
};

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isDarkTextAccent(accent: string): boolean {
  return accent === "#FFD84D" || accent === "#B9E85B" || accent === "#FF85B3";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const { syncError, clearSyncError } = useBloom();

  // Auth pages render standalone without navigation shell
  if (
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password"
  ) {
    return <main className="min-h-screen bg-white">{children}</main>;
  }

  const isMoreActive =
    isRouteActive(pathname, "/todos") ||
    isRouteActive(pathname, "/files") ||
    isRouteActive(pathname, "/notes");

  return (
    <div className="min-h-screen bg-white text-[#14121d] overflow-x-hidden">
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col fixed left-0 top-0 h-[100dvh] bg-white border-r border-[#EAE7F2] transition-[width] duration-200 ease-in-out z-30 ${
          collapsed ? "w-[82px]" : "w-[256px]"
        }`}
      >
        <div
          className={`flex items-center shrink-0 h-[76px] border-b border-[#EAE7F2] ${
            collapsed ? "justify-center px-2" : "justify-between px-5"
          }`}
        >
          <Link href="/" className="focus:outline-none">
            <BloomLogo size={30} showWordmark={!collapsed} />
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="p-2 rounded-[14px] text-[#656077] hover:text-[#14121d] hover:bg-[#F4F0FE] transition-colors"
            >
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center shrink-0 pt-3">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-2 rounded-[14px] text-[#656077] hover:text-[#14121d] hover:bg-[#F4F0FE] transition-colors"
            >
              <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <nav
          aria-label="Primary navigation"
          className="flex-1 min-h-0 flex flex-col gap-1.5 p-3 overflow-y-auto overflow-x-hidden"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const active = isRouteActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`group flex items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-[20px] leading-tight transition-colors border ${
                  collapsed ? "justify-center px-0" : ""
                } ${
                  active
                    ? "bg-white font-bold text-[#14121d]"
                    : "border-transparent text-[#656077] font-medium hover:bg-[#F9F8FC] hover:text-[#14121d]"
                }`}
                style={active ? { borderColor: item.border } : undefined}
              >
                <span
                  className="flex items-center justify-center w-8 h-8 rounded-[10px] shrink-0 transition-colors"
                  style={{
                    backgroundColor: active ? item.accent : "transparent",
                    color: active
                      ? isDarkTextAccent(item.accent)
                        ? "#14121d"
                        : "#FFFFFF"
                      : "#656077",
                  }}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} />
                </span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Profile Switcher & Settings Link */}
        <div className="shrink-0 p-3 border-t border-[#EAE7F2] space-y-1.5">
          <AccountSwitcherMenu variant="sidebar" collapsed={collapsed} />
          <Link
            href={SETTINGS_ITEM.href}
            aria-label={SETTINGS_ITEM.label}
            title={collapsed ? SETTINGS_ITEM.label : undefined}
            className={`flex items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-[20px] leading-tight transition-colors border ${
              collapsed ? "justify-center px-0" : ""
            } ${
              isRouteActive(pathname, SETTINGS_ITEM.href)
                ? "bg-white border-[#DDD3FC] font-bold text-[#14121d]"
                : "border-transparent text-[#656077] font-medium hover:bg-[#F9F8FC] hover:text-[#14121d]"
            }`}
          >
            <span
              className="flex items-center justify-center w-8 h-8 rounded-[10px] shrink-0"
              style={{
                backgroundColor: isRouteActive(pathname, SETTINGS_ITEM.href)
                  ? "#7547F5"
                  : "transparent",
                color: isRouteActive(pathname, SETTINGS_ITEM.href)
                  ? "#FFFFFF"
                  : "#656077",
              }}
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </span>
            {!collapsed && <span className="truncate">Settings</span>}
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={`min-w-0 flex flex-col min-h-screen bg-white transition-[margin-left] duration-200 ease-in-out ${
          collapsed ? "md:ml-[82px]" : "md:ml-[256px]"
        }`}
      >
        {/* Mobile Top Header with Settings in Top-Right */}
        <header className="md:hidden sticky top-0 z-30 min-h-[calc(64px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-white border-b border-[#EAE7F2] px-4 flex items-center justify-between">
          <Link href="/" className="focus:outline-none">
            <BloomLogo size={26} />
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className={`flex items-center justify-center w-10 h-10 rounded-[14px] border transition-colors ${
              isRouteActive(pathname, "/settings")
                ? "bg-[#7547F5] border-[#7547F5] text-white"
                : "bg-white border-[#DDD3FC] text-[#14121d] hover:bg-[#F4F0FE]"
            }`}
          >
            <Settings className="w-[19px] h-[19px]" strokeWidth={1.9} />
          </Link>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full bg-white px-4 pt-6 pb-28 sm:px-6 md:px-10 md:py-9 lg:px-12">
          <div className="mx-auto w-full max-w-[1280px]">
            {syncError && (
              <div className="mb-6 rounded-[16px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-3 flex items-center justify-between gap-3 text-[18px] font-semibold text-[#9F2912]">
                <span>{syncError}</span>
                <button
                  type="button"
                  onClick={clearSyncError}
                  className="text-[15px] font-bold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>

      {/* Mobile "More" Menu Sheet (contains Files & Notes) */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/30"
          onClick={() => setMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More navigation options"
        >
          <div
            className="absolute bottom-[calc(74px+env(safe-area-inset-bottom))] right-3 left-3 max-w-[360px] ml-auto rounded-[22px] border-2 border-[#DDD3FC] bg-white p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-1 border-b border-[#EAE7F2]">
              <span className="text-[19px] font-bold text-[#14121d]">More</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-[10px] text-[#656077] hover:text-[#14121d] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </div>
            <Link
              href="/todos"
              onClick={() => setMoreOpen(false)}
              className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[19px] font-bold border transition-colors ${
                isRouteActive(pathname, "/todos")
                  ? "border-[#DCF0B4] bg-[#F5FCE6] text-[#14121d]"
                  : "border-transparent text-[#14121d] hover:bg-[#F9F8FC]"
              }`}
            >
              <span className="w-9 h-9 rounded-[11px] bg-[#B9E85B] text-[#14121d] flex items-center justify-center shrink-0">
                <CheckSquare className="w-[18px] h-[18px]" strokeWidth={2} />
              </span>
              Tasks
            </Link>
            <Link
              href="/files"
              onClick={() => setMoreOpen(false)}
              className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[19px] font-bold border transition-colors ${
                isRouteActive(pathname, "/files")
                  ? "border-[#FCEBB0] bg-[#FFFBE6] text-[#14121d]"
                  : "border-transparent text-[#14121d] hover:bg-[#F9F8FC]"
              }`}
            >
              <span className="w-9 h-9 rounded-[11px] bg-[#FFD84D] text-[#14121d] flex items-center justify-center shrink-0">
                <FolderOpen className="w-[18px] h-[18px]" strokeWidth={2} />
              </span>
              File Library
            </Link>
            <Link
              href="/notes"
              onClick={() => setMoreOpen(false)}
              className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[19px] font-bold border transition-colors ${
                isRouteActive(pathname, "/notes")
                  ? "border-[#DDD3FC] bg-[#F4F0FE] text-[#14121d]"
                  : "border-transparent text-[#14121d] hover:bg-[#F9F8FC]"
              }`}
            >
              <span className="w-9 h-9 rounded-[11px] bg-[#7547F5] text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-[18px] h-[18px]" strokeWidth={2} />
              </span>
              Notes
            </Link>
            <div
              aria-disabled="true"
              className="flex items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-[19px] font-bold border border-transparent text-[#9892AC] cursor-not-allowed"
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-[11px] bg-[#F4F2F8] text-[#9892AC] flex items-center justify-center shrink-0">
                  <Wrench className="w-[18px] h-[18px]" strokeWidth={2} />
                </span>
                Tools
              </span>
              <span className="rounded-full bg-[#F4F2F8] px-2.5 py-0.5 text-[12px] font-bold text-[#656077]">
                Soon
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation: Home, Clients, Bloom AI, Calendar, More */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#EAE7F2] px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active = isRouteActive(pathname, item.href);
            const Icon = item.icon;
            const isFeatured = item.featured;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex flex-col items-center justify-center gap-1 py-1 rounded-[14px] transition-colors"
              >
                <span
                  className={`flex items-center justify-center rounded-[12px] transition-colors ${
                    isFeatured ? "w-11 h-8" : "w-9 h-7 rounded-[10px]"
                  }`}
                  style={{
                    backgroundColor: isFeatured
                      ? "#7547F5"
                      : active
                        ? item.accent
                        : "transparent",
                    color: isFeatured
                      ? "#FFFFFF"
                      : active
                        ? isDarkTextAccent(item.accent)
                          ? "#14121d"
                          : "#FFFFFF"
                        : "#656077",
                  }}
                >
                  <Icon
                    className={isFeatured ? "w-[19px] h-[19px]" : "w-[18px] h-[18px]"}
                    strokeWidth={active || isFeatured ? 2.2 : 1.75}
                  />
                </span>
                <span
                  className={`text-[13px] leading-none whitespace-nowrap ${
                    isFeatured
                      ? "font-bold text-[#7547F5]"
                      : active
                        ? "font-bold text-[#14121d]"
                        : "font-medium text-[#656077]"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className="flex flex-col items-center justify-center gap-1 py-1 rounded-[14px] transition-colors cursor-pointer"
          >
            <span
              className="flex items-center justify-center w-9 h-7 rounded-[10px] transition-colors"
              style={{
                backgroundColor:
                  moreOpen || isMoreActive ? "#FFD84D" : "transparent",
                color: moreOpen || isMoreActive ? "#14121d" : "#656077",
              }}
            >
              <MoreHorizontal
                className="w-[18px] h-[18px]"
                strokeWidth={moreOpen || isMoreActive ? 2.2 : 1.75}
              />
            </span>
            <span
              className={`text-[13px] leading-none ${
                moreOpen || isMoreActive
                  ? "font-bold text-[#14121d]"
                  : "font-medium text-[#656077]"
              }`}
            >
              More
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
