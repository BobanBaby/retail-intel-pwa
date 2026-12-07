# FieldIntel — Retail Competitor & Pricing Audit PWA

A mobile-first Progressive Web App (PWA) built for field sales representatives across **Kerala** to capture competitor pricing, SKU specifications, wholesale trade margins, shelf visibility, and shelf photos in under 90 seconds—with real-time multi-device sync to an **Executive Admin Portal** (`/admin`).

---

## Key Features

### Mobile Field Rep App (`/`)
- **16 Standardized Product Categories**: Alphabetically sorted master catalog (Beard Oil, Beard Serum, Beard Wash, Color Protect Shampoo, DandroQit Oil, DandroQit Shampoo, Hair Elixir for Men/Women, Hair Mist, Hair Refresh Milk, Hair Regrowth Serum, Leave-On Bio Conditioner, LiceQit Oil, LiceQit Shampoo, Nectar Cleanser, Nectar Junior) with priority competitor matrices and pack sizes.
- **Recent Categories Quick-Tap**: Surfaces the rep's 3 most recently audited categories at the top for 1-tap selection.
- **Smart Shop Picker & Kerala 14-District Standardization**:
  - Remembers the rep's last selected/visited shop and surfaces recent shops first.
  - GPS **Near Me** proximity sorting and silent GPS capture when registering a new shop.
  - 14 official Kerala districts dropdown with alias normalization and fuzzy duplicate-shop detection.
  - Live **`N SKU(s) logged today`** badge and non-blocking duplicate SKU warning per store.
- **Multi-SKU Fast Audit Flow**: **`Save & Audit Another SKU (Same Shop)`** keeps the current shop selected, clears SKU-specific fields, scrolls up, and auto-focuses the MRP numeric keypad.
- **No-Junk Pricing & Margin Modes**: Only **Printed MRP (₹)** is mandatory. Wholesale cost supports **Benchmark (~%)**, **Not Disclosed**, **1-Tap Margin %**, or **Exact Invoice Cost**, plus optional store discount pricing.
- **Shelf Photo Evidence**: Client-side auto-compressed (500×500 JPEG) camera capture.
- **AI Vision Auto-Fill (Experimental — Trial)**: Optional **Scan Item** (supports up to 3 photos, e.g., front label + back MRP sticker, with Google Search verification & Master Catalog spelling correction) and **Scan Shop** buttons powered by Gemini (`gemini-3.5-flash-lite` via `/api/scan`). Always verify before saving.
- **Offline-First & PWA Installable**: Works in low-network areas with `Pending Sync` / `Queued` badges, automatic sync on reconnect, quick-edit support in **Audit Log**, and an install prompt banner.

### Executive Admin Portal (`/admin`)
- **PIN-Protected Multi-Device Dashboard**: Live cloud sync with HTTP `304 ETag` conditional polling and 25s server-side TTL caching to minimize Redis bandwidth.
- **14-District Kerala Coverage & Rep Performance**:
  - Track coverage across all 14 Kerala districts (`X / 14 Kerala Districts Covered`) and spot uncovered territories.
  - **1-Click Copy Summary** formatted for daily WhatsApp beat updates.
- **Data Hygiene & Merge Tools**:
  - **Edit / Merge Sales Reps**: Replace employee IDs (e.g., `SBL00076`) with full names, persist alias mappings for future syncs, and automatically propagate name corrections back to the rep's device.
  - **Merge Wrong Districts**: Auto-detects non-standard/typo district entries and merges all matching shops and audits into standard Kerala districts.
  - **Category Lock & Cleanup**: Toggle rep category creation on/off, migrate audits from misspelled categories, and reassign individual audit categories inline.
- **AI Executive Insights & Q&A (Experimental)**:
  - On-demand **Generate / Refresh AI Insights** (`/api/insights`) summarizing Pricing & Trade Margins, Kerala Territory Gaps, Retailer Feedback, and Recommended Actions—persisted in the central database so reopening `/admin` makes 0 extra API calls.
  - **Ask AI About Collected Data**: Natural-language Q&A bar with quick-question presets to query collected field data directly, plus 1-click **Copy Brief**.
- **Central Audit Data Grid**:
  - Pagination, search, and filters by **Rep**, **District**, **Category**, **Quick Date** (`Today`, `Yesterday`, `Last 7 Days`, `All`), and **`Photos Only`**.
  - Interactive **Shelf Photo Viewer** modal with 1-click `.jpg` download and full **CSV Export**.

---

## Tech Stack
- **Framework**: Next.js 16 (App Router), React, TypeScript
- **Styling**: Tailwind CSS, Lucide Icons
- **Cloud Storage**: Upstash Redis / Vercel KV REST API (`/api/sync`) with local filesystem & `localStorage` offline fallbacks

---

## Getting Started

