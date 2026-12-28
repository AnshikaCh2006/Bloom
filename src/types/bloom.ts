export type PopColor = "purple" | "yellow" | "orange" | "green" | "pink";

export type ContentType = "Single Post" | "Carousel" | "Reel";

export type TaskPriority = "high" | "medium" | "low";

export interface Client {
  id: string;
  name: string;
  logo?: string; // Signed URL from private client-logos bucket
  logoPath?: string | null; // Storage object path
  createdAt: string;
}

export interface ContentEntry {
  id: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  scheduledTime: string | null; // Optional HH:MM
  contentType: ContentType;
  idea: string; // Short heading displayed on the calendar
  description: string; // Multiline text area
  isPosted: boolean;
  postedAt: string | null;
  postedUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TodoTask {
  id: string;
  listId: "personal" | string; // "personal" or clientId
  text: string;
  completed: boolean;
  dueDate: string | null; // Optional YYYY-MM-DD
  priority: TaskPriority;
  createdAt: string;
}

export interface FileFolder {
  id: string;
  name: string;
  clientId: string | null; // null if custom top-level folder
  parentId: string | null; // null if root folder
  color: PopColor;
  isClientRoot?: boolean;
  createdAt: string;
}

export interface LibraryFile {
  id: string;
  name: string;
  folderId: string;
  clientId: string | null;
  mimeType: string;
  size: number;
  storagePath: string; // Path inside private client-files bucket
  signedUrl: string; // Temporary signed URL for preview/download
  createdAt: string;
}

export interface UploadedCalendarPdf {
  id: string;
  clientId: string;
  fileName: string;
  storagePath: string;
  size: number;
  uploadedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isSignedIn: boolean;
}

export interface BloomState {
  profile: UserProfile;
  clients: Client[];
  contentEntries: ContentEntry[];
  tasks: TodoTask[];
  quickNotes: Record<string, string>; // keyed by "personal" or clientId
  folders: FileFolder[];
  files: LibraryFile[];
  calendarPdfs: UploadedCalendarPdf[];
}
