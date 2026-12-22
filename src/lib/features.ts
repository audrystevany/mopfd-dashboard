// ============================================================================
// Saklar fitur - dipakai backend & frontend sekaligus.
//
// KHUSUS BRANCH demo-vercel: verifikasi 2 langkah (Google Authenticator)
// DIMATIKAN supaya demo bisa langsung login pakai password saja.
// Branch main tetap memakai 2FA (wajib untuk Super Admin, Admin, HR).
// JANGAN merge branch demo-vercel ke main.
// ============================================================================
export const TWO_FACTOR_ENABLED = false;
