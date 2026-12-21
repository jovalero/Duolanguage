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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      coupon_attempts: {
        Row: {
          attempted_at: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: never
          user_id: string
        }
        Update: {
          attempted_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          redeemed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          redeemed_at?: string
          user_id: string
        }
        Update: {
          coupon_id?: string
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          duration_days: number | null
          entitlement: string
          id: string
          max_redemptions: number | null
          redemptions: number
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          duration_days?: number | null
          entitlement: string
          id?: string
          max_redemptions?: number | null
          redemptions?: number
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          duration_days?: number | null
          entitlement?: string
          id?: string
          max_redemptions?: number | null
          redemptions?: number
          valid_until?: string | null
        }
        Relationships: []
      }
      exercise_attempts: {
        Row: {
          created_at: string
          duration_ms: number | null
          exercise_id: string
          given_answer: string | null
          id: number
          is_correct: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          exercise_id: string
          given_answer?: string | null
          id?: never
          is_correct: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          exercise_id?: string
          given_answer?: string | null
          id?: never
          is_correct?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_attempts_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          accepted_answers: string[]
          answer: string | null
          content: NonNullable<Json>
          created_at: string
          explanation_md: string
          grammar_point_id: string | null
          id: string
          lesson_id: string
          position: number
          prompt: string
          type: string
          updated_at: string
          vocab_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_answers?: string[]
          answer?: string | null
          content?: NonNullable<Json>
          created_at?: string
          explanation_md?: string
          grammar_point_id?: string | null
          id?: string
          lesson_id: string
          position: number
          prompt: string
          type: string
          updated_at?: string
          vocab_item_id?: string | null
        }
        Update: {
          accepted_answers?: string[]
          answer?: string | null
          content?: NonNullable<Json>
          created_at?: string
          explanation_md?: string
          grammar_point_id?: string | null
          id?: string
          lesson_id?: string
          position?: number
          prompt?: string
          type?: string
          updated_at?: string
          vocab_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_grammar_point_id_fkey"
            columns: ["grammar_point_id"]
            isOneToOne: false
            referencedRelation: "grammar_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_vocab_item_id_fkey"
            columns: ["vocab_item_id"]
            isOneToOne: false
            referencedRelation: "vocab_items"
            referencedColumns: ["id"]
          },
        ]
      }
      grammar_points: {
        Row: {
          created_at: string
          examples: NonNullable<Json>
          explanation_md: string
          id: string
          level_id: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          examples?: NonNullable<Json>
          explanation_md: string
          id?: string
          level_id: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          examples?: NonNullable<Json>
          explanation_md?: string
          id?: string
          level_id?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "grammar_points_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_grammar: {
        Row: {
          grammar_point_id: string
          lesson_id: string
        }
        ComputedFields: never
        Insert: {
          grammar_point_id: string
          lesson_id: string
        }
        Update: {
          grammar_point_id?: string
          lesson_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_grammar_grammar_point_id_fkey"
            columns: ["grammar_point_id"]
            isOneToOne: false
            referencedRelation: "grammar_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_grammar_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_vocab: {
        Row: {
          lesson_id: string
          vocab_item_id: string
        }
        ComputedFields: never
        Insert: {
          lesson_id: string
          vocab_item_id: string
        }
        Update: {
          lesson_id?: string
          vocab_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_vocab_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_vocab_vocab_item_id_fkey"
            columns: ["vocab_item_id"]
            isOneToOne: false
            referencedRelation: "vocab_items"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          created_at: string
          id: string
          intro_md: string
          is_level_exam: boolean
          position: number
          slug: string
          title: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          intro_md?: string
          is_level_exam?: boolean
          position: number
          slug: string
          title: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          intro_md?: string
          is_level_exam?: boolean
          position?: number
          slug?: string
          title?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      levels: {
        Row: {
          can_do: NonNullable<Json>
          code: string
          created_at: string
          id: string
          language: string
          passing_score: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          can_do?: NonNullable<Json>
          code: string
          created_at?: string
          id?: string
          language?: string
          passing_score?: number
          title: string
          updated_at?: string
        }
        Update: {
          can_do?: NonNullable<Json>
          code?: string
          created_at?: string
          id?: string
          language?: string
          passing_score?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          referred_id: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          referred_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      review_logs: {
        Row: {
          difficulty: number | null
          due_before: string | null
          duration_ms: number | null
          id: number
          kind: Database["public"]["Enums"]["card_kind"]
          rating: number
          reviewed_at: string
          scheduled_days: number | null
          stability: number | null
          state_before: number | null
          user_id: string
          vocab_item_id: string
        }
        ComputedFields: never
        Insert: {
          difficulty?: number | null
          due_before?: string | null
          duration_ms?: number | null
          id?: never
          kind?: Database["public"]["Enums"]["card_kind"]
          rating: number
          reviewed_at?: string
          scheduled_days?: number | null
          stability?: number | null
          state_before?: number | null
          user_id: string
          vocab_item_id: string
        }
        Update: {
          difficulty?: number | null
          due_before?: string | null
          duration_ms?: number | null
          id?: never
          kind?: Database["public"]["Enums"]["card_kind"]
          rating?: number
          reviewed_at?: string
          scheduled_days?: number | null
          stability?: number | null
          state_before?: number | null
          user_id?: string
          vocab_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_logs_vocab_item_id_fkey"
            columns: ["vocab_item_id"]
            isOneToOne: false
            referencedRelation: "vocab_items"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          category: string
          created_at: string
          email: string | null
          id: number
          message: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          email?: string | null
          id?: never
          message: string
          status?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          email?: string | null
          id?: never
          message?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      units: {
        Row: {
          created_at: string
          description: string
          id: string
          level_id: string
          position: number
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          level_id: string
          position: number
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          level_id?: string
          position?: number
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      user_entitlements: {
        Row: {
          created_at: string
          entitlement: string
          expires_at: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entitlement: string
          expires_at?: string | null
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entitlement?: string
          expires_at?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      user_grammar_mastery: {
        Row: {
          correct: number
          grammar_point_id: string
          incorrect: number
          last_practiced: string | null
          state: Database["public"]["Enums"]["mastery_state"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct?: number
          grammar_point_id: string
          incorrect?: number
          last_practiced?: string | null
          state?: Database["public"]["Enums"]["mastery_state"]
          user_id: string
        }
        Update: {
          correct?: number
          grammar_point_id?: string
          incorrect?: number
          last_practiced?: string | null
          state?: Database["public"]["Enums"]["mastery_state"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_grammar_mastery_grammar_point_id_fkey"
            columns: ["grammar_point_id"]
            isOneToOne: false
            referencedRelation: "grammar_points"
            referencedColumns: ["id"]
          },
        ]
      }
      user_lesson_progress: {
        Row: {
          completed_at: string | null
          lesson_id: string
          score: number | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          lesson_id: string
          score?: number | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          lesson_id?: string
          score?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          autoplay_audio: boolean
          avatar_key: string | null
          birth_date: string | null
          country_code: string | null
          created_at: string
          current_level_code: string
          day_starts_at: number
          display_name: string | null
          expo_push_token: string | null
          last_activity_date: string | null
          last_reminder_sent_date: string | null
          learning_goal: string | null
          longest_streak: number
          max_reviews_per_day: number
          mix_new_with_reviews: boolean
          new_cards_per_day: number
          phone: string | null
          preferred_voice: string
          push_subscription: Json | null
          reminder_enabled: boolean
          reminder_hour: number
          reminder_minute: number
          reverse_cards_enabled: boolean
          show_example_front: boolean
          streak_count: number
          study_days: number[]
          study_duration_minutes: number
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          autoplay_audio?: boolean
          avatar_key?: string | null
          birth_date?: string | null
          country_code?: string | null
          created_at?: string
          current_level_code?: string
          day_starts_at?: number
          display_name?: string | null
          expo_push_token?: string | null
          last_activity_date?: string | null
          last_reminder_sent_date?: string | null
          learning_goal?: string | null
          longest_streak?: number
          max_reviews_per_day?: number
          mix_new_with_reviews?: boolean
          new_cards_per_day?: number
          phone?: string | null
          preferred_voice?: string
          push_subscription?: Json | null
          reminder_enabled?: boolean
          reminder_hour?: number
          reminder_minute?: number
          reverse_cards_enabled?: boolean
          show_example_front?: boolean
          streak_count?: number
          study_days?: number[]
          study_duration_minutes?: number
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          autoplay_audio?: boolean
          avatar_key?: string | null
          birth_date?: string | null
          country_code?: string | null
          created_at?: string
          current_level_code?: string
          day_starts_at?: number
          display_name?: string | null
          expo_push_token?: string | null
          last_activity_date?: string | null
          last_reminder_sent_date?: string | null
          learning_goal?: string | null
          longest_streak?: number
          max_reviews_per_day?: number
          mix_new_with_reviews?: boolean
          new_cards_per_day?: number
          phone?: string | null
          preferred_voice?: string
          push_subscription?: Json | null
          reminder_enabled?: boolean
          reminder_hour?: number
          reminder_minute?: number
          reverse_cards_enabled?: boolean
          show_example_front?: boolean
          streak_count?: number
          study_days?: number[]
          study_duration_minutes?: number
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_vocab_srs: {
        Row: {
          buried_until: string | null
          difficulty: number
          due: string
          ease_factor: number
          elapsed_days: number
          interval_days: number
          kind: Database["public"]["Enums"]["card_kind"]
          lapses: number
          last_review: string | null
          learning_steps: number
          next_review_at: string
          repetitions: number
          reps: number
          scheduled_days: number
          stability: number
          state: number
          suspended: boolean
          updated_at: string
          user_id: string
          vocab_item_id: string
        }
        ComputedFields: never
        Insert: {
          buried_until?: string | null
          difficulty?: number
          due?: string
          ease_factor?: number
          elapsed_days?: number
          interval_days?: number
          kind?: Database["public"]["Enums"]["card_kind"]
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          next_review_at?: string
          repetitions?: number
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          suspended?: boolean
          updated_at?: string
          user_id: string
          vocab_item_id: string
        }
        Update: {
          buried_until?: string | null
          difficulty?: number
          due?: string
          ease_factor?: number
          elapsed_days?: number
          interval_days?: number
          kind?: Database["public"]["Enums"]["card_kind"]
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          next_review_at?: string
          repetitions?: number
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          suspended?: boolean
          updated_at?: string
          user_id?: string
          vocab_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_vocab_srs_vocab_item_id_fkey"
            columns: ["vocab_item_id"]
            isOneToOne: false
            referencedRelation: "vocab_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_word_notes: {
        Row: {
          created_at: string
          example: string | null
          id: string
          last_practiced_at: string | null
          streak_correct: number
          times_correct: number
          times_wrong: number
          translation: string
          updated_at: string
          user_id: string
          word: string
          word_norm: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          example?: string | null
          id?: string
          last_practiced_at?: string | null
          streak_correct?: number
          times_correct?: number
          times_wrong?: number
          translation: string
          updated_at?: string
          user_id: string
          word: string
          word_norm?: never
        }
        Update: {
          created_at?: string
          example?: string | null
          id?: string
          last_practiced_at?: string | null
          streak_correct?: number
          times_correct?: number
          times_wrong?: number
          translation?: string
          updated_at?: string
          user_id?: string
          word?: string
          word_norm?: never
        }
        Relationships: []
      }
      user_writing_submissions: {
        Row: {
          ai_feedback: NonNullable<Json>
          created_at: string
          id: string
          lesson_id: string
          score: number
          user_id: string
          user_text: string
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: NonNullable<Json>
          created_at?: string
          id?: string
          lesson_id: string
          score: number
          user_id: string
          user_text: string
        }
        Update: {
          ai_feedback?: NonNullable<Json>
          created_at?: string
          id?: string
          lesson_id?: string
          score?: number
          user_id?: string
          user_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_writing_submissions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_items: {
        Row: {
          audio_asset_id: string | null
          created_at: string
          example_en: string | null
          example_es: string | null
          frequency_rank: number | null
          id: string
          lemma: string
          level_id: string
          pos_type: string
          translation: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_asset_id?: string | null
          created_at?: string
          example_en?: string | null
          example_es?: string | null
          frequency_rank?: number | null
          id?: string
          lemma: string
          level_id: string
          pos_type: string
          translation: string
          updated_at?: string
        }
        Update: {
          audio_asset_id?: string | null
          created_at?: string
          example_en?: string | null
          example_es?: string | null
          frequency_rank?: number | null
          id?: string
          lemma?: string
          level_id?: string
          pos_type?: string
          translation?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocab_items_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_referral: { Args: { p_code: string }; Returns: Json }
      get_grammar_progress: {
        Args: { p_level_code: string }
        Returns: {
          accuracy: number
          correct: number
          grammar_point_id: string
          incorrect: number
          last_practiced: string
          slug: string
          state: Database["public"]["Enums"]["mastery_state"]
          title: string
        }[]
      }
      get_level_exam: {
        Args: { p_level_code: string; p_limit?: number }
        Returns: {
          accepted_answers: string[]
          answer: string | null
          content: NonNullable<Json>
          created_at: string
          explanation_md: string
          grammar_point_id: string | null
          id: string
          lesson_id: string
          position: number
          prompt: string
          type: string
          updated_at: string
          vocab_item_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "exercises"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_level_grammar_summary: {
        Args: { p_level_code: string }
        Returns: {
          learning: number
          mastered: number
          not_started: number
          total: number
        }[]
      }
      get_or_create_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_referral_stats: { Args: Record<PropertyKey, never>; Returns: number }
      record_note_results: { Args: { p_results: Json }; Returns: undefined }
      redeem_coupon: { Args: { p_code: string }; Returns: Json }
      register_attempt: {
        Args: {
          p_answer: string
          p_duration_ms?: number
          p_exercise_id: string
          p_is_correct: boolean
        }
        Returns: Database["public"]["Enums"]["mastery_state"]
      }
    }
    Enums: {
      card_kind: "forward" | "reverse" | "listening"
      mastery_state: "new" | "learning" | "mastered"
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
      card_kind: ["forward", "reverse", "listening"],
      mastery_state: ["new", "learning", "mastered"],
    },
  },
} as const

