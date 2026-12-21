import { Router } from "express";
import {
  getQuotations,
  createQuotation,
  updateQuotation,
  deleteQuotation,
} from "../controllers/quotationController";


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
  requireRead("quotation"),
  getQuotations
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.quotation.create),
  createQuotation
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.quotation.update }),
  updateQuotation
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteQuotation
);

export default router;