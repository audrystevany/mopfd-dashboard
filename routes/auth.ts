import { Router } from "express";
import {
  login, refresh, logout, logoutAll, me, register, signup,
  forgotPassword, resetPassword,
  verifyEmail, resendVerification,
  updateProfile, changePassword,
  loginMfa, loginMfaSetupStart, loginMfaSetupConfirm,
  mfaStatus, mfaSetup, mfaEnable, mfaDisable, mfaRecoveryCodes,
} from "../controllers/authController";
import { authenticateToken, requireSuperAdmin } from "../middleware/authMiddleware";
import {
  loginLimiterPerIp, loginLimiterPerAccount, emailLimiterPerIp, emailLimiterPerAddress, tokenLimiter, refreshLimiter, mfaLimiter,
} from "../middleware/rateLimit";
import { validate } from "../middleware/validate";
import {
  loginSchema, signupSchema, registerSchema, emailOnlySchema,
  resetPasswordSchema, verifyEmailSchema, updateProfileSchema, changePasswordSchema,
  loginMfaSchema, loginMfaSetupStartSchema, loginMfaSetupConfirmSchema,
  mfaEnableSchema, mfaDisableSchema, mfaCodeSchema,
} from "../validation/authSchemas";

const router = Router();

// ---------------------------------------------------------------------------
// PUBLIK - memang harus bisa diakses tanpa login
// ---------------------------------------------------------------------------
router.post("/login", loginLimiterPerIp, validate(loginSchema), loginLimiterPerAccount, login);
// Langkah ke-2 (pakai tiket sementara dari /login, berlaku 5 menit).
router.post("/login/mfa", mfaLimiter, validate(loginMfaSchema), loginMfa);
router.post("/login/mfa-setup/start", mfaLimiter, validate(loginMfaSetupStartSchema), loginMfaSetupStart);
router.post("/login/mfa-setup/confirm", mfaLimiter, validate(loginMfaSetupConfirmSchema), loginMfaSetupConfirm);
router.post("/signup", emailLimiterPerIp, validate(signupSchema), emailLimiterPerAddress, signup); // akun NONAKTIF, role terendah, wajib disetujui admin
router.post("/forgot-password", emailLimiterPerIp, validate(emailOnlySchema), emailLimiterPerAddress, forgotPassword);
router.post("/reset-password", tokenLimiter, validate(resetPasswordSchema), resetPassword);
router.post("/verify-email", tokenLimiter, validate(verifyEmailSchema), verifyEmail);
router.post("/resend-verification", emailLimiterPerIp, validate(emailOnlySchema), emailLimiterPerAddress, resendVerification);

// Sesi (cookie httpOnly). Dibatasi frekuensinya juga.
router.post("/refresh", refreshLimiter, refresh);
router.post("/logout", logout);

// ---------------------------------------------------------------------------
// WAJIB LOGIN - hanya untuk akun sendiri
// ---------------------------------------------------------------------------
router.get("/me", authenticateToken, me);
router.put("/profile", authenticateToken, validate(updateProfileSchema), updateProfile);
router.post("/change-password", authenticateToken, validate(changePasswordSchema), changePassword);
router.post("/logout-all", authenticateToken, logoutAll);

// Verifikasi 2 langkah (Google Authenticator) untuk akun sendiri.
router.get("/mfa/status", authenticateToken, mfaStatus);
router.post("/mfa/setup", authenticateToken, mfaLimiter, mfaSetup);
router.post("/mfa/enable", authenticateToken, mfaLimiter, validate(mfaEnableSchema), mfaEnable);
router.post("/mfa/disable", authenticateToken, mfaLimiter, validate(mfaDisableSchema), mfaDisable);
router.post("/mfa/recovery-codes", authenticateToken, mfaLimiter, validate(mfaCodeSchema), mfaRecoveryCodes);

// ---------------------------------------------------------------------------
// HANYA SUPER ADMIN - /register bisa menentukan role.
// ---------------------------------------------------------------------------
router.post("/register", authenticateToken, requireSuperAdmin, validate(registerSchema), register);

export default router;
