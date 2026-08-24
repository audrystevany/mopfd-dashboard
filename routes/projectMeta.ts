import { Router } from "express";
import {
  getProjectMeta,
  upsertProjectMeta,
  deleteProjectMeta,
} from "../controllers/projectMetaController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getProjectMeta
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  upsertProjectMeta
);
router.delete(
  "/:name",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteProjectMeta
);

export default router;