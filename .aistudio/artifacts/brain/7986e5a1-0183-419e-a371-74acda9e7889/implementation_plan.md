# DigiShop Admin Dashboard Redesign

Transform the DigiShop Admin Console into a focused, full-screen SaaS operations workspace with a Deep Forest Green navigation sidebar, crisp neutral surfaces across Light and Dark modes, live Cloud SQL PostgreSQL metrics, one-click approval queues, and a sub-order-level management table with CSV export.

## User Review & Critical Decisions

> [!IMPORTANT] All four key layout and data decisions from our planning interview are locked in below. Review and approve to begin implementation.

- **Confirmed Decision 1 — Full-Screen Workspace Frame:** When viewing the Admin Dashboard, the storefront header and footer are hidden in favor of a dedicated workspace shell with a fixed Deep Forest Green (`#05190E`) sidebar (collapsible drawer on mobile) and a streamlined top bar housing global search, EN/বাংলা language toggle, Light/Dark theme switch, and a quick return button to the storefront.
- **Confirmed Decision 2 — Clean 10-Item Sidebar with Consolidated Settings:** Navigation stays strictly at the 10 requested sections (`Overview`, `Orders & Sub-Orders`, `Products Catalog`, `Categories & Brands`, `Vendors & Commissions`, `Sponsored Placements` with a `New` indicator, `Return & Refunds` with a live pending count, `Users & Roles`, `Audit Logs`, and `Store Settings`). Existing CMS banners, promo/trust badges, Telegram bot configuration, and notification logs live cleanly as sub-tabs inside `Store Settings`, while Q&A moderation moves into a sub-tab inside `Products Catalog` so no existing capability is removed.
- **Confirmed Decision 3 — Sub-Order Row Granularity:** The bottom `Recent Orders & Sub-Orders` table renders one row per vendor sub-order so Vendor name, Courier Tracking code, Total (৳), Commission (৳), Status (`Pending`, `Accepted`, `Shipped`, `Delivered`), and `View / Manage` actions align 1-to-1 with zero nesting ambiguity.
- **Confirmed Decision 4 — Live Database Chart Buckets:** The `Revenue & Commission Analytics` chart uses a dual bar-plus-line visualization computed strictly from live PostgreSQL orders, vendor sub-orders, and approved/active boost fees across `Last 7 Days`, `Last 30 Days`, and `This Year` (empty periods accurately show `৳0`).

---

## 1. Overview & Core Concept

- **What It Does:** Replaces the current stacked tab bar inside the Admin Console with an executive-grade multi-vendor operations command center that surfaces financial performance, urgent moderation queues, sponsored placement ROI, Telegram alerts, and fulfillment tracking on a single scannable Overview screen.
- **Target Audience / Persona:** DigiShop Super Admins and authorized Staff accounts monitoring daily marketplace health, approving sellers and paid boost slots, resolving refund disputes, and overseeing courier dispatches across Bangladesh.
- **Key Value:** Eliminates hunting across separate admin tabs by bringing one-click approvals, commission tracking (sales commission + boost fees), low-stock alerts, and live Telegram/TrxID notifications right onto the landing Overview while preserving every existing RBAC rule and Cloud SQL binding.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Workspace Entry & Navigation:** Opening `/admin` transitions smoothly into the full-screen workspace shell. Admins jump between the 10 sidebar sections without losing context; a slide-over drawer supports narrow screens and tablets.
2. **Executive Overview Scanning (Top to Bottom):**
   - **Row 1 — 5 KPI Cards:** `Gross Revenue (৳)` (with live `% vs last month` comparison), `Platform Commission Earned (৳)` (vendor sales commission + paid boost revenue), `Pending Orders & Sub-Orders`, `Active Vendors / Pending Approvals`, and `Low Stock & Refund Alerts` (with direct jump buttons to resolve each issue).
   - **Row 2 — 65% / 35% Split:** On the left, a dual bar + line chart (`Gross Sales ৳` bars vs `Platform Commission ৳` line) with an interactive `Last 7 Days | Last 30 Days | This Year` segmented switcher. On the right, a tabbed `Action Queue` (`Vendor Approvals | Boost Requests | Refunds`) offering one-click `Approve`, `Reject`, or `Review` actions that immediately update the live PostgreSQL records and badge counts.
   - **Row 3 — 3-Column Compact Insights:**
     1. *Top Performing Vendors & Products* — top 3 vendors ranked by gross sales and rating, paired with the most urgent low-stock SKUs.
     2. *Sponsored & Boost Slot Summary* — active Hero Banner, Flash Sale, and Category Spotlight slots showing total Views, Attributed Orders, Boost Revenue (৳), and live expiry countdowns.
     3. *Live Telegram & Order Alert Log* — crisp preview feed of recent vendor Telegram dispatches, payment TrxID verifications, and system audit events.
   - **Row 4 — Recent Orders & Sub-Orders Table:** Single-row-per-sub-order table with columns `Order ID`, `Customer & Area`, `Vendor`, `Courier Tracking`, `Total (৳)`, `Commission (৳)`, `Status`, and `View / Manage`, accompanied by inline Search, Status dropdown filter, and one-click `Export CSV`.
