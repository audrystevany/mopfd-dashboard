import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { sendMail } from "../lib/mailer";
import { env } from "../lib/env";
import { signAccessToken, ACCESS_TOKEN_TTL_SECONDS, AuthenticatedRequest } from "../middleware/authMiddleware";
import {
  startSession,
  rotateSession,
  endSession,
  revokeAllSessions,
  clearRefreshCookie,
  isSameOriginRequest,
} from "../lib/session";
import {
  mfaRequiredFor, signMfaTicket, readMfaTicket, beginEnrollment, confirmEnrollment,
  verifySecondFactor, disableMfa, regenerateRecoveryCodes, recoveryCodesLeft,
} from "../lib/mfa";
import { TWO_FACTOR_ENABLED } from "../src/lib/features";

// ============================================================================
// Autentikasi - login pakai ID Karyawan ATAU email + password.
//
// - Password disimpan sebagai hash bcrypt (cost 12). Hash lama (cost 10)
//   otomatis diperbarui saat user berhasil login.
// - Setelah login: access token 15 menit (disimpan frontend di MEMORI) +
//   refresh token di cookie httpOnly (lihat lib/session.ts).
// - 5x salah password ATAU salah kode 2FA -> akun dikunci 15 menit.
// - Verifikasi 2 langkah (Google Authenticator): wajib untuk Super Admin,
//   Admin, HR; opsional untuk peran lain (lib/mfa.ts).
// ============================================================================

export const BCRYPT_COST = 12;
// Panjang minimal password BARU (daftar, reset, ganti, dibuat admin).
export const MIN_PASSWORD = 8;
const LOCK_THRESHOLD = 5;
const LOCK_MINUTES = 15;

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);

// Escape teks sebelum disisipkan ke HTML email (nama user diisi sendiri saat
// daftar - jangan sampai bisa menyisipkan link/HTML palsu).
const esc = (s: string | null | undefined) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const appUrl = () => (env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

const publicUser = (u: { id: string; email: string; name: string | null; employeeId: string | null; role: string }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  employeeId: u.employeeId,
  role: u.role,
});

// Hash palsu untuk menyamakan waktu respons saat akun tidak ditemukan
// (supaya nggak bisa nebak akun terdaftar dari lamanya respons).
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_COST);

const lockMsg = (menit: number) =>
  `Terlalu banyak percobaan gagal. Akun dikunci sementara, coba lagi dalam ${menit} menit.`;

function sedangDikunci(user: { lockedUntil: Date | null }): number | null {
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
  }
  return null;
}

// Catat satu percobaan gagal (password ATAU kode 2FA). Balikin true kalau
// akun barusan terkunci.
async function catatGagal(user: { id: string; failedLoginCount: number }): Promise<boolean> {
  const gagal = user.failedLoginCount + 1;
  const kunci = gagal >= LOCK_THRESHOLD;
  await prisma.user.update({
    where: { id: user.id },
    data: kunci
      ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) }
      : { failedLoginCount: gagal },
  });
  return kunci;
}

// Semua langkah lolos -> terbitkan sesi.
async function selesaikanLogin(
  req: Request,
  res: Response,
  user: { id: string; email: string; name: string | null; employeeId: string | null; role: string; tokenVersion: number },
  remember: boolean,
  extra: Record<string, unknown> = {}
) {
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
  });
  await startSession(req, res, user.id, remember);
  res.json({ token: signAccessToken(user), expiresIn: ACCESS_TOKEN_TTL_SECONDS, user: publicUser(user), ...extra });
}

