// Builds the Express app (no listening here, so it is easy to test).
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import path from "path";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { notFound, errorHandler } from "./middleware/error.js";

const app = express();

// Behind Render/Railway/Vercel proxies: needed so rate limiting sees the real client IP.
app.set("trust proxy", 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: "1mb" }));
if (env.nodeEnv !== "test") app.use(morgan("dev"));

// Slow down password guessing on login/register.
app.use(
  "/api/auth",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false })
);

// Public tracking is open to anyone, so it gets a stricter limit against scraping.
app.use(
  "/api/public",
  rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false })
);

// Locally stored provider documents (only used when Cloudinary is not configured).
app.use("/uploads", express.static(path.resolve("uploads")));

app.use("/api", routes);
app.use(notFound);
app.get("/", (req, res) => {
  res.status(200).json({ success: true, message: "Server is running" });
});
app.use(errorHandler);

export default app;
