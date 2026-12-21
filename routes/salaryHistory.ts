import { Router } from "express";
import {
  getSalaryHistory,
  createSalaryHistory,
  updateSalaryHistory,
  deleteSalaryHistory,
} from "../controllers/salaryHistoryController";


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
  requireRead("salary-history"),
  getSalaryHistory
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.salaryHistory.create),
  createSalaryHistory
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.salaryHistory.update }),
  updateSalaryHistory
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteSalaryHistory
);

export default router;