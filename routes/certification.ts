import { Router } from "express";
import {
  getCertifications, createCertification, updateCertification, deleteCertification,
} from "../controllers/certificationController";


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
  requireRead("certification"),
  getCertifications
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.certification.create),
  createCertification
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.certification.update }),
  updateCertification
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteCertification
);
export default router;