3. **Consolidated Settings & Secondary Management:** Clicking `Store Settings` switches to tabbed configuration for *General & Storefront CMS* (hero banners, promo settings, trust badges), *Telegram Bot & Alert Logs*, and *Boost Pricing Matrix*. Clicking `Products Catalog` provides both *All Products* and *Q&A Moderation* sub-tabs.
4. **Actionable Profile Footer:** The bottom of the `#05190E` sidebar displays the signed-in Admin's name, role (`Super Admin` or `Staff`), and a direct Sign Out button.

### Visual Identity & Theme

- **Aesthetic Direction:** Crisp, high-clarity enterprise SaaS operations console grounded in DigiShop's Emerald & Forest Green brand identity — spacious, calm, and disciplined with zero decorative clutter.
- **Color Palette & Dual-Theme Parity:**
  - *Sidebar Anchor (Both Modes):* Deep Forest Green (`#05190E`) with subtle `#0D2B1B` hover planes, crisp `#DCFCE7` / white active typography, and Emerald Green (`#16A34A`) active navigation fill.
  - *Light Mode Canvas:* Clean cool-neutral workspace (`#F8FAFC`) paired with crisp white cards (`#FFFFFF`) and delicate 1px borders (`#E2E8F0`).
  - *Dark Mode Canvas:* Deep Forest Slate (`#071A11` / `#0D2B1B`) with high-contrast text, balanced `dark:*` pairs across every surface, input, dropdown, and table row, and Tailwind v4 `@custom-variant dark` already configured.
  - *Semantic Accents (Always paired with explicit text labels):* Emerald (`#16A34A`) for Delivered / Approved / Growth, Amber (`#D97706`) for Pending / Low Stock, Crimson (`#DC2626`) for Refunds / Alerts / Rejected, Sky/Blue (`#2563EB`) for Shipped / Accepted.
- **Typography & Hierarchy:** Keeps DigiShop's established `Plus Jakarta Sans` (display/headings), `DM Sans` (dense workspace UI & body), `Hind Siliguri` (Bengali EN/বাংলা parity), and `JetBrains Mono` / `tabular-nums` strictly across all currency figures (৳), order IDs, tracking codes, counters, and timestamps.
- **Component & Spatial Discipline:** Flat single-elevation surfaces using hairline borders (no nested card-inside-card boxes), generous padding around chart and table sections, crisp horizontal datum alignment in compact 40px table rows, single-line `whitespace-nowrap` controls, and smooth `<= 200ms` transitions. Status labels pair clear readable text with subtle semantic tinting without stacked pill clutter on cards.

### Interactive Feedback & States

- **Loading & Refreshing:** Geometry-matched skeleton loaders during initial load and subtle disabled states during one-click approvals so actions never double-submit.
- **Empty States:** Clear, actionable messages when queues (`Vendor Approvals`, `Boost Requests`, `Refunds`), search filters, or selected chart timeframes have no matching records.
- **Confirmation & Recovery:** Inline error toasts with clear plain-language messages on failed API calls, plus an instant undo-free refresh of overview KPIs, sidebar badge counts, and storefront data after any approval or setting change.
- **Invoice & Detail Inspection:** Clicking `View / Manage` on any sub-order row opens the clean order/sub-order management drawer/modal with parent order details, TrxID verification, courier tracking readout, status transition controls, and printable invoice view.

