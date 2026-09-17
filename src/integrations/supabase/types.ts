export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      binance_credentials: {
        Row: {
          api_key: string
          api_secret: string
          created_at: string
          id: number
          updated_at: string
        }
        Insert: {
          api_key: string
          api_secret: string
          created_at?: string
          id?: number
          updated_at?: string
        }
        Update: {
          api_key?: string
          api_secret?: string
          created_at?: string
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: string | null
        }
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      currency_rates: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          locale_tag: string | null
          rate: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          locale_tag?: string | null
          rate?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          locale_tag?: string | null
          rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      mail_access_audit_logs: {
        Row: {
          action: string
          id: number
          occurred_at: string
          success: boolean
          token_id: string | null
        }
        Insert: {
          action: string
          id?: never
          occurred_at?: string
          success: boolean
          token_id?: string | null
        }
        Update: {
          action?: string
          id?: never
          occurred_at?: string
          success?: boolean
          token_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mail_access_audit_logs_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "mail_access_links"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_access_links: {
        Row: {
          access_count: number
          created_at: string
          expires_at: string | null
          id: string
          last_accessed_at: string | null
          mail_account_id: string
          public_token_hash: string
          status: Database["public"]["Enums"]["mail_link_status"]
        }
        Insert: {
          access_count?: number
          created_at?: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          mail_account_id: string
          public_token_hash: string
          status?: Database["public"]["Enums"]["mail_link_status"]
        }
        Update: {
          access_count?: number
          created_at?: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          mail_account_id?: string
          public_token_hash?: string
          status?: Database["public"]["Enums"]["mail_link_status"]
        }
        Relationships: [
          {
            foreignKeyName: "mail_access_links_mail_account_id_fkey"
            columns: ["mail_account_id"]
            isOneToOne: false
            referencedRelation: "mail_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_access_rate_limits: {
        Row: {
          blocked_until: string | null
          client_fingerprint: string
          id: number
          request_count: number
          token_fingerprint: string
          updated_at: string
          window_started_at: string
        }
        Insert: {
          blocked_until?: string | null
          client_fingerprint: string
          id?: never
          request_count?: number
          token_fingerprint: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          blocked_until?: string | null
          client_fingerprint?: string
          id?: never
          request_count?: number
          token_fingerprint?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      mail_accounts: {
        Row: {
          access_token_expires_at: string | null
          client_id_reference: string
          created_at: string
          email: string
          encrypted_credentials: string
          id: string
          last_sync_at: string | null
          provider: string
          status: Database["public"]["Enums"]["mail_account_status"]
          updated_at: string
          uuid: string
        }
        Insert: {
          access_token_expires_at?: string | null
          client_id_reference: string
          created_at?: string
          email: string
          encrypted_credentials: string
          id?: string
          last_sync_at?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["mail_account_status"]
          updated_at?: string
          uuid?: string
        }
        Update: {
          access_token_expires_at?: string | null
          client_id_reference?: string
          created_at?: string
          email?: string
          encrypted_credentials?: string
          id?: string
          last_sync_at?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["mail_account_status"]
          updated_at?: string
          uuid?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          created_at: string
          customer_email: string | null
          customer_name: string | null
          delivered_content: Json | null
          id: string
          notes: string | null
          order_no: string
          paid_at: string | null
          payment_method: string | null
          product_id: string
          product_name: string
          qorix_order_id: string | null
          quantity: number
          status: string
          total: number
          txid: string | null
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          delivered_content?: Json | null
          id?: string
          notes?: string | null
          order_no: string
          paid_at?: string | null
          payment_method?: string | null
          product_id: string
          product_name: string
          qorix_order_id?: string | null
          quantity?: number
          status?: string
          total: number
          txid?: string | null
          unit_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          delivered_content?: Json | null
          id?: string
          notes?: string | null
          order_no?: string
          paid_at?: string | null
          payment_method?: string | null
          product_id?: string
          product_name?: string
          qorix_order_id?: string | null
          quantity?: number
          status?: string
          total?: number
          txid?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_overrides: {
        Row: {
          badge: string | null
          created_at: string
          description: string | null
          featured: boolean
          hidden: boolean
          image_url: string | null
          name: string | null
          price_usd: number | null
          product_id: string
          sort_order: number | null
          updated_at: string
        }
        Insert: {
          badge?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          hidden?: boolean
          image_url?: string | null
          name?: string | null
          price_usd?: number | null
          product_id: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          badge?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          hidden?: boolean
          image_url?: string | null
          name?: string | null
          price_usd?: number | null
          product_id?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_mail_access_rate_limit: {
        Args: {
          _block_seconds?: number
          _client_fingerprint: string
          _max_requests?: number
          _token_fingerprint: string
          _window_seconds?: number
        }
        Returns: {
          allowed: boolean
          retry_after_seconds: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      mail_account_status: "active" | "disabled" | "auth_expired"
      mail_link_status: "active" | "disabled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      mail_account_status: ["active", "disabled", "auth_expired"],
      mail_link_status: ["active", "disabled"],
    },
  },
} as const
