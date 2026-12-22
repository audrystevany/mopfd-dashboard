import crypto from "crypto";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { prisma } from "./prisma";
import { env } from "./env";
import { TWO_FACTOR_ENABLED } from "../src/lib/features";
import { decryptSecret, encryptSecret, generateSecret, otpauthUri, verifyTotp } from "./totp";

// ============================================================================
// Verifikasi 2 langkah (Google Authenticator).
//
// Peran yang WAJIB 2FA (bisa lihat semua data & gaji). Peran lain boleh
// menyalakan sendiri di Pengaturan Akun.
// ============================================================================
export const MFA_REQUIRED_ROLES = ["Super Admin", "Admin", "HR & Payroll Mgr"];
export const mfaRequiredFor = (role: string) => TWO_FACTOR_ENABLED && MFA_REQUIRED_ROLES.includes(role);

const RECOVERY_CODE_COUNT = 10;
const MFA_TICKET_TTL = "5m";

// ---------------------------------------------------------------------------
// Tiket login sementara: password sudah benar, tinggal langkah ke-2.
// Bukan access token (typ beda) -> nggak bisa dipakai memanggil API.
//   purpose "verify" : akun sudah pakai 2FA, tinggal masukkan kode
//   purpose "setup"  : akun WAJIB 2FA tapi belum memasang -> pasang dulu
// ---------------------------------------------------------------------------
export type MfaPurpose = "verify" | "setup";

export function signMfaTicket(user: { id: string; tokenVersion: number }, purpose: MfaPurpose, remember: boolean) {
  return jwt.sign({ sub: user.id, tv: user.tokenVersion, typ: `mfa-${purpose}`, rm: remember ? 1 : 0 }, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: MFA_TICKET_TTL,
  });
}

export async function readMfaTicket(ticket: string, purpose: MfaPurpose) {
  let p: any;
  try {
    p = jwt.verify(ticket, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
  if (p?.typ !== `mfa-${purpose}` || !p.sub) return null;
  const user = await prisma.user.findUnique({ where: { id: p.sub } });
  if (!user || !user.isActive || user.tokenVersion !== p.tv) return null;
  return { user, remember: p.rm === 1 };
}

// ---------------------------------------------------------------------------
// Pendaftaran: buat rahasia baru (disimpan sebagai "pending" sampai user
// berhasil memasukkan kode pertama dari aplikasinya).
// ---------------------------------------------------------------------------
export async function beginEnrollment(user: { id: string; email: string }) {
  const secret = generateSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpPendingSecret: encryptSecret(secret) } });
  const uri = otpauthUri(user.email, secret);
  const qrDataUrl = await QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 1, width: 220 });
  // secret ditampilkan juga (dikelompokkan per 4) untuk yang nggak bisa scan QR.
  return { qrDataUrl, secret: secret.replace(/(.{4})/g, "$1 ").trim() };
}

// Konfirmasi kode pertama -> 2FA aktif. Balikin kode cadangan (tampil SEKALI).
export async function confirmEnrollment(userId: string, code: string): Promise<string[] | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.totpPendingSecret) return null;
  const secret = decryptSecret(user.totpPendingSecret);
  const step = verifyTotp(secret, code.replace(/\s/g, ""), null);
  if (step === null) return null;
  await prisma.user.update({
    where: { id: userId },
    data: { totpEnabled: true, totpSecret: user.totpPendingSecret, totpPendingSecret: null, totpLastStep: step },
  });
  return regenerateRecoveryCodes(userId);
}

export async function disableMfa(userId: string) {
  await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: { totpEnabled: false, totpSecret: null, totpPendingSecret: null, totpLastStep: null },
    }),
  ]);
}

// ---------------------------------------------------------------------------
// Kode cadangan: 10 kode "xxxxx-xxxxx", sekali pakai, disimpan hash-nya saja.
// ---------------------------------------------------------------------------
const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // tanpa 0/o/1/l/i yang mirip
const hashCode = (userId: string, code: string) =>
  crypto.createHash("sha256").update(`${userId}:${code.toLowerCase().replace(/[^a-z0-9]/g, "")}`).digest("hex");

function randomCode(): string {
  const bytes = crypto.randomBytes(10);
  const chars = [...bytes].map((b) => RC_ALPHABET[b % RC_ALPHABET.length]).join("");
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export async function regenerateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, randomCode);
  await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashCode(userId, c) })) }),
  ]);
  return codes;
}

export async function recoveryCodesLeft(userId: string) {
  return prisma.recoveryCode.count({ where: { userId, usedAt: null } });
}

// ---------------------------------------------------------------------------
// Verifikasi langkah ke-2: kode 6 digit dari aplikasi ATAU kode cadangan.
// ---------------------------------------------------------------------------
export async function verifySecondFactor(
  user: { id: string; totpSecret: string | null; totpLastStep: number | null },
  input: string
): Promise<"totp" | "recovery" | null> {
  const code = input.trim();
  if (/^\d{3}\s?\d{3}$/.test(code)) {
    if (!user.totpSecret) return null;
    const step = verifyTotp(decryptSecret(user.totpSecret), code.replace(/\s/g, ""), user.totpLastStep);
    if (step === null) return null;
    // Simpan langkah terpakai (dengan syarat belum ada yang lebih baru) supaya
    // dua request bersamaan dengan kode yang sama nggak sama-sama lolos.
    const r = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return r.count === 1 ? "totp" : null;
  }
  // Kode cadangan
  const r = await prisma.recoveryCode.updateMany({
    where: { userId: user.id, codeHash: hashCode(user.id, code), usedAt: null },
    data: { usedAt: new Date() },
  });
  return r.count === 1 ? "recovery" : null;
}
