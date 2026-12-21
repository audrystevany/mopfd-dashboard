import { Router } from "express";
import {
  getReferenceList,
  createReferenceList,
  deleteReferenceList,
} from "../controllers/referenceListController";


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
  requireRead("reference-list"),
  getReferenceList
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.referenceList.create),
  createReferenceList
);
router.delete(
  "/:type/:value",
  authenticateToken,
  requireWrite,
  validate({ params: R.referenceList.deleteParams }),
  deleteReferenceList
);

export default router;