"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Download,
  Eye,
  File,
  FileText,
  FolderInput,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { FileFolder, LibraryFile, PopColor } from "@/types/bloom";
import { formatBytes } from "@/lib/constants";
import { FolderVisual } from "./FolderVisual";
import { Modal } from "./Modal";
import { PopColorPicker } from "./PopColorPicker";

interface FileLibraryViewProps {
  /** If lockedClientId is passed (e.g. inside Client Workspace), scope strictly to that client */
  lockedClientId?: string;
}

export function FileLibraryView({ lockedClientId }: FileLibraryViewProps) {
  const {
    state,
    createFolder,
    updateFolder,
    deleteFolder,
    uploadFile,
    renameFile,
    moveFile,
    deleteFile,
    getFreshFileUrl,
  } = useBloom();

  const [selectedClientFilter, setSelectedClientFilter] = useState<string>(
    lockedClientId ?? "all"
  );
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(() => {
    if (!lockedClientId) return null;
    const root = state.folders.find(
      (f) => f.clientId === lockedClientId && f.isClientRoot
    );
    return root?.id ?? null;
  });

  // Folder create/edit modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FileFolder | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderColor, setFolderColor] = useState<PopColor>("purple");

  // File rename modal
  const [renamingFile, setRenamingFile] = useState<LibraryFile | null>(null);
  const [renameFileValue, setRenameFileValue] = useState("");

  // File move modal
  const [movingFile, setMovingFile] = useState<LibraryFile | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>("");

  // File preview modal
  const [previewFile, setPreviewFile] = useState<LibraryFile | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveClientFilter = lockedClientId ?? selectedClientFilter;

  const currentFolder = useMemo(
    () => state.folders.find((f) => f.id === currentFolderId) ?? null,
    [state.folders, currentFolderId]
  );

  // Build breadcrumbs
  const breadcrumbs = useMemo(() => {
    const chain: FileFolder[] = [];
    let cursor = currentFolder;
    while (cursor) {
      chain.unshift(cursor);
      cursor = cursor.parentId
        ? state.folders.find((f) => f.id === cursor!.parentId) ?? null
        : null;
    }
    return chain;
  }, [currentFolder, state.folders]);

  const visibleFolders = useMemo(() => {
    if (currentFolderId) {
      return state.folders.filter((f) => f.parentId === currentFolderId);
    }
    if (effectiveClientFilter === "all") {
      return state.folders.filter((f) => f.parentId === null);
    }
    // Specific client at root level: show their root folder (or its children)
    return state.folders.filter(
      (f) => f.clientId === effectiveClientFilter && f.parentId === null
    );
  }, [state.folders, currentFolderId, effectiveClientFilter]);

  const visibleFiles = useMemo(() => {
    if (!currentFolderId) return [];
    return state.files.filter((f) => f.folderId === currentFolderId);
  }, [state.files, currentFolderId]);

  const handleClientFilterChange = (value: string) => {
    setSelectedClientFilter(value);
    if (value === "all") {
      setCurrentFolderId(null);
    } else {
      const clientRoot = state.folders.find(
        (f) => f.clientId === value && f.isClientRoot
      );
      setCurrentFolderId(clientRoot?.id ?? null);
    }
  };

  const openCreateFolder = () => {
    setEditingFolder(null);
    setFolderName("");
    setFolderColor("yellow");
    setFolderModalOpen(true);
  };

  const openEditFolder = (folder: FileFolder) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderColor(folder.color);
    setFolderModalOpen(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = folderName.trim();
    if (!clean) return;

    if (editingFolder) {
      await updateFolder(editingFolder.id, { name: clean, color: folderColor });
    } else {
      const parentClientId =
        currentFolder?.clientId ??
        (effectiveClientFilter !== "all" ? effectiveClientFilter : null);
      await createFolder({
        name: clean,
        clientId: parentClientId,
        parentId: currentFolderId,
        color: folderColor,
      });
    }
    setFolderModalOpen(false);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (selectedFiles.length === 0 || !currentFolderId) return;

    for (const file of selectedFiles) {
      await uploadFile({
        folderId: currentFolderId,
        clientId: currentFolder?.clientId ?? null,
        file,
      });
    }

    e.target.value = "";
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFile) return;
    const clean = renameFileValue.trim();
    if (clean) await renameFile(renamingFile.id, clean);
    setRenamingFile(null);
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingFile || !moveTargetFolderId) return;
    const targetFolder = state.folders.find((f) => f.id === moveTargetFolderId);
    if (!targetFolder || targetFolder.id === movingFile.folderId) {
      setMovingFile(null);
      return;
    }
    await moveFile(movingFile.id, targetFolder.id, targetFolder.clientId);
    setMovingFile(null);
  };

  const moveDestinationFolders = useMemo(() => {
    if (lockedClientId) {
      return state.folders.filter((f) => f.clientId === lockedClientId);
    }
    return state.folders;
  }, [state.folders, lockedClientId]);

  const handlePreview = async (file: LibraryFile) => {
    const freshUrl = file.signedUrl || (await getFreshFileUrl(file.storagePath)) || "";
    setPreviewFile({ ...file, signedUrl: freshUrl });
  };

  const handleDownload = async (file: LibraryFile) => {
    const url = file.signedUrl || (await getFreshFileUrl(file.storagePath));
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const getFolderLogo = (folder: FileFolder): string | undefined => {
    if (!folder.isClientRoot || !folder.clientId) return undefined;
    return state.clients.find((c) => c.id === folder.clientId)?.logo;
  };

  const getFolderItemCount = (folderId: string): string => {
    const subCount = state.folders.filter((f) => f.parentId === folderId).length;
    const fileCount = state.files.filter((f) => f.folderId === folderId).length;
    const parts: string[] = [];
    if (subCount > 0) parts.push(`${subCount} folder${subCount > 1 ? "s" : ""}`);
    if (fileCount > 0) parts.push(`${fileCount} file${fileCount > 1 ? "s" : ""}`);
    return parts.length > 0 ? parts.join(" · ") : "Empty";
  };

  const renderFileIcon = (mimeType: string) => {
    if (mimeType.startsWith("image/")) {
      return <ImageIcon className="w-5 h-5 text-[#7547F5]" strokeWidth={2} />;
    }
    if (mimeType === "application/pdf") {
      return <FileText className="w-5 h-5 text-[#FF684A]" strokeWidth={2} />;
    }
    return <File className="w-5 h-5 text-[#656077]" strokeWidth={2} />;
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {!lockedClientId && (
            <select
              value={effectiveClientFilter}
              onChange={(e) => handleClientFilterChange(e.target.value)}
              aria-label="Filter files by client"
              className="h-12 min-w-[215px] rounded-[14px] border-2 border-[#FCEBB0] bg-white px-4 text-[20px] font-bold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
            >
              <option value="all">All Clients</option>
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateFolder}
            className="h-12 px-4 rounded-[14px] border-2 border-[#DDD3FC] bg-white text-[#14121d] text-[19px] font-bold inline-flex items-center gap-2 hover:bg-[#F4F0FE] transition-colors cursor-pointer"
          >
            <FolderPlus className="w-[18px] h-[18px]" strokeWidth={2} />
            {currentFolderId ? "New Subfolder" : "New Folder"}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleUploadFiles}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!currentFolderId}
            title={
              currentFolderId
                ? "Upload files into this folder"
                : "Open a folder first to upload files"
            }
            className="h-12 px-4 rounded-[14px] bg-[#FFD84D] text-[#14121d] text-[19px] font-bold inline-flex items-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Upload className="w-[18px] h-[18px]" strokeWidth={2} />
            Upload Files
          </button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="flex items-center flex-wrap gap-1.5 text-[19px] font-semibold text-[#656077]">
        {!lockedClientId && (
          <button
            type="button"
            onClick={() => {
              setSelectedClientFilter("all");
              setCurrentFolderId(null);
            }}
            className={`hover:text-[#14121d] cursor-pointer ${
              !currentFolderId ? "text-[#14121d] font-bold" : ""
            }`}
          >
            All Folders
          </button>
        )}
        {breadcrumbs.map((crumb, idx) => (
          <React.Fragment key={crumb.id}>
            {(!lockedClientId || idx > 0) && (
              <ChevronRight className="w-4 h-4 text-[#9892AC]" />
            )}
            <button
              type="button"
              onClick={() => setCurrentFolderId(crumb.id)}
              className={`hover:text-[#14121d] cursor-pointer ${
                idx === breadcrumbs.length - 1 ? "text-[#14121d] font-bold" : ""
              }`}
            >
              {crumb.name}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Folders Grid */}
      {visibleFolders.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {visibleFolders.map((folder) => (
            <div key={folder.id} className="relative group">
              <FolderVisual
                color={folder.color}
                logo={getFolderLogo(folder)}
                logoAlt={folder.name}
                label={folder.name}
                meta={getFolderItemCount(folder.id)}
                onClick={() => setCurrentFolderId(folder.id)}
              />
              {/* Quick folder controls (edit color/name, delete) */}
              <div className="absolute top-[28px] right-3 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditFolder(folder);
                  }}
                  aria-label={`Customize ${folder.name}`}
                  title="Rename or change color"
                  className="w-8 h-8 rounded-[10px] bg-white border border-black/10 text-[#14121d] flex items-center justify-center hover:bg-[#F4F0FE] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
                {!folder.isClientRoot && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFolder(folder.id);
                    }}
                    aria-label={`Delete ${folder.name}`}
                    title="Delete folder"
                    className="w-8 h-8 rounded-[10px] bg-white border border-black/10 text-[#FF684A] flex items-center justify-center hover:bg-[#FFF2EF] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Files List (inside a folder) */}
      {currentFolderId && (
        <div className="space-y-3 pt-2">
          <h3 className="text-[22px] font-bold text-[#14121d]">Files</h3>
          {visibleFiles.length === 0 ? (
            <div className="rounded-[22px] border-2 border-[#FCEBB0] bg-white p-8 text-center">
              <p className="text-[18px] font-normal text-[#656077]">
                No files in this folder yet. Click <strong>Upload Files</strong> to add assets.
              </p>
            </div>
          ) : (
            <div className="rounded-[22px] border-2 border-[#EAE7F2] bg-white divide-y divide-[#EAE7F2] overflow-hidden">
              {visibleFiles.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-[#FCFBFE] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-[12px] border border-[#EAE7F2] bg-white flex items-center justify-center shrink-0">
                      {renderFileIcon(file.mimeType)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[20px] font-bold text-[#14121d] truncate">
                        {file.name}
                      </p>
                      <p className="text-[17px] font-normal text-[#656077]">
                        {formatBytes(file.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePreview(file)}
                      aria-label="Preview file"
                      title="Preview"
                      className="h-9 px-3 rounded-[10px] border border-[#EAE7F2] text-[#14121d] text-[15px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F4F0FE] cursor-pointer"
                    >
                      <Eye className="w-4 h-4" strokeWidth={2} />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingFile(file);
                        setRenameFileValue(file.name);
                      }}
                      aria-label="Rename file"
                      title="Rename"
                      className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] text-[#656077] hover:text-[#7547F5] hover:bg-[#F4F0FE] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMovingFile(file);
                        const fallback = moveDestinationFolders.find(
                          (f) => f.id !== file.folderId
                        );
                        setMoveTargetFolderId(fallback?.id ?? file.folderId);
                      }}
                      aria-label="Move file"
                      title="Move to folder"
                      className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] text-[#656077] hover:text-[#7547F5] hover:bg-[#F4F0FE] flex items-center justify-center cursor-pointer"
                    >
                      <FolderInput className="w-4 h-4" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(file)}
                      aria-label="Download file"
                      title="Download"
                      className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] text-[#656077] hover:text-[#14121d] hover:bg-[#FFFBE6] flex items-center justify-center cursor-pointer"
                    >
                      <Download className="w-4 h-4" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFile(file.id)}
                      aria-label="Delete file"
                      title="Delete"
                      className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] text-[#656077] hover:text-[#FF684A] hover:bg-[#FFF2EF] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty State when no folders exist */}
      {visibleFolders.length === 0 && !currentFolderId && (
        <div className="rounded-[22px] border-2 border-[#FCEBB0] bg-white p-10 text-center">
          <h3 className="text-[26px] font-bold text-[#14121d]">
            Your file library is empty
          </h3>
          <p className="text-[18px] font-normal text-[#656077] mt-1.5 max-w-md mx-auto">
            New clients automatically receive a colour-coded folder here, or you can create a custom folder now.
          </p>
        </div>
      )}

      {/* Create / Edit Folder Modal */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title={editingFolder ? "Customize Folder" : currentFolderId ? "New Subfolder" : "New Folder"}
        borderColor="#FCEBB0"
      >
        <form onSubmit={handleSaveFolder} className="space-y-5">
          <div>
            <label
              htmlFor="bloom-folder-name"
              className="block text-[16px] font-bold text-[#14121d] mb-1.5"
            >
              Folder Name
            </label>
            <input
              id="bloom-folder-name"
              type="text"
              required
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="e.g. Brand Assets"
              className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[16px] font-bold text-[#14121d] mb-2">
              Folder Colour
            </span>
            <PopColorPicker value={folderColor} onChange={setFolderColor} />
          </div>

          <div className="pt-2">
            <FolderVisual
              color={folderColor}
              logo={editingFolder ? getFolderLogo(editingFolder) : undefined}
              label={folderName.trim() || "Folder preview"}
              meta="Preview"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setFolderModalOpen(false)}
              className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer"
            >
              {editingFolder ? "Save Changes" : "Create Folder"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Rename File Modal */}
      <Modal
        open={Boolean(renamingFile)}
        onClose={() => setRenamingFile(null)}
        title="Rename File"
        borderColor="#DDD3FC"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <input
            type="text"
            required
            value={renameFileValue}
            onChange={(e) => setRenameFileValue(e.target.value)}
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
          />
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRenamingFile(null)}
              className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer"
            >
              Save Name
            </button>
          </div>
        </form>
      </Modal>

      {/* Move File Modal */}
      <Modal
        open={Boolean(movingFile)}
        onClose={() => setMovingFile(null)}
        title="Move File"
        subtitle={movingFile?.name}
        borderColor="#DDD3FC"
      >
        <form onSubmit={handleMoveSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="bloom-move-folder"
              className="block text-[16px] font-bold text-[#14121d] mb-1.5"
            >
              Destination Folder
            </label>
            <select
              id="bloom-move-folder"
              value={moveTargetFolderId}
              onChange={(e) => setMoveTargetFolderId(e.target.value)}
              className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
            >
              {moveDestinationFolders.map((folder) => {
                const owner = folder.clientId
                  ? state.clients.find((c) => c.id === folder.clientId)?.name
                  : null;
                return (
                  <option
                    key={folder.id}
                    value={folder.id}
                    disabled={folder.id === movingFile?.folderId}
                  >
                    {owner && !folder.isClientRoot
                      ? `${owner} / ${folder.name}`
                      : folder.name}
                    {folder.id === movingFile?.folderId ? " (current)" : ""}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setMovingFile(null)}
              className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                !moveTargetFolderId ||
                moveTargetFolderId === movingFile?.folderId
              }
              className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              Move File
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview File Modal */}
      <Modal
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.name ?? "Preview"}
        subtitle={previewFile ? formatBytes(previewFile.size) : undefined}
        maxWidthClass="max-w-[720px]"
        borderColor="#DDD3FC"
      >
        {previewFile && (
          <div className="space-y-4">
            {previewFile.mimeType.startsWith("image/") && previewFile.signedUrl ? (
              <div className="rounded-[16px] border border-[#EAE7F2] overflow-hidden bg-white flex items-center justify-center p-2">
                <img
                  src={previewFile.signedUrl}
                  alt={previewFile.name}
                  className="max-h-[60vh] w-auto object-contain rounded-[10px]"
                />
              </div>
            ) : previewFile.mimeType === "application/pdf" && previewFile.signedUrl ? (
              <iframe
                src={previewFile.signedUrl}
                title={previewFile.name}
                className="w-full h-[60vh] rounded-[16px] border border-[#EAE7F2]"
              />
            ) : (
              <div className="rounded-[16px] border border-[#EAE7F2] p-10 text-center">
                <p className="text-[18px] text-[#656077]">
                  Inline preview is available for images and PDFs. You can download this file below.
                </p>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleDownload(previewFile)}
                className="h-11 px-5 rounded-[14px] bg-[#FFD84D] text-[#14121d] text-[17px] font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={2.2} />
                Download File
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
