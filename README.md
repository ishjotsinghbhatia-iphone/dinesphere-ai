# DineSphere AI

A modern, AI-powered Restaurant & Café Ordering and Management System built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Supabase (PostgreSQL, Auth, Realtime)**, and **Google Gemini API**.

- **Flagship Demo Restaurant:** **Urban Zaika Café** (fictional modern Indian café & specialty coffee bar, INR `₹`)
- **Multi-Tenant Ready:** Every domain table and RLS policy is partitioned by `restaurant_id`, enabling expansion into a multi-restaurant SaaS without schema rewrites.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons, Recharts
- **Backend & Database:** Next.js Route Handlers (`/api/v1/*`), Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Supabase Realtime
- **AI Engine:** Google Gemini API (`@google/genai`, server-side only) with multilingual support (English, Hindi, Hinglish, Punjabi) & deterministic fallback
- **Billing & QR:** Integer-paise decimal-safe arithmetic, `pdf-lib` server-side GST receipts, `qrcode` dynamic table QR codes
- **Testing:** Vitest (unit & integration), Playwright (E2E browser tests)

---

## Local Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables for full backend operation:

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/public API key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Trusted server-side billing, guest sessions & demo reset |
| `SESSION_SIGNING_SECRET` | **Server-only** | 32+ char random secret for HMAC guest & table QR cookies |
| `GEMINI_API_KEY` | **Server-only** | Google Gemini API key for multilingual assistant & insights |

> **Security Rule:** Never prefix `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SIGNING_SECRET`, or `GEMINI_API_KEY` with `NEXT_PUBLIC_`.

### 3. Apply Database Migrations

Apply all 6 SQL migrations in `supabase/migrations/` in chronological order via Supabase CLI (`supabase db push`) or the Supabase SQL Editor:

1. `202612070001_core_tenant_and_auth.sql`
2. `202612070002_menu_and_tables.sql`
3. `202612070003_orders_billing_payments.sql`
4. `202612070004_coupons_loyalty_reviews.sql`
5. `202612070005_inventory_ai_audit_notifications.sql`
6. `202612070006_rls_policies_and_indexes.sql`

### 4. Seed Synthetic Demo Data (Urban Zaika Café)

```bash
npm run seed:demo              # Idempotent seed (8 categories, 50 items, 100 customers, 300 orders, 20 tables, 10 coupons, 50 reviews, 25 inventory items)
npm run seed:demo -- --reset   # Safely deletes ONLY synthetic (is_demo = true) rows and re-seeds without touching live transactions
```

### 5. Run the Application

```bash
npm run dev
```

Visit:
- **Customer App:** `http://localhost:3000`
- **Admin & Kitchen Portal:** `http://localhost:3000/admin`
- **Health Check:** `http://localhost:3000/api/v1/health`

---

## Demo Staff Login Credentials *(Provisioned by Phase 2 Seed Script)*

Default password (configurable via `DEMO_ADMIN_PASSWORD` in `.env.local`): `ZaikaDemo@2026`

| Role | Email | Default Route |
| :--- | :--- | :--- |
| **Owner** | `owner@urbanzaikacafe.in` | `/admin` |
| **Manager** | `manager@urbanzaikacafe.in` | `/admin` |
| **Cashier** | `cashier@urbanzaikacafe.in` | `/admin/orders/live` |
| **Kitchen Staff** | `kitchen@urbanzaikacafe.in` | `/admin/kds` |

---

## Multilingual AI Food Assistant (Zaika AI)

- Supports **English**, **Hindi (Devanagari)**, **Hinglish**, and **Punjabi (Gurmukhi & Romanized)** with automatic language detection and a manual language selector for mid-conversation switching.
- Grounded strictly in live `is_available = true` PostgreSQL menu items, verified allergens, customer preferences, and past orders; server-side post-validation strips any unverified or unavailable items.
- Automatically falls back to the deterministic multilingual live-menu engine if `GEMINI_API_KEY` is not set or Gemini is temporarily unavailable.

---

## Production Deployment (Vercel + Supabase)

1. **Create a Supabase Project** (Mumbai `ap-south-1` recommended for Indian cafés) and apply all 6 migrations in `supabase/migrations/` (`0001` through `0006`).
2. **Verify Row Level Security (RLS)** is enabled on all 28 `public.*` tables and Realtime publication includes `orders`, `order_items`, `dining_tables`, and `table_sessions`.
3. **Seed Demo Data (Optional for Showcase):** Run `npm run seed:demo` locally pointing to your Supabase project (or trigger safe reset later as Owner in `/admin/settings`).
4. **Deploy to Vercel:**
   - Import the repository into Vercel (configured via `vercel.json` for `bom1` Mumbai region and extended timeouts for AI/PDF/Demo routes).
   - Set all environment variables from `.env.example` in Vercel Project Settings (`NEXT_PUBLIC_APP_URL` set to your production domain, plus server-only `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SIGNING_SECRET`, `GEMINI_API_KEY`, and optional `RAZORPAY_*` secrets).
5. **Post-Deploy Verification:**
   - Check `GET https://<your-domain>/api/v1/health` -> verify `database.supabaseConnected: true`.
   - Sign into `/admin/login` with your Owner account, print a table QR from `/admin/tables`, scan it on mobile, and place an end-to-end test order through KDS (`/admin/kds`), Billing (`/admin/billing`), and PDF download.

---

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint check
npm test            # Vitest unit & integration tests
npm run build       # Production Next.js build
```
