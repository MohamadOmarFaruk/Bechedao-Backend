# 🍕 PizzaHub API

Express + MongoDB API for **PizzaHub**, a multi-vendor pizza ordering platform.

The server powers authentication, vendor menus, customer orders, admin moderation and Vendor
Premium subscriptions. Customers can pay for an order through Stripe Checkout or place a direct
order with the restaurant.

- **Frontend repository:** https://github.com/MohamadOmarFaruk/PizzaHub-Frontend
- **Frontend live app:** `NEXT_PUBLIC_APP_API_URL` points here from the deployed frontend.

## ✨ Features

- **Better Auth** email/password plus Google OAuth, cookie-based sessions.
- **Roles:** `customer`, `vendor`, `admin` – enforced on every protected route.
- **Menu items:** create, edit, hide, delete, multi-image gallery (up to 5 images), location,
  category, price, description and admin approval status.
- **Free plan limit:** a free vendor can keep at most **3** active (pending or approved) items.
- **Vendor Premium:** Stripe Checkout, server-side verification and a signed webhook.
  Premium vendors get unlimited items, a featured badge and top placement.
- **Customer order payments:** Stripe Checkout charges the current approved menu price, and the
  order is recorded only after the session is verified. Success-page verification and the signed
  webhook are idempotent.
- **Direct orders:** customers can also place orders without online payment; duplicate pending
  orders for the same item are rejected with `409`.
- **Vendor order handling:** accept or reject incoming orders, with a status history.
- **Admin tools:** marketplace stats and charts, user list, role changes, block/unblock,
  menu approval/rejection/deletion, read-only transaction log.
- **Image uploads:** server-side ImgBB proxy, so the API key is never shipped to the browser.
- **Serverless ready:** the Express app is exported as a Vercel handler.

## 🛠️ Tech stack

Node.js · Express 5 · MongoDB (Atlas) · Better Auth · JOSE · Stripe REST API · ImgBB API

## 🗂️ Project structure

```text
assingment-8 backend/
├── api/index.js          # Vercel serverless entrypoint
├── auth.js               # Better Auth configuration
├── db.js                 # MongoDB client, collections and indexes
├── index.js              # Express app, middleware and route mounting
├── lib/                  # shared helpers (auth guard, constants, serializers)
├── routes/
│   ├── admin.js          # stats, users, moderation, transactions
│   ├── me.js             # current user + business profile
│   ├── menu-items.js     # public catalog and vendor CRUD
│   ├── orders.js         # customer, vendor and admin orders
│   ├── payments.js       # Stripe checkout, verification and webhook
│   └── uploads.js        # ImgBB upload proxy
├── scripts/              # assignment 9 migration and seed helpers
├── vercel.json
└── .env.example
```

## 🚀 Local setup

### Prerequisites

- Node.js 20+
- A MongoDB database (Atlas or local)
- Google OAuth credentials (optional, for Google sign-in)
- Stripe keys (optional, for Premium and customer order checkouts)
- ImgBB API key (for menu images)

### 1. Install

```bash
git clone https://github.com/MohamadOmarFaruk/PizzaHub.git
cd PizzaHub
npm install
```

### 2. Configure environment

