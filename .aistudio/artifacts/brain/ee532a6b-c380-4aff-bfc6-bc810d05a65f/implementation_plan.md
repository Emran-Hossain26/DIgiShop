# DigiShop Vendor Dashboard (Seller Desk) Redesign

Redesign the `/vendor` experience into a full-screen, high-clarity SaaS Seller Desk featuring a Deep Forest Green (`#05190E`) left sidebar, crisp workspace top bar, Emerald Green (`#16A34A`) active states, full Light/Dark mode, and EN/বাংলা toggle. All horizontal top tabs are removed on desktop and replaced with a structured 8-item sidebar and a live 3-row Overview canvas powered by existing PostgreSQL data.

## User Review & Critical Decisions

> [!IMPORTANT] All 4 layout and privacy decisions below were confirmed during clarification and govern this redesign.

- **Confirmed Decision 1 — Full-Screen Seller Desk**: Hide the storefront header, footer, mobile bottom navigation, and install banner when an authorized vendor or admin views `/vendor`, giving the Seller Desk full viewport width and height.
- **Confirmed Decision 2 — Combined Q&A & Coupons Item**: Place `Q&A & Coupons` as a single sidebar entry that opens a unified view with two sub-tabs (`Customer Q&A` | `Shop Coupons`), keeping the sidebar crisp at 8 items.
- **Confirmed Decision 3 — Telegram Alert Preview Privacy & Priority**: Always mask customer phone numbers inside the Telegram Order Alert Preview Card (e.g., `017****817`) and prioritize the newest `pending` sub-order (falling back to the most recent sub-order overall).
- **Confirmed Decision 4 — Clean Settings Split**: Keep delivery fee rules, free-delivery thresholds, courier defaults, Telegram Chat ID linking, and alert history inside `Delivery & Telegram`, while `Shop Settings` handles shop name, pickup address, banner note, and public storefront preview.

## 1. Overview & Core Concept

- **What It Does**: Gives independent DigiShop sellers a focused command center to track sales and escrow earnings, pack and ship sub-orders with courier tracking, accept incoming orders directly from a live Telegram alert preview, manage products, reply to buyer Q&A, run shop coupons, and monitor sponsored boost placements.
- **Target Audience / Persona**: Verified DigiShop marketplace vendors operating on both desktop browsers and mobile phones across Bangladesh.
- **Key Value**: Replaces cramped horizontal scrolling tabs with instant scannability, faster order acceptance, transparent commission/net-payout math, and strict customer/vendor privacy parity with the redesigned Admin Dashboard.

## 2. User Experience & Visual Design

### Visual Identity & Theme
- **Aesthetic Direction**: Structured, utilitarian SaaS workspace matching the Admin Dashboard design language—flat single-elevation surfaces, crisp 1px hairline borders, generous whitespace, and tabular monospace financials.
- **Color Palette & Mood**:
  - *Sidebar Rail*: Deep Forest Green (`#05190E`) with subtle `#163E28` dividers and Emerald (`#16A34A` / `#22C55E`) active pill indicator.
  - *Workspace Canvas*: Crisp white (`#FFFFFF`) / soft slate (`#F8FAFC`) in Light mode; Deep Pine (`#072114`) / elevated card surface (`#0D2B1B`) in Dark mode.
  - *Semantic Status*: Emerald (`#16A34A`) for active/verified/delivered/payout ready; Amber (`#D97706`) for pending/awaiting packing; Crimson (`#DC2626`) for cancelled/errors; Telegram Blue (`#229ED9`) strictly on the Telegram Bot Alert Preview Card header.
- **Typography & Hierarchy**: `Plus Jakarta Sans` for headings, navigation, and shop titles; `DM Sans` for body copy and controls (`Hind Siliguri` for বাংলা); `JetBrains Mono` with `tabular-nums` for currency (`৳`), SKU/sub-order IDs, courier tracking numbers, and timestamps.
- **Dual-Theme & Localization**: Every surface, border, table row, modal, and input maintains full Light/Dark contrast pairing and live EN/বাংলা label switching.

### Shell & Key User Flows
- **Left Sidebar Navigation (`#05190E`, 256px sticky on desktop, slide-over drawer on mobile)**:
  1. Brand header: DigiShop lightning-bolt logo + **Seller Desk** subtitle.
  2. Menu items (exact 8 entries, single-line with active Emerald highlight):
     - `Overview`
     - `Sub-Orders` (live count badge)
     - `My Products` (live count badge)
     - `Earnings & Payouts`
     - `Promote / Boost` (`Hot` badge)
     - `Delivery & Telegram`
     - `Q&A & Coupons` (with open-question count cue when applicable)
     - `Shop Settings`
  3. Bottom profile card: Shop Name, **Verified Seller** status indicator, quick link to public shop page, and Sign Out button.
