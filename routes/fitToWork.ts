import { Router } from "express";
import {
  getFitToWork,
  createFitToWork,
  updateFitToWork,
  deleteFitToWork,
} from "../controllers/fitToWorkController";

const router = Router();

router.get("/", getFitToWork);
router.post("/", createFitToWork);
router.put("/:id", updateFitToWork);
router.delete("/:id", deleteFitToWork);

export default router;