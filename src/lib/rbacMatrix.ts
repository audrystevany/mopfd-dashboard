// ============================================================================
// Matriks hak akses modul (RBAC) - SATU sumber dipakai frontend (menyembunyikan
// menu) DAN backend (menolak request). Super Admin bisa mengubah matriks ini
// lewat Konfigurator RBAC (disimpan di tabel RbacSetting); nilai di bawah cuma
// titik awal kalau belum pernah diatur.
//
// File ini sengaja TANPA import React/browser apa pun supaya bisa di-import
// server.
// ============================================================================

export type Role = 'Super Admin' | 'Admin' | 'HR & Payroll Mgr' | 'Project Manager' | 'Manpower / Staff';

export const ROLES: Role[] = [
  'Super Admin',
  'Admin',
  'HR & Payroll Mgr',
  'Project Manager',
  'Manpower / Staff',
];

export const DEFAULT_MODULE_ACCESS: Record<Role, Record<string, boolean>> = {
  // Super Admin: akses penuh, termasuk m10 (Konfigurator RBAC & Manajemen Pengguna)
  'Super Admin': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  // Admin: boleh lihat & ubah SEMUA data operasional, TAPI m10 dimatikan -
  // tidak bisa menyentuh RBAC maupun menyetujui/memverifikasi akun.
  'Admin': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: false, m12: true, m13: true
  },
  // Peran di bawah ini BACA-SAJA. Modul mana yang boleh mereka lihat diatur
  // sendiri oleh Super Admin lewat Konfigurator RBAC - nilai di bawah cuma
  // titik awal yang wajar, bukan patokan mati.
  'HR & Payroll Mgr': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: false, m12: true, m13: true
  },
  'Project Manager': {
    all: true, m1: true, m16: false, m11: true, m14: true, m15: false, m2: true, m3: false,
    m4: true, m5: false, m6: false, m7: false, m8: true, m9: true, m10: false, m12: true, m13: false
  },
  'Manpower / Staff': {
    all: true, m1: true, m16: false, m11: false, m14: true, m15: false, m2: true, m3: false,
    m4: true, m5: false, m6: true, m7: false, m8: false, m9: false, m10: false, m12: true, m13: false
  }
};

// Batas KERAS yang TIDAK bisa dibuka lewat Konfigurator RBAC - supaya salah
// centang nggak bikin data gaji/kesehatan bocor ke peran yang nggak berhak.
//   m3 Salary, m5 Proyeksi & Fee, m7 Invoice/Quotation, m13 Export : keuangan
//   m6 Kepatuhan & Asuransi (BPJS + fit-to-work/kesehatan)
//   m10 RBAC & Manajemen Pengguna                                   : Super Admin saja
export const HARD_DENY: Partial<Record<Role, string[]>> = {
  'Admin': ['m10'],
  'HR & Payroll Mgr': ['m10'],
  'Project Manager': ['m3', 'm5', 'm6', 'm7', 'm10', 'm13'],
  'Manpower / Staff': ['m3', 'm5', 'm7', 'm10', 'm13'],
};

export function isKnownRole(r: string): r is Role {
  return (ROLES as string[]).includes(r);
}

// Gabungkan matriks tersimpan (kalau ada) dengan default, lalu terapkan batas
// keras. Super Admin selalu penuh.
export function effectiveAccess(role: string, saved?: Record<string, boolean> | null): Record<string, boolean> {
  if (!isKnownRole(role)) return {};
  if (role === 'Super Admin') return { ...DEFAULT_MODULE_ACCESS['Super Admin'] };
  const hasil: Record<string, boolean> = { ...DEFAULT_MODULE_ACCESS[role], ...(saved || {}) };
  for (const m of HARD_DENY[role] || []) hasil[m] = false;
  return hasil;
}
