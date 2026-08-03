import { Router } from "express";
import {
  getInsurance,
  createInsurance,
  updateInsurance,
  deleteInsurance,
} from "../controllers/insuranceController";

const router = Router();

router.get("/", getInsurance);
router.post("/", createInsurance);
router.put("/:id", updateInsurance);
router.delete("/:id", deleteInsurance);

export default router;