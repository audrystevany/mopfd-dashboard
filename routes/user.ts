import { Router } from "express";
import { getUsers, updateUser, resetUserPassword, deleteUser, setUserProjects, resetUserMfa } from "../controllers/userController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";
import { validate } from "../middleware/validate";
import { userIdParam, updateUserSchema, resetUserPasswordSchema, setUserProjectsSchema } from "../validation/userSchemas";

const router = Router();

// ============================================================================
// MANAJEMEN PENGGUNA - HANYA Super Admin.
// Bisa mengubah role, status aktif, kata sandi, proyek yang dipegang, dan
// menghapus akun. Kalau bocor ke peran lain, siapa pun bisa menaikkan dirinya
// jadi Super Admin - jadi semua route di sini wajib requireSuperAdmin.
// ============================================================================
router.use(authenticateToken, requireSuperAdmin);

router.get("/", getUsers);
router.put("/:id", validate({ params: userIdParam, body: updateUserSchema }), updateUser);
router.put("/:id/projects", validate({ params: userIdParam, body: setUserProjectsSchema }), setUserProjects);
router.post("/:id/reset-password", validate({ params: userIdParam, body: resetUserPasswordSchema }), resetUserPassword);
router.post("/:id/reset-mfa", validate({ params: userIdParam }), resetUserMfa);
router.delete("/:id", validate({ params: userIdParam }), deleteUser);

export default router;