---

## 3. Key Product Decisions & Trade-Offs

- **Dedicated Full-Screen Workspace Over Embedded Tab Bar**
  - *Chosen Approach:* Hide storefront Navbar and Footer when `/admin` is active; pass theme toggle, language toggle, global search callback, and sign-out directly into the Admin shell.
  - *Why:* Mirrors a true SaaS back-office product, frees horizontal space for the 5-card KPI row and wide sub-order table at 1440px, and prevents accidental navigation clutter from shopper menus.
  - *Alternatives Considered:* Rendering the sidebar inside the storefront layout was passed over because it compresses table columns and stacks two competing navigation systems.

- **Single Enriched Overview Endpoint With Range Parameter**
  - *Chosen Approach:* Extend `/api/admin/overview` to accept `?range=7d|30d|1y` and return the complete Overview payload in one RBAC-checked call: 5 KPI metrics (including month-over-month revenue delta, platform sales commission + boost revenue, vendor counts, pending refund/low-stock counts), dual-series chart buckets, top 3 vendors by gross sales, sponsored slot summary metrics, and flattened recent vendor sub-orders.
  - *Why:* Avoids request waterfalls, guarantees exact server-side commission math and RBAC gating (`canViewReports` hides revenue figures from unauthorized staff), and keeps the `Last 7 Days / Last 30 Days / This Year` chart toggle fast and deterministic.
  - *Alternatives Considered:* Calculating multi-period revenue comparisons purely in the browser would leak full order lists to staff roles and duplicate commission logic.

- **Client-Side CSV Export With Formula Neutralization**
  - *Chosen Approach:* Generate a UTF-8 CSV (with BOM for clean Bengali character support in Excel) directly from the currently filtered sub-order rows when clicking `Export CSV`, neutralizing leading formula characters (`=`, `+`, `-`, `@`).
  - *Why:* Gives instant filtered exports matching what the admin sees on screen without needing extra server file storage.

