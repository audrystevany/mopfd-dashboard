import { Router } from "express";
import {
  getProjectPlacements,
  createProjectPlacement,
  updateProjectPlacement,
  deleteProjectPlacement,
} from "../controllers/projectPlacementController";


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
  requireRead("project-placement"),
  getProjectPlacements
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.projectPlacement.create),
  createProjectPlacement
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.projectPlacement.update }),
  updateProjectPlacement
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteProjectPlacement
);

export default router;