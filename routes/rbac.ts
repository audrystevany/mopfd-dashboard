import { Router } from "express";
import { getRbacSettings, upsertRbacSetting, resetRbacSettings } from "../controllers/rbacController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";
import { validate } from "../middleware/validate";
import { rbacUpsertSchema } from "../validation/userSchemas";

const router = Router();

// BACA: semua user login (controller hanya mengirim baris peran sendiri,
// kecuali Super Admin). UBAH/RESET: hanya Super Admin.
router.get("/", authenticateToken, getRbacSettings);
router.post("/", authenticateToken, requireSuperAdmin, validate(rbacUpsertSchema), upsertRbacSetting);
router.delete("/", authenticateToken, requireSuperAdmin, resetRbacSettings);

export default router;
