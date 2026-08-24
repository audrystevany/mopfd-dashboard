import { Router } from "express";
import {
  getRoleHistory,
  createRoleHistory,
  updateRoleHistory,
  deleteRoleHistory,
} from "../controllers/roleHistoryController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getRoleHistory
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createRoleHistory
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateRoleHistory
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteRoleHistory
);

export default router;