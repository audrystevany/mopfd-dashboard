import { Router } from "express";
import {
  getCertifications, createCertification, updateCertification, deleteCertification,
} from "../controllers/certificationController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();
router.get(
  "/",
  authenticateToken,
  getCertifications
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createCertification
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateCertification
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteCertification
);
export default router;