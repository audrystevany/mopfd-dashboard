import { Router } from "express";
import {
  getPaklaring,
  createPaklaring,
  updatePaklaring,
  deletePaklaring,
} from "../controllers/paklaringController";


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
  requireRead("paklaring"),
  getPaklaring
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.paklaring.create),
  createPaklaring
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.paklaring.update }),
  updatePaklaring
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deletePaklaring
);

export default router;