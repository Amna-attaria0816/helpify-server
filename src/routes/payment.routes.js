import { Router } from "express";
import { payBooking, getReceipt } from "../controllers/payment.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { requireIdempotencyKey } from "../middleware/idempotency.js";
import { ROLES } from "../constants/index.js";

const router = Router();
router.use(protect);

router.post("/bookings/:id/pay", authorize(ROLES.CUSTOMER), requireIdempotencyKey, payBooking);
router.get("/bookings/:id/receipt", authorize(ROLES.CUSTOMER, ROLES.ADMIN), getReceipt);

export default router;
