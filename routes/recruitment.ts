import { Router } from "express";
import {
  getRecruitment,
  createRecruitment,
  updateRecruitment,
  deleteRecruitment,
} from "../controllers/recruitmentController";

const router = Router();

router.get("/", getRecruitment);
router.post("/", createRecruitment);
router.put("/:id", updateRecruitment);
router.delete("/:id", deleteRecruitment);

export default router;