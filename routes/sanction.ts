import { Router } from "express";
import {
  getSanctions,
  getSanctionAttachments,
  createSanction,
  updateSanction,
  deleteSanction,
} from "../controllers/sanctionController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getSanctions
);
router.get(
  "/:id/attachments",
  authenticateToken,
  getSanctionAttachments
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createSanction
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateSanction
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteSanction
);

export default router;
