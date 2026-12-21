import crypto from "crypto";
import { env } from "./env";

// ============================================================================
// TOTP (RFC 6238) - kode 6 digit yang berganti tiap 30 detik, kompatibel
// dengan Google Authenticator, Microsoft Authenticator, Authy, dll.
//
// Rahasia per user disimpan TERENKRIPSI (AES-256-GCM). Kalau database bocor
// tanpa file .env, rahasianya nggak bisa dipakai bikin kode.
// ============================================================================

const STEP_SECONDS = 30;
const DIGITS = 6;
// Toleransi jam HP yang sedikit meleset: kode 1 langkah sebelum/sesudah
// (±30 detik) masih diterima.
const WINDOW = 1;
export const TOTP_ISSUER = "IKAGI";

// ---------------------------------------------------------------------------
// Base32 (format rahasia yang dipakai aplikasi authenticator)
// ---------------------------------------------------------------------------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateSecret(): string {
  return base32Encode(crypto.randomBytes(20)); // 160 bit, sesuai rekomendasi RFC 4226
}

function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", secret).update(msg).digest();
  const offset = h[h.length - 1] & 0x0f;
  const bin = ((h[offset] & 0x7f) << 24) | (h[offset + 1] << 16) | (h[offset + 2] << 8) | h[offset + 3];
  return String(bin % 10 ** DIGITS).padStart(DIGITS, "0");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

// Kembalikan langkah waktu kode yang cocok, atau null. Kode dengan langkah
// <= lastStep ditolak (kode yang sama nggak bisa dipakai dua kali).
export function verifyTotp(secretB32: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const secret = base32Decode(secretB32);
  const step = currentStep(now);
  for (let d = -WINDOW; d <= WINDOW; d++) {
    const s = step + d;
    if (lastStep !== null && s <= lastStep) continue;
    const expected = hotp(secret, s);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return s;
  }
  return null;
}

// Untuk test otomatis / debugging.
export function totpAt(secretB32: string, now = Date.now()): string {
  return hotp(base32Decode(secretB32), currentStep(now));
}

export function otpauthUri(account: string, secretB32: string): string {
  const label = encodeURIComponent(`${TOTP_ISSUER}:${account}`);
  const params = new URLSearchParams({
    secret: secretB32,
    issuer: TOTP_ISSUER,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Enkripsi rahasia di database (AES-256-GCM)
// ---------------------------------------------------------------------------
let warned = false;
function key(): Buffer {
  if (env.TOTP_ENC_KEY) return crypto.createHash("sha256").update(env.TOTP_ENC_KEY).digest();
  // Hanya development (production wajib TOTP_ENC_KEY - dicek di lib/env.ts).
  if (!warned) {
    console.warn("[2FA] TOTP_ENC_KEY belum diisi - memakai kunci turunan JWT_SECRET (HANYA untuk development).");
    warned = true;
  }
  return Buffer.from(crypto.hkdfSync("sha256", env.JWT_SECRET, "mopfd", "totp-encryption", 32));
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string {
  const [v, iv, tag, data] = stored.split(":");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("format rahasia 2FA tidak dikenal");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}
