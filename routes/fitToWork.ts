import { Router } from "express";
import {
  getFitToWork,
  createFitToWork,
  updateFitToWork,
  deleteFitToWork,
} from "../controllers/fitToWorkController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getFitToWork
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createFitToWork
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateFitToWork
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteFitToWork
);

export default router;