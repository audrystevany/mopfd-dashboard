import { Router } from "express";
import {
  getWarningLetters,
  createWarningLetter,
  updateWarningLetter,
  deleteWarningLetter,
} from "../controllers/warningLetterController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getWarningLetters
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createWarningLetter
);
router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateWarningLetter
);
router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteWarningLetter
);

export default router;