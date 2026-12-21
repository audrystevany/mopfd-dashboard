import React from 'react';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { Sanction } from '../types';
import { CellValue, cellText, parseExcelDate, parseMoney } from '../lib/xlsx';
import { ADMIN_SANCTION_OPTIONS, normalizeLevel } from '../lib/sanction';
import { ImportExcelModal, ImportColumn, BuiltRow } from './ImportExcelModal';

// ============================================================================
// Import Excel untuk menu Sanksi. Judul kolomnya sama dengan sheet "Sanksi
// Manpower", jadi file itu bisa langsung diupload. Kolom "No" & "Lampiran"
// diabaikan (foto di dalam Excel nggak bisa ikut - tambahkan lewat Edit).
// Orangnya otomatis nyambung ke Database Karyawan kalau NIK-nya cocok.
// ============================================================================

interface SanctionRow {
  project: string;
  name: string;
  nik: string;
  position: string;
  date: string;
  category: string;
  chronology: string;
  adminSanction: string;
  fine: number | null;
  division: string;
  status: Sanction['status'];
}

const COLUMNS: ImportColumn[] = [
  { key: 'no', label: 'No', ignore: true },
  { key: 'project', label: 'Project', aliases: ['Proyek', 'Kode Project'], required: true, example: 'DSS008i', width: 12 },
  { key: 'name', label: 'Nama', aliases: ['Nama Lengkap', 'Nama Karyawan'], required: true, example: 'Budi Santoso', width: 26 },
  { key: 'nik', label: 'NIK', aliases: ['No KTP', 'Nomor KTP'], example: '3273161612840002', width: 20 },
  { key: 'position', label: 'Posisi', aliases: ['Jabatan'], example: 'Teknisi', width: 16 },
  { key: 'date', label: 'Tanggal Sanksi', aliases: ['Tanggal', 'Tgl Sanksi'], required: true, example: '8-Jun-2024', width: 14 },
  { key: 'category', label: 'Findings Category', aliases: ['Kategori', 'Category', 'Findings'], required: true, example: 'General Work', width: 16 },
  { key: 'chronology', label: 'Kronologi', aliases: ['Alasan', 'Keterangan'], required: true, example: 'Tidak memakai body harness saat bekerja di ketinggian', width: 50 },
  { key: 'lampiran', label: 'Lampiran', ignore: true },
  { key: 'adminSanction', label: 'Sanksi Administratif', aliases: ['Sanksi', 'Jenis Sanksi'], required: true, example: 'SP1', width: 18 },
  { key: 'fine', label: 'Sanksi Denda', aliases: ['Denda'], example: 'Rp200,000', width: 14 },
  { key: 'division', label: 'Divisi', example: 'EPC', width: 10 },
  { key: 'status', label: 'Status', example: 'Aktif', width: 10 },
];

const fromResponse = (x: any): Sanction => ({
  id: x.sanctionId, manpowerId: x.employeeId ?? null, name: x.name, nik: x.nik ?? null, project: x.project,
  position: x.position ?? null, date: x.date, category: x.category, chronology: x.chronology,
  adminSanction: x.adminSanction, fine: x.fine ?? null, division: x.division ?? null, status: x.status,
  attachmentCount: x.attachmentCount || 0, createdBy: x.createdBy ?? null, createdAt: x.createdAt,
});

const kunciSanksi = (nikOrName: string, date: string, adminSanction: string, chronology: string) =>
  `${nikOrName.toLowerCase()}|${date}|${normalizeLevel(adminSanction)}|${chronology.trim().toLowerCase()}`;

export function SanctionImport({ onClose }: { onClose: () => void }) {
  const { sanctions, setSanctions } = useAppContext();
  // Sanksi yang sudah ada - biar upload file yang sama 2x nggak bikin dobel.
  const sudahAda = new Set(sanctions.map((s) => kunciSanksi(s.nik || s.name, s.date, s.adminSanction, s.chronology)));

  const buildRow = (raw: Record<string, CellValue>): BuiltRow<SanctionRow> => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const name = cellText(raw.name);
    const project = cellText(raw.project);
    const nik = cellText(raw.nik).replace(/\D/g, '');
    const date = parseExcelDate(raw.date);
    const category = cellText(raw.category);
    const chronology = cellText(raw.chronology);
    let adminSanction = cellText(raw.adminSanction);
    // Samakan penulisan dengan pilihan baku (mis. "sp 1" -> "SP1").
    const lv = normalizeLevel(adminSanction);
    if (ADMIN_SANCTION_OPTIONS.includes(lv)) adminSanction = lv;
    const statusText = cellText(raw.status).toLowerCase();
    const status: Sanction['status'] = statusText === 'selesai' ? 'Selesai' : statusText === 'batal' ? 'Batal' : 'Aktif';

    if (!name) errors.push('Nama kosong.');
    if (!project) errors.push('Project kosong.');
    if (!cellText(raw.date)) errors.push('Tanggal Sanksi kosong.');
    else if (!date) errors.push(`Tanggal "${cellText(raw.date)}" tidak dikenali (pakai 8-Jun-2024 atau 08/06/2024).`);
    if (!category) errors.push('Findings Category kosong.');
    if (!chronology) errors.push('Kronologi kosong.');
    if (!adminSanction) errors.push('Sanksi Administratif kosong.');
    if (nik) {
      if (typeof raw.nik === 'number' && raw.nik >= 1e15) warnings.push('NIK tersimpan sebagai angka di Excel - cek digit terakhirnya.');
      if (nik.length !== 16) warnings.push(`NIK ${nik.length} digit (biasanya 16).`);
    }
    if (statusText && !['aktif', 'selesai', 'batal'].includes(statusText)) warnings.push(`Status "${cellText(raw.status)}" tidak dikenali, dianggap Aktif.`);
    if (date && errors.length === 0 && sudahAda.has(kunciSanksi(nik || name, date, adminSanction, chronology))) {
      errors.push('Sanksi yang sama sudah ada di menu Sanksi.');
    }

    return {
      value: errors.length ? null : {
        project, name, nik, position: cellText(raw.position), date: date!, category, chronology, adminSanction,
        fine: parseMoney(raw.fine), division: cellText(raw.division), status,
      },
      errors,
      warnings,
      summary: [project, name, nik, date || cellText(raw.date), adminSanction, chronology],
    };
  };

  const onImport = async (rows: SanctionRow[]) => {
    const res = await api.post('/api/sanctions/bulk', { rows });
    const created: Sanction[] = (res.created || []).map(fromResponse);
    setSanctions((prev) => [...created, ...prev.filter((s) => !created.some((c) => c.id === s.id))]);
    return { created: created.length, skipped: res.skipped || [] };
  };

  return (
    <ImportExcelModal<SanctionRow>
      title="Import Sanksi dari Excel"
      description='Bisa langsung pakai file "Sanksi Manpower" (judul kolomnya sama). Kolom No & Lampiran diabaikan - foto lampiran tidak ikut, tambahkan lewat tombol Edit. Sanksi yang sudah ada tidak diimport ulang.'
      columns={COLUMNS}
      templateFileName="Template-Import-Sanksi.xlsx"
      previewColumns={['Project', 'Nama', 'NIK', 'Tanggal', 'Sanksi', 'Kronologi']}
      buildRow={buildRow}
      dedupeKey={(r) => kunciSanksi(r.nik || r.name, r.date, r.adminSanction, r.chronology)}
      onImport={onImport}
      onClose={onClose}
    />
  );
}