export async function login(req: Request, res: Response) {
  try {
    const { username, password, remember } = req.body as { username: string; password: string; remember?: boolean };
    const key = username.trim();

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: key.toLowerCase() }, { employeeId: key.toUpperCase() }] },
    });

    // Akun sedang dikunci: password TIDAK dicek sama sekali (biar tebak-tebakan
    // berhenti total selama masa kunci).
    const menitKunci = user ? sedangDikunci(user) : null;
    if (menitKunci) {
      res.status(429).json({ error: lockMsg(menitKunci) });
      return;
    }

    // Pesan error SENGAJA disamakan ("akun nggak ada" vs "password salah").
    if (!user || !user.passwordHash) {
      await bcrypt.compare(password, DUMMY_HASH);
      res.status(401).json({ error: "ID Karyawan atau kata sandi salah." });
      return;
    }

    // Password dicek DULU, baru status akun.
    const cocok = await bcrypt.compare(password, user.passwordHash);
    if (!cocok) {
      const kunci = await catatGagal(user);
      res.status(kunci ? 429 : 401).json({ error: kunci ? lockMsg(LOCK_MINUTES) : "ID Karyawan atau kata sandi salah." });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({ error: "Email Anda belum diverifikasi. Cek inbox (dan folder spam) untuk link verifikasi.", needVerification: true });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: "Akun Anda belum disetujui admin. Silakan tunggu atau hubungi administrator." });
      return;
    }

    // Password benar: perbarui hash lama ke cost 12.
    if (bcrypt.getRounds(user.passwordHash) < BCRYPT_COST) {
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
    }

    // Langkah ke-2. Hitungan gagal SENGAJA belum di-reset di sini - kalau
    // di-reset, orang yang tahu password bisa menebak kode 2FA tanpa batas
    // (login ulang tiap 4x salah).
    // Demo (TWO_FACTOR_ENABLED=false): langkah kode dilewati walau user
    // pernah memasang 2FA.
    if (TWO_FACTOR_ENABLED && user.totpEnabled) {
      res.json({ mfaRequired: true, mfaToken: signMfaTicket(user, "verify", remember === true) });
      return;
    }
    if (mfaRequiredFor(user.role)) {
      res.json({ mfaSetupRequired: true, mfaToken: signMfaTicket(user, "setup", remember === true) });
      return;
    }

    await selesaikanLogin(req, res, user, remember === true);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

const TIKET_HABIS = "Waktu verifikasi habis. Silakan masuk ulang.";

