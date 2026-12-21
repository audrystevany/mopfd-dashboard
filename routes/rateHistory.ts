import { Router } from "express";
import {
  getRateHistory,
  createRateHistory,
  updateRateHistory,
  deleteRateHistory,
} from "../controllers/rateHistoryController";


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
  requireRead("rate-history"),
  getRateHistory
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.rateHistory.create),
  createRateHistory
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.rateHistory.update }),
  updateRateHistory
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteRateHistory
);

export default router;