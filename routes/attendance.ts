import { Router } from "express";
import {
  getAttendance,
  upsertAttendance,
  deleteAttendance,
} from "../controllers/attendanceController";


import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getAttendance
);
router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  upsertAttendance
);
router.delete(
  "/:date/:employeeId/:project",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteAttendance
);

export default router;