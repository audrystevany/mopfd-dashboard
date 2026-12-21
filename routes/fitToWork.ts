import { Router } from "express";
import {
  getFitToWork,
  createFitToWork,
  updateFitToWork,
  deleteFitToWork,
} from "../controllers/fitToWorkController";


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
  requireRead("fit-to-work"),
  getFitToWork
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.fitToWork.create),
  createFitToWork
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.fitToWork.update }),
  updateFitToWork
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteFitToWork
);

export default router;