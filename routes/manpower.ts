import { Router } from "express";
import {
  getManpower,
  createManpower,
  updateManpower,
  deleteManpower,
} from "../controllers/manpowerController";

import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getManpower
);

router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createManpower
);

router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateManpower
);

router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteManpower
);

export default router;