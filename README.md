# RestoPOS — Restaurant Billing & Daily Business Management

A lightweight, touchscreen-first Restaurant Billing, POS, Cash & Bank Reconciliation, and Daily Business Management web application built for restaurants, hotels, catering services, and takeaway/parcel counters.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, TanStack React Query, React Router, Lucide Icons
- **Backend**: Node.js, Express.js, TypeScript, Zod validation, JWT authentication, `bcryptjs`
- **Database**: PostgreSQL 16+, Prisma ORM (`@pos/database`)
- **Shared Package**: `@pos/shared` (decimal-safe billing, rounding, wage, and cash-change math + shared TypeScript types & default shortcuts)

---

## Workspace Structure

```text
hotel_billing/
├── shared/        # @pos/shared — monetary math, shortcut defaults, shared types & unit tests
├── database/      # @pos/database — Prisma schema, migrations & seed scripts
├── backend/       # @pos/backend — Express REST API, RBAC middleware, advisory-lock sequences & ledger
├── frontend/      # @pos/frontend — Touchscreen POS UI, role portals, printing & reports
├── backups/       # Database backup files
└── docker-compose.yml
```

---

## Quick Start

1. **Start PostgreSQL** (via Docker or local PostgreSQL 16+):
   ```powershell
   docker compose up -d
   ```

2. **Install dependencies**:
   ```powershell
   pnpm install
   ```

3. **Configure environment variables**:
   - `database/.env` → `DATABASE_URL="postgresql://postgres:2200@localhost:5432/restaurant_billing?schema=public"`
   - `backend/.env` → `DATABASE_URL`, `PORT=4000`, `JWT_SECRET`, `BACKUP_ENCRYPTION_KEY`, `CORS_ORIGIN="http://localhost:5173"`

4. **Generate Prisma client, push schema & seed sample data**:
   ```powershell
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```

5. **Run API & Web app in development**:
   ```powershell
   pnpm dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API Health: `http://localhost:4000/api/health`

---

## Available Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Run backend (`tsx watch`) and frontend (`vite`) concurrently |
| `pnpm dev:backend` | Run only the backend API server |
| `pnpm dev:frontend` | Run only the frontend Vite dev server |
| `pnpm build` | Build `@pos/shared`, `@pos/backend`, and `@pos/frontend` |
| `pnpm test` | Run `@pos/shared` unit tests |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:push` | Push Prisma schema to PostgreSQL |
| `pnpm db:migrate` | Run Prisma migrations |
| `pnpm db:seed` | Seed roles, permissions, default users, menu & sample data |
| `pnpm db:menu` | Run menu master import/seed script |
| `pnpm db:studio` | Open Prisma Studio |

---

## Role-Based Access Control (RBAC) & Login Portals

The app provides a **Role Portal Selector** at `/login` as well as **separate dedicated login pages** for each department so staff only see and access their relevant data:

| Role | Login URL | Seeded Username | Landing Page | Shared Modules & Data |
|---|---|---|---|---|
| **Super Admin** (`SUPER_ADMIN`) | `/login/super-admin` | `superadmin` | `/dashboard` | All modules, user & role management, system settings, backups, audit logs |
| **Admin** (`ADMIN`) | `/login/admin` | `admin` | `/dashboard` | Full operations, POS billing, Cash & Bank, wages, expenses, reports, settings |
| **Manager** (`MANAGER`) | `/login/manager` | `manager` | `/dashboard` | Dashboard, reports, shift closing verification, expenses, wages, orders, customers |
| **Cashier** (`CASHIER`) | `/login/cashier` | `cashier` | `/billing` | POS Billing, Kitchen Tokens, Customers, Pending Dues, Shift Cash Counter |
| **Parcel** (`PARCEL`) | `/login/parcel` | `parcel` | `/orders` | Parcel & Scheduled Orders, POS Parcel Billing, Tokens Queue, Packaging & Customers |
| **Inventory** (`INVENTORY`) | `/login/inventory` | `inventory` | `/items` | Menu Items Master, Packaging & Stock, Suppliers & Payables, Purchase Expenses |
| **Owner** (`OWNER`) | `/login` | `owner` | `/dashboard` | Executive financial dashboards, approvals & reports |
| **Staff** (`STAFF`) | `/login` | `staff` | `/tokens` | Kitchen tokens & order status updates |

- Default password for all seeded accounts: `password123` (change in production).
- Both frontend routes (`RequireAccess` in `frontend/src/App.tsx`) and backend endpoints (`requirePermission` / `requireRole` in `backend/src/middleware/auth.ts`) enforce permissions.

---

## Core Modules & Capabilities

### 1. POS Billing & Split Payments (`/billing`)
- **Touch-First Item Selection**: Category tabs (Breakfast, Lunch, Dinner, Snacks, Tiffin, Beverages, Regular/Masala/Ghee & Butter/Podi/Special Dosa, Meals, Variety Rice, Briyani, Popular), barcode/text search, and Tamil / Bilingual (`த+EN`) / English UI toggle.
- **Order Types**: `DINE_IN`, `PARCEL`, `DELIVERY`, and `SCHEDULED`.
- **Multiple / Split Payments**: Combine `CASH`, `GPAY`, `UPI`, `PHONEPE`, `PAYTM`, `CARD`, `BANK_TRANSFER`, `CREDIT_PENDING`, and `OTHER` on a single bill.
- **Cash Settlement & Change Handling**: Automatic change calculation with options when the customer refuses change: return change, apply as change-adjustment discount, record as tip/donation, or record as excess payment.
- **Optional GST & Rounding**: GST is configurable (disabled by default; supports item-level rates and CGST/SGST/IGST breakdown when enabled). Configurable rounding modes: `NEAREST`, `ROUND_UP`, `ROUND_DOWN`, `NONE`.
- **Concurrency & Duplicate Protection**: Idempotency keys (`idempotencyKey`) and PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) prevent duplicate bills, tokens, and ledger entries under concurrent load or network retries.
- **Printing**: Supports 58mm/80mm thermal receipts, A4/A5 invoices, silent/direct print integration, and full bill/token reprint history without blocking bill saving if a printer fails.

### 2. Kitchen & Counter Token Queue (`/tokens`)
- Auto-generates unique daily token numbers (`TKN-001`, `TKN-002`, ...) per business date.
- Status workflow: `PENDING` → `PREPARING` → `READY` → `DELIVERED` / `CANCELLED`.
- **Tap-to-View Item List**: Tapping any token card opens a modal showing the full itemized list (`#`, item name, preparation remarks, quantity, unit price, line total, and bill total) with direct status, `Print Bill`, and `Token` reprint actions.

