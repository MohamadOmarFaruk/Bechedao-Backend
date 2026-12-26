# Bechedaw API

Express 5 + MongoDB REST API for **Bechedaw.com**, a community marketplace for pre-owned goods in
Bangladesh. It powers seller applications, listings and moderation, orders, Stripe Checkout in BDT
(server-side verification and refunds, no webhooks), reviews, wishlist, notifications, analytics
dashboards, ImgBB uploads and the Gemini-powered Bechedaw Assistant.

- **Frontend repository:** https://github.com/MohamadOmarFaruk/Bechedao-Frontend
- **Backend repository:** https://github.com/MohamadOmarFaruk/Bechedao-Backend
- **Frontend live app:** `NEXT_PUBLIC_APP_API_URL` points here from the deployed frontend
- **Health check:** `GET /api/health`

> Better Auth lives **only** in the Next.js app. Express never imports Better Auth: it verifies the
> short-lived JWT issued by Better Auth (`/api/auth/token`) through the JWKS endpoint
> (`${FRONTEND_URL}/api/auth/jwks`) using `jose`, and reads the user's role, seller status and ban
> state from MongoDB on every request.

## Features

- **JWT auth + DB-backed authorization:** `verifyJWT` (JWKS / EdDSA by default) loads the live user
  document, so role changes, bans and seller-status changes apply immediately. Guards:
  `requireAuth`, `requireRole("seller")`, `requireApprovedSeller`, `requireAdmin`, `optionalAuth`
  and ownership checks to prevent IDOR.
- **Roles:** `admin` | `user` | `seller`, plus `sellerStatus`: `pending` | `approved` | `rejected`.
  Public signup (in Next.js) can only create `user` or `seller`; admins are promoted from the admin
  dashboard. Pending/rejected sellers are blocked from seller APIs (`403 SELLER_NOT_APPROVED`).
- **Seller applications:** seller signups get a placeholder application (`autoCreated: true`); the
  seller completes shop name, description and an NID/supporting document. Admins review details and
  approve or reject (rejection requires a reason of at least 3 characters and notifies the seller,
  who can re-apply). Incomplete placeholders cannot be approved (`409 APPLICATION_INCOMPLETE`).
- **Categories:** public list of active categories (admins can pass `?all=true` to see inactive
  ones), admin CRUD, deactivate/activate, safe delete (blocked while listings reference it).
- **Listings:** public catalogue of approved listings with search, category, condition, location,
  price range, sorting and pagination; featured listings; seller create/edit/delete with up to five
  images; admin moderation (approve, reject with reason, feature/unfeature, manage with filters) and
  owner/admin previews of unapproved listings. Edits to live listings return to `pending`; listings
  with an active order cannot be edited or deleted; sold listings cannot be edited.
- **Orders:** buyers place orders on live listings (price read from the database, listing reserved,
  duplicate/reserved/sold conflicts rejected with `409`). Lifecycle:
  `pending` (unpaid) → `confirmed` (paid) → `shipped` → `delivered`, plus `cancelled` and
  `refunded`, with a `statusHistory` timeline and listing/buyer/seller snapshots. Sellers ship,
  buyers confirm delivery, buyers can cancel pending unpaid orders, admins can cancel unpaid orders.
  Participants and admins can download a **PDF receipt** for paid orders.
- **Payments (Stripe Checkout, BDT):**
  - `POST /api/payments/create` creates a Checkout Session for the caller's own unpaid pending order.
    Amounts come from the database and are sent in the smallest unit (poisha = BDT × 100). Cards only
    (`allowed_payment_method_types: ["card"]`).
  - `POST /api/payments/verify` retrieves the session directly from Stripe, checks ownership,
    metadata, amount and currency, records a unique transaction ID, marks the payment `paid`, the
    order `confirmed` and the listing `sold`. Re-verifying is idempotent; duplicate payments are
    prevented.
  - `POST /api/payments/refund` (admin) issues a full refund through Stripe and only records it once
    Stripe reports the refund **succeeded**; the order becomes `refunded`, notifications are sent
    and the listing is relisted unless the order was already delivered.
  - No Stripe webhooks are used. Every attempt is stored in `payments` (pending, paid, failed or
    refunded).
- **Reviews:** buyers with a delivered order can leave one 1–5★ review per order (unique per order);
  seller ratings are aggregated. Public recent and seller reviews; admins can delete reviews
  (reviewer is notified).
