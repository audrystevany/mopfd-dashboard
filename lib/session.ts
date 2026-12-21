import crypto from "crypto";
import type { Request, Response } from "express";
import { prisma } from "./prisma";
import { env } from "./env";
import { disconnectUserSockets } from "./socket";

// ============================================================================
// Sesi login = refresh token acak di cookie httpOnly (nggak bisa dibaca
// JavaScript, jadi aman dari pencurian lewat XSS) + access token 15 menit
// yang disimpan frontend DI MEMORI saja.
//
// - Database cuma menyimpan HASH refresh token.
// - Tiap kali dipakai, refresh token DIROTASI (yang lama mati, terbit baru).
//   Kalau token lama dipakai lagi (indikasi dicuri), SEMUA sesi user itu
//   dicabut.
// - Batas sesi MUTLAK: 8 jam, atau 30 hari kalau "Ingat saya" dicentang.
//   Rotasi nggak memperpanjang batas ini.
// ============================================================================

export const REFRESH_COOKIE = "mopfd_rt";
const COOKIE_PATH = "/api/auth";
export const SESSION_HOURS = 8;
export const REMEMBER_DAYS = 30;
// Dua tab yang refresh bersamaan: tab kedua masih bawa token lama yang barusan
// dirotasi tab pertama. Dalam jendela ini dianggap wajar (bukan pencurian) -
// frontend cukup coba lagi, browser sudah memegang cookie baru.
const ROTATION_GRACE_MS = 30_000;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function cookieSecure(req: Request): boolean {
  if (env.COOKIE_SECURE === "true") return true;
  if (env.COOKIE_SECURE === "false") return false;
  return req.secure;
}

function setRefreshCookie(req: Request, res: Response, token: string, rememberMe: boolean, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure(req),
    sameSite: "strict",
    path: COOKIE_PATH,
    // Tanpa "Ingat saya": cookie sesi - hilang saat browser ditutup.
    ...(rememberMe ? { maxAge: Math.max(0, expiresAt.getTime() - Date.now()) } : {}),
  });
}

export function clearRefreshCookie(req: Request, res: Response) {
  res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: cookieSecure(req), sameSite: "strict", path: COOKIE_PATH });
}

// Request ke endpoint cookie (refresh/logout) harus dari origin aplikasi ini
// sendiri. SameSite=Strict sudah mencegah sebagian besar kasus; ini lapis kedua.
export function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // browser lama / request same-origin tanpa header Origin
  try {
    const u = new URL(origin);
    if (u.host === req.headers.host) return true;
    return env.ALLOWED_ORIGINS.includes(u.origin);
  } catch {
    return false;
  }
}

async function issue(req: Request, res: Response, userId: string, rememberMe: boolean, expiresAt: Date) {
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(token),
      rememberMe,
      expiresAt,
      userAgent: (req.headers["user-agent"] || "").slice(0, 300) || null,
    },
  });
  setRefreshCookie(req, res, token, rememberMe, expiresAt);
}

export async function startSession(req: Request, res: Response, userId: string, rememberMe: boolean) {
  const ms = rememberMe ? REMEMBER_DAYS * 24 * 3600 * 1000 : SESSION_HOURS * 3600 * 1000;
  await issue(req, res, userId, rememberMe, new Date(Date.now() + ms));
  // Bersih-bersih token kedaluwarsa milik user ini (biar tabel nggak numpuk).
  await prisma.refreshToken.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
}

export type RotateResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "missing" | "invalid" | "expired" | "retry" | "reused" };

export async function rotateSession(req: Request, res: Response): Promise<RotateResult> {
  const token = readCookie(req, REFRESH_COOKIE);
  if (!token) return { ok: false, reason: "missing" };

  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row) return { ok: false, reason: "invalid" };

  if (row.revokedAt) {
    // Dicabut karena logout / ganti password (bukan rotasi): cukup tolak.
    if (!row.replacedAt) return { ok: false, reason: "invalid" };
    // Baru saja dirotasi oleh tab lain -> suruh coba lagi.
    // Tapi hanya kalau sesi penggantinya masih hidup - kalau sudah dicabut
    // (logout, akun dinonaktifkan, wajib 2FA, dst.) langsung tolak.
    if (Date.now() - row.replacedAt.getTime() < ROTATION_GRACE_MS) {
      const penggantiHidup = await prisma.refreshToken.count({
        where: { userId: row.userId, revokedAt: null, createdAt: { gte: row.replacedAt } },
      });
      return { ok: false, reason: penggantiHidup > 0 ? "retry" : "invalid" };
    }
    // Token hasil rotasi dipakai lagi jauh setelahnya: kemungkinan dicuri
    // (penyerang & pemilik sama-sama pegang token lama) -> cabut semua sesi.
    await revokeAllSessions(row.userId);
    return { ok: false, reason: "reused" };
  }
  if (row.expiresAt <= new Date()) return { ok: false, reason: "expired" };

  // Tandai lama sebagai "dirotasi" - pakai updateMany + syarat revokedAt null
  // supaya dua request bersamaan nggak sama-sama dapat token baru.
  const now = new Date();
  const claimed = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: now, replacedAt: now },
  });
  if (claimed.count === 0) return { ok: false, reason: "retry" };

  await issue(req, res, row.userId, row.rememberMe, row.expiresAt);
  return { ok: true, userId: row.userId };
}

// Logout: cabut sesi di browser ini saja.
export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, REFRESH_COOKIE);
  if (token) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  clearRefreshCookie(req, res);
}

// Cabut SEMUA sesi user (ganti/reset password, dinonaktifkan, ganti role,
// indikasi token dicuri). Access token yang masih beredar ikut mati karena
// tokenVersion naik, dan koneksi realtime-nya diputus.
export async function revokeAllSessions(userId: string) {
  await prisma.$transaction([
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } }),
  ]);
  disconnectUserSockets(userId);
}
