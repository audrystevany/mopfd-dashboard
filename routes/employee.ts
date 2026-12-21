import { Router } from "express";
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  bulkCreateEmployees,
} from "../controllers/employeeController";

import {
  authenticateToken,
  requireWrite,
} from "../middleware/authMiddleware";
import { requireRead } from "../lib/access";
import { validate } from "../middleware/validate";
import * as R from "../validation/resourceSchemas";

const router = Router();

router.post(
  "/bulk",
  authenticateToken,
  requireWrite,
  validate(R.bulkRows),
  bulkCreateEmployees
);

router.get(
  "/",
  authenticateToken,
  requireRead("employee"),
  getEmployees
);

router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.employee.create),
  createEmployee
);

router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.employee.update }),
  updateEmployee
);

router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteEmployee
);

export default router;