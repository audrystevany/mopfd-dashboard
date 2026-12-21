import { Router } from "express";
import {
  getInsurance,
  createInsurance,
  updateInsurance,
  deleteInsurance,
} from "../controllers/insuranceController";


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
  requireRead("insurance"),
  getInsurance
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.insurance.create),
  createInsurance
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.insurance.update }),
  updateInsurance
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteInsurance
);

export default router;