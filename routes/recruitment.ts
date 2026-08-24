import { Router } from "express";
import {
  getRecruitment,
  createRecruitment,
  updateRecruitment,
  deleteRecruitment,
} from "../controllers/recruitmentController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getRecruitment
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createRecruitment
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateRecruitment
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteRecruitment
);

export default router;