import { z } from "zod";

// Potongan schema yang dipakai berulang di semua endpoint.

// Teks wajib / opsional dengan batas panjang (default 200 karakter).
export const str = (max = 200) => z.string().trim().max(max, `maksimal ${max} karakter`);
export const reqStr = (max = 200) => str(max).min(1, "wajib diisi");
// Opsional: boleh tidak dikirim, null, atau "" (disimpan apa adanya).
export const optStr = (max = 200) => str(max).nullable().optional();

// Tanggal "YYYY-MM-DD" yang benar-benar ada di kalender.
export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "format tanggal harus YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "tanggal tidak valid");
export const optDate = dateStr.nullable().optional();
// Beberapa form mengirim "" untuk tanggal kosong.
export const optDateOrEmpty = z.union([dateStr, z.literal("")]).nullable().optional();

// Waktu ISO lengkap (mis. changedAt).
export const isoDateTime = z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)), "format waktu tidak valid");

// Uang / angka tidak boleh negatif (batas atas wajar: 100 miliar).
export const money = z.number({ error: "harus angka" }).finite().min(0, "tidak boleh negatif").max(100_000_000_000);
export const optMoney = money.nullable().optional();
export const count = (max = 1_000_000) => z.number({ error: "harus angka" }).int("harus bilangan bulat").min(0, "tidak boleh negatif").max(max);

export const email = z.string().trim().toLowerCase().max(200).email("format email tidak valid");
export const optEmailOrEmpty = z.union([email, z.literal("")]).nullable().optional();

// ID yang dipakai di URL (/:id). Beberapa ID memuat nama proyek (spasi &
// tanda baca), jadi cukup dibatasi panjang & tanpa karakter kontrol. Aman
// karena dipakai lewat Prisma (parameterized), bukan disusun jadi SQL/path.
export const idParam = z
  .object({
    id: z
      .string()
      .min(1)
      .max(300)
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "ID tidak valid"),
  })
  .strict();

export const employeeId = z.string().trim().min(1).max(50).regex(/^[\w\-./]+$/, "ID karyawan tidak valid");
