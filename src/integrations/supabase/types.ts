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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      profiles: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          wallet_address: string | null
        }
        Insert: {
          created_at?: string
          id: string
          updated_at?: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          wallet_address?: string | null
        }
        Relationships: []
      }
      snipe_configs: {
        Row: {
          auto_execute: boolean
          created_at: string
          execution_mode: Database["public"]["Enums"]["execution_mode"]
          id: string
          is_active: boolean
          max_liquidity_sol: number
          max_slippage_percent: number
          max_trade_size_sol: number
          min_liquidity_sol: number
          name: string
          require_lp_lock: boolean
          risk_level: Database["public"]["Enums"]["risk_level"]
          skip_suspicious_tokens: boolean
          snipe_mode: Database["public"]["Enums"]["snipe_mode"]
          stop_loss_percent: number
          take_profit_percent: number
          updated_at: string
          user_id: string
        }
        Insert: {
          auto_execute?: boolean
          created_at?: string
          execution_mode?: Database["public"]["Enums"]["execution_mode"]
          id?: string
          is_active?: boolean
          max_liquidity_sol?: number
          max_slippage_percent?: number
          max_trade_size_sol?: number
          min_liquidity_sol?: number
          name?: string
          require_lp_lock?: boolean
          risk_level?: Database["public"]["Enums"]["risk_level"]
          skip_suspicious_tokens?: boolean
          snipe_mode?: Database["public"]["Enums"]["snipe_mode"]
          stop_loss_percent?: number
          take_profit_percent?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_execute?: boolean
          created_at?: string
          execution_mode?: Database["public"]["Enums"]["execution_mode"]
          id?: string
          is_active?: boolean
          max_liquidity_sol?: number
          max_slippage_percent?: number
          max_trade_size_sol?: number
          min_liquidity_sol?: number
          name?: string
          require_lp_lock?: boolean
          risk_level?: Database["public"]["Enums"]["risk_level"]
          skip_suspicious_tokens?: boolean
          snipe_mode?: Database["public"]["Enums"]["snipe_mode"]
          stop_loss_percent?: number
          take_profit_percent?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tracked_wallets: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string
          total_trades: number
          updated_at: string
          user_id: string
          wallet_address: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label: string
          total_trades?: number
          updated_at?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          total_trades?: number
          updated_at?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      trade_history: {
        Row: {
          action: string
          amount_sol: number | null
          created_at: string
          details: string | null
          id: string
          status: string
          token_contract: string
          token_symbol: string
          user_id: string
        }
        Insert: {
          action: string
          amount_sol?: number | null
          created_at?: string
          details?: string | null
          id?: string
          status: string
          token_contract: string
          token_symbol: string
          user_id: string
        }
        Update: {
          action?: string
          amount_sol?: number | null
          created_at?: string
          details?: string | null
          id?: string
          status?: string
          token_contract?: string
          token_symbol?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      execution_mode: "manual" | "semi_automated" | "fully_automated"
      risk_level: "conservative" | "balanced" | "aggressive"
      snipe_mode:
        | "new_launch"
        | "liquidity_addition"
        | "copy_trading"
        | "reentry"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      execution_mode: ["manual", "semi_automated", "fully_automated"],
      risk_level: ["conservative", "balanced", "aggressive"],
      snipe_mode: [
        "new_launch",
        "liquidity_addition",
        "copy_trading",
        "reentry",
      ],
    },
  },
} as const
