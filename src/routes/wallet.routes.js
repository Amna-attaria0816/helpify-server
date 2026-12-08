import { Router } from "express";
import { getWallet, topUp, listTransactions } from "../controllers/wallet.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { requireIdempotencyKey } from "../middleware/idempotency.js";
import { ROLES } from "../constants/index.js";

const router = Router();
router.use(protect, authorize(ROLES.CUSTOMER));

router.get("/", getWallet);
router.get("/transactions", listTransactions);
router.post("/topup", requireIdempotencyKey, topUp);

export default router;
