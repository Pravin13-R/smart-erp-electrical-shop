# Smart ERP Management System (Electrical Shop)

Full MERN-stack ERP for a small electrical retail shop with server-enforced RBAC, MongoDB transactions, stock movement auditing, dashboard analytics, and an optional read-only Gemini AI assistant.

## Tech Stack
- **Client:** React (Vite), React Router, Tailwind CSS v4
- **Server:** Node.js, Express 5, Mongoose, Zod, JWT (`httpOnly` cookie), bcrypt
- **Database:** Local MongoDB replica set (`mongodb://127.0.0.1:27017/smart_erp?replicaSet=rs0`)
- **Collections:** `users`, `products`, `suppliers`, `sales`, `purchaseOrders`, `stockMovements`

## Build Phases
- [x] **Phase 1:** Setup & Login (auth, `httpOnly` JWT cookie, server-enforced RBAC, admin user management)
- [x] **Phase 2:** Products & Stock Movement History (CRUD, search, low-stock alerts, atomic stock adjustments)
- [x] **Phase 3:** Sales & Printable Invoices (multi-item billing, MongoDB transactions, server-calculated totals)
- [x] **Phase 4:** Suppliers & Purchase Orders (`pending → approved → received`, transactional receive-once-only)
- [x] **Phase 5:** Dashboard & Reports (today/monthly sales, 7-day chart, best & slow sellers, low stock, open POs)
- [x] **Phase 6:** Read-only AI Assistant (server-side Gemini API; code calculates numbers; works without a key)

## Demo Logins (after running `npm run seed`)
| Role    | Email                   | Password              |
|---------|-------------------------|-----------------------|
| Admin   | `admin@smarterp.local`  | `AdminPassword@123`   |
| Manager | `manager@smarterp.local`| `ManagerPassword@123` |
| Staff   | `staff@smarterp.local`  | `StaffPassword@123`   |

## Role Permissions (enforced server-side)
- **Admin:** Everything, including managing users and deactivating products/suppliers
- **Manager:** Products, stock adjustments, suppliers, creating/approving/receiving POs, sales, reports, AI assistant
- **Staff:** Create sales invoices, view products/stock/alerts, view stock history, view dashboard overview

## Environment Setup
Copy `.env.example` to `server/.env` (never commit `.env`):
```powershell
Copy-Item server\.env.example server\.env
```
Variables:
- `MONGODB_URI`: `mongodb://127.0.0.1:27017/smart_erp?replicaSet=rs0`
- `JWT_SECRET`: random 32+ character string
- `GEMINI_API_KEY`: *(optional)* Google Gemini API key (called from the server only; app runs fully in code-calculated fallback mode without it)
- `GEMINI_MODEL`: *(optional)* e.g. `gemini-2.5-flash`

## MongoDB Replica Set Setup (`rs0`)
MongoDB transactions (sales creation and receiving purchase orders) require a replica set. To enable `rs0` on the local Windows MongoDB service, run PowerShell **as Administrator**:

```powershell
Stop-Service MongoDB
sc.exe config MongoDB binPath= "\"C:\mongodb\bin\mongod.exe\" --dbpath C:\data\db --logpath C:\data\log\mongod.log --replSet rs0 --service"
Start-Service MongoDB
mongosh --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: '127.0.0.1:27017'}]})"
```

## Running Locally
```powershell
# Install dependencies (first time)
npm --prefix server install
npm --prefix client install

# Seed sample users, products, suppliers, POs, and sales
npm run seed

# Start backend (http://localhost:5000)
npm run dev:server

# Start frontend (http://localhost:5173)
npm run dev:client
```

## Running Tests
```powershell
npm test
```
To run transaction tests (`sales.test.js` and the receive-once-only test in `purchases.test.js`), point `TEST_MONGODB_URI` / `TEST_TX_MONGODB_URI` at a replica-set MongoDB instance (e.g. `mongodb://127.0.0.1:27017/smart_erp_test?replicaSet=rs0`).
