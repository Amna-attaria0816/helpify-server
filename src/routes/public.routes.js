import { Router } from "express";
import { trackByToken } from "../controllers/public.controller.js";

const router = Router();
router.get("/track/:token", trackByToken);

export default router;
