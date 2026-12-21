import { Router } from "express";
import {
  getRoleHistory,
  createRoleHistory,
  updateRoleHistory,
  deleteRoleHistory,
} from "../controllers/roleHistoryController";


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
  requireRead("role-history"),
  getRoleHistory
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.roleHistory.create),
  createRoleHistory
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.roleHistory.update }),
  updateRoleHistory
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteRoleHistory
);

export default router;