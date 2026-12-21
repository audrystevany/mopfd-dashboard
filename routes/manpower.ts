import { Router } from "express";
import {
  getManpower,
  createManpower,
  updateManpower,
  deleteManpower,
} from "../controllers/manpowerController";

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
  requireRead("manpower"),
  getManpower
);

router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.manpower.create),
  createManpower
);

router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.manpower.update }),
  updateManpower
);

router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteManpower
);

export default router;