import { Router } from "express";
import {
  getManpower,
  createManpower,
  updateManpower,
  deleteManpower,
} from "../controllers/manpowerController";

const router = Router();

router.get("/", getManpower);
router.post("/", createManpower);
router.put("/:id", updateManpower);
router.delete("/:id", deleteManpower);

export default router;