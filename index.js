import express from "express";
import cors from "cors";
import "dotenv/config";
import { connectDB, ensureIndexes } from "./db.js";
import { authHandler } from "./auth.js";
import menuItemsRouter from "./routes/menu-items.js";
import ordersRouter from "./routes/orders.js";
import adminRouter from "./routes/admin.js";
import paymentsRouter, { stripeWebhookHandler } from "./routes/payments.js";
import meRouter from "./routes/me.js";
import uploadsRouter from "./routes/uploads.js";

const PORT = process.env.PORT || process.env.SERVER_PORT || 5000;

const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
app.set("trust proxy", 1);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

// Better Auth owns every /api/auth/* request. Must be mounted before the
// JSON body parser so it can read the raw request body.
app.all("/api/auth/*splat", authHandler);

// Stripe webhooks need the raw body for signature verification.
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  (req, res, next) => {
    Promise.resolve(stripeWebhookHandler(req, res)).catch(next);
  },
);

app.use(express.json({ limit: "8mb" }));

app.get("/", (_req, res) => {
  res.json({ message: "PizzaHub API is running." });
});

app.get("/api/health", (_req, res) => {
  res.json({ success: true, status: "ok" });
});

app.use("/api", menuItemsRouter);
app.use("/api", ordersRouter);
app.use("/api", paymentsRouter);
app.use("/api", meRouter);
app.use("/api", uploadsRouter);
app.use("/api", adminRouter);

app.use((_req, res) => {
  res.status(404).json({ message: "API endpoint not found." });
});

app.use((error, _req, res, _next) => {
  console.error(error);

  if (error?.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "Origin not allowed." });
  }

  const status = Number(error?.status) || 500;
  res.status(status).json({
    message: status === 500 ? "Internal server error." : error.message,
    ...(error?.code ? { code: error.code } : {}),
  });
});

const ready = connectDB()
  .then(async () => {
    await ensureIndexes();
    console.log("Connected to MongoDB");
    return app;
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    throw error;
  });

// Serverless (Vercel) handler: make sure the DB is connected before the
// Express app handles the request.
export default async function handler(req, res) {
  const readyApp = await ready;
  return readyApp(req, res);
}

export { app };

if (process.env.VERCEL !== "1") {
  ready
    .then(() => {
      app.listen(PORT, () => {
        console.log(`PizzaHub API running on port ${PORT}`);
      });
    })
    .catch(() => process.exit(1));
}