// Langkah ke-2 login: kode 6 digit dari aplikasi atau kode cadangan.
export async function loginMfa(req: Request, res: Response) {
  try {
    const { mfaToken, code } = req.body as { mfaToken: string; code: string };
    const t = await readMfaTicket(mfaToken, "verify");
    if (!t || !t.user.totpEnabled) {
      res.status(401).json({ error: TIKET_HABIS, restart: true });
      return;
    }
    const menit = sedangDikunci(t.user);
    if (menit) {
      res.status(429).json({ error: lockMsg(menit), restart: true });
      return;
    }
    const cara = await verifySecondFactor(t.user, code);
    if (!cara) {
      const kunci = await catatGagal(t.user);
      res.status(kunci ? 429 : 401).json({ error: kunci ? lockMsg(LOCK_MINUTES) : "Kode verifikasi salah atau sudah dipakai.", restart: kunci });
      return;
    }
    const extra = cara === "recovery" ? { recoveryCodeUsed: true, recoveryCodesLeft: await recoveryCodesLeft(t.user.id) } : {};
    await selesaikanLogin(req, res, t.user, t.remember, extra);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Akun WAJIB 2FA yang belum memasang: tampilkan QR (sebelum boleh masuk).
export async function loginMfaSetupStart(req: Request, res: Response) {
  try {
    const { mfaToken } = req.body as { mfaToken: string };
    const t = await readMfaTicket(mfaToken, "setup");
    if (!t || t.user.totpEnabled) {
      res.status(401).json({ error: TIKET_HABIS, restart: true });
      return;
    }
    res.json(await beginEnrollment(t.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function loginMfaSetupConfirm(req: Request, res: Response) {
  try {
    const { mfaToken, code } = req.body as { mfaToken: string; code: string };
    const t = await readMfaTicket(mfaToken, "setup");
    if (!t || t.user.totpEnabled) {
      res.status(401).json({ error: TIKET_HABIS, restart: true });
      return;
    }
    const menit = sedangDikunci(t.user);
    if (menit) {
      res.status(429).json({ error: lockMsg(menit), restart: true });
      return;
    }
    const codes = await confirmEnrollment(t.user.id, code);
    if (!codes) {
      const kunci = await catatGagal(t.user);
      res.status(kunci ? 429 : 400).json({ error: kunci ? lockMsg(LOCK_MINUTES) : "Kode salah. Pastikan jam di HP sudah otomatis, lalu masukkan kode yang sedang tampil.", restart: kunci });
      return;
    }
    await selesaikanLogin(req, res, t.user, t.remember, { recoveryCodes: codes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Tukar refresh token (cookie) jadi access token baru. Dipanggil frontend saat
// app dibuka dan tiap access token kedaluwarsa.
export async function refresh(req: Request, res: Response) {
  try {
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ error: "Origin tidak diizinkan." });
      return;
    }
    const r = await rotateSession(req, res);
    if ("reason" in r) {
      if (r.reason === "retry") {
        res.status(409).json({ error: "Sesi sedang diperbarui, coba lagi.", retry: true });
        return;
      }
      clearRefreshCookie(req, res);
      res.status(401).json({ error: "Sesi sudah berakhir, silakan login ulang." });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: r.userId } });
    if (!user || !user.isActive) {
      await revokeAllSessions(r.userId).catch(() => {});
      clearRefreshCookie(req, res);
      res.status(401).json({ error: "Akun tidak ditemukan atau sudah dinonaktifkan." });
      return;
    }
    // Peran wajib 2FA tapi belum memasang (mis. sesi lama sebelum fitur ini
    // ada, atau role baru dinaikkan): paksa login ulang -> layar pemasangan.
    if (mfaRequiredFor(user.role) && !user.totpEnabled) {
      await revokeAllSessions(user.id);
      clearRefreshCookie(req, res);
      res.status(401).json({ error: "Akun Anda wajib memakai verifikasi 2 langkah. Silakan masuk ulang untuk memasangnya." });
      return;
    }
    res.json({ token: signAccessToken(user), expiresIn: ACCESS_TOKEN_TTL_SECONDS, user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function logout(req: Request, res: Response) {
  try {
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ error: "Origin tidak diizinkan." });
      return;
    }
    await endSession(req, res);
    res.json({ message: "Berhasil keluar." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Keluar dari SEMUA perangkat.
export async function logoutAll(req: AuthenticatedRequest, res: Response) {
  try {
    await revokeAllSessions(req.user!.id);
    clearRefreshCookie(req, res);
    res.json({ message: "Semua sesi sudah dikeluarkan." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function me(req: AuthenticatedRequest, res: Response) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      res.status(401).json({ error: "Akun tidak ditemukan." });
      return;
    }
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Dipakai Super Admin buat menambah user.
export async function register(req: Request, res: Response) {
  try {
    const { email, password, name, employeeId, role } = req.body as {
      email: string; password: string; name?: string | null; employeeId?: string | null; role?: string;
    };
    const emailBersih = email.trim().toLowerCase();

    if (await prisma.user.findUnique({ where: { email: emailBersih } })) {
      res.status(409).json({ error: "Email ini sudah terdaftar." });
      return;
    }
    const empId = employeeId?.trim() ? employeeId.trim().toUpperCase() : null;
    if (empId && (await prisma.user.findUnique({ where: { employeeId: empId } }))) {
      res.status(409).json({ error: "ID Karyawan ini sudah dipakai akun lain." });
      return;
    }

    const user = await prisma.user.create({
      data: {
        email: emailBersih,
        passwordHash: await hashPassword(password),
        name: name?.trim() || null,
        employeeId: empId,
        role: role || "Manpower / Staff",
      },
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// ============================================================================
// SIGNUP MANDIRI - akun dibuat NONAKTIF dengan role paling rendah, wajib
// verifikasi email + disetujui admin.
// ============================================================================
export async function signup(req: Request, res: Response) {
  try {
    const { email, password, name, employeeId } = req.body as {
      email: string; password: string; name: string; employeeId?: string | null;
    };
    const emailBersih = email.trim().toLowerCase();
    if (await prisma.user.findUnique({ where: { email: emailBersih } })) {
      res.status(409).json({ error: "Email ini sudah terdaftar. Silakan login atau gunakan email lain." });
      return;
    }
    const empId = employeeId?.trim() ? employeeId.trim().toUpperCase() : null;
    if (empId && (await prisma.user.findUnique({ where: { employeeId: empId } }))) {
      res.status(409).json({ error: "ID Karyawan ini sudah dipakai akun lain." });
      return;
    }

    const user = await prisma.user.create({
      data: {
        email: emailBersih,
        passwordHash: await hashPassword(password),
        name: name.trim(),
        employeeId: empId,
        role: "Manpower / Staff",
        isActive: false,
        emailVerified: false,
      },
    });

    let emailTerkirim = true;
    try {
      await kirimEmailVerifikasi(user.id, user.email, user.name);
    } catch (mailErr) {
      emailTerkirim = false;
      console.error("[signup] Akun berhasil dibuat TAPI email verifikasi gagal dikirim:", mailErr);
    }

    res.status(201).json({
      message: emailTerkirim
        ? "Pendaftaran berhasil! Cek email Anda dan klik link verifikasi. Setelah itu, akun menunggu persetujuan admin sebelum bisa digunakan."
        : "Pendaftaran berhasil, tapi email verifikasi gagal dikirim. Hubungi admin untuk verifikasi manual.",
      emailTerkirim,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// ============================================================================
// LUPA PASSWORD - kirim link reset ke email user.
// ============================================================================
export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body as { email: string };
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

    // Respons SELALU sama, terdaftar atau nggak.
    const jawabanNetral = {
      message: "Kalau email tersebut terdaftar, kami sudah mengirim link untuk mengatur ulang kata sandi.",
    };
    if (!user) {
      res.json(jawabanNetral);
      return;
    }

    const tokenAsli = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(tokenAsli).digest("hex");
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    });

    const link = `${appUrl()}/reset-password?token=${tokenAsli}`;
    try {
      await sendMail({
        to: user.email,
        subject: "Atur Ulang Kata Sandi - Sistem Data Internal",
        text: `Halo ${user.name || ""},\n\nKlik link berikut untuk mengatur ulang kata sandi Anda:\n${link}\n\nLink ini berlaku 1 jam. Kalau Anda tidak meminta ini, abaikan saja email ini.`,
        html: `
        <div style="font-family:system-ui,sans-serif;max-width:520px;line-height:1.6;color:#1B2A4A">
          <p>Halo ${esc(user.name)},</p>
          <p>Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.</p>
          <p style="margin:24px 0">
            <a href="${esc(link)}" style="background:#1B2A4A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:2px;display:inline-block;font-weight:500">
              Atur Ulang Kata Sandi
            </a>
          </p>
          <p style="font-size:13px;color:#5B6B7D">
            Link ini berlaku <b>1 jam</b>. Kalau Anda tidak meminta ini, abaikan saja email ini &mdash; kata sandi Anda tidak akan berubah.
          </p>
          <p style="font-size:12px;color:#8A93A8;word-break:break-all">Kalau tombol tidak bisa diklik, salin link ini:<br>${esc(link)}</p>
        </div>
      `,
      });
    } catch (mailErr) {
      console.error("[forgot-password] Email gagal dikirim:", mailErr);
    }

    res.json(jawabanNetral);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// ============================================================================
// RESET PASSWORD - tukar token dari email jadi password baru. Semua sesi
// lama dicabut.
// ============================================================================
export async function resetPassword(req: Request, res: Response) {
  try {
    const { token, password } = req.body as { token: string; password: string };
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      res.status(400).json({ error: "Link sudah kedaluwarsa atau tidak berlaku. Silakan minta link baru." });
      return;
    }

    // Tandai token terpakai DULU (dengan syarat belum terpakai) supaya link
    // yang sama nggak bisa dipakai dua kali secara bersamaan.
    const claimed = await prisma.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) {
      res.status(400).json({ error: "Link sudah kedaluwarsa atau tidak berlaku. Silakan minta link baru." });
      return;
    }

    await prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: await hashPassword(password), failedLoginCount: 0, lockedUntil: null },
    });
    await revokeAllSessions(record.userId);

    res.json({ message: "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

async function kirimEmailVerifikasi(userId: string, email: string, nama: string | null) {
  const tokenAsli = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(tokenAsli).digest("hex");
  await prisma.emailVerificationToken.create({
    data: { userId, tokenHash, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  });

  const link = `${appUrl()}/verify-email?token=${tokenAsli}`;
  await sendMail({
    to: email,
    subject: "Verifikasi Email Anda - Sistem Data Internal",
    text: `Halo ${nama || ""},\n\nKlik link berikut untuk memverifikasi email Anda:\n${link}\n\nLink berlaku 24 jam.`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:520px;line-height:1.6;color:#1B2A4A">
        <p>Halo ${esc(nama)},</p>
        <p>Terima kasih sudah mendaftar. Klik tombol di bawah untuk memverifikasi alamat email Anda.</p>
        <p style="margin:24px 0">
          <a href="${esc(link)}" style="background:#1B2A4A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:2px;display:inline-block;font-weight:500">
            Verifikasi Email
          </a>
        </p>
        <p style="font-size:13px;color:#5B6B7D">
          Link berlaku <b>24 jam</b>. Setelah email terverifikasi, akun Anda masih perlu disetujui admin sebelum bisa digunakan.
        </p>
        <p style="font-size:12px;color:#8A93A8;word-break:break-all">Kalau tombol tidak bisa diklik, salin link ini:<br>${esc(link)}</p>
      </div>
    `,
  });
}

export async function verifyEmail(req: Request, res: Response) {
  try {
    const { token } = req.body as { token: string };
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const record = await prisma.emailVerificationToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      res.status(400).json({ error: "Link verifikasi sudah kedaluwarsa atau tidak berlaku. Silakan minta kirim ulang." });
      return;
    }

    await prisma.user.update({ where: { id: record.userId }, data: { emailVerified: true } });
    await prisma.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });

    res.json({ message: "Email berhasil diverifikasi! Akun Anda sekarang menunggu persetujuan admin." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function resendVerification(req: Request, res: Response) {
  try {
    const { email } = req.body as { email: string };
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const jawabanNetral = { message: "Kalau email tersebut terdaftar dan belum terverifikasi, kami sudah mengirim ulang link verifikasi." };

    if (!user || user.emailVerified) {
      res.json(jawabanNetral);
      return;
    }
    try {
      await kirimEmailVerifikasi(user.id, user.email, user.name);
    } catch (mailErr) {
      console.error("[resend-verification] Email gagal dikirim:", mailErr);
    }
    res.json(jawabanNetral);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// ============================================================================
// PROFIL - user yang sedang login.
// ID Karyawan TIDAK bisa diubah sendiri: ID itu menentukan data karyawan
// mana yang boleh dilihat akun Staff. Hanya Super Admin yang bisa mengubahnya
// (Manajemen Pengguna).
// ============================================================================
export async function updateProfile(req: AuthenticatedRequest, res: Response) {
  try {
    const { name } = req.body as { name: string };
    const updated = await prisma.user.update({ where: { id: req.user!.id }, data: { name: name.trim() } });
    res.json({ message: "Profil berhasil diperbarui.", user: publicUser(updated) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Ganti password: wajib password lama. Semua sesi lain dicabut; sesi di
// browser ini langsung diganti yang baru supaya user nggak perlu login ulang.
export async function changePassword(req: AuthenticatedRequest, res: Response) {
  try {
    const { passwordLama, passwordBaru } = req.body as { passwordLama: string; passwordBaru: string };
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      res.status(401).json({ error: "Sesi tidak valid, silakan login ulang." });
      return;
    }

    const cocok = user.passwordHash ? await bcrypt.compare(passwordLama, user.passwordHash) : false;
    if (!cocok) {
      res.status(401).json({ error: "Kata sandi lama salah." });
      return;
    }

    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(passwordBaru) } });
    await revokeAllSessions(user.id);

    const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    await startSession(req, res, user.id, false);
    res.json({ message: "Kata sandi berhasil diubah. Sesi di perangkat lain sudah dikeluarkan.", token: signAccessToken(fresh), expiresIn: ACCESS_TOKEN_TTL_SECONDS });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// ============================================================================
// 2FA dari Pengaturan Akun (user sudah login)
// ============================================================================
async function sesiBaru(req: AuthenticatedRequest, res: Response, userId: string) {
  // Keamanan akun berubah -> sesi di perangkat lain dicabut, browser ini
  // langsung dapat sesi baru.
  await revokeAllSessions(userId);
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  await startSession(req, res, userId, false);
  return signAccessToken(fresh);
}

export async function mfaStatus(req: AuthenticatedRequest, res: Response) {
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    res.json({
      available: TWO_FACTOR_ENABLED,
      enabled: user.totpEnabled,
      required: mfaRequiredFor(user.role),
      recoveryCodesLeft: user.totpEnabled ? await recoveryCodesLeft(user.id) : 0,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function mfaSetup(req: AuthenticatedRequest, res: Response) {
  try {
    if (!TWO_FACTOR_ENABLED) {
      res.status(403).json({ error: "Verifikasi 2 langkah dimatikan di versi demo." });
      return;
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (user.totpEnabled) {
      res.status(409).json({ error: "Verifikasi 2 langkah sudah aktif." });
      return;
    }
    res.json(await beginEnrollment(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

export async function mfaEnable(req: AuthenticatedRequest, res: Response) {
  try {
    if (!TWO_FACTOR_ENABLED) {
      res.status(403).json({ error: "Verifikasi 2 langkah dimatikan di versi demo." });
      return;
    }
    const { code } = req.body as { code: string };
    const codes = await confirmEnrollment(req.user!.id, code);
    if (!codes) {
      res.status(400).json({ error: "Kode salah. Pastikan jam di HP sudah otomatis, lalu masukkan kode yang sedang tampil." });
      return;
    }
    const token = await sesiBaru(req, res, req.user!.id);
    res.json({ message: "Verifikasi 2 langkah aktif.", recoveryCodes: codes, token, expiresIn: ACCESS_TOKEN_TTL_SECONDS });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Matikan 2FA: wajib password + kode. Tidak boleh untuk peran yang wajib.
export async function mfaDisable(req: AuthenticatedRequest, res: Response) {
  try {
    const { password, code } = req.body as { password: string; code: string };
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (mfaRequiredFor(user.role)) {
      res.status(403).json({ error: "Peran Anda wajib memakai verifikasi 2 langkah." });
      return;
    }
    if (!user.totpEnabled) {
      res.status(409).json({ error: "Verifikasi 2 langkah memang belum aktif." });
      return;
    }
    const pwOk = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!pwOk || !(await verifySecondFactor(user, code))) {
      res.status(401).json({ error: "Kata sandi atau kode verifikasi salah." });
      return;
    }
    await disableMfa(user.id);
    const token = await sesiBaru(req, res, user.id);
    res.json({ message: "Verifikasi 2 langkah dimatikan.", token, expiresIn: ACCESS_TOKEN_TTL_SECONDS });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}

// Buat ulang kode cadangan (yang lama otomatis tidak berlaku).
export async function mfaRecoveryCodes(req: AuthenticatedRequest, res: Response) {
  try {
    const { code } = req.body as { code: string };
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (!user.totpEnabled) {
      res.status(409).json({ error: "Verifikasi 2 langkah belum aktif." });
      return;
    }
    if (!(await verifySecondFactor(user, code))) {
      res.status(401).json({ error: "Kode verifikasi salah atau sudah dipakai." });
      return;
    }
    res.json({ recoveryCodes: await regenerateRecoveryCodes(user.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Terjadi kesalahan di server." });
  }
}
