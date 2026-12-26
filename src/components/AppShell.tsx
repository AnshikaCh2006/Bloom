"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  CheckSquare,
  FolderOpen,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { BloomLogo } from "./BloomLogo";
import { useBloom } from "@/context/BloomContext";

const MAIN_NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard, accent: "#7547F5", border: "#DDD3FC" },
  { href: "/clients", label: "My Clients", shortLabel: "Clients", icon: Users, accent: "#FF684A", border: "#FFD1C7" },
  { href: "/calendar", label: "Content Calendar", shortLabel: "Calendar", icon: CalendarDays, accent: "#FF85B3", border: "#FFD4E5" },
  { href: "/todos", label: "To-Do List", shortLabel: "Tasks", icon: CheckSquare, accent: "#B9E85B", border: "#DCF0B4" },
  { href: "/files", label: "File Library", shortLabel: "Files", icon: FolderOpen, accent: "#FFD84D", border: "#FCEBB0" },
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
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

  return (
    <div className="min-h-screen bg-white text-[#14121d] flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen bg-white border-r border-[#EAE7F2] transition-all duration-200 z-30 ${
          collapsed ? "w-[82px]" : "w-[256px]"
        }`}
      >
        <div
          className={`flex items-center h-[76px] border-b border-[#EAE7F2] ${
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
          <div className="flex justify-center pt-3">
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
          className="flex-1 flex flex-col gap-1.5 p-3 overflow-y-auto"
        >
          {MAIN_NAV_ITEMS.map((item) => {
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
                    color:
                      active && (item.accent === "#FFD84D" || item.accent === "#B9E85B" || item.accent === "#FF85B3")
                        ? "#14121d"
                        : active
                          ? "#FFFFFF"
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

        {/* Bottom Settings Link */}
        <div className="p-3 border-t border-[#EAE7F2]">
          <Link
            href={SETTINGS_ITEM.href}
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
      <div className="flex-1 min-w-0 flex flex-col bg-white">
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

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#EAE7F2] px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {MAIN_NAV_ITEMS.map((item) => {
            const active = isRouteActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center gap-1 py-1 rounded-[14px] transition-colors"
              >
                <span
                  className="flex items-center justify-center w-9 h-7 rounded-[10px] transition-colors"
                  style={{
                    backgroundColor: active ? item.accent : "transparent",
                    color:
                      active && (item.accent === "#FFD84D" || item.accent === "#B9E85B" || item.accent === "#FF85B3")
                        ? "#14121d"
                        : active
                          ? "#FFFFFF"
                          : "#656077",
                  }}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.1 : 1.75} />
                </span>
                <span
                  className={`text-[13px] leading-none ${
                    active ? "font-bold text-[#14121d]" : "font-medium text-[#656077]"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
