import { Router } from "express";
import {
  login, me, register, signup,
  forgotPassword, resetPassword,
  verifyEmail, resendVerification,
  updateProfile, changePassword,
} from "../controllers/authController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";

const router = Router();

// ---------------------------------------------------------------------------
// PUBLIK - memang harus bisa diakses tanpa login
// ---------------------------------------------------------------------------
router.post("/login", login);
router.post("/signup", signup);                 // akun dibuat NONAKTIF, role terendah, wajib disetujui admin
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);  // dilindungi token sekali pakai dari email
router.post("/verify-email", verifyEmail);      // dilindungi token sekali pakai dari email
router.post("/resend-verification", resendVerification);

// ---------------------------------------------------------------------------
// WAJIB LOGIN - hanya untuk akun sendiri
// ---------------------------------------------------------------------------
router.get("/me", me);                          // sudah memverifikasi token di dalam controller
router.put("/profile", authenticateToken, updateProfile);
router.post("/change-password", authenticateToken, changePassword);

// ---------------------------------------------------------------------------
// HANYA SUPER ADMIN
// /register bisa menentukan role secara langsung, jadi TIDAK BOLEH publik -
// kalau terbuka, siapa pun bisa mendaftarkan dirinya sebagai Super Admin.
// Pendaftaran mandiri untuk umum tetap tersedia lewat /signup di atas.
// ---------------------------------------------------------------------------
router.post("/register", authenticateToken, requireSuperAdmin, register);

export default router;
