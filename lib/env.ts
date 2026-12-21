// ============================================================================
// Validasi environment variable SAAT START. Kalau ada yang kosong / salah
// format, server LANGSUNG BERHENTI dengan pesan jelas - lebih baik gagal start
// daripada jalan dengan setelan yang nggak aman (mis. secret lemah).
//
// Modul ini di-import paling awal (lewat middleware/authMiddleware & server.ts),
// jadi semua kode lain cukup pakai `env.X`, bukan process.env.X.
// ============================================================================
import "dotenv/config";
import { z } from "zod";

// Hasil build (dist/server.cjs, dijalankan PM2 / npm start) SELALU dianggap
// production walaupun NODE_ENV lupa diisi. `npm run dev` (tsx server.ts)
// tetap development. Dicek DI SINI (bukan di server.ts) karena modul ini
// dievaluasi lebih dulu daripada isi server.ts.
const RUNNING_BUILD = /[\\/]dist[\\/]server\.cjs$/.test(process.argv[1] || "");
if (RUNNING_BUILD && !process.env.NODE_ENV) process.env.NODE_ENV = "production";

const unquote = (v: unknown) => (typeof v === "string" ? v.trim().replace(/^"(.*)"$/, "$1") : v);
const emptyToUndef = (v: unknown) => {
  const u = unquote(v);
  return u === "" ? undefined : u;
};
const optStr = z.preprocess(emptyToUndef, z.string().optional());

const pgUrl = z.preprocess(
  unquote,
  z
    .string({ error: "wajib diisi" })
    .min(1, "wajib diisi")
    .refine((v) => /^postgres(ql)?:\/\/[^@]+@[^/]+\/[^?]+/.test(v), "harus berformat postgresql://USER:PASSWORD@HOST:PORT/NAMA_DB")
);

const origin = z.string().refine((v) => {
  try {
    const u = new URL(v);
    return (u.protocol === "http:" || u.protocol === "https:") && u.origin === v.replace(/\/$/, "");
  } catch {
    return false;
  }
}, "tiap origin harus seperti https://dashboard.contoh.co.id (tanpa path, tanpa * )");

