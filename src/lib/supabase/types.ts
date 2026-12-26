export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ContentTypeEnum = "Single Post" | "Carousel" | "Reel";
export type TaskScopeEnum = "personal" | "client";
export type FolderColorEnum = "purple" | "yellow" | "orange" | "green" | "pink";
export type PdfAnnotationTypeEnum =
  | "highlight"
  | "underline"
  | "strikethrough"
  | "area_highlight"
  | "freehand"
  | "note";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          logo_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          logo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          logo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      content_entries: {
        Row: {
          id: string;
          user_id: string;
          client_id: string;
          scheduled_date: string;
          content_type: ContentTypeEnum;
          content_idea: string;
          content_description: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_id: string;
          scheduled_date: string;
          content_type: ContentTypeEnum;
          content_idea: string;
          content_description?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_id?: string;
          scheduled_date?: string;
          content_type?: ContentTypeEnum;
          content_idea?: string;
          content_description?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_entries_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          scope: TaskScopeEnum;
          client_id: string | null;
          text: string;
          completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          scope: TaskScopeEnum;
          client_id?: string | null;
          text: string;
          completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          scope?: TaskScopeEnum;
          client_id?: string | null;
          text?: string;
          completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      quick_notes: {
        Row: {
          id: string;
          user_id: string;
          scope: TaskScopeEnum;
          client_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          scope: TaskScopeEnum;
          client_id?: string | null;
          content?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          scope?: TaskScopeEnum;
          client_id?: string | null;
          content?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quick_notes_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      folders: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          client_id: string | null;
          parent_id: string | null;
          color: FolderColorEnum;
          is_client_root: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          client_id?: string | null;
          parent_id?: string | null;
          color?: FolderColorEnum;
          is_client_root?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          client_id?: string | null;
          parent_id?: string | null;
          color?: FolderColorEnum;
          is_client_root?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "folders_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "folders_parent_owner_fkey";
            columns: ["parent_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "folders";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      files: {
        Row: {
          id: string;
          user_id: string;
          folder_id: string;
          client_id: string | null;
          name: string;
          storage_path: string;
          mime_type: string;
          size_bytes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          folder_id: string;
          client_id?: string | null;
          name: string;
          storage_path: string;
          mime_type: string;
          size_bytes: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          folder_id?: string;
          client_id?: string | null;
          name?: string;
          storage_path?: string;
          mime_type?: string;
          size_bytes?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "files_folder_owner_fkey";
            columns: ["folder_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "folders";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "files_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      calendar_pdfs: {
        Row: {
          id: string;
          user_id: string;
          client_id: string;
          file_name: string;
          storage_path: string;
          size_bytes: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_id: string;
          file_name: string;
          storage_path: string;
          size_bytes: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_id?: string;
          file_name?: string;
          storage_path?: string;
          size_bytes?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "calendar_pdfs_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      pdf_annotations: {
        Row: {
          id: string;
          user_id: string;
          file_id: string;
          page_number: number;
          annotation_type: PdfAnnotationTypeEnum;
          color: FolderColorEnum;
          data: Json;
          comment: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          file_id: string;
          page_number: number;
          annotation_type: PdfAnnotationTypeEnum;
          color: FolderColorEnum;
          data: Json;
          comment?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          file_id?: string;
          page_number?: number;
          annotation_type?: PdfAnnotationTypeEnum;
          color?: FolderColorEnum;
          data?: Json;
          comment?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pdf_annotations_file_owner_fkey";
            columns: ["file_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "files";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      content_type_enum: ContentTypeEnum;
      task_scope_enum: TaskScopeEnum;
      folder_color_enum: FolderColorEnum;
    };
    CompositeTypes: Record<string, never>;
  };
}
