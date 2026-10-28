import { Employee, RateHistoryEntry, SalaryHistoryEntry } from '../types';

// ============================================================================
// Rate Resolver
// ----------------------------------------------------------------------------
// Satu karyawan bisa ditempatkan di banyak project sekaligus, dan rate-nya
// BISA berbeda per project. Project-specific rate disimpan sebagai baris baru
// di RateHistoryEntry (Harian) / SalaryHistoryEntry (Bulanan) yang sudah ada -
// BUKAN tabel baru - dibedakan lewat field `project`:
//   - `project` null/undefined = rate DEFAULT employee ini (baris lama SEMUA
//     begini, tidak ada yang diubah/dihapus).
//   - `project` terisi = rate ini HANYA berlaku utk employee+project itu,
//     dengan effectiveFrom/effectiveTo sendiri.
//
// Tiap entry project juga bisa punya `position` (posisi/jabatan) - satu orang
// boleh punya >1 posisi di project yang sama, masing-masing gaji sendiri.
// Posisi yang dipakai di absensi = kolom `role` di record absensi hari itu.
//
// Urutan resolusi utk (employeeId, project, posisi, tanggal):
//   1. Entry project SAMA + posisi SAMA, efektif di tanggal itu -> pakai ini.
//   2. Kalau tidak ada, entry project SAMA (posisi apa pun), efektif di
//      tanggal itu -> pakai yang mulai paling baru.
//   3. Kalau tidak ada, entry `project`-nya NULL (default), efektif di
//      tanggal itu -> pakai ini (persis behavior SEBELUM fitur ini ada).
//   4. Kalau masih tidak ada sama sekali -> fallback ke rate master Employee.
// ============================================================================

const isEffectiveOn = (effectiveFrom: string, effectiveTo: string | null | undefined, date: string) =>
  effectiveFrom <= date && (effectiveTo == null || effectiveTo >= date);

const latestOf = <T extends { effectiveFrom: string }>(entries: T[]): T | undefined =>
  entries.length === 0 ? undefined : entries.reduce((a, b) => (a.effectiveFrom >= b.effectiveFrom ? a : b));

// Langkah 1-2 di atas: entry project ini, utamakan yang posisinya cocok.
const pickProjectEntry = <T extends { effectiveFrom: string; project?: string | null; position?: string | null }>(
  entries: T[], project?: string | null, position?: string | null
): T | undefined => {
  if (!project) return undefined;
  const inProject = entries.filter((e) => e.project === project);
  return (position ? latestOf(inProject.filter((e) => e.position === position)) : undefined) || latestOf(inProject);
};

export interface EffectiveHarianRate {
  dailyRate: number;
  standbyRate: number;
  overtimeRate: number;
  allowance: number;
}

// Rate Harian efektif utk (employeeId, project?, tanggal).
export function resolveHarianRate(
  employee: Pick<Employee, 'dailyRate' | 'standbyRate' | 'overtimeRate' | 'allowance'> | undefined | null,
  rateHistory: RateHistoryEntry[],
  employeeId: string,
  date: string,
  project?: string | null,
  position?: string | null
): EffectiveHarianRate {
  const forEmployee = rateHistory.filter((r) => r.manpowerId === employeeId && isEffectiveOn(r.effectiveFrom, r.effectiveTo, date));

  const projectSpecific = pickProjectEntry(forEmployee, project, position);
  const defaultEntry = latestOf(forEmployee.filter((r) => r.project == null));
  const entry = projectSpecific || defaultEntry;

  return {
    dailyRate: entry?.dailyRate ?? employee?.dailyRate ?? 0,
    standbyRate: entry?.standbyRate ?? employee?.standbyRate ?? 0,
    overtimeRate: entry?.overtimeRate ?? employee?.overtimeRate ?? 0,
    allowance: entry?.allowance ?? employee?.allowance ?? 0,
  };
}

export interface EffectiveBulananRate {
  amount: number;
  standbyRate: number;
  overtimeRate: number;
  allowance: number;
}

