import { Router } from "express";
import {
  getProjectPlacements,
  createProjectPlacement,
  updateProjectPlacement,
  deleteProjectPlacement,
} from "../controllers/projectPlacementController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getProjectPlacements
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createProjectPlacement
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateProjectPlacement
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteProjectPlacement
);

export default router;