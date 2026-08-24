import { Router } from "express";
import { getKpi, createKpi, updateKpi, deleteKpi } from "../controllers/kpiController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getKpi
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createKpi
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateKpi
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteKpi
);

export default router;