import { Router } from "express";
import {
  getProjectPlacements,
  createProjectPlacement,
  updateProjectPlacement,
  deleteProjectPlacement,
} from "../controllers/projectPlacementController";

const router = Router();

router.get("/", getProjectPlacements);
router.post("/", createProjectPlacement);
router.put("/:id", updateProjectPlacement);
router.delete("/:id", deleteProjectPlacement);

export default router;