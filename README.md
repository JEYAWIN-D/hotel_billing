# RestoPOS — Restaurant Billing & Daily Business Management

A lightweight, touchscreen-first Restaurant Billing & Business Management web application built with React, TypeScript, Tailwind CSS, Express.js, Prisma ORM, and PostgreSQL.

## Quick Start

1. **Start PostgreSQL** (via Docker or local PostgreSQL 16+):
   ```powershell
   docker compose up -d
   ```

2. **Install dependencies**:
   ```powershell
   pnpm install
   ```

3. **Generate Prisma client, push schema & seed sample data**:
   ```powershell
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```

4. **Run API & Web app in development**:
   ```powershell
   pnpm dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000/api/health`

## Default Seeded Accounts (password: `password123`)
- `admin` — Full system access
- `manager` — Operations, orders, expenses, wages & reports
- `cashier` — POS billing, tokens, customers & payment collection
- `staff` — Kitchen tokens & order status updates

## POS Keyboard Shortcuts
| Key | Action |
|---|---|
| `F1` / `Ctrl+N` | New Bill |
| `F2` / `Ctrl+K` | Search Item |
| `F3` | Focus Customer Name |
| `F4` | Hold Bill |
| `F5` | Resume Held Bill |
| `F6` | Payment Modal |
| `F7` | Discount & Additional Charges |
| `F8` | Bill & Print |
| `F9` | Cancel Bill |
| `F10` | Open Reports |
| `F11` | Full Screen |
| `Ctrl+S` | Save Bill |
| `Ctrl+P` | Reprint Last Bill |
| `Esc` | Close Popup |
| `Delete` | Remove Selected Item |
