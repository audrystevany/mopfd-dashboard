import { Router } from "express";
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
} from "../controllers/employeeController";

import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware";

const router = Router();

router.get(
  "/",
  authenticateToken,
  getEmployees
);

router.post(
  "/",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  createEmployee
);

router.put(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  updateEmployee
);

router.delete(
  "/:id",
  authenticateToken,
  requireRole(["Super Admin", "Admin"]),
  deleteEmployee
);

export default router;