### 3. Parcel Packaging & Scheduled Orders (`/packaging`, `/orders`)
- Configurable packaging categories and items (`PER_PIECE`, `PER_BAG`, `PER_PARCEL`, `PER_ORDER`, `FREE`) with `PackagingStock` tracking and item-specific packaging suggestions.
- Order priorities: `NORMAL`, `PRE_PLANNED`, and `EMERGENCY` (highlighted with delivery countdown alerts), plus transport details, advance/balance tracking, and restaurant vessel return tracking.

### 4. Cash & Bank Management (`/cash-bank`)
- Independent financial accounts (`CASH_MAIN`, `UPI_MAIN`, `BANK_MAIN`, `CARD_MAIN`, `OTHER_MAIN`) with automated ledger entries.
- Opening balance carry-forward, internal account transfers (e.g., Cash → Bank without affecting sales/expenses), cash denomination counting (`₹500` down to coins), shift closing (`Expected = Opening + Credits - Debits`), and Manager/Admin verification & reopening with audit logs.

### 5. Expenses, Suppliers, Employees & Wages, Advances & Pending Dues
- **Expenses (`/expenses`)**: Categorized operational expenses with payment-mode ledger integration.
- **Suppliers (`/suppliers`)**: Supplier directory, purchase recording, payments, and payable balances.
- **Employees & Wages (`/employees`)**: Daily/weekly/monthly/hourly wage structures, attendance (Present, Half-Day, Absent, Overtime), salary payments, and advance recovery without double-counting expenses.
- **Advances (`/advances`) & Pending Dues (`/pending`)**: Customer, employee, and supplier advances; partial/full settlements with immutable payment history.

### 6. Reports, Settings & Backups (`/reports`, `/settings`)
- **Reports**: Daily/monthly/custom sales, item & category sales, payment-method breakdown, expenses, wages, advances, pending ageing, Cash/Bank books, and P&L (distinguishing Total Revenue vs. Gross Collection vs. Pending Receivables).
- **Settings & Backups**: Business profile, GST configuration, receipt templates (58mm/80mm/A4/A5), configurable keyboard shortcuts, encrypted backup download, and SHA-256 verification.

