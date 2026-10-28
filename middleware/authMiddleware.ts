import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";

const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name?: string | null;
    role: string;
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
      res.status(401).json({
        error: "Unauthorized: Missing or invalid token",
      });
      return;
    }

    const token = authHeader.substring(7);

    const decoded = jwt.verify(token, JWT_SECRET) as {
      sub?: string;
      email?: string;
      role?: string;
    };

    if (!decoded.sub) {
      res.status(401).json({
        error: "Unauthorized: Invalid token",
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: {
        id: decoded.sub,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });

    if (!user) {
      res.status(401).json({
        error: "Unauthorized: User not found",
      });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    next();
  } catch (error) {
    console.error("Authentication error:", error);

    res.status(401).json({
      error: "Unauthorized: Invalid or expired token",
    });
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

// Sekadar wajib login - dipakai buat endpoint baca yang boleh diakses
// semua peran yang sudah terautentikasi.
export const requireAuth = authenticateToken;

export function requireRole(allowedRoles: string[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (!req.user) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    if (
      !allowedRoles.includes(req.user.role) &&
      req.user.role !== "Super Admin"
    ) {
      res.status(403).json({
        error: "Forbidden: Insufficient permissions",
      });
      return;
    }

    next();
  };
}