const schema = z
  .object({
    NODE_ENV: z.preprocess(emptyToUndef, z.enum(["development", "production", "test"]).default("development")),
    PORT: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(65535).default(80)),
    // Alamat yang didengarkan server. Kosong = 0.0.0.0 di production (bisa
    // diakses dari jaringan) / 127.0.0.1 di development. Isi 127.0.0.1 kalau
    // server di belakang reverse proxy / tunnel di mesin yang sama.
    HOST: z.preprocess(emptyToUndef, z.string().regex(/^[0-9a-fA-F.:]+$/, "harus alamat IP, mis. 127.0.0.1 atau 0.0.0.0").optional()),

    DATABASE_URL: pgUrl,
    DIRECT_URL: z.preprocess(emptyToUndef, pgUrl.optional()),

    JWT_SECRET: z.preprocess(
      unquote,
      z
        .string({ error: "wajib diisi" })
        .min(32, "minimal 32 karakter acak")
        .refine((v) => !/GANTI|CHANGE_ME|ganti-secret|secret-ini|your[-_]?secret/i.test(v), "masih berisi nilai contoh - ganti dengan string acak")
        .refine((v) => new Set(v).size >= 10, "terlalu mudah ditebak (karakternya kurang bervariasi)")
    ),

    // Kunci enkripsi rahasia Google Authenticator di database. WAJIB di
    // production. JANGAN diganti setelah ada user yang memasang 2FA (semua
    // 2FA jadi tidak terbaca & harus dipasang ulang).
    TOTP_ENC_KEY: z.preprocess(
      emptyToUndef,
      z
        .string()
        .min(32, "minimal 32 karakter acak")
        .refine((v) => !/GANTI/i.test(v), "masih berisi nilai contoh - ganti dengan string acak")
        .optional()
    ),

    // Lihat penjelasan di .env.example. "true" SENGAJA ditolak: artinya
    // percaya header X-Forwarded-For dari siapa saja -> IP bisa dipalsukan
    // dan pembatas percobaan login bisa diakali.
    TRUST_PROXY: z.preprocess(
      emptyToUndef,
      z
        .string()
        .refine((v) => v.toLowerCase() !== "true", "jangan 'true' - pakai 'loopback', jumlah proxy (mis. 1), atau alamat IP proxy")
        .refine(
          (v) => /^(false|loopback|\d{1,2}|[0-9a-fA-F.:/]+(\s*,\s*[0-9a-fA-F.:/]+)*)$/i.test(v),
          "nilai yang valid: false, loopback, angka (mis. 1), atau daftar IP proxy dipisah koma"
        )
        .optional()
    ),

    // Origin LAIN yang boleh memanggil API/realtime (pisah koma). Kosong =
    // hanya origin yang sama (frontend disajikan server ini sendiri).
    ALLOWED_ORIGINS: z.preprocess(
      (v) => {
        const u = emptyToUndef(v);
        return typeof u === "string" ? u.split(",").map((s) => s.trim()).filter(Boolean) : [];
      },
      z.array(origin)
    ),
    APP_ORIGIN: optStr, // nama lama ALLOWED_ORIGINS - masih diterima

    APP_URL: z.preprocess(emptyToUndef, z.url({ error: "harus URL lengkap, mis. https://dashboard.contoh.co.id" }).optional()),

    // auto = cookie Secure kalau request lewat HTTPS. true = selalu (wajib
    // kalau sudah pakai HTTPS di depan proxy). false = jangan (hanya HTTP).
    COOKIE_SECURE: z.preprocess(emptyToUndef, z.enum(["auto", "true", "false"]).default("auto")),

    SMTP_HOST: optStr,
    SMTP_PORT: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(65535).default(587)),
    SMTP_USER: optStr,
    SMTP_PASS: optStr,
    SMTP_FROM: optStr,

    DISABLE_HMR: optStr,
  })
  .superRefine((e, ctx) => {
    if (e.SMTP_HOST && (!e.SMTP_USER || !e.SMTP_PASS)) {
      ctx.addIssue({ code: "custom", path: ["SMTP_USER"], message: "SMTP_HOST diisi, jadi SMTP_USER dan SMTP_PASS juga wajib" });
    }
    if (e.SMTP_PASS && /GANTI/i.test(e.SMTP_PASS)) {
      ctx.addIssue({ code: "custom", path: ["SMTP_PASS"], message: "masih berisi nilai contoh" });
    }
    if (e.NODE_ENV === "production") {
      // Aplikasi production TIDAK BOLEH konek pakai superuser postgres.
      const user = decodeURIComponent((e.DATABASE_URL.match(/^postgres(?:ql)?:\/\/([^:@]+)/) || [])[1] || "");
      if (user === "postgres") {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message: "di production jangan pakai user 'postgres' (superuser) - pakai mopfd_app (lihat docs/DATABASE.md)",
        });
      }
      if (!e.TOTP_ENC_KEY) {
        ctx.addIssue({ code: "custom", path: ["TOTP_ENC_KEY"], message: "wajib di production (kunci enkripsi Google Authenticator)" });
      }
      if (e.TOTP_ENC_KEY && e.TOTP_ENC_KEY === e.JWT_SECRET) {
        ctx.addIssue({ code: "custom", path: ["TOTP_ENC_KEY"], message: "harus BEDA dengan JWT_SECRET" });
      }
      if (e.SMTP_HOST && !e.APP_URL) {
        ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "wajib di production (dipakai untuk link di email)" });
      }
    }
  });

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(env)"}: ${i.message}`);
    // Pesan sengaja TIDAK menampilkan nilai env (bisa berisi rahasia).
    console.error(
      "\n[KONFIGURASI SALAH] Server tidak dijalankan karena file .env bermasalah:\n" +
        lines.join("\n") +
        "\n\nLihat .env.example untuk contoh isi yang benar.\n"
    );
    process.exit(1);
  }
  const e = parsed.data;
  // Gabungkan nama lama APP_ORIGIN ke ALLOWED_ORIGINS.
  const legacy = (e.APP_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
  const bad = legacy.filter((o) => !origin.safeParse(o).success);
  if (bad.length) {
    console.error("\n[KONFIGURASI SALAH] APP_ORIGIN berisi origin tidak valid. Pindahkan ke ALLOWED_ORIGINS dengan format https://domain.\n");
    process.exit(1);
  }
  return { ...e, ALLOWED_ORIGINS: [...new Set([...e.ALLOWED_ORIGINS, ...legacy])] };
}

export const env = load();
export const IS_PRODUCTION = env.NODE_ENV === "production";

// Nilai untuk app.set('trust proxy', ...).
export function trustProxySetting(): boolean | number | string {
  const v = env.TRUST_PROXY;
  if (!v || v.toLowerCase() === "false") return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v; // 'loopback' atau daftar IP
}