- **Modular Admin Sub-Components**
  - *Chosen Approach:* Break the dashboard cleanly into focused modules for the Overview canvas, Navigation Shell/Top Bar, Sub-Orders Table, Action Queue, and consolidated Settings/CMS panels rather than expanding one giant file.
  - *Why:* Keeps the codebase maintainable, fast to iterate on, and easy to verify for Light/Dark and EN/বাংলা parity.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Flow

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Cloud SQL PostgreSQL (orders, vendor_sub_orders, vendors, products,  │
│ sponsored_slots, return_requests, notification_logs, audit_logs)     │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ Drizzle ORM (existing tables)
┌───────────────────────────────▼──────────────────────────────────────┐
│ Express API (RBAC-protected)                                         │
│  • GET   /api/admin/overview?range=7d|30d|1y   (enriched KPIs/chart) │
│  • GET   /api/admin/sub-orders                 (search + status)     │
│  • PATCH /api/admin/vendors/:id/status         (1-click approve/rej) │
│  • PATCH /api/admin/boosts/:id                 (1-click approve/rej) │
│  • PATCH /api/admin/returns/:id                (1-click approve/rej) │
│  • PATCH /api/admin/orders/:id/status          (manage + TrxID)      │
│  • Existing CRUD routes for products, taxonomy, CMS, users, audit    │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ JSON (Bearer token auth)
┌───────────────────────────────▼──────────────────────────────────────┐
│ Full-Screen Admin Workspace Shell (/admin)                           │
│  ┌──────────────────┬──────────────────────────────────────────────┐ │
│  │ Forest Sidebar   │ Workspace Top Bar                            │ │
│  │ (#05190E)        │ Global Search · EN/বাংলা · Light/Dark · Exit │ │
│  │ 10 Nav Sections  ├──────────────────────────────────────────────┤ │
│  │ + Live Badges    │ Overview Canvas                              │ │
│  │                  │  1. 5 KPI Cards (tabular-nums + jump links)  │ │
│  │                  │  2. ComposedChart (65%) + Action Queue (35%) │ │
│  │                  │  3. 3-Col Insights (Top / Boosts / Telegram) │ │
│  │ Admin Profile    │  4. Sub-Orders Table + Search + CSV Export   │ │
│  │ + Sign Out       │ Secondary Views (Products/Q&A, Taxonomy,     │ │
│  │                  │  Vendors, Boosts, Returns, Users, Audit,     │ │
│  │                  │  Consolidated Store Settings)                │ │
│  └──────────────────┴──────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & Derived Metrics (No Schema Changes Required)

- **Gross Revenue (৳) & Trend %:** Sum of non-cancelled `orders.totalAmount` across the active database, with `% vs last month` comparing the trailing 30 days against the preceding 30 days (shows `New` / `—` cleanly if the previous period is `৳0` rather than dividing by zero).
- **Platform Commission Earned (৳):** Sum of `vendor_sub_orders.commissionAmount` (non-cancelled) **plus** paid/active/expired-after-running `sponsored_slots.feeAmount` — clearly displaying both sub-totals underneath.
- **Pending Orders & Sub-Orders:** Combined count of `orders` in `pending` status and `vendor_sub_orders` in `pending` status (surfaced separately as subtitle detail).
- **Active Vendors / Pending Approvals:** Live approved vendors (`status = 'approved'`) alongside waiting applications (`status = 'pending'`).
- **Low Stock & Refund Alerts:** Active products where `stockQty <= lowStockThreshold` plus open `return_requests` (`status = 'pending'`), with direct click targets to `Products Catalog` and `Return & Refunds`.
- **Chart Time Buckets (`7d` / `30d` / `1y`):** Strictly aggregated from live timestamps of `orders`/`vendor_sub_orders` (Gross Sales bars) and `vendor_sub_orders.commissionAmount` + `sponsored_slots.feeAmount` (Platform Commission line).
- **Sub-Order Table Feed:** Joins each `vendor_sub_orders` record with parent `orders` (`orderCode`, `paymentRef`, `paymentStatus`, `trxVerified`, `area`), `vendors` (`shopName`), and courier fields (`courierName`, `trackingCode`).

### Interactive Component & State Mapping

- **Global Top Bar Search:** Typing filters the active view (`Recent Orders & Sub-Orders` on Overview, or routes search intent cleanly to `Orders & Sub-Orders` / `Products Catalog`).
- **Time Range Switcher (`Last 7 Days` / `Last 30 Days` / `This Year`):** Triggers a fresh `/api/admin/overview?range=...` fetch with inline chart loading feedback and preserves current scroll position.
- **Tabbed Action Queue (`Vendor Approvals` | `Boost Requests` | `Refunds`):** Each tab shows its live pending count and renders action cards with direct `Approve`, `Reject`, or `Review` handlers wired to the existing PATCH endpoints. Completing an action updates overview KPIs, sidebar live badges, and toast notifications immediately.
- **Quick-Jump Links on KPI & Insight Cards:** Clicking `Low Stock & Refund Alerts` switches to the filtered Products Catalog or Return & Refunds view; clicking `Manage Boosts` jumps to Sponsored Placements; clicking `View All Logs` opens Store Settings → Telegram & Alert Logs.
- **Sub-Order Table Controls:** Supports live client-side search (Order ID, Customer, Area, Vendor, Tracking Code), status dropdown (`All`, `Pending`, `Accepted`, `Shipped`, `Delivered`, `Cancelled`), CSV download of visible rows, and `View / Manage` modal for status updates, TrxID verification, and invoice printing.
- **Language & Theme Sync:** Shares root `lang` (`en` / `bn`), `theme` (`light` / `dark`), `onToggleLang`, `onToggleTheme`, and `onLogout` callbacks from the application shell so Light/Dark mode and EN/বাংলা toggles stay synchronized across the storefront and Admin Dashboard.
- **RBAC Enforcement:** Non-admin staff accounts see only the modules permitted by their `UserPermissions` flags; financial revenue/commission figures remain masked server-side when `canViewReports` is false.
