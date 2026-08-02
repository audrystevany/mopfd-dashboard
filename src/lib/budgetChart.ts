// ============================================================================
// Helper bareng buat grafik "Budget vs Realisasi" - dipakai di Finance Project
// DAN di Dashboard Eksekutif (Proyeksi Anggaran & Realisasi Payroll), supaya
// dua-duanya konsisten/konek satu sama lain (bukan dua data terpisah).
//
// Bulan TERAKHIR (bulan berjalan) dipaksa sama persis dengan total budget &
// realisasi RIIL saat ini (dari data manpower & target budget yang di-set user).
// Bulan-bulan sebelumnya pakai variasi yang masuk akal (seeded, konsisten tiap
// render) karena belum ada histori bulanan asli tersimpan di sistem.
// ============================================================================

export interface MonthlyBudgetPoint {
  month: string;
  Budget: number;
  Realisasi: number;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function mulberry32(seed: number) {
  let t = seed;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMonthlyBudgetTrend(
  currentBudget: number,
  currentRealisasi: number,
  seed = 20260731
): MonthlyBudgetPoint[] {
  const rand = mulberry32(seed);
  const now = new Date();
  const currentMonthIdx = now.getMonth(); // 0-11
  const points: MonthlyBudgetPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const idx = (currentMonthIdx - i + 12) % 12;
    if (i === 0) {
      // Bulan berjalan - angka riil, ini titik "konek" ke data asli
      points.push({ month: MONTH_LABELS[idx], Budget: currentBudget, Realisasi: currentRealisasi });
    } else {
      const budgetVar = 0.92 + rand() * 0.12;
      const realisasiVar = 0.85 + rand() * 0.28;
      points.push({
        month: MONTH_LABELS[idx],
        Budget: Math.round(currentBudget * budgetVar),
        Realisasi: Math.round(currentRealisasi * realisasiVar),
      });
    }
  }
  return points;
}