- **Workspace Top Header Bar**:
  - *Left*: Mobile hamburger button (below `lg`), breadcrumb trail (`Vendor / <Current View>`), and **Shop Name · Verified Seller** green pill badge.
  - *Right*: Unified search input (`Search orders, products, payouts...`) that filters the active view live, `EN / বাংলা` toggle, Light/Dark toggle, Notification Bell popover showing recent Telegram alerts, and shop profile avatar trigger.
- **Overview Tab (Exact 3-Row Structure)**:
  1. **Row 1 — 4 KPI Metric Cards**:
     - *Gross Sales (৳)*: Active non-cancelled total with real month-over-month trend indicator (`% vs last month` when prior-month data exists, or clean baseline label otherwise).
     - *Net Payable Wallet (৳)*: Cleared escrow balance with `Available for Payout` green indicator.
     - *Pending Sub-Orders*: Live pending/accepted count awaiting packing with `Awaiting Packing` amber indicator.
     - *Telegram Alerts Sent*: Total real logged alert count with `Bot Connected` (when Chat ID is linked) or `Bot Not Linked` indicator.
  2. **Row 2 — 65 / 35 Split Main Content**:
     - *Left (65%) — Recent Sub-Orders Table*: Displays `Sub-Order ID`, `Customer & Location`, `Item`, `Qty`, `Courier Tracking` (e.g., `Steadfast #STD-DG-204109`, `Pathao #...`, `RedX #...`), `Status` badges (`Pending`, `Accepted`, `Packed`, `Shipped`, `Delivered`, `Cancelled`), and working `Manage` (opens status/courier drawer or modal) and `Invoice` (opens printable invoice modal) buttons.
     - *Right (35%) — Telegram Order Alert Preview Card*: Authentic Telegram-blue header (`DigiShop Seller Bot - Live Alert`) rendering a formatted live message for the newest pending sub-order (or newest sub-order overall) with Sub-Order code, Shop Name, itemized lines, Total Order, DigiShop Commission, Net Seller Earning, Delivery Fee, Customer Name, **masked phone** (`017****817`), shipping area/address, Payment method / TrxID, and current status. Bottom button `✓ Accept Order via Bot` triggers the real status transition to `accepted` and refreshes the KPIs, table, and alert feed. When no pending order remains, the button clearly reflects the order's current state (e.g., already accepted/shipped).
  3. **Row 3 — Sponsored & Boost Placements**:
     - Header with `+ Book New Slot` CTA jumping straight to `Promote / Boost`.
     - Horizontal 3-column grid of active and pending vendor boost cards (e.g., Hero Slider Banner, Flash Sale Countdown, Category Spotlight), showing status pill (`Active` / `Pending Approval`), campaign/product title, and crisp `Views`, `Orders`, and `Duration / Days Left` metrics. Includes an informative empty state CTA when fewer than 3 slots exist.
- **Secondary Sidebar Views**:
  - `Sub-Orders`: Full order management cards/table with status pipeline progression and courier tracking modal (`Steadfast`, `Pathao`, `RedX`, `Self-Delivery`).
  - `My Products`: Full product catalog table, quick status pills, edit trigger opening the existing 2-column product form editor, and `+ Add Product` action.
  - `Earnings & Payouts`: Escrow wallet breakdown (cleared payable, pending escrow, commission, refunds, boost spend, paid out) plus payout history table.
  - `Promote / Boost`: Boost booking form (zone, duration, wallet/bKash/Nagad payment, pricing matrix) and live vendor boost list.
  - `Delivery & Telegram`: Delivery fee configuration (inside/outside Dhaka fees, free-delivery minimum threshold), Telegram Chat ID linking with save handler, and full Telegram notification log history.
  - `Q&A & Coupons`: Segmented sub-tabs for answering customer questions (with contact-info privacy filter intact) and creating/toggling shop-scoped coupons.
  - `Shop Settings`: Shop Name, pickup address, public storefront banner note, public shop preview shortcut, and privacy note confirming private seller details stay hidden from buyers.
- **Interactive Feedback & States**: Skeleton loading state on initial fetch, friendly empty states with action buttons on tables/boosts, clear error banners with retry, and toast notifications on every mutation (order accept/ship, product save, Q&A reply, coupon create, boost submit, settings/Telegram save).

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Full-Screen Seller Desk Shell**
  - *Chosen Approach*: Hide storefront navigation, footer, bottom bar, and install banner on authorized `/vendor` sessions and render a dedicated sidebar + top bar shell mirroring `/admin`.
  - *Why*: Eliminates double navigation chrome, maximizes table width for courier tracking and order actions, and delivers a true SaaS seller console feel.
  - *Alternatives Considered*: Keeping the storefront navbar above the dashboard would waste vertical space and crowd mobile viewports.
- **Decision 2 — Real Month-over-Month Trend & Total Alert Count**
  - *Chosen Approach*: Compute real current-month vs previous-month gross sales percentage and total notification count on the backend inside the existing vendor summary endpoint rather than estimating from the latest 20 alerts or inventing a static percentage.
  - *Why*: Guarantees KPI accuracy and avoids fabricated trends when a seller is new.
