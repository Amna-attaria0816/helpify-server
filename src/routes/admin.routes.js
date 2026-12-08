import { Router } from "express";
import {
  getStats,
  searchBookings,
  exportBookingsCsv,
  searchUsers,
  setUserActive,
  searchTransactions,
} from "../controllers/admin.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { ROLES } from "../constants/index.js";

const router = Router();
// One guard for the whole router: every admin route needs a logged-in Admin.
router.use(protect, authorize(ROLES.ADMIN));

router.get("/stats", getStats);
router.get("/bookings", searchBookings);
router.get("/bookings/export.csv", exportBookingsCsv);
router.get("/users", searchUsers);
router.patch("/users/:id/active", setUserActive);
router.get("/transactions", searchTransactions);

export default router;
