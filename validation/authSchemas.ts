import { z } from "zod";
import { email, reqStr } from "./common";
import { ROLES } from "../src/lib/rbacMatrix";

// Password: minimal 8, maksimal 72 byte (batas bcrypt - lebih dari itu
// diam-diam dipotong bcrypt, jadi ditolak saja).
const newPassword = z
  .string()
  .min(8, "kata sandi minimal 8 karakter")
  .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "kata sandi maksimal 72 karakter");
const anyPassword = z.string().min(1, "wajib diisi").max(200);
const empIdOpt = z
  .string()
  .trim()
  .max(50)
  .regex(/^[\w\-./]*$/, "ID karyawan tidak valid")
  .nullable()
  .optional();
const token = z.string().regex(/^[a-f0-9]{64}$/i, "token tidak valid");

export const loginSchema = z
  .object({
    username: reqStr(200),
    password: anyPassword,
    remember: z.boolean().optional(),
  })
  .strict();

export const signupSchema = z
  .object({
    name: reqStr(100),
    email,
    password: newPassword,
    employeeId: empIdOpt,
  })
  .strict();

export const registerSchema = z
  .object({
    email,
    password: newPassword,
    name: z.string().trim().max(100).nullable().optional(),
    employeeId: empIdOpt,
    role: z.enum(ROLES as [string, ...string[]]).optional(),
  })
  .strict();

export const emailOnlySchema = z.object({ email }).strict();
export const resetPasswordSchema = z.object({ token, password: newPassword }).strict();
export const verifyEmailSchema = z.object({ token }).strict();
export const updateProfileSchema = z.object({ name: reqStr(100) }).strict();
export const changePasswordSchema = z
  .object({ passwordLama: anyPassword, passwordBaru: newPassword })
  .strict()
  .refine((v) => v.passwordLama !== v.passwordBaru, { message: "kata sandi baru harus berbeda", path: ["passwordBaru"] });

// ---------------------------------------------------------------------------
// Verifikasi 2 langkah
// ---------------------------------------------------------------------------
const mfaToken = z.string().min(20).max(2000);
// Kode 6 digit dari aplikasi ("123456" / "123 456") atau kode cadangan
// ("abcde-fghjk").
const mfaCode = z
  .string()
  .trim()
  .min(6, "kode wajib diisi")
  .max(20)
  .regex(/^[A-Za-z0-9\s-]+$/, "kode tidak valid");
const totpCode = z
  .string()
  .trim()
  .regex(/^\d{3}\s?\d{3}$/, "masukkan 6 digit kode dari aplikasi");

export const loginMfaSchema = z.object({ mfaToken, code: mfaCode }).strict();
export const loginMfaSetupStartSchema = z.object({ mfaToken }).strict();
export const loginMfaSetupConfirmSchema = z.object({ mfaToken, code: totpCode }).strict();
export const mfaEnableSchema = z.object({ code: totpCode }).strict();
export const mfaDisableSchema = z.object({ password: anyPassword, code: mfaCode }).strict();
export const mfaCodeSchema = z.object({ code: mfaCode }).strict();
