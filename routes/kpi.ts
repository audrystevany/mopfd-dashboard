import { Router } from "express";
import { getKpi, createKpi, updateKpi, deleteKpi } from "../controllers/kpiController";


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
  requireRead("kpi"),
  getKpi
);
router.post(
  "/",
  authenticateToken,
  requireWrite,
  validate(R.kpi.create),
  createKpi
);
router.put(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam, body: R.kpi.update }),
  updateKpi
);
router.delete(
  "/:id",
  authenticateToken,
  requireWrite,
  validate({ params: R.idParam }),
  deleteKpi
);

export default router;