// Mounts every feature router under /api. New modules are added here step by step.
import { Router } from "express";
import authRoutes from "./auth.routes.js";
import providerRoutes from "./provider.routes.js";
import bookingRoutes from "./booking.routes.js";
import notificationRoutes from "./notification.routes.js";
import walletRoutes from "./wallet.routes.js";
import paymentRoutes from "./payment.routes.js";
import adminRoutes from "./admin.routes.js";
import publicRoutes from "./public.routes.js";
import reviewRoutes from "./review.routes.js";

const router = Router();
router.get("/health", (_req, res) => res.json({ success: true, status: "ok" }));
router.use("/auth", authRoutes);
router.use("/providers", providerRoutes);
router.use("/bookings", bookingRoutes);
router.use("/notifications", notificationRoutes);
router.use("/wallet", walletRoutes);
router.use("/payments", paymentRoutes);
router.use("/admin", adminRoutes);
router.use("/reviews", reviewRoutes);
router.use("/public", publicRoutes);

export default router;
