import { Router } from "express";
import {
  getInvoices,
  createInvoice,
  updateInvoice,
  deleteInvoice,
} from "../controllers/invoiceController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  getInvoices
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createInvoice
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateInvoice
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteInvoice
);

export default router;