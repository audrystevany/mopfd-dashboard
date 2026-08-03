import { Router } from "express";
import {
  getRoleHistory,
  createRoleHistory,
  updateRoleHistory,
  deleteRoleHistory,
} from "../controllers/roleHistoryController";

const router = Router();

router.get("/", getRoleHistory);
router.post("/", createRoleHistory);
router.put("/:id", updateRoleHistory);
router.delete("/:id", deleteRoleHistory);

export default router;