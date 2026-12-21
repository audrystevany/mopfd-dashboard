import { Router } from "express";
import {
  getSanctions,
  getSanctionAttachments,
  createSanction,
  updateSanction,
  deleteSanction,
  bulkCreateSanctions,
} from "../controllers/sanctionController";


import {
  authenticateToken,
  requireWrite,
} from "../middleware/authMiddleware";
import { requireRead } from "../lib/access";
import { validate } from "../middleware/validate";
import * as R from "../validation/resourceSchemas";

const router = Router();

router.post(
  "/bulk",
  authenticateToken,
  requireWrite,
  validate(R.bulkRows),
  bulkCreateSanctions
);

router.get(
  "/",
  authenticateToken,
  requireRead("sanction"),
  getSanctions
);
router.get(
  "/:id/attachments",
  authenticateToken,
  requireRead("sanction"),
  validate({ params: R.idParam }),
  getSanctionAttachments
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.sanction.create),
  createSanction
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.sanction.update }),
  updateSanction
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteSanction
);

export default router;
