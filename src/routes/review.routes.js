import { Router } from "express";
import {
  createReview,
  getBookingReview,
  getProviderReviews,
} from "../controllers/review.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { ROLES } from "../constants/index.js";

const router = Router();
router.use(protect);

router.post("/bookings/:bookingId", authorize(ROLES.CUSTOMER), createReview);
router.get("/bookings/:bookingId", getBookingReview);
router.get("/providers/:providerId", getProviderReviews);

export default router;
