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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      banned_customers: {
        Row: {
          created_at: string
          id: string
          kind: string
          reason: string | null
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          reason?: string | null
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          reason?: string | null
          value?: string
        }
        Relationships: []
      }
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
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          max_uses: number | null
          min_total: number
          note: string | null
          product_id: string | null
          updated_at: string
          used_count: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          min_total?: number
          note?: string | null
          product_id?: string | null
          updated_at?: string
          used_count?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          min_total?: number
          note?: string | null
          product_id?: string | null
          updated_at?: string
          used_count?: number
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
      eps_forwarding_api_logs: {
        Row: {
          created_at: string
          endpoint: string
          error: string | null
          id: string
          ip: string | null
          order_id: string | null
          status_code: number
          website_code: string | null
          website_id: string | null
        }
        Insert: {
          created_at?: string
          endpoint: string
          error?: string | null
          id?: string
          ip?: string | null
          order_id?: string | null
          status_code: number
          website_code?: string | null
          website_id?: string | null
        }
        Update: {
          created_at?: string
          endpoint?: string
          error?: string | null
          id?: string
          ip?: string | null
          order_id?: string | null
          status_code?: number
          website_code?: string | null
          website_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eps_forwarding_api_logs_website_id_fkey"
            columns: ["website_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_websites"
            referencedColumns: ["id"]
          },
        ]
      }
      eps_forwarding_transactions: {
        Row: {
          amount: number
          central_payment_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          eps_transaction_id: string | null
          error: string | null
          id: string
          ipn_status: string
          merchant_transaction_id: string
          order_id: string
          paid_at: string | null
          product_name: string | null
          redirect_url: string | null
          status: string
          updated_at: string
          verification_status: string
          verified_amount: number | null
          webhook_status: string
          website_code: string
          website_id: string
        }
        Insert: {
          amount: number
          central_payment_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          eps_transaction_id?: string | null
          error?: string | null
          id?: string
          ipn_status?: string
          merchant_transaction_id: string
          order_id: string
          paid_at?: string | null
          product_name?: string | null
          redirect_url?: string | null
          status?: string
          updated_at?: string
          verification_status?: string
          verified_amount?: number | null
          webhook_status?: string
          website_code: string
          website_id: string
        }
        Update: {
          amount?: number
          central_payment_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          eps_transaction_id?: string | null
          error?: string | null
          id?: string
          ipn_status?: string
          merchant_transaction_id?: string
          order_id?: string
          paid_at?: string | null
          product_name?: string | null
          redirect_url?: string | null
          status?: string
          updated_at?: string
          verification_status?: string
          verified_amount?: number | null
          webhook_status?: string
          website_code?: string
          website_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eps_forwarding_transactions_website_id_fkey"
            columns: ["website_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_websites"
            referencedColumns: ["id"]
          },
        ]
      }
      eps_forwarding_websites: {
        Row: {
          api_key: string
          api_secret: string
          created_at: string
          domain: string
          id: string
          name: string
          notes: string | null
          status: string
          updated_at: string
          webhook_secret: string
          webhook_url: string
          website_code: string
        }
        Insert: {
          api_key: string
          api_secret: string
          created_at?: string
          domain: string
          id?: string
          name: string
          notes?: string | null
          status?: string
          updated_at?: string
          webhook_secret: string
          webhook_url: string
          website_code: string
        }
        Update: {
          api_key?: string
          api_secret?: string
          created_at?: string
          domain?: string
          id?: string
          name?: string
          notes?: string | null
          status?: string
          updated_at?: string
          webhook_secret?: string
          webhook_url?: string
          website_code?: string
        }
        Relationships: []
      }
      eps_ipn_logs: {
        Row: {
          amount: number | null
          created_at: string
          decrypted: Json | null
          eps_transaction_id: string | null
          error: string | null
          gateway_status: string | null
          id: string
          merchant_transaction_id: string | null
          processing_status: string
          raw_payload: string | null
          transaction_id: string | null
          website_id: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          decrypted?: Json | null
          eps_transaction_id?: string | null
          error?: string | null
          gateway_status?: string | null
          id?: string
          merchant_transaction_id?: string | null
          processing_status?: string
          raw_payload?: string | null
          transaction_id?: string | null
          website_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          decrypted?: Json | null
          eps_transaction_id?: string | null
          error?: string | null
          gateway_status?: string | null
          id?: string
          merchant_transaction_id?: string | null
          processing_status?: string
          raw_payload?: string | null
          transaction_id?: string | null
          website_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eps_ipn_logs_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eps_ipn_logs_website_id_fkey"
            columns: ["website_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_websites"
            referencedColumns: ["id"]
          },
        ]
      }
      eps_webhook_logs: {
        Row: {
          attempt: number
          created_at: string
          delivered_at: string | null
          event: string
          event_id: string
          http_status: number | null
          id: string
          max_attempts: number
          next_retry_at: string | null
          order_id: string | null
          payload: Json | null
          response: string | null
          status: string
          transaction_id: string | null
          updated_at: string
          url: string
          website_id: string
        }
        Insert: {
          attempt?: number
          created_at?: string
          delivered_at?: string | null
          event: string
          event_id?: string
          http_status?: number | null
          id?: string
          max_attempts?: number
          next_retry_at?: string | null
          order_id?: string | null
          payload?: Json | null
          response?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          url: string
          website_id: string
        }
        Update: {
          attempt?: number
          created_at?: string
          delivered_at?: string | null
          event?: string
          event_id?: string
          http_status?: number | null
          id?: string
          max_attempts?: number
          next_retry_at?: string | null
          order_id?: string | null
          payload?: Json | null
          response?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          url?: string
          website_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eps_webhook_logs_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eps_webhook_logs_website_id_fkey"
            columns: ["website_id"]
            isOneToOne: false
            referencedRelation: "eps_forwarding_websites"
            referencedColumns: ["id"]
          },
        ]
      }
      inhouse_products: {
        Row: {
          active: boolean
          archived: boolean
          available_stock: number
          badge: string
          category_id: string | null
          cost_usd: number | null
          created_at: string
          delivery_time: string
          description: string
          details: Json
          emoji: string
          id: string
          image_url: string | null
          important_note: string
          name: string
          old_price_usd: number | null
          order_theme: string
          price_usd: number
          quick_guide: string
          sold_count: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          archived?: boolean
          available_stock?: number
          badge?: string
          category_id?: string | null
          cost_usd?: number | null
          created_at?: string
          delivery_time?: string
          description?: string
          details?: Json
          emoji?: string
          id?: string
          image_url?: string | null
          important_note?: string
          name: string
          old_price_usd?: number | null
          order_theme?: string
          price_usd: number
          quick_guide?: string
          sold_count?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          archived?: boolean
          available_stock?: number
          badge?: string
          category_id?: string | null
          cost_usd?: number | null
          created_at?: string
          delivery_time?: string
          description?: string
          details?: Json
          emoji?: string
          id?: string
          image_url?: string | null
          important_note?: string
          name?: string
          old_price_usd?: number | null
          order_theme?: string
          price_usd?: number
          quick_guide?: string
          sold_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      inhouse_stock: {
        Row: {
          content: string
          created_at: string
          fingerprint: string | null
          format: string
          id: string
          identity: string
          order_no: string | null
          product_id: string
          sold_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          fingerprint?: string | null
          format: string
          id?: string
          identity: string
          order_no?: string | null
          product_id: string
          sold_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          fingerprint?: string | null
          format?: string
          id?: string
          identity?: string
          order_no?: string | null
          product_id?: string
          sold_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inhouse_stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inhouse_products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          cost_recorded_at: string | null
          coupon_code: string | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivered_content: Json | null
          discount: number
          external_ref: string | null
          fulfil_started_at: string | null
          fulfil_status: string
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
          unit_cost_usd: number | null
          unit_price: number
          updated_at: string
        }
        Insert: {
          cost_recorded_at?: string | null
          coupon_code?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_content?: Json | null
          discount?: number
          external_ref?: string | null
          fulfil_started_at?: string | null
          fulfil_status?: string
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
          unit_cost_usd?: number | null
          unit_price: number
          updated_at?: string
        }
        Update: {
          cost_recorded_at?: string | null
          coupon_code?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_content?: Json | null
          discount?: number
          external_ref?: string | null
          fulfil_started_at?: string | null
          fulfil_status?: string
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
          unit_cost_usd?: number | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      payment_credentials: {
        Row: {
          name: string
          updated_at: string
          value: string
        }
        Insert: {
          name: string
          updated_at?: string
          value: string
        }
        Update: {
          name?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      product_overrides: {
        Row: {
          badge: string | null
          created_at: string
          description: string | null
          featured: boolean
          guide_video_url: string | null
          hidden: boolean
          image_url: string | null
          name: string | null
          order_theme: string
          pending_review: boolean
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
          guide_video_url?: string | null
          hidden?: boolean
          image_url?: string | null
          name?: string | null
          order_theme?: string
          pending_review?: boolean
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
          guide_video_url?: string | null
          hidden?: boolean
          image_url?: string | null
          name?: string | null
          order_theme?: string
          pending_review?: boolean
          price_usd?: number | null
          product_id?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          image_url: string | null
          sender: string
          ticket_id: string
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          image_url?: string | null
          sender?: string
          ticket_id: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_url?: string | null
          sender?: string
          ticket_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          email: string
          id: string
          order_id: string | null
          order_no: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          order_id?: string | null
          order_no?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          order_id?: string | null
          order_no?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      translation_cache: {
        Row: {
          created_at: string
          locale: string
          source: string
          source_hash: string
          translated: string
        }
        Insert: {
          created_at?: string
          locale: string
          source: string
          source_hash: string
          translated: string
        }
        Update: {
          created_at?: string
          locale?: string
          source?: string
          source_hash?: string
          translated?: string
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
      deliver_inhouse_order: { Args: { p_order_no: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_inhouse_stock: {
        Args: { p_items: Json; p_product_id: string }
        Returns: Json
      }
      retire_inhouse_stock: { Args: { p_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
