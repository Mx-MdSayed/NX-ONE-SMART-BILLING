# Billing, Inventory & Stock Management System — PRD

## Original Problem Statement
Build a production-ready Billing, Inventory & Stock Management System (MVP) for small businesses.
Philosophy: simple enough to learn in 10 minutes. Beautiful glassmorphism design, modern SaaS feel.
3 user roles (Admin, Store Manager, Sales Person). Full functional coverage of Dashboard, Products,
Categories, Customers, Suppliers, Purchases, POS Billing, Inventory, Basic Accounting, Reports,
Settings, 2 invoice templates (Tally A4 + Simple GST), demo data, JWT auth, role-based access.
Original spec asked Node/Postgres but Emergent runs React + FastAPI + MongoDB (user accepted).

## Architecture
- **Backend**: FastAPI + Motor (async MongoDB) — `/app/backend/server.py`
- **Frontend**: React 19 + TanStack Query + React Router + Tailwind + shadcn/ui + Framer Motion + Recharts
- **Auth**: Custom JWT (bcrypt), 3 roles enforced server-side & UI-side
- **Database**: MongoDB (`billing_inventory_db`) — users, products, categories, parties, transactions, cash_entries, stock_history, settings

## User Personas
1. **Admin** — Full access; manages users, accounting, settings, deletes bills.
2. **Store Manager** — Stock-focused; products, purchases, inventory, reports.
3. **Sales Person** — POS-focused; billing, customers, today's sales.

## Implemented (2026-02-20)
- JWT login + role guards (admin/store_manager/sales_person)
- Seeded demo users: admin/Admin@123, store/Store@123, sales/Sales@123
- Seed data: 5 categories, 20 products, 10 customers, 5 suppliers, 15 purchases, 30 sales (backdated 14 days), 25 cash entries
- Dashboard: 8 KPIs (sales/profit/purchase/revenue/cash/inventory/low stock/products+counts), 14-day revenue trend area chart, top-products bar chart, low-stock list, recent sales, dead-stock list
- Products CRUD with auto-SKU, GST %, min stock, image URL, status; inline search
- Categories CRUD
- Customers & Suppliers CRUD with total purchased/sold stats
- Purchases entry (multi-line items, auto stock-in, cash entry, PUR-XXXXX numbering)
- POS Billing: product grid + search, cart with qty/price/disc edit, GST auto-calc, cash/card/UPI buttons, save & print → printable invoice page
- Sales list with view/delete (admin only)
- Inventory: current stock table with status pills + stock-history tab + adjust dialog
- Accounting: cash book with income/expense entries, balance summary, manual entry dialog
- Reports: CSV download (sales/purchases/inventory) + P&L JSON card
- Settings: company info, GST, phone/email, currency, invoice footer, default template (tally|simple)
- Users page (admin): list/create/delete (cannot delete self)
- Invoice view (2 templates): Tally A4 (CGST/SGST split, T&Cs, signature) + Simple GST; amount-in-words; browser print
- Glassmorphism light theme (indigo + slate + pastel blue/lavender background), Outfit + Plus Jakarta Sans fonts, Lucide icons, Framer Motion page transitions

## Backlog / Next Steps
- **P1**: Server-side PDF export (currently uses browser print → Save as PDF, which works)
- **P1**: Excel (.xlsx) export in addition to CSV
- **P2**: Product image upload (currently URL only)
- **P2**: Barcode generation/scanning UI (search by barcode already works)
- **P2**: Per-customer / per-supplier detail pages with transaction history table
- **P2**: Use a counters collection for invoice numbering (currently count-based; could collide if a sale is deleted)
- **P2**: Pagination for large product / sales tables
- **P3**: Fast/Slow/Dead-stock dedicated report screens (data exposed in dashboard already)
- **P3**: Backup/Restore (export/import full DB JSON)
- **P3**: Activity log UI (data not currently persisted)

## Known Notes
- JWT stored in localStorage (per spec; XSS-aware future option: httpOnly cookies)
- CORS is `*` for MVP demo; restrict before production
- Frontend craco config patched to bridge webpack-dev-server v4→v5 (`setupMiddlewares`, `server`/`https`)
