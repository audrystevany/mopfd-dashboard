import { Router } from "express";
import {
  getWarningLetters,
  createWarningLetter,
  updateWarningLetter,
  deleteWarningLetter,
} from "../controllers/warningLetterController";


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
  requireRead("warning-letter"),
  getWarningLetters
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.warningLetter.create),
  createWarningLetter
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.warningLetter.update }),
  updateWarningLetter
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteWarningLetter
);

export default router;