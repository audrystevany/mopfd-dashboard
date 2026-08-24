import { z } from "zod";

export const employeeSchema = z.object({
  employeeId: z.string().optional(),

  nik: z
    .string()
    .trim()
    .min(1, "NIK wajib diisi"),

  fullName: z
    .string()
    .trim()
    .min(1, "Nama wajib diisi"),

  birthDate: z
    .string()
    .min(1, "Tanggal lahir wajib diisi"),

  phone: z
    .string()
    .trim()
    .min(1, "Nomor HP wajib diisi"),

  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .optional()
    .nullable()
    .or(z.literal("")),

  address: z
    .string()
    .optional()
    .nullable()
    .or(z.literal("")),

  emergencyContactPhone: z
    .string()
    .optional()
    .nullable()
    .or(z.literal("")),

  role: z
    .string()
    .optional()
    .nullable()
    .or(z.literal("")),

  project: z
    .string()
    .optional()
    .nullable()
    .or(z.literal("")),

  employeeType: z
    .string()
    .optional()
    .nullable()
    .or(z.literal("")),

  basicSalary: z
    .number()
    .finite()
    .optional()
    .nullable(),

  dailyRate: z
    .number()
    .finite()
    .optional()
    .nullable(),

  standbyRate: z
    .number()
    .finite()
    .optional()
    .nullable(),

  overtimeRate: z
    .number()
    .finite()
    .optional()
    .nullable(),

  allowance: z
    .number()
    .finite()
    .optional()
    .nullable(),
});