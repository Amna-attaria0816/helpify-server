import { Router } from "express";
import {
  applyAsProvider,
  myApplication,
  listApplications,
  reviewApplication,
} from "../controllers/provider.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { upload } from "../middleware/upload.js";
import { ROLES } from "../constants/index.js";

const router = Router();
router.use(protect);

router.post("/apply", authorize(ROLES.PROVIDER), upload.array("documents", 5), applyAsProvider);
router.get("/application/me", authorize(ROLES.PROVIDER), myApplication);

router.get("/applications", authorize(ROLES.ADMIN), listApplications);
router.patch("/applications/:id/review", authorize(ROLES.ADMIN), reviewApplication);

export default router;
