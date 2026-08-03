// ============================================================================
// Helper fetch yang BENERAN ngecek response.ok sebelum dianggap berhasil.
// `fetch()` bawaan browser cuma reject kalau request gagal TOTAL (mati koneksi,
// CORS, dll) - kalau server balikin error response (400/500), fetch() tetap
// dianggap "berhasil" secara Promise dan .catch() nggak pernah kepanggil. Ini
// bikin banyak kegagalan simpan-ke-database ketutupan/silent selama ini.
// Semua pemanggilan API di app ini SEHARUSNYA lewat sini, bukan fetch() langsung.
// ============================================================================

async function request<T = any>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  put: <T = any>(url: string, body: any) =>
    request<T>(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  delete: <T = any>(url: string) => request<T>(url, { method: 'DELETE' }),
};