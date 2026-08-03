import { Router } from "express";
import {
  getWarningLetters,
  createWarningLetter,
  updateWarningLetter,
  deleteWarningLetter,
} from "../controllers/warningLetterController";

const router = Router();

router.get("/", getWarningLetters);
router.post("/", createWarningLetter);
router.put("/:id", updateWarningLetter);
router.delete("/:id", deleteWarningLetter);

export default router;