- **Wishlist and notifications:** per-user wishlist on `user.wishlist` with idempotent add/remove;
  in-app notifications with unread counts, mark read, mark all read and delete (scoped to the owner).
- **Analytics:** aggregation pipelines for buyer, approved seller and admin dashboards (admin:
  overview, listings, orders, revenue; seller overview; user overview), including recent orders
  with listing images and party names.
- **Bechedaw Assistant:** `POST /api/ai/chat` proxies Gemini with retrieval of real approved
  listings, conversation history, per-user/IP rate limiting and prompt-injection resistance. It
  never invents listing data and returns `503 AI_NOT_CONFIGURED` when `GEMINI_API_KEY` is missing.
  `GET /api/ai/health` reports whether the assistant is configured.
- **Uploads:** `POST /api/uploads/image` (anonymous, throttled) and `POST /api/uploads/document`
  (signed in) accept base64 data URLs with MIME/size validation and upload to ImgBB using the
  server-side key.
- **MongoDB singletons:** one cached connection promise per process (both apps), reset on failure,
  never closed after requests; `ensureIndexes()` creates unique and query indexes at startup.
- **Serverless ready:** the Express app is exported as a Vercel handler (`api/index.js`,
  `vercel.json`).

## Tech stack

Node.js 20+ · Express 5 · MongoDB driver 7 · JOSE (JWKS JWT verification) · Stripe REST API ·
ImgBB API · Google Gemini REST API · dotenv.

## Project structure

```text
Bechedao-Backend/
├── api/index.js                 # Vercel serverless entrypoint (re-exports index.js)
├── index.js                     # prepare() + server listen / default Vercel handler
├── vercel.json                  # rewrites all routes to the handler
├── scripts/seed-bechedaw.mjs    # curated demo data seeder
├── .env.example                 # environment variable names only
└── src/
    ├── app.js                   # Express app, CORS, JSON, routes, 404 + error handler
    ├── config/
    │   ├── constants.js         # roles, statuses, conditions, limits
    │   └── db.js                # MongoDB singleton, collection(), ensureIndexes()
    ├── middleware/
    │   ├── auth.js              # verifyJWT (JWKS), optionalAuth, role guards, ownership
    │   └── databaseMiddleware.js
    ├── module/
    │   ├── ai/                  # Bechedaw Assistant (Gemini) + health
    │   ├── analytics/           # user, seller and admin aggregations
    │   ├── categories/          # CRUD + counts
    │   ├── listings/            # public catalogue, seller CRUD, admin moderation
    │   ├── notifications/       # in-app notifications
    │   ├── orders/              # lifecycle, receipts (PDF)
    │   ├── payments/            # Stripe Checkout create/verify/refund, admin list
    │   ├── reviews/             # delivered-order reviews + moderation
    │   ├── seller-applications/ # apply, review, approve/reject
    │   ├── uploads/             # ImgBB image/document uploads
    │   ├── users/               # profile, admin user management
    │   └── wishlist/            # per-user wishlist
    └── utils/                   # gemini, stripe, notifications, helpers
```

Each module follows `route.js` + `controller.js` (+ `model.js` for database work).

## Local setup

### Prerequisites

- Node.js 20+
- MongoDB database (Atlas or local) — shared with the Next.js app
- The Next.js frontend running with Better Auth (`http://localhost:3000` by default)
- Stripe **test** secret key (payments), ImgBB API key (uploads), Gemini API key (assistant,
  optional)

### 1. Install

```bash
git clone https://github.com/MohamadOmarFaruk/Bechedao-Backend.git
cd Bechedao-Backend
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in real values (never commit secrets). See
[Environment variables](#environment-variables).

### 3. Run

```bash
npm run dev     # nodemon
npm start       # production
```

The API listens on `http://localhost:5000` (or `PORT` / `SERVER_PORT`). Health check:
`GET /api/health`.

### 4. Seed demo data (optional)

Start the backend and the frontend first, then run:

```bash
npm run seed    # node scripts/seed-bechedaw.mjs
```

The seeder signs up the demo accounts through the Next.js Better Auth API (so password hashing and
sessions match), wipes app collections (keeping Better Auth `jwks`), and inserts seller
applications, categories, 21 listings (approved, featured, sold, pending and rejected), 8 orders
with 8 payments, 3 reviews and 17 notifications. Errors exit with a non-zero code.

