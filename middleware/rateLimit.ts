import type { Request, Response } from "express";
import { rateLimit, ipKeyGenerator, type Options } from "express-rate-limit";

// ============================================================================
// Pembatas frekuensi request (express-rate-limit, disimpan di memori server).
//
// Hitungan di memori -> ke-reset saat server restart & nggak dibagi antar
// beberapa instance. Untuk satu server kantor (PM2 instances: 1) cukup;
// penguncian akun yang PERMANEN (5x salah password) disimpan di database,
// lihat controllers/authController.ts.
//
// IP yang dipakai = req.ip. Supaya itu IP asli pengunjung (bukan IP router /
// proxy), setelan `trust proxy` harus benar - lihat TRUST_PROXY di .env.example.
// ============================================================================

const MENIT = 60 * 1000;

// IPv6 dikelompokkan per /56 (satu pelanggan biasanya dapat satu blok),
// supaya penyerang nggak bisa ganti-ganti alamat dalam bloknya sendiri.
const ipKey = (req: Request) => ipKeyGenerator(req.ip || req.socket.remoteAddress || "unknown");

function limiter(name: string, opts: Partial<Options> & { pesan: string }) {
  const { pesan, ...rest } = opts;
  return rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: ipKey,
    identifier: name,
    handler: (req: Request, res: Response) => {
      const reset = (req as any).rateLimit?.resetTime as Date | undefined;
      const menit = reset ? Math.max(1, Math.ceil((reset.getTime() - Date.now()) / MENIT)) : 15;
      res.status(429).json({ error: `${pesan} Coba lagi dalam ${menit} menit.` });
    },
    ...rest,
  });
}

// Semua /api: batas longgar, cuma buat meredam banjir request / scraping.
// (Saat app dibuka, browser memanggil ~20 endpoint sekaligus.)
export const apiLimiter = limiter("api", {
  windowMs: 15 * MENIT,
  limit: 1500,
  pesan: "Terlalu banyak permintaan dari alamat Anda.",
  skip: (req) => req.path === "/health",
});

// Login per IP: yang dihitung cuma percobaan GAGAL (login sukses nggak
// menghabiskan jatah) - 10 kali gagal per 15 menit per IP. Sengaja sedikit
// lebih longgar dari batas per akun, karena satu kantor bisa keluar lewat
// satu IP yang sama.
export const loginLimiterPerIp = limiter("login-ip", {
  windowMs: 15 * MENIT,
  limit: 10,
  skipSuccessfulRequests: true,
  pesan: "Terlalu banyak percobaan masuk yang gagal dari alamat ini.",
});

// Login per akun (username/email yang dicoba, termasuk yang nggak
// terdaftar): 5 kali gagal per 15 menit. Akun yang terdaftar juga dikunci
// di database setelah 5 kali gagal.
export const loginLimiterPerAccount = limiter("login-akun", {
  windowMs: 15 * MENIT,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => String(req.body?.username || "").trim().toLowerCase() || ipKey(req),
  pesan: "Terlalu banyak percobaan masuk untuk akun ini.",
});

// Endpoint yang MENGIRIM EMAIL (daftar, lupa password, kirim ulang
// verifikasi): 5 per 15 menit per IP...
export const emailLimiterPerIp = limiter("email-ip", {
  windowMs: 15 * MENIT,
  limit: 5,
  pesan: "Terlalu banyak permintaan email dari alamat ini.",
});

// ...dan 3 per jam per alamat email tujuan (biar inbox orang nggak dispam).
export const emailLimiterPerAddress = limiter("email-addr", {
  windowMs: 60 * MENIT,
  limit: 3,
  keyGenerator: (req) => String(req.body?.email || "").trim().toLowerCase() || ipKey(req),
  pesan: "Terlalu banyak email dikirim ke alamat ini.",
});

// Tukar token dari email (reset password, verifikasi email).
export const tokenLimiter = limiter("token", {
  windowMs: 15 * MENIT,
  limit: 10,
  pesan: "Terlalu banyak percobaan.",
});

// Perpanjangan sesi (refresh token). Normalnya cuma tiap ~15 menit per tab.
export const refreshLimiter = limiter("refresh", {
  windowMs: 15 * MENIT,
  limit: 120,
  pesan: "Terlalu banyak permintaan sesi.",
});

// Langkah ke-2 login & pengaturan 2FA. Kode 6 digit = 1 juta kemungkinan;
// batas per IP ini + kunci akun 5x salah membuat tebak-tebakan mustahil.
export const mfaLimiter = limiter("mfa", {
  windowMs: 15 * MENIT,
  limit: 20,
  pesan: "Terlalu banyak percobaan kode verifikasi.",
});
