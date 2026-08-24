import { Router } from "express";
import {
  getReferenceList,
  createReferenceList,
  deleteReferenceList,
} from "../controllers/referenceListController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getReferenceList
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createReferenceList
);
router.delete(
  "/:type/:value",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteReferenceList
);

export default router;