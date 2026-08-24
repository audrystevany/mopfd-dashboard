import { Router } from "express";
import {
  getQuotations,
  createQuotation,
  updateQuotation,
  deleteQuotation,
} from "../controllers/quotationController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  getQuotations
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createQuotation
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateQuotation
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteQuotation
);

export default router;