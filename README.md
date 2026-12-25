<div align="center">
  <!-- Cover Image -->
  <img src="digishop-cover.png" alt="DigiShop Cover Banner" width="100%" />

  <br /><br />

  <h1>DigiShop</h1>
  <p><strong>IT Gear, Gadgets & Accessories — Multi-Vendor E-Commerce Marketplace</strong></p>
  <p>A venture of <a href="https://www.digishebabd.com"><strong>Digital Sheba BD (DigiShebaBD)</strong></a></p>

  <p>
    <img src="https://img.shields.io/badge/Status-Active-16A34A?style=flat-square" alt="Status" />
    <img src="https://img.shields.io/badge/Frontend-React%20%7C%20TypeScript-0D2B1B?style=flat-square" alt="Frontend" />
    <img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-22C55E?style=flat-square" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Database-PostgreSQL-336791?style=flat-square" alt="PostgreSQL" />
    <img src="https://img.shields.io/badge/Build-Vite-646CFF?style=flat-square" alt="Vite" />
  </p>
</div>

---

## About DigiShop

**DigiShop** is a modern, full-stack multi-vendor e-commerce marketplace built specifically for **physical IT gear, gadgets, and accessories** in Bangladesh. Designed with a Deep Forest Green and Emerald Green brand theme, it supports both **Light & Dark modes** and **English / বাংলা (EN/BN)** localization.

External vendors without their own websites can register, list products, manage split sub-orders, track commissions, and receive instant **Telegram order alerts**—while customers enjoy a clean, fast, and trustworthy shopping experience.

---

## System Preview & Screenshots

> Replace the placeholder image paths below with your actual screenshots uploaded to `docs/images/`.

### Landing Page & Storefront
![DigiShop Landing Page](landing-page.png)

### All Categories Mega Menu & Product Catalog
| Mega Menu | Product Catalog |
| :---: | :---: |
| ![Mega Menu](mega-menu.png) | ![Product Catalog](catalog.png) |

### Dashboards (Admin, Moderator & Vendor)
| Admin Panel (`/admin`) | Vendor Desk (`/vendor`) |
| :---: | :---: |
| ![Admin Dashboard](admin-dashboard.png) | ![Vendor Dashboard](vendor-dashboard.png) |

---

## Key Features

### Customer Storefront
- **Responsive UI:** Centered boxed layout with seamless Light / Dark mode toggle and EN / বাংলা localization.
- **Mega Menu & Search:** Two-pane scrollable category/sub-category menu (9 physical hardware categories) with predictive search.
- **Smart Checkout:** Single-page checkout calculating Inside/Outside Dhaka delivery fees, vendor-level free delivery rules, platform free delivery thresholds, and bKash / Nagad / Rocket / Card / COD options.
- **Trust & Privacy:** Verified Seller badges, seller store pages (`/seller/[slug]`), product Q&A, verified buyer reviews, return/refund requests, and live courier tracking. *(Vendor contact details remain masked from customers.)*

### Multi-Vendor Marketplace (`/vendor`)
- **Vendor Onboarding:** Application flow requiring Admin approval before going live.
- **Product Management:** Professional 2-column product form with inline `+ Add New` Category, Sub-Category, and Brand creation, SKU auto-generation, variants, specs table, and warranty info.
- **Order Fulfillment:** Automatic split sub-orders per vendor (`Pending → Accepted → Packed → Shipped → Delivered`) with required courier tracking info.
- **Commission & Wallet:** Automatic platform commission deduction, net payable balance (credited after delivery), and payout history.
- **Telegram Alerts:** Structured instant order notification logs sent to the vendor's Telegram Chat ID.
- **Sponsored Placements:** Fixed-rate slot booking system (`3 / 7 / 30 days`) for **Hero Slider**, **Flash Sale**, **Featured Products**, and **Category Spotlight** zones.

### Admin & Moderator Workspaces (`/admin`, `/moderator`)
- **Role-Based Access Control (RBAC):** Dedicated permissions for `ADMIN`, `MODERATOR`, `VENDOR`, and `CUSTOMER`.
- **Full Management:** Approve/suspend vendors, override commission rates, manage sponsored placement boosts, handle refunds, edit CMS/footer details, and review immutable audit logs.

---

## Tech Stack

- **Frontend:** React, TypeScript, Tailwind CSS, Vite
- **Backend & Server:** Node.js / TypeScript (`server.ts`)
- **Database:** PostgreSQL
- **Package Manager:** Bun

## License

The original DigiShop application source is licensed under the GNU Affero
General Public License v3.0; see [LICENSE](LICENSE). Product names, logos,
artwork, and third-party materials are excluded unless their own license says
otherwise.

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone [https://github.com/Emran-Hossain26/DIgiShop.git](https://github.com/Emran-Hossain26/DIgiShop.git)
   cd DIgiShop
