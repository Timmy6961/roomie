# Roomie — Shared Household Expenses & Chores

A dead-simple, mobile-first shared household expense and chore tracker built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, and **Supabase**.

No app install. No mandatory accounts. Share one unguessable link with your roommates, partner, or family.

## Features

- **Shareable link access (`/h/[id]`)** — Create a household in 15 seconds, copy the invite link (or 6-character invite code), and drop it in your group chat. Optional household password for light protection.
- **Under-10-second expense entry** — Big decimal input, quick description chips, one-tap payer selector, equal split by default (or exact custom amounts), optional receipt photo upload (private Supabase Storage bucket), and weekly/monthly recurring bills.
- **Live simplified balances** — Integer-cent accounting aggregated in Postgres (`household_totals`) + greedy debt simplification (`src/lib/balances.ts`) showing the minimum transfers needed to zero everyone out.
- **Settle up** — Mark individual transfers or all transfers settled in one tap, with recent settlement history and undo.
- **Chores with rotation** — 3-second quick-add bar, optional due dates, assign to a housemate or leave open, optimistic completion with Undo, and automatic weekly/monthly rotation to the next housemate.
- **Activity feed, dark mode, CSV & text export, email reminders** — Built-in light/dark mode, copy balances as text, download full CSV (`/api/h/[id]/export`), and optional Resend reminder emails (from Settings or via the included Supabase Edge Function).

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide icons, Sonner toasts
- **Backend / DB / Storage:** Supabase (Postgres + Storage, free tier)
- **Hosting:** Vercel (free tier)
- **Emails (optional):** Resend (via Server Action or `supabase/functions/send-reminders`)

## Quick Setup (Supabase + Vercel)

### 1. Create a Supabase project (free tier)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run the full migration file:
   [`supabase/migrations/20261226000000_init.sql`](supabase/migrations/20261226000000_init.sql)
   This creates all tables, indexes, Row Level Security rules, atomic Postgres RPCs, and the private `receipts` storage bucket.
3. In **Project Settings → API**, copy your **Project URL** and **Secret / Service Role key**.

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...   # or SUPABASE_SERVICE_ROLE_KEY
ROOMIE_SECRET=replace-with-a-random-32-char-secret
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Optional: enables email reminders via Resend
RESEND_API_KEY=
RESEND_FROM=Roomie <onboarding@resend.dev>
```

### 3. Run locally

```bash
npm install
npm run dev
```

Or run against a local Supabase Docker stack:

```bash
npx supabase start
npm run dev
```

### 4. Deploy to Vercel

1. Push this repo to GitHub and import it in [vercel.com](https://vercel.com).
2. Add the environment variables from `.env.example` in Vercel Project Settings (set `NEXT_PUBLIC_SITE_URL` to your `https://your-app.vercel.app` URL).
3. Deploy!

## Security & Architecture Notes

- **Link-as-capability model:** Household IDs are 122-bit random UUIDs. Every database table has **Row Level Security enabled** with no `anon` or `authenticated` policies. All reads and writes go through Next.js Server Components, Server Actions, and Route Handlers using the server-only Supabase secret key, after verifying the household ID and optional password cookie (`src/lib/access.ts`). Nobody can enumerate households using the public API.
- **Exact cent math:** Every amount is stored as `bigint` cents — never floating-point numbers. Equal splits distribute indivisible remainder cents deterministically so `sum(share_cents)` always equals `amount_cents`.
- **Atomic writes:** Multi-row operations (`create_expense`, `update_expense`, `complete_chore`, `record_settlements`, `advance_recurring_expense`) run inside Postgres functions so balances and activity logs never drift out of sync.

## Scripts

```bash
npm run dev    # Start development server
npm run build  # Production build
npm test       # Run unit tests (Vitest)
npm run lint   # Run ESLint
```
