import { Router } from "express";
import { getRbacSettings, upsertRbacSetting, resetRbacSettings } from "../controllers/rbacController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";

const router = Router();

// ============================================================================
// MATRIKS HAK AKSES (RBAC) - HANYA Super Admin.
// requireSuperAdmin dipakai (bukan requireRole) karena TIDAK boleh ada
// pengecualian implisit apa pun di sini. Peran lain - termasuk HR & Payroll
// Mgr - ditolak 403 meskipun memanggil endpoint langsung lewat Postman/curl.
// ============================================================================
router.get("/", authenticateToken, requireSuperAdmin, getRbacSettings);
router.post("/", authenticateToken, requireSuperAdmin, upsertRbacSetting);
router.delete("/", authenticateToken, requireSuperAdmin, resetRbacSettings);

export default router;
