"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FolderOpen,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { Client } from "@/types/bloom";
import { POP_COLOR_KEYS, POP_COLORS } from "@/lib/constants";
import { Modal } from "@/components/Modal";

export default function ClientsPage() {
  const { state, isHydrated, addClient, updateClient, deleteClient } = useBloom();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientLogoPreview, setClientLogoPreview] = useState<string | undefined>(
    undefined
  );
  const [clientLogoFile, setClientLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteClient, setConfirmDeleteClient] = useState<Client | null>(
    null
  );

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const openAddModal = () => {
    setEditingClient(null);
    setClientName("");
    setClientLogoPreview(undefined);
    setClientLogoFile(null);
    setRemoveLogo(false);
    setModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setClientName(client.name);
    setClientLogoPreview(client.logo);
    setClientLogoFile(null);
    setRemoveLogo(false);
    setModalOpen(true);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setClientLogoFile(file);
    setRemoveLogo(false);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setClientLogoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = clientName.trim();
    if (!clean || saving) return;

    setSaving(true);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, {
          name: clean,
          logoFile: clientLogoFile,
          removeLogo,
        });
      } else {
        await addClient(clean, clientLogoFile);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
            My Clients
          </h1>
          <p className="text-[21px] font-normal text-[#656077] mt-1">
            Each client gets an independent workspace with their own calendar, tasks, and file folder.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="h-12 px-5 rounded-[14px] bg-[#FF684A] text-white text-[20px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
        >
          <Plus className="w-[18px] h-[18px]" strokeWidth={2.5} />
          Add Client
        </button>
      </header>

      {!isHydrated ? (
        <div className="h-48 rounded-[22px] border-2 border-[#FFD1C7] bg-white" />
      ) : state.clients.length === 0 ? (
        <div className="rounded-[22px] border-2 border-[#FFD1C7] bg-white p-12 text-center">
          <h2 className="text-[28px] font-bold text-[#14121d]">
            No clients yet
          </h2>
          <p className="text-[18px] font-normal text-[#656077] mt-1.5 max-w-md mx-auto">
            Add your first client to automatically create their workspace and file folder.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-6 h-11 px-5 rounded-[14px] bg-[#FF684A] text-white text-[18px] font-bold inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.5} />
            Add First Client
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {state.clients.map((client, idx) => {
            const colorKey = POP_COLOR_KEYS[idx % POP_COLOR_KEYS.length];
            const palette = POP_COLORS[colorKey];

            return (
              <div
                key={client.id}
                className="rounded-[22px] border-2 bg-white p-6 flex flex-col justify-between gap-6"
                style={{ borderColor: palette.pastelBorder }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {client.logo ? (
                      <div className="w-12 h-12 rounded-[14px] border border-[#EAE7F2] bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={client.logo}
                          alt={client.name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div
                        className="w-12 h-12 rounded-[14px] flex items-center justify-center text-[22px] font-extrabold shrink-0"
                        style={{
                          backgroundColor: palette.hex,
                          color: palette.textOnSolid,
                        }}
                      >
                        {client.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <h2 className="text-[26px] font-bold text-[#14121d] leading-tight truncate">
                      {client.name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(client)}
                      aria-label={`Edit ${client.name}`}
                      className="p-2 rounded-[10px] text-[#656077] hover:text-[#7547F5] hover:bg-[#F4F0FE] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteClient(client)}
                      aria-label={`Delete ${client.name}`}
                      className="p-2 rounded-[10px] text-[#656077] hover:text-[#FF684A] hover:bg-[#FFF2EF] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <Link
                    href={`/calendar?client=${encodeURIComponent(client.id)}`}
                    className="h-12 px-4 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                  >
                    <CalendarDays className="w-[19px] h-[19px]" strokeWidth={2} />
                    View Content Calendar
                  </Link>
                  <Link
                    href={`/clients/${encodeURIComponent(client.id)}`}
                    className="h-12 px-4 rounded-[14px] border-2 border-[#EAE7F2] bg-white text-[#14121d] text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:border-[#DDD3FC] transition-colors"
                  >
                    <FolderOpen className="w-[18px] h-[18px]" strokeWidth={2} />
                    Open Workspace
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Client Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingClient ? "Edit Client" : "Add Client"}
        borderColor="#FFD1C7"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label
              htmlFor="bloom-client-name"
              className="block text-[16px] font-bold text-[#14121d] mb-1.5"
            >
              Client Name
            </label>
            <input
              id="bloom-client-name"
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Client Name"
              className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[16px] font-bold text-[#14121d] mb-2">
              Company Logo{" "}
              <span className="font-normal text-[#656077]">(optional)</span>
            </span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="flex items-center gap-4">
              {clientLogoPreview ? (
                <div className="relative w-16 h-16 rounded-[16px] border-2 border-[#EAE7F2] bg-white p-1.5 flex items-center justify-center overflow-hidden">
                  <img
                    src={clientLogoPreview}
                    alt="Client logo preview"
                    className="w-full h-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setClientLogoPreview(undefined);
                      setClientLogoFile(null);
                      setRemoveLogo(true);
                    }}
                    aria-label="Remove logo"
                    className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#FF684A] text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="h-16 px-5 rounded-[16px] border-2 border-dashed border-[#DDD3FC] bg-white text-[#656077] text-[16px] font-bold inline-flex items-center gap-2 hover:text-[#14121d] hover:border-[#7547F5] transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5" strokeWidth={1.9} />
                  Upload logo
                </button>
              )}
              {clientLogoPreview && (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="h-10 px-4 rounded-[12px] border border-[#EAE7F2] text-[16px] font-bold text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
                >
                  Replace logo
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 px-5 rounded-[14px] bg-[#FF684A] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingClient
                  ? "Save Changes"
                  : "Add Client"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(confirmDeleteClient)}
        onClose={() => setConfirmDeleteClient(null)}
        title="Delete Client"
        borderColor="#FFD1C7"
      >
        {confirmDeleteClient && (
          <div className="space-y-5">
            <p className="text-[18px] text-[#656077] leading-relaxed">
              Delete{" "}
              <strong className="text-[#14121d]">
                {confirmDeleteClient.name}
              </strong>
              ? This will permanently remove their content calendar entries, client tasks, quick notes, folders, and uploaded files from Supabase.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteClient(null)}
                className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDeleteClient.id;
                  setConfirmDeleteClient(null);
                  await deleteClient(id);
                }}
                className="h-11 px-5 rounded-[14px] bg-[#FF684A] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer"
              >
                Delete Client
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
