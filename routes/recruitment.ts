import { Router } from "express";
import {
  getRecruitment,
  createRecruitment,
  updateRecruitment,
  deleteRecruitment,
} from "../controllers/recruitmentController";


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
  requireRead("recruitment"),
  getRecruitment
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.recruitment.create),
  createRecruitment
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.recruitment.update }),
  updateRecruitment
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteRecruitment
);

export default router;