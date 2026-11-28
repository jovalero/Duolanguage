export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      exercises: {
        Row: {
          accepted_answers: string[];
          answer: string | null;
          content: Json;
          created_at: string;
          explanation_md: string;
          grammar_point_id: string | null;
          id: string;
          lesson_id: string;
          position: number;
          prompt: string;
          type: string;
          updated_at: string;
          vocab_item_id: string | null;
        };
        Insert: {
          accepted_answers?: string[];
          answer?: string | null;
          content?: Json;
          created_at?: string;
          explanation_md?: string;
          grammar_point_id?: string | null;
          id?: string;
          lesson_id: string;
          position: number;
          prompt: string;
          type: string;
          updated_at?: string;
          vocab_item_id?: string | null;
        };
        Update: {
          accepted_answers?: string[];
          answer?: string | null;
          content?: Json;
          created_at?: string;
          explanation_md?: string;
          grammar_point_id?: string | null;
          id?: string;
          lesson_id?: string;
          position?: number;
          prompt?: string;
          type?: string;
          updated_at?: string;
          vocab_item_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'exercises_grammar_point_id_fkey';
            columns: ['grammar_point_id'];
            isOneToOne: false;
            referencedRelation: 'grammar_points';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'exercises_lesson_id_fkey';
            columns: ['lesson_id'];
            isOneToOne: false;
            referencedRelation: 'lessons';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'exercises_vocab_item_id_fkey';
            columns: ['vocab_item_id'];
            isOneToOne: false;
            referencedRelation: 'vocab_items';
            referencedColumns: ['id'];
          },
        ];
      };
      grammar_points: {
        Row: {
          created_at: string;
          examples: Json;
          explanation_md: string;
          id: string;
          level_id: string;
          slug: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          examples?: Json;
          explanation_md: string;
          id?: string;
          level_id: string;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          examples?: Json;
          explanation_md?: string;
          id?: string;
          level_id?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'grammar_points_level_id_fkey';
            columns: ['level_id'];
            isOneToOne: false;
            referencedRelation: 'levels';
            referencedColumns: ['id'];
          },
        ];
      };
      lesson_grammar: {
        Row: {
          grammar_point_id: string;
          lesson_id: string;
        };
        Insert: {
          grammar_point_id: string;
          lesson_id: string;
        };
        Update: {
          grammar_point_id?: string;
          lesson_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lesson_grammar_grammar_point_id_fkey';
            columns: ['grammar_point_id'];
            isOneToOne: false;
            referencedRelation: 'grammar_points';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lesson_grammar_lesson_id_fkey';
            columns: ['lesson_id'];
            isOneToOne: false;
            referencedRelation: 'lessons';
            referencedColumns: ['id'];
          },
        ];
      };
      lesson_vocab: {
        Row: {
          lesson_id: string;
          vocab_item_id: string;
        };
        Insert: {
          lesson_id: string;
          vocab_item_id: string;
        };
        Update: {
          lesson_id?: string;
          vocab_item_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lesson_vocab_lesson_id_fkey';
            columns: ['lesson_id'];
            isOneToOne: false;
            referencedRelation: 'lessons';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lesson_vocab_vocab_item_id_fkey';
            columns: ['vocab_item_id'];
            isOneToOne: false;
            referencedRelation: 'vocab_items';
            referencedColumns: ['id'];
          },
        ];
      };
      lessons: {
        Row: {
          created_at: string;
          id: string;
          intro_md: string;
          is_level_exam: boolean;
          position: number;
          slug: string;
          title: string;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          intro_md?: string;
          is_level_exam?: boolean;
          position: number;
          slug: string;
          title: string;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          intro_md?: string;
          is_level_exam?: boolean;
          position?: number;
          slug?: string;
          title?: string;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lessons_unit_id_fkey';
            columns: ['unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['id'];
          },
        ];
      };
      levels: {
        Row: {
          can_do: Json;
          code: string;
          created_at: string;
          id: string;
          language: string;
          passing_score: number;
          title: string;
          updated_at: string;
        };
        Insert: {
          can_do?: Json;
          code: string;
          created_at?: string;
          id?: string;
          language?: string;
          passing_score?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          can_do?: Json;
          code?: string;
          created_at?: string;
          id?: string;
          language?: string;
          passing_score?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      units: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          level_id: string;
          position: number;
          slug: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          level_id: string;
          position: number;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          level_id?: string;
          position?: number;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'units_level_id_fkey';
            columns: ['level_id'];
            isOneToOne: false;
            referencedRelation: 'levels';
            referencedColumns: ['id'];
          },
        ];
      };
      user_lesson_progress: {
        Row: {
          completed_at: string | null;
          lesson_id: string;
          score: number | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          lesson_id: string;
          score?: number | null;
          status: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          lesson_id?: string;
          score?: number | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_lesson_progress_lesson_id_fkey';
            columns: ['lesson_id'];
            isOneToOne: false;
            referencedRelation: 'lessons';
            referencedColumns: ['id'];
          },
        ];
      };
      user_profiles: {
        Row: {
          created_at: string;
          current_level_code: string;
          expo_push_token: string | null;
          last_activity_date: string | null;
          push_subscription: Json | null;
          streak_count: number;
          timezone: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          current_level_code?: string;
          expo_push_token?: string | null;
          last_activity_date?: string | null;
          push_subscription?: Json | null;
          streak_count?: number;
          timezone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          current_level_code?: string;
          expo_push_token?: string | null;
          last_activity_date?: string | null;
          push_subscription?: Json | null;
          streak_count?: number;
          timezone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_vocab_srs: {
        Row: {
          ease_factor: number;
          interval_days: number;
          next_review_at: string;
          repetitions: number;
          updated_at: string;
          user_id: string;
          vocab_item_id: string;
        };
        Insert: {
          ease_factor?: number;
          interval_days?: number;
          next_review_at?: string;
          repetitions?: number;
          updated_at?: string;
          user_id: string;
          vocab_item_id: string;
        };
        Update: {
          ease_factor?: number;
          interval_days?: number;
          next_review_at?: string;
          repetitions?: number;
          updated_at?: string;
          user_id?: string;
          vocab_item_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_vocab_srs_vocab_item_id_fkey';
            columns: ['vocab_item_id'];
            isOneToOne: false;
            referencedRelation: 'vocab_items';
            referencedColumns: ['id'];
          },
        ];
      };
      user_writing_submissions: {
        Row: {
          ai_feedback: Json;
          created_at: string;
          id: string;
          lesson_id: string;
          score: number;
          user_id: string;
          user_text: string;
        };
        Insert: {
          ai_feedback?: Json;
          created_at?: string;
          id?: string;
          lesson_id: string;
          score: number;
          user_id: string;
          user_text: string;
        };
        Update: {
          ai_feedback?: Json;
          created_at?: string;
          id?: string;
          lesson_id?: string;
          score?: number;
          user_id?: string;
          user_text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_writing_submissions_lesson_id_fkey';
            columns: ['lesson_id'];
            isOneToOne: false;
            referencedRelation: 'lessons';
            referencedColumns: ['id'];
          },
        ];
      };
      vocab_items: {
        Row: {
          audio_asset_id: string | null;
          created_at: string;
          example_en: string | null;
          example_es: string | null;
          frequency_rank: number | null;
          id: string;
          lemma: string;
          level_id: string;
          pos_type: string;
          translation: string;
          updated_at: string;
        };
        Insert: {
          audio_asset_id?: string | null;
          created_at?: string;
          example_en?: string | null;
          example_es?: string | null;
          frequency_rank?: number | null;
          id?: string;
          lemma: string;
          level_id: string;
          pos_type: string;
          translation: string;
          updated_at?: string;
        };
        Update: {
          audio_asset_id?: string | null;
          created_at?: string;
          example_en?: string | null;
          example_es?: string | null;
          frequency_rank?: number | null;
          id?: string;
          lemma?: string;
          level_id?: string;
          pos_type?: string;
          translation?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vocab_items_level_id_fkey';
            columns: ['level_id'];
            isOneToOne: false;
            referencedRelation: 'levels';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_level_exam: {
        Args: { p_level_code: string; p_limit?: number };
        Returns: {
          accepted_answers: string[];
          answer: string | null;
          content: Json;
          created_at: string;
          explanation_md: string;
          grammar_point_id: string | null;
          id: string;
          lesson_id: string;
          position: number;
          prompt: string;
          type: string;
          updated_at: string;
          vocab_item_id: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'exercises';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