Create a `.env` file using the variables listed under
[Environment variables](#-environment-variables). `CLIENT_URL` accepts a comma separated list of
allowed frontend origins, so production and preview deployments can share one API.

### 3. Run

```bash
npm run dev     # nodemon
npm start       # production
```

The API listens on `http://localhost:5000`. Health check: `GET /api/health`.

## 🔐 Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `SERVER_PORT` | no | Local port (defaults to `5000`) |
| `MONGODB_URI` | yes | MongoDB connection string |
| `MONGODB_DB` | no | Database name (defaults to `assingement-8`) |
| `CLIENT_URL` | yes | Comma separated allowed frontend origins |
| `BETTER_AUTH_URL` | yes | Public base URL of this API |
| `BETTER_AUTH_SECRET` | yes | Session/JWT signing secret |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google OAuth login |
| `STRIPE_SECRET_KEY` | for payments | Stripe secret key |
| `STRIPE_PRICE_ID` | for Premium | One-time Premium price |
| `STRIPE_WEBHOOK_SECRET` | for payments | Signing secret of the webhook endpoint |
| `IMGBB_API_KEY` | for uploads | ImgBB API key used by the upload proxy |

## 📚 API overview

All routes are mounted under `/api`.

### Auth & profile

| Method | Route | Access | Description |
|---|---|---|---|
| `*` | `/auth/*` | public | Better Auth handler (sign-up, sign-in, session, OAuth) |
| `GET` | `/me` | signed in | Current user, role, plan and business profile |
| `PATCH` | `/me` | signed in | Update name/image or vendor business fields |

### Menu items

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/menu-items` | public | Approved catalog with search, category, location and pagination |
| `GET` | `/menu-items/:id` | signed in | Item details incl. vendor profile and gallery |
| `GET` | `/vendor/menu-items` | vendor | Own items and plan usage |
| `POST` | `/vendor/menu-items` | vendor | Create item (free plan limited to 3 active items) |
| `PATCH` | `/vendor/menu-items/:id` | vendor | Update, hide or show an item |
| `DELETE` | `/vendor/menu-items/:id` | vendor | Delete an owned item |

### Orders

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/orders` | customer | Place a direct order (blocks duplicates with `409`) |
| `GET` | `/orders` | customer | Own orders with status history |
| `GET` | `/orders/stats` | customer | Own order counters |
| `PATCH` | `/orders/:id/cancel` | customer | Cancel a pending order |
| `GET` | `/vendor/orders` | vendor | Incoming orders |
| `GET` | `/vendor/orders/stats` | vendor | Incoming order counters |
| `PATCH` | `/vendor/orders/:id` | vendor | Accept or reject an order |
| `GET` | `/admin/orders` | admin | Read-only list of all orders |

### Admin

| Method | Route | Description |
|---|---|---|
| `GET` | `/admin/stats` | Users, vendors, items, orders, revenue and chart data |
| `GET` | `/admin/users` | Search, role and block-state filtering |
| `GET` | `/admin/users/:id` | Single user |
| `PATCH` | `/admin/users/:id` | Change role or block/unblock |
| `GET` | `/admin/menu-items` | All items with moderation state |
| `PATCH` | `/admin/menu-items/:id` | Approve or reject with a reason |
| `DELETE` | `/admin/menu-items/:id` | Delete an item |
| `GET` | `/admin/transactions` | Read-only Premium payments |

### Payments & uploads

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/stripe/create-checkout-session` | vendor | Start a Premium checkout |
| `POST` | `/stripe/verify-payment` | vendor | Verify the returned session and upgrade the plan |
| `POST` | `/stripe/create-order-checkout-session` | customer | Start a menu-item checkout |
| `POST` | `/stripe/verify-order-payment` | customer | Verify payment and create the order |
| `POST` | `/stripe/webhook` | Stripe | Signed webhook (raw body, HMAC verified) |
| `GET` | `/vendor/transactions` | vendor | Own Premium transactions |
| `POST` | `/uploads/image` | signed in | Upload one image to ImgBB and return its URL |

## 🗄️ Database collections

| Collection | Purpose |
|---|---|
| `user`, `session`, `account`, `verification` | Better Auth collections |
| `menuItems` | Vendor menu items, gallery, status and featured flag |
| `orders` | Direct customer orders and status history |
| `transactions` | Verified Vendor Premium payments |

Vendor business details (name, description, address, phone, image) live on the `user` document,
so the platform only needs the four assignment collections.

## 🌐 Deployment (Vercel)

1. Import this repository in Vercel.
2. Add every variable from the table above (use the production API URL for `BETTER_AUTH_URL`
   and the deployed frontend origins for `CLIENT_URL`).
3. Deploy – `vercel.json` rewrites all traffic to the serverless handler in `api/index.js`.
4. Create the Stripe webhook endpoint `https://your-api.vercel.app/api/stripe/webhook` for
   `checkout.session.completed` and copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
5. Add `https://your-api.vercel.app/api/auth/callback/google` to the Google OAuth client.

## 🧪 Verification

```bash
curl http://localhost:5000/api/health
curl http://localhost:5000/api/menu-items
```

Protected routes require a Better Auth session cookie, so they can be tested from the frontend or
with `curl` after signing in.

## 👨‍💻 Author

**Mohammad Omar Faruk**

- GitHub: [MohamadOmarFaruk](https://github.com/MohamadOmarFaruk)
