import type {
  DietaryType,
  OrderType,
  SpiceLevel,
  SupportedLanguage,
} from "@/types/domain";

export interface HydratedRecommendation {
  item_id: string;
  slug: string;
  name: string;
  category_name: string;
  base_price: number;
  image_url: string | null;
  dietary_type: DietaryType;
  spice_level: SpiceLevel;
  prep_time_minutes: number;
  allergens: string[];
  ingredients: string[];
  reason: string;
  spice_note?: string | null;
}

export interface HydratedCombo {
  title: string;
  reason: string;
  total_price: number;
  items: HydratedRecommendation[];
}

export interface HydratedOrderDraftItem {
  item_id: string;
  slug: string;
  name: string;
  image_url: string | null;
  dietary_type: DietaryType;
  base_price: number;
  quantity: number;
  prep_time_minutes: number;
  notes?: string | null;
}

export interface HydratedOrderDraft {
  items: HydratedOrderDraftItem[];
  subtotal: number;
  estimated_tax: number;
  estimated_total: number;
  estimated_prep_minutes: number;
  order_type_hint?: OrderType | null;
  special_instructions?: string | null;
}

export interface FoodAssistantResponse {
  detected_language: SupportedLanguage;
  reply_text: string;
  recommended_items: HydratedRecommendation[];
  suggested_combos: HydratedCombo[];
  order_draft: HydratedOrderDraft | null;
  allergen_warning: string | null;
  follow_up_prompts: string[];
  used_fallback: boolean;
  latency_ms: number;
}