1. **Install dependencies & run locally**:
   ```bash
   npm install
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) for the Field Rep app and [http://localhost:3000/admin](http://localhost:3000/admin) for the Admin Portal (default PIN: `9999`).

2. **Cloud Multi-Device Sync (Vercel KV / Upstash Redis)**:
   Connect a Redis/KV database in your Vercel project (**Storage** tab) or configure:
   ```env
   KV_REST_API_URL=https://...
   KV_REST_API_TOKEN=...
   # or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
   ```

3. **AI Vision Scan & Executive Insights (Optional / Experimental)**:
   To enable **Scan Item**, **Scan Shop**, **AI Executive Insights**, and **Ask AI**, add a Gemini API key in `.env.local` or Vercel Environment Variables:
   ```env
   GEMINI_API_KEY=...
   ```

4. **Production Build**:
   ```bash
   npm run build
   ```

---

## Changelog

### 2026-12-07
- **Ask AI Q&A on Collected Data** (`8b47b5f`): Added natural-language **Ask AI** query bar and quick-question pills in `/admin` grounded strictly in collected audit & store records.
- **Persisted AI Executive Insights & Search Cooldown** (`06b94c9`, `6baaa6c`):
  - Added `/api/insights` and an on-demand **AI Executive Insights** card in `/admin` with **Copy Brief**.
  - Persisted generated insights in `CentralData` (`aiInsights`) and `localStorage` so reopening `/admin` requires 0 API calls until manually refreshed.
  - Added a 1-hour server cooldown when Google Search grounding hits `429` so scans continue in a single Vision call.
- **Multi-Photo Scan & Web Verification** (`114fa09`, `40a7f15`):
  - Upgraded **AI Packet Scan** to accept up to 3 photos (e.g., front label + back MRP sticker) in one scan.
  - Added Google Search grounding + Master Catalog spelling correction with automatic fallback.

### 2026-12-05
- **AI Vision Scan Trial (Experimental)** (`app/api/scan`):
  - Added `/api/scan` powered by `gemini-3.5-flash-lite` for experimental photo-to-autofill on **Scan Item** (Category, Brand, Variant, Pack Size, Unit, MRP) and **Scan Shop** (Shop Name, Owner, Phone, Channel, District, Area).
  - Marked clearly in the UI as **Experimental — Use with Caution (Verify Before Saving)**.
- **No Auto-Selected Defaults (`ad7f105`)**: Removed pre-selected Shop, Category, Brand, and estimated MRP defaults so reps must explicitly pick real store/SKU data.
- **Mobile & Admin UX Upgrades** (`5569e57`):
  - Added `inputMode="decimal"` numeric keypads on pricing/pack-size inputs and auto-focus on MRP after **`Save & Audit Another SKU (Same Shop)`**.
  - Added **Recent** (top 3 categories) quick-tap bar in Section 1.
  - Added **`N SKU(s) logged today`** shop badge and duplicate SKU warning in Section 2.
  - Added **Quick Edit** modal in **Audit Log** (`AuditList`) with server sync (`action: "update_audit"`).
  - Added **`All Dates` / `Today` / `Yesterday` / `Last 7 Days`** and **`Photos Only`** filters in the Admin Central Audit Data Grid.
- **Two-Way Rep Rename Propagation** (`6046a59`, `1ace173`):
  - Added inline **Edit (`✏️`)** and **Edit / Merge** modal on Field Rep Performance to convert employee IDs (e.g., `SBL00076`) to full names.
  - Persisted `repAliases` on the server so future audits auto-resolve and the rep's own mobile device updates its profile name on sync.
- **District & Rep Merge Tools** (`be11a42`):
  - Added auto-detection of non-standard/typo district entries in Admin with 1-click **`Merge →`** into standard Kerala districts across all stores and audits.
- **Kerala Rollout Upgrades** (`45208cd`):
  - Standardized 14 Kerala districts (`KERALA_DISTRICTS`) with alias normalization (`normalizeKeralaDistrict`).
  - Added **`Save & Audit Another SKU (Same Shop)`** multi-SKU flow.
  - Added fuzzy duplicate shop detection and silent GPS capture in **Add New Retail Shop**.
  - Improved offline `Queued` / `Pending Sync` header badges and added `PwaInstallBanner` for Android/iOS home-screen installation.
  - Added 14-District Kerala coverage tracking and 1-click **`Copy Summary`** (WhatsApp-ready) in Admin.
- **Smart Shop Memory & Category Visibility Fix** (`1ed248b`, `0013b8a`):
  - Remembered each rep's last selected/visited shop and sorted recent shops to the top of the shop search modal.
  - Hidden rep-added custom categories from the sales rep form when category creation is locked, while keeping them visible in Admin for cleanup.

### 2026-11-28
- **Admin Shelf Photo Viewer** (`f7cd388`): Added `Photo` column and interactive Shelf Audit Photo modal with `.jpg` download in Admin.
- **Complete 16 Default Categories** (`c26b86d`): Added `DandroQit Shampoo` and `LiceQit Shampoo` and sorted all 16 default categories alphabetically.
- **Upstash Redis Bandwidth Optimization** (`52890aa`): Added HTTP `304 ETag` conditional polling, 25s server-side in-memory TTL cache, idle/hidden-tab polling pause, and smaller JPEG compression (500×500 @ 55%) reducing bandwidth by >99%.

### 2026-11-27
- **Category Cleanup & Migration** (`a1f662c`): Added bulk Category Merge & Migration modal in Master Catalog and inline category reassignment in the Central Audit Data Grid.

### 2026-11-23 – 2026-11-18
- **Category Lock Policy** (`16ffe76`): Added Admin toggle to lock/unlock sales rep category creation.
- **Smart Margin & Mandatory MRP Only** (`bbfb3f6`): Made Printed MRP the only required price field with Benchmark, Not Disclosed, and 1-Tap Margin modes.
- **Loading Indicators, Pagination & Timestamps** (`bdac67c`, `9d7d64a`, `d642695`): Added server sync loading banners, pagination controls, and IST date/time columns.
- **Mobile Readability & Cloud Sync Foundation** (`a143db1`, `13dadfd`, `195a0c4`, `47276c0`): Improved mobile shop/brand card readability, expanded Redis/KV credential resolution, and integrated the Amrutveni category & competitor matrix.