Seeded accounts: `admin@bechedaw.com` / `Admin@123`, `seller@bechedaw.com` / `Seller@123`,
`buyer@bechedaw.com` / `Buyer@123`. Extra accounts: `seller2@`, `seller3@`, `pending@`, `mim@`,
`rejected@` (`Seller@123`); `buyer2@`, `applicant@` (`Buyer@123`).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `SERVER_PORT` / `PORT` | no | Local port (defaults to `5000`) |
| `NODE_ENV` | no | `development` / `production` |
| `MONGODB_URI` | yes | MongoDB connection string |
| `MONGODB_DATABASE` | no | Database name (falls back to `MONGODB_DB`, then `bechedaw`) |
| `FRONTEND_URL` | yes | Frontend origin(s), comma separated; also used to derive the JWKS URL |
| `CLIENT_URL` | no | Fallback CORS origin list if `FRONTEND_URL` is unset |
| `AUTH_JWKS_URL` | no | Explicit JWKS URL (defaults to `${FRONTEND_URL}/api/auth/jwks`) |
| `AUTH_ISSUER`, `AUTH_AUDIENCE`, `AUTH_JWT_ALGORITHM` | no | JWT verification settings; defaults `bechedaw`, `bechedaw-api`, `EdDSA` |
| `STRIPE_SECRET_KEY` | for payments | Stripe secret key (test key for development) |
| `IMGBB_API_KEY` | for uploads | ImgBB API key used by the upload proxy |
| `GEMINI_API_KEY` | optional | Enables the Bechedaw Assistant; when empty `/api/ai/chat` returns `503 AI_NOT_CONFIGURED` |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | no | Gemini model names (defaults `gemini-3.5-flash-lite`, `gemini-3-flash-preview`) |

All responses are JSON of the form `{ "success": boolean, ... }`; paginated lists include `data`
and `pagination`. Errors return `{ "success": false, "message": "…", "code"?: "…" }`.

## API overview

All routes are mounted under `/api` and require a live MongoDB connection. Authenticated routes
expect `Authorization: Bearer <Better Auth JWT>`. Role guards are evaluated against the database on
every request; banned accounts receive `403 ACCOUNT_BANNED`.

### System

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/` (root) | public | API name and health pointer |
| `GET` | `/api/health` | public | Liveness check |

### Users

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/users/me` | signed in | Current user (role, seller status, profile, wishlist) |
| `PATCH` | `/api/users/profile` | signed in | Update name, phone, address, image, business name/description |
| `GET` | `/api/users` | admin | List users (`search`, `role`, `sellerStatus`, `status`, `page`, `limit`) |
| `GET` | `/api/users/:id` | public (optional auth) | Public profile incl. seller shop details and rating |
| `PATCH` | `/api/users/:id/ban` | admin | Ban an account (admins cannot be banned) |
| `PATCH` | `/api/users/:id/unban` | admin | Unban an account |
| `PATCH` | `/api/users/:id/promote` | admin | Promote a buyer to an approved seller |

### Seller applications

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/api/seller-applications` | signed in | Submit (or complete a signup placeholder for) a seller application |
| `GET` | `/api/seller-applications/me` | signed in | Own application (or `null`) |
| `GET` | `/api/seller-applications` | admin | List applications (`status`, `search`, `page`, `limit`) |
| `GET` | `/api/seller-applications/:id` | admin | Application detail with user info and document |
| `PATCH` | `/api/seller-applications/:id/approve` | admin | Approve and upgrade the account to `seller` + `approved` |
| `PATCH` | `/api/seller-applications/:id/reject` | admin | Reject with `reason` (min 3 characters); seller may re-apply |

### Categories

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/categories` | public | Active categories with live listing counts (`?all=true` admin includes inactive) |
| `GET` | `/api/categories/:id` | public | One category (inactive only visible to admins) |
| `POST` | `/api/categories` | admin | Create |
| `PATCH` | `/api/categories/:id` | admin | Update name, description, image, active state |
| `DELETE` | `/api/categories/:id` | admin | Delete when no listings reference it (`409` otherwise) |

### Listings

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/listings` | public | Approved listings (`search`, `category`, `condition`, `location`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`) |
| `GET` | `/api/listings/featured` | public | Featured approved listings |
| `GET` | `/api/listings/:id` | public (optional auth) | Listing detail; owner/admin may preview unapproved listings |
| `GET` | `/api/listings/my` | approved seller | Own listings |
| `POST` | `/api/listings` | approved seller | Create listing (status `pending`) |
| `PATCH` | `/api/listings/:id` | owner or admin | Update listing (owner edits reset live listings to `pending`) |
| `DELETE` | `/api/listings/:id` | owner or admin | Delete listing (blocked with an active order) |
| `GET` | `/api/listings/manage` | admin | All listings (`status`, `search`, `category`, `condition`, `sellerId`, `sort`, `page`, `limit`) |
| `GET` | `/api/listings/pending` | admin | Listings awaiting review |
| `PATCH` | `/api/listings/:id/approve` | admin | Approve a pending listing |
| `PATCH` | `/api/listings/:id/reject` | admin | Reject with `reason` |
| `PATCH` | `/api/listings/:id/feature` | admin | Set featured (`{ featured: boolean }`) |

