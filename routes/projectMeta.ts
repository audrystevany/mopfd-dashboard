import { Router } from "express";
import {
  getProjectMeta,
  upsertProjectMeta,
  deleteProjectMeta,
} from "../controllers/projectMetaController";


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
  requireRead("project-meta"),
  getProjectMeta
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.projectMeta.upsert),
  upsertProjectMeta
);
router.delete(
  "/:name",
  authenticateToken,
  requireWrite,
  validate({ params: R.projectMeta.nameParam }),
  deleteProjectMeta
);

export default router;