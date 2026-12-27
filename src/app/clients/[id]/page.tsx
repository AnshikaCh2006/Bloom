"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FolderOpen,
  Palette,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";

const TabSkeleton = ({ border }: { border: string }) => (
  <div
    className="h-64 rounded-[22px] border-2 bg-white animate-pulse"
    style={{ borderColor: border }}
  />
);

const ContentCalendarView = dynamic(
  () =>
    import("@/components/ContentCalendarView").then((mod) => ({
      default: mod.ContentCalendarView,
    })),
  { ssr: false, loading: () => <TabSkeleton border="#FFD4E5" /> }
);
const TaskListPanel = dynamic(
  () =>
    import("@/components/TaskListPanel").then((mod) => ({
      default: mod.TaskListPanel,
    })),
  { ssr: false, loading: () => <TabSkeleton border="#DCF0B4" /> }
);
const FileLibraryView = dynamic(
  () =>
    import("@/components/FileLibraryView").then((mod) => ({
      default: mod.FileLibraryView,
    })),
  { ssr: false, loading: () => <TabSkeleton border="#FCEBB0" /> }
);
const NotesLibraryView = dynamic(
  () =>
    import("@/components/NotesLibraryView").then((mod) => ({
      default: mod.NotesLibraryView,
    })),
  { ssr: false, loading: () => <TabSkeleton border="#DDD3FC" /> }
);
const ClientBrandKitView = dynamic(
  () =>
    import("@/components/ClientBrandKitView").then((mod) => ({
      default: mod.ClientBrandKitView,
    })),
  { ssr: false, loading: () => <TabSkeleton border="#FFD1C7" /> }
);

type WorkspaceTab = "calendar" | "tasks" | "notes" | "files" | "brand-kit";

export default function ClientWorkspacePage() {
  const params = useParams<{ id: string }>();
  const clientId = typeof params?.id === "string" ? decodeURIComponent(params.id) : "";
  const { state, isHydrated } = useBloom();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("calendar");

  const client = state.clients.find((c) => c.id === clientId);

  if (!isHydrated) {
    return <div className="h-64 rounded-[22px] border-2 border-[#EAE7F2] bg-white" />;
  }

  if (!client) {
    return (
      <div className="rounded-[22px] border-2 border-[#FFD1C7] bg-white p-10 text-center space-y-4">
        <h1 className="text-[32px] font-bold text-[#14121d]">Client not found</h1>
        <p className="text-[18px] text-[#656077]">
          This client workspace does not exist or may have been deleted.
        </p>
        <Link
          href="/clients"
          className="inline-flex items-center gap-2 h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.3} />
          Back to My Clients
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ElementType; color: string; textColor: string }> = [
    { id: "calendar", label: "Content Calendar", icon: CalendarDays, color: "#FF85B3", textColor: "#14121d" },
    { id: "tasks", label: "Tasks", icon: CheckSquare, color: "#B9E85B", textColor: "#14121d" },
    { id: "notes", label: "Notes", icon: BookOpen, color: "#7547F5", textColor: "#FFFFFF" },
    { id: "files", label: "Files", icon: FolderOpen, color: "#FFD84D", textColor: "#14121d" },
    { id: "brand-kit", label: "Brand Kit", icon: Palette, color: "#FF684A", textColor: "#FFFFFF" },
  ];

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-[16px] font-bold text-[#656077] hover:text-[#14121d] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
          My Clients
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {client.logo && (
              <div className="w-12 h-12 rounded-[14px] border border-[#EAE7F2] bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={client.logo}
                  alt={client.name}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <h1 className="text-[38px] sm:text-[46px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#14121d] truncate">
              {client.name}
            </h1>
          </div>

          <Link
            href={`/calendar?client=${encodeURIComponent(client.id)}`}
            className="h-10 px-4 rounded-[12px] border-2 border-[#DDD3FC] bg-white text-[#14121d] text-[16px] font-bold inline-flex items-center gap-2 hover:bg-[#F4F0FE] transition-colors shrink-0 self-start sm:self-auto"
          >
            <CalendarDays className="w-4 h-4" strokeWidth={2} />
            Open Full Calendar
          </Link>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-11 px-4 rounded-[14px] text-[17px] font-bold inline-flex items-center gap-2 border-2 transition-colors cursor-pointer ${
                isActive
                  ? "border-transparent"
                  : "border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
              }`}
              style={
                isActive
                  ? { backgroundColor: tab.color, color: tab.textColor }
                  : undefined
              }
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content — uses exact same shared state components */}
      {activeTab === "calendar" && (
        <ContentCalendarView lockedClientId={client.id} />
      )}
      {activeTab === "tasks" && (
        <TaskListPanel
          listId={client.id}
          placeholder={`Add a task for ${client.name}...`}
          emptyMessage={`No tasks for ${client.name} yet.`}
          borderColor="#DCF0B4"
          accentColor="#B9E85B"
        />
      )}
      {activeTab === "notes" && (
        <NotesLibraryView lockedClientId={client.id} />
      )}
      {activeTab === "files" && (
        <FileLibraryView lockedClientId={client.id} />
      )}
      {activeTab === "brand-kit" && (
        <ClientBrandKitView clientId={client.id} clientName={client.name} />
      )}
    </div>
  );
}