### Orders

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/api/orders` | signed in | Create a `pending` / `unpaid` order and reserve the listing |
| `GET` | `/api/orders/my` (or `/purchases`) | signed in | Own purchases (`status`, `page`, `limit`) |
| `GET` | `/api/orders/sales` | seller | Orders on own listings (`status`, `page`, `limit`) |
| `GET` | `/api/orders` | admin | All orders (`status`, `payment`, `search`, `from`, `to`, `page`, `limit`) |
| `GET` | `/api/orders/:id` | participant or admin | Order detail with timeline, payment info and review |
| `GET` | `/api/orders/:id/receipt` | participant or admin | PDF receipt (paid orders only) |
| `PATCH` | `/api/orders/:id/confirm` | seller | Confirm a paid pending order |
| `PATCH` | `/api/orders/:id/ship` | seller | Mark a confirmed order as shipped |
| `PATCH` | `/api/orders/:id/deliver` | buyer | Confirm delivery |
| `PATCH` | `/api/orders/:id/cancel` | buyer (pending unpaid) or admin (unpaid) | Cancel an unpaid order and release the listing |

### Payments

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/api/payments/create` | signed in | Create a Stripe Checkout Session (BDT, card) for own pending unpaid order |
| `POST` | `/api/payments/verify` | signed in | Verify the returned `sessionId` directly with Stripe (idempotent) |
| `GET` | `/api/payments/my` | signed in | Own payment records |
| `GET` | `/api/payments` | admin | All transactions (`status`, `search`, `page`, `limit`) |
| `POST` | `/api/payments/refund` | admin | Full Stripe refund for a paid payment; relists the listing when not delivered |
| `GET` | `/api/payments/:id` | owner or admin | Single payment |

### Reviews

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/reviews/recent` | public | Latest reviews for the home page |
| `GET` | `/api/reviews/seller/:sellerId` | public | Reviews for a seller with rating summary |
| `POST` | `/api/reviews` | buyer of a delivered order | Create review (`orderId`, `rating` 1–5, `comment`) |
| `GET` | `/api/reviews/my` | signed in | Own reviews |
| `GET` | `/api/reviews` | admin | All reviews (`rating`, `search`, `page`, `limit`) |
| `DELETE` | `/api/reviews/:id` | admin | Delete review and notify the reviewer |

### Wishlist and notifications

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/wishlist` | signed in | Wishlisted listings and ids |
| `POST` | `/api/wishlist/:listingId` | signed in | Add to wishlist (idempotent) |
| `DELETE` | `/api/wishlist/:listingId` | signed in | Remove from wishlist |
| `GET` | `/api/notifications` | signed in | Own notifications and unread count |
| `PATCH` | `/api/notifications/read-all` | signed in | Mark all own notifications read |
| `PATCH` | `/api/notifications/:id/read` | signed in | Mark one notification read |
| `DELETE` | `/api/notifications/:id` | signed in | Delete own notification |

### Analytics

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/analytics/user` | signed in | Buyer overview (orders, spend, status, monthly spend, recent orders, wishlist, reviews) |
| `GET` | `/api/analytics/seller` | approved seller | Seller overview (revenue, listings by status, views, recent sales, reviews) |
| `GET` | `/api/analytics/admin` | admin | Marketplace overview (users, listings, orders, revenue, reviews, monthly trend) |
| `GET` | `/api/analytics/listings` | admin | Listing analytics |
| `GET` | `/api/analytics/orders` | admin | Order analytics |
| `GET` | `/api/analytics/revenue` | admin | Revenue analytics (gross, refunded, net, by category and seller) |

### AI assistant and uploads

| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/ai/health` | public | `{ configured, status }` for the Bechedaw Assistant |
| `POST` | `/api/ai/chat` | public (optional auth) | Ask the assistant (`message`, optional `history`); retrieval-augmented with real approved listings; rate limited |
| `POST` | `/api/uploads/image` | public (throttled) | Upload a base64 image to ImgBB, returns `{ url }` |
| `POST` | `/api/uploads/document` | signed in | Upload an application document image to ImgBB, returns `{ url }` |

