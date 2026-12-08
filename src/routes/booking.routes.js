import { Router } from "express";
import {
  createBooking,
  listBookings,
  listOpenJobs,
  getBooking,
  updateStatus,
} from "../controllers/booking.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { ROLES } from "../constants/index.js";

const router = Router();
router.use(protect);

router.post("/", authorize(ROLES.CUSTOMER), createBooking);
router.get("/", listBookings);
// Must be declared before "/:id" or "open" would be read as an id.
router.get("/open", authorize(ROLES.PROVIDER), listOpenJobs);
router.get("/:id", getBooking);
router.patch("/:id/status", updateStatus);

export default router;
