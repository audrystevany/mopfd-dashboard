import { Router } from "express";
import {
  getPaklaring,
  createPaklaring,
  updatePaklaring,
  deletePaklaring,
} from "../controllers/paklaringController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getPaklaring
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createPaklaring
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updatePaklaring
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deletePaklaring
);

export default router;