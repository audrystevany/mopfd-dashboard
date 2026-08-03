import { Router } from "express";
import {
  getPaklaring,
  createPaklaring,
  updatePaklaring,
  deletePaklaring,
} from "../controllers/paklaringController";

const router = Router();

router.get("/", getPaklaring);
router.post("/", createPaklaring);
router.put("/:id", updatePaklaring);
router.delete("/:id", deletePaklaring);

export default router;