import { Router } from "express";
import {
  getSalaryHistory,
  createSalaryHistory,
  updateSalaryHistory,
  deleteSalaryHistory,
} from "../controllers/salaryHistoryController";

const router = Router();

router.get("/", getSalaryHistory);
router.post("/", createSalaryHistory);
router.put("/:id", updateSalaryHistory);
router.delete("/:id", deleteSalaryHistory);

export default router;