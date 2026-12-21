// ============================================================================
// Sesi login di browser.
//
// - Access token (15 menit) disimpan DI MEMORI saja - tidak di localStorage /
//   sessionStorage, jadi script jahat (XSS) nggak bisa mencurinya dari
//   penyimpanan browser.
// - Sesi panjang dipegang refresh token di cookie httpOnly yang dikelola
//   server; JavaScript nggak bisa membacanya. Token baru diminta lewat
//   POST /api/auth/refresh (saat app dibuka & saat token kedaluwarsa).
// ============================================================================

export interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
  employeeId?: string | null;
  role: string;
}

let accessToken: string | null = null;
let refreshing: Promise<{ token: string; user: SessionUser } | null> | null = null;
const expiredListeners = new Set<() => void>();

// Bersihkan sisa versi lama (token dulu disimpan di storage browser).
for (const store of [window.localStorage, window.sessionStorage]) {
  try {
    store.removeItem('token');
    store.removeItem('authUser');
  } catch {
    /* storage diblokir - abaikan */
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

// Dipanggil saat sesi benar-benar habis (refresh gagal) - App kembali ke login.
export function onSessionExpired(fn: () => void): () => void {
  expiredListeners.add(fn);
  return () => expiredListeners.delete(fn);
}

function notifyExpired() {
  accessToken = null;
  expiredListeners.forEach((fn) => fn());
}

async function doRefresh(attempt = 0): Promise<{ token: string; user: SessionUser } | null> {
  const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
  // 409 = tab lain barusan memperbarui sesi; browser sudah pegang cookie
  // baru, jadi cukup coba sekali lagi.
  if (res.status === 409 && attempt < 2) {
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 250));
    return doRefresh(attempt + 1);
  }
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data?.token) return null;
  accessToken = data.token;
  return { token: data.token, user: data.user };
}

// Minta access token baru. Beberapa pemanggil bersamaan berbagi SATU request.
// `silent` = jangan lempar user ke halaman login kalau gagal (dipakai saat
// app baru dibuka - belum login itu normal).
export async function refreshAccessToken(opts: { silent?: boolean } = {}) {
  if (!refreshing) {
    refreshing = doRefresh()
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  }
  const result = await refreshing;
  if (!result && !opts.silent) notifyExpired();
  return result;
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    /* tetap keluar di sisi browser walau server nggak terjangkau */
  }
  accessToken = null;
}
