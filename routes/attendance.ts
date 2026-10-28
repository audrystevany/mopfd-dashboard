import { Router } from "express";
import {
  getAttendance,
  upsertAttendance,
  bulkUpsertAttendance,
  getAttendanceLogs,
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
router.get(
  "/logs",
  authenticateToken,
  getAttendanceLogs
);
router.post(
  "/bulk",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  bulkUpsertAttendance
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