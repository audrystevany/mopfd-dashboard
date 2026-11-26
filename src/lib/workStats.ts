import { ProjectPlacementEntry } from '../types';
import type { DailyAttendance } from '../store';

// ============================================================================
// Statistik kerja per karyawan - dipakai tabel Database Karyawan & popup
// Detail Karyawan, biar angkanya selalu sama:
// - projects  = semua project yang pernah/sedang dia pegang (Tim &
//   Penugasan), digabung project yang muncul di absensinya (buat data lama
//   yang belum punya riwayat penugasan).
// - hariKerja = jumlah TANGGAL berbeda dengan status Hadir di project mana
//   pun. Hadir di 2 project pada tanggal yang sama tetap dihitung 1 hari.
// ============================================================================

export interface WorkStats {
  projects: string[];
  hariKerja: number;
}

export function buildWorkStats(projectHistory: ProjectPlacementEntry[], attendanceHistory: DailyAttendance[]): Map<string, WorkStats> {
  const raw = new Map<string, { projects: Set<string>; hadirDates: Set<string> }>();
  const get = (id: string) => {
    if (!raw.has(id)) raw.set(id, { projects: new Set(), hadirDates: new Set() });
    return raw.get(id)!;
  };
  projectHistory.forEach((p) => { if (p.project) get(p.manpowerId).projects.add(p.project); });
  attendanceHistory.forEach((day) => {
    day.records.forEach((r) => {
      if (r.project) get(r.id).projects.add(r.project);
      if (r.status === 'Hadir') get(r.id).hadirDates.add(day.date);
    });
  });
  const out = new Map<string, WorkStats>();
  raw.forEach((v, id) => out.set(id, { projects: Array.from(v.projects).sort(), hariKerja: v.hadirDates.size }));
  return out;
}

export const EMPTY_WORK_STATS: WorkStats = { projects: [], hariKerja: 0 };
