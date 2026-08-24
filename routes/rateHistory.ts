import { Router } from "express";
import {
  getRateHistory,
  createRateHistory,
  updateRateHistory,
  deleteRateHistory,
} from "../controllers/rateHistoryController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  getRateHistory
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createRateHistory
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateRateHistory
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteRateHistory
);

export default router;