// Rate Bulanan (Gaji Pokok + Standby/Overtime/Allowance) yang berlaku PADA
// BULAN tertentu (monthStr = "YYYY-MM") utk employeeId+project. Dipakai
// overlap-check thd rentang bulan itu (BUKAN cuma titik tanggal tunggal),
// persis logika ASLI SalaryWidget sebelum fitur project ini ada, supaya
// entri yang efektif SEBAGIAN bulan (rate berubah di tengah bulan) tetap
// kehitung sama seperti sebelumnya.
export function resolveBulananRate(
  employee: Pick<Employee, 'basicSalary' | 'standbyRate' | 'overtimeRate' | 'allowance'> | undefined | null,
  salaryHistory: SalaryHistoryEntry[],
  employeeId: string,
  monthStr: string,
  project?: string | null,
  position?: string | null
): EffectiveBulananRate {
  const monthStart = `${monthStr}-01`;
  const monthEnd = `${monthStr}-31`; // string compare aman karena format YYYY-MM-DD konsisten
  const overlapsMonth = (s: SalaryHistoryEntry) => s.effectiveFrom <= monthEnd && (!s.effectiveTo || s.effectiveTo >= monthStart);

  const forEmployee = salaryHistory.filter((s) => s.manpowerId === employeeId && overlapsMonth(s));
  const projectSpecific = pickProjectEntry(forEmployee, project, position);
  const defaultEntry = latestOf(forEmployee.filter((s) => s.project == null));
  const entry = projectSpecific || defaultEntry;

  if (!entry) {
    return {
      amount: employee?.basicSalary || 0,
      standbyRate: employee?.standbyRate || 0,
      overtimeRate: employee?.overtimeRate || 0,
      allowance: employee?.allowance || 0,
    };
  }

  // Baris Riwayat Gaji LAMA (dibuat sebelum standbyRate/overtimeRate/allowance
  // ada di tabel ini) nyimpen ketiganya sebagai 0 default - kalau ketiganya
  // kebetulan 0 BARENGAN, anggap baris lama yang belum kesentuh, pakai punya
  // master buat 3 field itu (amount/gaji pokok tetap dari histori).
  const legacyUnset = entry.standbyRate === 0 && entry.overtimeRate === 0 && entry.allowance === 0;
  return {
    amount: entry.amount,
    standbyRate: legacyUnset ? (employee?.standbyRate || 0) : (entry.standbyRate || 0),
    overtimeRate: legacyUnset ? (employee?.overtimeRate || 0) : (entry.overtimeRate || 0),
    allowance: legacyUnset ? (employee?.allowance || 0) : (entry.allowance || 0),
  };
}

// Entry DEFAULT (project null) yang sedang aktif - dipakai buat prefill form
// "Tambah ke Project" (nilai awal sebelum user edit).
export function getActiveDefaultHarianEntry(rateHistory: RateHistoryEntry[], employeeId: string): RateHistoryEntry | undefined {
  return rateHistory.find((r) => r.manpowerId === employeeId && r.project == null && r.isActive);
}

export function getActiveDefaultBulananEntry(salaryHistory: SalaryHistoryEntry[], employeeId: string): SalaryHistoryEntry | undefined {
  return salaryHistory.find((s) => s.manpowerId === employeeId && s.project == null && s.isActive);
}

// Entry project-specific yang sedang aktif utk employee+project tertentu -
// dipakai utk tampilan "rate project ini sekarang".
export function getActiveProjectHarianEntry(rateHistory: RateHistoryEntry[], employeeId: string, project: string): RateHistoryEntry | undefined {
  return rateHistory.find((r) => r.manpowerId === employeeId && r.project === project && r.isActive);
}

export function getActiveProjectBulananEntry(salaryHistory: SalaryHistoryEntry[], employeeId: string, project: string): SalaryHistoryEntry | undefined {
  return salaryHistory.find((s) => s.manpowerId === employeeId && s.project === project && s.isActive);
}
// Posisi-posisi yang AKTIF utk employee+project PADA tanggal tertentu (dari
// periode gaji/rate project itu), urut alfabet. Dipakai Absensi: kalau ada
// >1, admin milih posisi mana yang dikerjakan hari itu.
export function getPositionsOnDate(
  entries: { manpowerId: string; project?: string | null; position?: string | null; effectiveFrom: string; effectiveTo?: string | null }[],
  employeeId: string,
  project: string,
  date: string
): string[] {
  return Array.from(new Set(
    entries
      .filter((e) => e.manpowerId === employeeId && e.project === project && e.position && isEffectiveOn(e.effectiveFrom, e.effectiveTo, date))
      .map((e) => e.position as string)
  )).sort();
}
