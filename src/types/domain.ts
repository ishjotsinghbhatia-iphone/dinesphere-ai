export type StaffRole = "owner" | "manager" | "cashier" | "kitchen";
export type ActorRole = StaffRole | "customer" | "guest";

export type SupportedLanguage = "en" | "hi" | "hinglish" | "pa";

export type OrderType = "dine_in" | "takeaway" | "delivery";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "completed"
  | "cancelled";

export type KdsItemStatus = "queued" | "preparing" | "ready" | "served";

export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded";
export type PaymentMethod = "cash" | "upi" | "card" | "netbanking";
export type PaymentProvider =
  | "cash"
  | "manual_upi"
  | "card_pos"
  | "razorpay"
  | "upi_gateway";

export type DietaryType = "veg" | "non_veg" | "egg" | "vegan";
export type SpiceLevel = "none" | "mild" | "medium" | "spicy" | "extra_spicy";
export type TableStatus =
  | "available"
  | "occupied"
  | "billing"
  | "reserved"
  | "inactive";

export type Permission =
  | "menu:read"
  | "menu:write"
  | "menu:toggle_availability"
  | "categories:write"
  | "orders:read_all"
  | "orders:accept"
  | "orders:prepare"
  | "orders:serve"
  | "orders:cancel"
  | "kds:view"
  | "kds:update"
  | "tables:read"
  | "tables:manage"
  | "tables:bill_and_clear"
  | "billing:read_all"
  | "payments:record"
  | "payments:refund"
  | "customers:read"
  | "customers:manage"
  | "coupons:read"
  | "coupons:write"
  | "loyalty:read"
  | "loyalty:adjust"
  | "inventory:read"
  | "inventory:write"
  | "inventory:log_wastage"
  | "reviews:moderate"
  | "analytics:daily_summary"
  | "analytics:full"
  | "ai_insights:view"
  | "staff:read"
  | "staff:manage"
  | "settings:manage"
  | "audit_logs:read"
  | "demo:manage";

export interface RestaurantProfile {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  phone: string | null;
  email: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  gstin: string | null;
  fssai_number: string | null;
  currency_code: string;
  timezone: string;
}

export interface RestaurantSettings {
  restaurant_id: string;
  tax_enabled: boolean;
  cgst_percent: number;
  sgst_percent: number;
  service_charge_enabled: boolean;
  service_charge_percent: number;
  dine_in_enabled: boolean;
  takeaway_enabled: boolean;
  delivery_enabled: boolean;
  delivery_fee: number;
  free_delivery_threshold: number;
  loyalty_enabled: boolean;
  loyalty_points_per_100_inr: number;
  loyalty_point_value_inr: number;
  loyalty_max_redeem_percent: number;
  invoice_prefix: string;
  demo_mode_enabled: boolean;
  ai_assistant_enabled: boolean;
  whatsapp_notifications_enabled: boolean;
}

export interface AuthenticatedActor {
  role: ActorRole;
  authUserId: string | null;
  email: string | null;
  fullName: string | null;
  staffId: string | null;
  customerId: string | null;
  guestSessionHash: string | null;
  tableSessionId: string | null;
  tableId: string | null;
  restaurantId: string | null;
}

export interface ApiEnvelope<T> {
  data: T | null;
  meta?: Record<string, unknown>;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
}
