import { z } from "zod";
import { ROLES } from "../src/lib/rbacMatrix";

const userId = z.object({ id: z.string().uuid("ID pengguna tidak valid") }).strict();

export const userIdParam = userId;

export const updateUserSchema = z
  .object({
    role: z.enum(ROLES as [string, ...string[]]).optional(),
    isActive: z.boolean().optional(),
    emailVerified: z.boolean().optional(),
    name: z.string().trim().max(100).nullable().optional(),
    employeeId: z.string().trim().max(50).regex(/^[\w\-./]*$/, "ID karyawan tidak valid").nullable().optional(),
    unlock: z.boolean().optional(),
  })
  .strict();

export const resetUserPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "kata sandi minimal 8 karakter")
      .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "kata sandi maksimal 72 karakter"),
  })
  .strict();

export const setUserProjectsSchema = z
  .object({ projects: z.array(z.string().trim().min(1).max(200)).max(100) })
  .strict();

// RBAC: matriks { m1: true, ... } per role.
export const rbacUpsertSchema = z
  .object({
    role: z.enum(ROLES as [string, ...string[]]),
    access: z.record(z.string().regex(/^(all|m\d{1,2})$/, "kunci modul tidak dikenal"), z.boolean()),
  })
  .strict();
