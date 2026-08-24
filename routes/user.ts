import { Router } from "express";
import { getUsers, updateUser, resetUserPassword, deleteUser } from "../controllers/userController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";

const router = Router();

// ============================================================================
// MANAJEMEN PENGGUNA - HANYA Super Admin.
// Endpoint ini bisa mengubah role, mengaktifkan/menonaktifkan akun, mereset
// kata sandi, dan menghapus akun. Kalau bocor ke peran lain, siapa pun bisa
// menaikkan dirinya jadi Super Admin atau mengambil alih akun orang lain.
// ============================================================================
router.get("/", authenticateToken, requireSuperAdmin, getUsers);
router.put("/:id", authenticateToken, requireSuperAdmin, updateUser);
router.post("/:id/reset-password", authenticateToken, requireSuperAdmin, resetUserPassword);
router.delete("/:id", authenticateToken, requireSuperAdmin, deleteUser);

export default router;