---

## Keyboard Shortcuts

Configured in `shared/src/types.ts` and customizable in **Settings** (`Ctrl+/` opens the shortcut help modal):

| Scope | Shortcut | Action |
|---|---|---|
| **Global** | `F1` / `Ctrl+N` | New Bill |
| **Global** | `F2` / `Ctrl+K` / `Ctrl+F` | Search Item / Global Search |
| **Global** | `F3` | Focus Customer Name |
| **Global** | `F4` | Hold Bill |
| **Global** | `F5` | Resume Held Bill |
| **Global** | `F6` | Open Payment Screen |
| **Global** | `F7` | Apply Discount / Charges |
| **Global** | `F8` | Bill & Print |
| **Global** | `F9` | Cancel Current Bill |
| **Global** | `F10` / `Ctrl+R` | Open Reports |
| **Global** | `F11` | Toggle Full Screen |
| **Global** | `Ctrl+/` | Keyboard Shortcut Help |
| **Global** | `Ctrl+S` | Save Bill |
| **Global** | `Ctrl+P` | Reprint Last Bill |
| **Global** | `Ctrl+D` / `Ctrl+E` / `Ctrl+W` / `Ctrl+A` / `Ctrl+O` / `Ctrl+I` / `Ctrl+H` | Quick Navigate (Dashboard / Expenses / Wages / Advances / Orders / Items / Pending) |
| **Order Type** | `Alt+7` / `Alt+8` / `Alt+9` / `Alt+0` | Dine-In / Parcel / Delivery / Scheduled |
| **Packaging** | `Alt+P` / `Alt+G` / `Alt+B` / `Alt+M` | Open Packaging / Add Gravy Container / Add Carry Bag / Modify Qty |
| **Payment** | `Alt+1` .. `Alt+6` | Cash / GPay-UPI / PhonePe / Card / Credit-Pending / Other |
| **Payment** | `Alt+D` / `Alt+R` / `Alt+C` | Discount / Round-off / Calculate Change |
| **Payment** | `Enter` / `Escape` | Confirm Payment / Close Popup |
| **Items** | `ArrowUp` / `ArrowDown` / `Enter` / `+` / `-` / `Delete` | Navigate, Add, Qty +/-, Remove Selected Item |

---

## Backend API Endpoints

All routes are mounted under `/api`:

- `/api/health` — Server health check
- `/api/auth` — Login, logout, current user (`/me`), user & role management
- `/api/bills` — Create/hold/resume/cancel/refund/reprint bills & split payments
- `/api/tokens` — Daily token queue, status updates & reprinting
- `/api/catalog` — Categories, menu items, pricing & CSV/Excel import/export
- `/api/packaging` — Packaging categories, items, stock & bill packaging
- `/api/customers` — Customer profiles, search & balances
- `/api/orders` — Advance, parcel, delivery & scheduled orders
- `/api/expenses` — Expense tracking & reports
- `/api/employees` — Employees, daily attendance & wage payments
- `/api/advances` — Customer, employee & supplier advances
- `/api/pending` — Receivables, payables & partial settlements
- `/api/suppliers` — Suppliers, purchases & payable settlements
- `/api/cash-bank` — Accounts, opening/closing balances, denominations, transfers & shift verification
- `/api/reports` — Sales, financial, tax, wage & operational analytics
- `/api/settings` — Business settings, GST toggle, shortcuts & encrypted backups

---

## Backup, Restore & Production Deployment Checklist

### Manual PostgreSQL Backup & Restore
```powershell
# Backup
pg_dump -U postgres -h localhost -d restaurant_billing -F p -f backups/backup.sql

# Restore into a target database
psql -U postgres -h localhost -d restaurant_billing -f backups/backup.sql
```

### Before Production Go-Live
1. Replace development `JWT_SECRET` and `BACKUP_ENCRYPTION_KEY` in `backend/.env` with strong random secrets.
2. Set `NODE_ENV="production"` and restrict `CORS_ORIGIN` to your HTTPS frontend domain.
3. Run `pnpm build` and serve behind HTTPS with an automated daily `pg_dump` schedule.
4. Test physical 58mm/80mm thermal printer output on-site before opening shift.
