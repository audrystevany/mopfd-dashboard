import { Router } from "express";
import { getKpi, createKpi, updateKpi, deleteKpi } from "../controllers/kpiController";

const router = Router();

router.get("/", getKpi);
router.post("/", createKpi);
router.put("/:id", updateKpi);
router.delete("/:id", deleteKpi);

export default router;