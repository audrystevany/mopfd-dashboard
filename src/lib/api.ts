// ============================================================================
// Helper fetch yang BENERAN ngecek response.ok sebelum dianggap berhasil.
// `fetch()` bawaan browser cuma reject kalau request gagal TOTAL (mati koneksi,
// CORS, dll) - kalau server balikin error response (400/500), fetch() tetap
// dianggap "berhasil" secara Promise dan .catch() nggak pernah kepanggil. Ini
// bikin banyak kegagalan simpan-ke-database ketutupan/silent selama ini.
// Semua pemanggilan API di app ini SEHARUSNYA lewat sini, bukan fetch() langsung.
// ============================================================================

// ID koneksi Socket.IO browser ini, di-set sekali dari SocketContext pas
// koneksi kebentuk. Dikirim di tiap request sebagai header X-Socket-Id supaya
// backend TAHU siapa yang bikin perubahan, lalu event realtime-nya dikirim ke
// SEMUA client KECUALI yang ini. Tanpa ini, perubahan yang kita bikin sendiri
// bakal dipantulkan balik ke kita, bikin state di-set ulang & komponen remount
// (tampilan keliatan "glitch/refresh sendiri" tiap kali nambah data).
let currentSocketId: string | null = null;

export function setApiSocketId(id: string | null) {
  currentSocketId = id;
}

// Token login diambil dari tempat penyimpanan browser. Dipasang di SETIAP
// permintaan sebagai header Authorization, karena backend sekarang menolak
// permintaan tanpa token (401) - ini yang jadi sumber kebenaran hak akses,
// bukan lagi role yang dikirim dari sisi client.
function getToken(): string | null {
  return window.localStorage.getItem('token') || window.sessionStorage.getItem('token');
}

function withSocketHeader(headers: Record<string, string> = {}): Record<string, string> {
  const hasil: Record<string, string> = { ...headers };
  const token = getToken();
  if (token) hasil['Authorization'] = `Bearer ${token}`;
  if (currentSocketId) hasil['X-Socket-Id'] = currentSocketId;
  return hasil;
}

async function request<T = any>(url: string, options?: RequestInit): Promise<T> {
  // Header Authorization ditambahkan di sini supaya SEMUA metode (termasuk GET)
  // ikut membawa token - bukan cuma POST/PUT/DELETE.
  const res = await fetch(url, {
    ...options,
    headers: withSocketHeader((options?.headers as Record<string, string>) || {}),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error || JSON.stringify(body);
    } catch {
      detail = res.statusText;
    }
    throw new Error(`${options?.method || 'GET'} ${url} gagal (${res.status}): ${detail}`);
  }
  // Beberapa endpoint (DELETE) balikin body kosong - json() bakal error kalau dipaksa parse
  const text = await res.text();
  return text ? JSON.parse(text) : (undefined as any);
}

export const api = {
  get: <T = any>(url: string) => request<T>(url),
  post: <T = any>(url: string, body: any) =>
    request<T>(url, {
      method: 'POST',
      headers: withSocketHeader({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    }),
  put: <T = any>(url: string, body: any) =>
    request<T>(url, {
      method: 'PUT',
      headers: withSocketHeader({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    }),
  delete: <T = any>(url: string) => request<T>(url, { method: 'DELETE', headers: withSocketHeader() }),
};