## Payment flow (Stripe Checkout, BDT, no webhooks)

1. Buyer creates an order (`POST /api/orders`) — order is `pending` / `unpaid`, listing is reserved
   for active orders.
2. Frontend calls `POST /api/payments/create` with the order id. The backend re-reads the order and
   listing, computes `amountSmallestUnit = Math.round(amount × 100)` (poisha) from the stored price
   and creates a Stripe Checkout Session (`mode: "payment"`, `currency: "bdt"`, card only,
   `metadata: { orderId, orderNumber, paymentId, buyerId, listingId }`, success URL
   `/payment/success?session_id={CHECKOUT_SESSION_ID}`, cancel URL `/payment/cancel?order_id=…`).
   The session id/url is stored on the pending `payments` record and returned.
3. Stripe redirects to `/payment/success?session_id=…`; the frontend calls
   `POST /api/payments/verify` with that session id.
4. The backend retrieves the session from Stripe and checks: ownership (`client_reference_id` /
   metadata buyer), metadata purpose and payment/order ids, `payment_status === "paid"`,
   `amount_total` equals the stored smallest-unit amount and currency is `bdt`.
5. On success it records the unique Stripe transaction id, marks the payment `paid`, the order
   `confirmed` / `paid` and the listing `sold`, and notifies buyer and seller.
6. Re-verifying the same session is idempotent (`alreadyVerified: true`, no second payment record);
   paying an already-paid order is rejected (`409 ALREADY_PAID`); a session can only be verified by
   its owner.
7. Admin refunds (`POST /api/payments/refund`) call Stripe's refund API with the payment intent,
   record the refund only when Stripe reports `succeeded`, mark the payment/order `refunded`, relist
   the listing unless the order was already delivered, and notify both parties. Refunding an
   unpaid or already-refunded payment is rejected.

## Database collections

| Collection | Purpose |
|---|---|
| `user`, `session`, `account`, `verification`, `jwks` | Better Auth collections (owned by the Next.js app; Express reads `user` and verifies JWTs through `jwks`) |
| `categories` | Category name (unique), description, image, `isActive` |
| `listings` | Seller listings with images, condition, category, location, price, status (`pending` / `approved` / `rejected` / `sold`), featured flag, views, rejection reason |
| `orders` | Buyer orders with snapshots, amount, status, payment status, status history, refund/cancel info |
| `payments` | Stripe Checkout attempts with session ids, transaction id, refund id, amount in BDT and smallest unit |
| `reviews` | One review per delivered order (unique `orderId`), rating, comment |
| `notifications` | In-app notifications per user with type, title, message, related id and read state |
| `sellerApplications` | Seller applications: business name, description, NID/document URL, status, rejection reason, `autoCreated` placeholder flag |

The `user` document also stores `role`, `sellerStatus`, `businessName`, `businessDescription`,
`phone`, `address`, `isBanned` and `wishlist` (listing id strings). Indexes are created by
`ensureIndexes()` in `src/config/db.js`.

## Deployment (Vercel)

1. Import this repository in Vercel.
2. Add every required variable above. Set `FRONTEND_URL` to the deployed frontend origin,
   `AUTH_JWKS_URL` to `https://your-frontend.vercel.app/api/auth/jwks` (or let it derive), and
   `AUTH_ISSUER` / `AUTH_AUDIENCE` to match the frontend's `AUTH_JWT_ISSUER` / `AUTH_JWT_AUDIENCE`.
3. Deploy — `vercel.json` rewrites all traffic to the serverless handler in `api/index.js`.
4. No Stripe webhook endpoint is required; verification happens on the success page.
5. Google OAuth is configured in the Next.js app (redirect URI uses the frontend origin).

## Verification

```bash
curl http://localhost:5000/api/health
curl http://localhost:5000/api/categories
curl http://localhost:5000/api/listings
curl http://localhost:5000/api/ai/health
```

Protected routes need a Better Auth JWT: sign in through the frontend, fetch `/api/auth/token`,
then send `Authorization: Bearer <token>`. With the demo data seeded, sign in as
`admin@bechedaw.com` / `Admin@123`, `seller@bechedaw.com` / `Seller@123` or
`buyer@bechedaw.com` / `Buyer@123`.

## Author

**Mohammad Omar Faruk**

- GitHub: [MohamadOmarFaruk](https://github.com/MohamadOmarFaruk)
