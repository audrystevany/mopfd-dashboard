import type { Request, Response, NextFunction, RequestHandler } from "express";
import helmet from "helmet";
import { env, IS_PRODUCTION } from "../lib/env";

// ============================================================================
// Header keamanan (helmet) + CORS.
// ============================================================================

// Sudah pakai HTTPS (lewat reverse proxy / tunnel)? Ditandai COOKIE_SECURE=true.
// HSTS & upgrade-insecure-requests HANYA dinyalakan kalau begitu - kalau
// server masih diakses lewat http://, dua header itu bikin browser menolak
// membuka aplikasinya.
const HTTPS = env.COOKIE_SECURE === "true";

export function securityHeaders(): RequestHandler {
  return helmet({
    // Content-Security-Policy: browser cuma boleh memuat skrip dari server ini
    // sendiri. Kalaupun ada celah XSS, skrip dari domain luar / skrip inline
    // yang disisipkan penyerang nggak akan dijalankan.
    //
    // Hanya di production: dev server Vite menyuntik skrip inline (HMR).
    contentSecurityPolicy: IS_PRODUCTION
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            // 'unsafe-inline' untuk style: React memakai atribut style=""
            // dan halaman login/cetak memakai tag <style>. Ini tidak bisa
            // dipakai menjalankan skrip.
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
            imgSrc: ["'self'", "data:", "blob:"],
            // 'self' sudah mencakup ws/wss ke host yang sama di browser modern;
            // ditulis eksplisit untuk browser yang lebih lama.
            connectSrc: [
              "'self'",
              (req) => `ws://${(req as Request).headers.host}`,
              (req) => `wss://${(req as Request).headers.host}`,
              ...env.ALLOWED_ORIGINS,
            ],
            workerSrc: ["'self'", "blob:"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'none'"],
            ...(HTTPS ? { upgradeInsecureRequests: [] } : {}),
          },
        }
      : false,
    strictTransportSecurity: HTTPS ? { maxAge: 31536000, includeSubDomains: false } : false,
    xFrameOptions: { action: "deny" },
    referrerPolicy: { policy: "same-origin" },
    // Jendela cetak SP dibuka dengan window.open('') (about:blank, satu
    // origin) - aman dengan same-origin.
    crossOriginOpenerPolicy: { policy: "same-origin" },
  });
}

export function permissionsPolicy(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  next();
}

// CORS: frontend disajikan server ini sendiri (origin sama), jadi secara
// default TIDAK ADA header CORS sama sekali -> browser menolak semua
// pemanggilan API dari situs lain. Header baru dikirim untuk origin yang
// terdaftar di ALLOWED_ORIGINS (tidak pernah "*").
export function cors(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (origin && env.ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type,X-Socket-Id");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  res.append("Vary", "Origin");
  if (req.method === "OPTIONS") {
    res.status(origin && env.ALLOWED_ORIGINS.includes(origin) ? 204 : 403).end();
    return;
  }
  next();
}
