import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { env } from "../lib/env";

// Secret JWT sudah divalidasi saat start (lib/env.ts): wajib ada, minimal
// 32 karakter, bukan placeholder.
export const JWT_SECRET: string = env.JWT_SECRET;

// Access token berumur pendek. Sesi panjang ditangani refresh token (cookie
// httpOnly) di controllers/authController.ts.
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export function signAccessToken(user: { id: string; tokenVersion: number }) {
  return jwt.sign({ sub: user.id, tv: user.tokenVersion, typ: "access" }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

// Verifikasi token + ambil user TERBARU dari database. Dipakai REST API
// (authenticateToken) DAN koneksi realtime (Socket.IO), biar aturannya sama:
// token harus valid, user masih ada, akunnya masih aktif, dan token belum
// dicabut (tokenVersion sama dengan di database).
export async function verifyUserToken(token: string) {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] }) as {
    sub?: string;
    tv?: number;
    typ?: string;
  };
  if (!decoded.sub || decoded.typ !== "access") return null;
  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, email: true, name: true, role: true, isActive: true, employeeId: true, tokenVersion: true },
  });
  if (!user || !user.isActive) return null;
  // Token yang terbit SEBELUM logout-semua / ganti password / ganti role /
  // dinonaktifkan langsung ditolak walaupun belum kedaluwarsa.
  if ((decoded.tv ?? -1) !== user.tokenVersion) return null;
  return user;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name?: string | null;
    role: string;
    employeeId?: string | null;
  };
}

export async function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized: Missing or invalid token" });
      return;
    }

    const user = await verifyUserToken(authHeader.substring(7));
    if (!user) {
      res.status(401).json({ error: "Unauthorized: User not found, inactive, or session revoked" });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      employeeId: user.employeeId,
    };

    next();
  } catch {
    // Token kedaluwarsa/rusak - normal terjadi tiap 15 menit, frontend akan
    // minta token baru lewat /api/auth/refresh. Nggak perlu dicatat di log.
    res.status(401).json({ error: "Unauthorized: Invalid or expired token" });
  }
}

// KHUSUS Super Admin - TIDAK ada pengecualian implisit apa pun.
// Dipakai buat endpoint paling sensitif: RBAC & manajemen user.
export function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (req.user.role !== "Super Admin") {
    res.status(403).json({ error: "Forbidden: Super Admin only" });
    return;
  }
  next();
}

// Sekadar wajib login.
export const requireAuth = authenticateToken;

// Hanya peran yang disebut (Super Admin selalu lolos). Bisa dipanggil
// requireRole(["Admin"]) atau requireRole("Admin", "HR & Payroll Mgr").
export function requireRole(...args: (string | string[])[]) {
  const allowedRoles = args.flat();
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (!allowedRoles.includes(req.user.role) && req.user.role !== "Super Admin") {
      res.status(403).json({ error: "Forbidden: Insufficient permissions" });
      return;
    }
    next();
  };
}

// Hak TULIS data operasional: Super Admin & Admin.
export const requireWrite = requireRole("Super Admin", "Admin");
