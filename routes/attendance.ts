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
  requireWrite,
} from "../middleware/authMiddleware";
import { requireRead } from "../lib/access";
import { validate } from "../middleware/validate";
import * as R from "../validation/resourceSchemas";

const router = Router();

router.get(
  "/",
  authenticateToken,
  requireRead("attendance"),
  getAttendance
);
router.get(
  "/logs",
  authenticateToken,
  requireRead("attendance-log"),
  validate({ query: R.attendance.logsQuery }),
  getAttendanceLogs
);
router.post(
  "/bulk",
  authenticateToken,
  requireWrite,
  validate(R.attendance.bulk),
  bulkUpsertAttendance
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.attendance.create),
  upsertAttendance
);
router.delete(
  "/:date/:employeeId/:project",
  authenticateToken,
  requireWrite,
  validate({ params: R.attendance.deleteParams }),
  deleteAttendance
);

export default router;