- **Decision 3 — Combined Printable Invoice & Manage Modal**
  - *Chosen Approach*: Support both a quick `Manage` modal (advance status + courier name & tracking code input) and a clean printable `Invoice` view directly from the Overview Recent Sub-Orders table.
  - *Why*: Lets vendors act on orders immediately from Overview without losing their place or navigating away.
- **Decision 4 — Strict Privacy Masking**
  - *Chosen Approach*: Mask customer phone numbers in the Telegram preview card and retain all existing vendor contact masking across public APIs, Q&A replies, and storefront links.

## 4. Technical Architecture & Data Strategy

### Architecture & Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                             Express Backend                             │
│  GET  /api/vendor/me        (wallet, month trend, total alerts, logs)   │
│  GET  /api/vendor/orders    (sub-orders + parent payment/TrxID summary) │
│  PATCH /api/vendor/orders/:id/status  (accept, pack, ship + tracking)   │
│  GET/POST/PATCH /api/vendor/products  (existing 2-col editor backend)   │
│  GET/POST /api/vendor/boosts  ·  /coupons  ·  /questions  ·  /settings  │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ JSON (Bearer / Session Auth)
┌──────────────────────────────────▼──────────────────────────────────────┐
│                   App Shell (Full-Screen on /vendor)                    │
│   Hides Storefront Navbar, Footer, MobileBottomNav & PWAInstallBanner   │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │
┌──────────────────────────────────▼──────────────────────────────────────┐
│                     VendorPanel (Seller Desk Shell)                     │
│  ┌──────────────────────┐  ┌─────────────────────────────────────────┐  │
│  │  Left Sidebar        │  │  Sticky Workspace Top Bar               │  │
│  │  (#05190E, drawer    │  │  Breadcrumb · Verified Pill · Search    │  │
│  │   on mobile)         │  │  EN/বাংলা · Light/Dark · Bell · Avatar  │  │
│  │  - 8 Nav Items       │  ├─────────────────────────────────────────┤  │
│  │  - Live Badges       │  │  Active Viewport                        │  │
│  │  - Seller Profile    │  │  ┌───────────────────────────────────┐  │  │
│  └──────────────────────┘  │  │ Overview (3-Row Structure)        │  │  │
│                            │  │ R1: 4 KPI Metric Cards            │  │  │
│                            │  │ R2: 65% Sub-Orders | 35% Telegram │  │  │
│                            │  │ R3: 3-Col Boost Placements Row    │  │  │
│                            │  └───────────────────────────────────┘  │  │
│                            │  + Sub-Orders · Products · Wallet ·     │  │
│                            │    Boost · Delivery/Telegram ·          │  │
│                            │    Q&A & Coupons · Shop Settings        │  │
│                            └─────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- Reuses all existing PostgreSQL tables (`vendors`, `vendor_sub_orders`, `orders`, `products`, `vendor_payouts`, `notification_logs`, `sponsored_slots`, `product_questions`, `coupons`) with zero breaking schema migrations.
- Extends the vendor dashboard summary payload with `grossRevenueTrendPct` (real month-over-month delta or `null`) and `totalAlertsSent` (exact count from `notification_logs`), and enriches vendor sub-order records with parent `paymentMethod`, `paymentStatus`, and `trxId` so the Telegram alert card and invoice modal render authentic payment details.
- Client state in the Seller Desk manages active sidebar route, Q&A/Coupons sub-tab, global top-bar search query, mobile sidebar drawer visibility, notification bell popover, selected sub-order manage modal, shipping courier modal, and printable invoice view.

### Interactive Component & State Mapping
- **Sidebar item click**: Updates active view, closes mobile drawer, resets view-level overlays, and updates the top-bar breadcrumb immediately.
- **Top-bar search input**: Filters sub-orders, products, payouts, questions, and coupons in real time across the active view (with clear empty-state reset).
- **Notification Bell**: Opens a compact dropdown listing the latest real Telegram order alerts with a link to `Delivery & Telegram`.
- **`✓ Accept Order via Bot`**: Sends a real status update (`accepted`) for the previewed pending sub-order, disables while in-flight, then reloads summary, orders, and alert logs so KPIs and tables refresh together.
- **`Manage` / `Invoice` buttons**: `Manage` opens a modal to advance order status (requiring Courier Name + Tracking Code when moving to `Shipped`); `Invoice` opens a clean print-ready invoice view (`window.print()`).
- **`+ Book New Slot`**: Switches directly to `Promote / Boost` focused on the booking form.
- **Delivery & Telegram / Shop Settings forms**: Both persist cleanly via the existing vendor settings update endpoint without losing unedited fields.
- **Sign Out / Shop Switcher**: Signs out cleanly via the parent logout handler and returns to the storefront.
