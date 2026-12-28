export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ContentTypeEnum = "Single Post" | "Carousel" | "Reel";
export type TaskScopeEnum = "personal" | "client";
export type TaskPriorityEnum = "high" | "medium" | "low";
export type FolderColorEnum = "purple" | "yellow" | "orange" | "green" | "pink";
export type PdfAnnotationTypeEnum =
  | "highlight"
  | "underline"
  | "strikethrough"
  | "area_highlight"
  | "freehand"
  | "note";
export type PaperStyleEnum = "plain" | "ruled" | "grid" | "dotted";
export type AiMessageRoleEnum = "user" | "assistant";
export type AiResponseStatusEnum = "completed" | "stopped" | "error";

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
          scheduled_time: string | null;
          content_type: ContentTypeEnum;
          content_idea: string;
          content_description: string;
          is_posted: boolean;
          posted_at: string | null;
          posted_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_id: string;
          scheduled_date: string;
          scheduled_time?: string | null;
          content_type: ContentTypeEnum;
          content_idea: string;
          content_description?: string;
          is_posted?: boolean;
          posted_at?: string | null;
          posted_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_id?: string;
          scheduled_date?: string;
          scheduled_time?: string | null;
          content_type?: ContentTypeEnum;
          content_idea?: string;
          content_description?: string;
          is_posted?: boolean;
          posted_at?: string | null;
          posted_url?: string | null;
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
          due_date: string | null;
          priority: TaskPriorityEnum;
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
          due_date?: string | null;
          priority?: TaskPriorityEnum;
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
          due_date?: string | null;
          priority?: TaskPriorityEnum;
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
      notebooks: {
        Row: {
          id: string;
          user_id: string;
          scope: TaskScopeEnum;
          client_id: string | null;
          title: string;
          cover_color: FolderColorEnum;
          is_pinned: boolean;
          page_count: number;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          scope?: TaskScopeEnum;
          client_id?: string | null;
          title: string;
          cover_color?: FolderColorEnum;
          is_pinned?: boolean;
          page_count?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          scope?: TaskScopeEnum;
          client_id?: string | null;
          title?: string;
          cover_color?: FolderColorEnum;
          is_pinned?: boolean;
          page_count?: number;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notebooks_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      notebook_pages: {
        Row: {
          id: string;
          notebook_id: string;
          user_id: string;
          page_order: number;
          paper_style: PaperStyleEnum;
          rich_content: Json;
          drawings: Json;
          drawing_blocks: Json;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          notebook_id: string;
          user_id: string;
          page_order: number;
          paper_style?: PaperStyleEnum;
          rich_content?: Json;
          drawings?: Json;
          drawing_blocks?: Json;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          notebook_id?: string;
          user_id?: string;
          page_order?: number;
          paper_style?: PaperStyleEnum;
          rich_content?: Json;
          drawings?: Json;
          drawing_blocks?: Json;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notebook_pages_notebook_owner_fkey";
            columns: ["notebook_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "notebooks";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      ai_conversations: {
        Row: {
          id: string;
          user_id: string;
          client_id: string | null;
          title: string;
          is_pinned: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_id?: string | null;
          title: string;
          is_pinned?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_id?: string | null;
          title?: string;
          is_pinned?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      ai_messages: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          role: AiMessageRoleEnum;
          content: string;
          model: string | null;
          response_status: AiResponseStatusEnum;
          citations: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          user_id: string;
          role: AiMessageRoleEnum;
          content?: string;
          model?: string | null;
          response_status?: AiResponseStatusEnum;
          citations?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          user_id?: string;
          role?: AiMessageRoleEnum;
          content?: string;
          model?: string | null;
          response_status?: AiResponseStatusEnum;
          citations?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_owner_fkey";
            columns: ["conversation_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      client_brand_kits: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          business_description: string;
          industry: string;
          products_services: string;
          target_audience: string;
          brand_personality: string;
          tone_of_voice: string;
          brand_colors: Json;
          brand_typography: string;
          preferred_content_styles: string;
          social_handles: string;
          website: string;
          competitors: string;
          words_to_avoid: string;
          custom_ai_instructions: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          business_description?: string;
          industry?: string;
          products_services?: string;
          target_audience?: string;
          brand_personality?: string;
          tone_of_voice?: string;
          brand_colors?: Json;
          brand_typography?: string;
          preferred_content_styles?: string;
          social_handles?: string;
          website?: string;
          competitors?: string;
          words_to_avoid?: string;
          custom_ai_instructions?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          user_id?: string;
          business_description?: string;
          industry?: string;
          products_services?: string;
          target_audience?: string;
          brand_personality?: string;
          tone_of_voice?: string;
          brand_colors?: Json;
          brand_typography?: string;
          preferred_content_styles?: string;
          social_handles?: string;
          website?: string;
          competitors?: string;
          words_to_avoid?: string;
          custom_ai_instructions?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_brand_kits_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: true;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      user_ai_preferences: {
        Row: {
          user_id: string;
          about_me: string;
          preferred_language: string;
          preferred_response_style: string;
          custom_instructions: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          about_me?: string;
          preferred_language?: string;
          preferred_response_style?: string;
          custom_instructions?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          about_me?: string;
          preferred_language?: string;
          preferred_response_style?: string;
          custom_instructions?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_attachments: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string;
          message_id: string | null;
          client_id: string | null;
          file_name: string;
          mime_type: string;
          file_size: number;
          storage_path: string;
          source_type: "upload" | "library";
          extracted_summary: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id: string;
          message_id?: string | null;
          client_id?: string | null;
          file_name: string;
          mime_type: string;
          file_size: number;
          storage_path: string;
          source_type?: "upload" | "library";
          extracted_summary?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string;
          message_id?: string | null;
          client_id?: string | null;
          file_name?: string;
          mime_type?: string;
          file_size?: number;
          storage_path?: string;
          source_type?: "upload" | "library";
          extracted_summary?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_attachments_conv_owner_fkey";
            columns: ["conversation_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "ai_attachments_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      ai_agent_actions: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string | null;
          client_id: string | null;
          idempotency_key: string;
          tool_name: string;
          target_workspace: string;
          status:
            | "pending"
            | "approved"
            | "rejected"
            | "executed"
            | "failed"
            | "undone";
          is_destructive: boolean;
          payload: Json;
          previous_snapshot: Json | null;
          created_record_id: string | null;
          result_summary: string;
          created_at: string;
          updated_at: string;
          executed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id?: string | null;
          client_id?: string | null;
          idempotency_key: string;
          tool_name: string;
          target_workspace?: string;
          status?:
            | "pending"
            | "approved"
            | "rejected"
            | "executed"
            | "failed"
            | "undone";
          is_destructive?: boolean;
          payload?: Json;
          previous_snapshot?: Json | null;
          created_record_id?: string | null;
          result_summary?: string;
          created_at?: string;
          updated_at?: string;
          executed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string | null;
          client_id?: string | null;
          idempotency_key?: string;
          tool_name?: string;
          target_workspace?: string;
          status?:
            | "pending"
            | "approved"
            | "rejected"
            | "executed"
            | "failed"
            | "undone";
          is_destructive?: boolean;
          payload?: Json;
          previous_snapshot?: Json | null;
          created_record_id?: string | null;
          result_summary?: string;
          created_at?: string;
          updated_at?: string;
          executed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_agent_actions_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      ai_documents: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string | null;
          client_id: string | null;
          title: string;
          doc_type: string;
          content_markdown: string;
          rich_content: Json;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id?: string | null;
          client_id?: string | null;
          title: string;
          doc_type?: string;
          content_markdown?: string;
          rich_content?: Json;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          conversation_id?: string | null;
          client_id?: string | null;
          title?: string;
          doc_type?: string;
          content_markdown?: string;
          rich_content?: Json;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_documents_client_owner_fkey";
            columns: ["client_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      ai_document_versions: {
        Row: {
          id: string;
          document_id: string;
          user_id: string;
          version: number;
          title: string;
          content_markdown: string;
          rich_content: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          document_id: string;
          user_id: string;
          version: number;
          title: string;
          content_markdown?: string;
          rich_content?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          user_id?: string;
          version?: number;
          title?: string;
          content_markdown?: string;
          rich_content?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_document_versions_doc_owner_fkey";
            columns: ["document_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_documents";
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
