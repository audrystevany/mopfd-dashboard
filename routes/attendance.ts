import { Router } from "express";
import {
  getAttendance,
  upsertAttendance,
  deleteAttendance,
} from "../controllers/attendanceController";

const router = Router();

router.get("/", getAttendance);
router.post("/", upsertAttendance);
router.delete("/:date/:employeeId", deleteAttendance);

export default router;