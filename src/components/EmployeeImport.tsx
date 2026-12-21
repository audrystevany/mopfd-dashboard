import React from 'react';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { Employee } from '../types';
import { CellValue, cellText, parseExcelDate } from '../lib/xlsx';
import { ImportExcelModal, ImportColumn, BuiltRow } from './ImportExcelModal';

// ============================================================================
// Import Excel untuk Database Karyawan. Kolom wajib sama dengan form Tambah
// Karyawan: NIK, Nama Lengkap, Tanggal Lahir, Nomor HP. NIK yang sudah ada
// di Database Karyawan dilewati (nggak ditimpa).
// ============================================================================

interface EmployeeRow {
  nik: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  emergencyContactPhone: string;
  employeeType: '' | 'Harian' | 'Bulanan';
}

const COLUMNS: ImportColumn[] = [
  { key: 'no', label: 'No', ignore: true },
  { key: 'nik', label: 'NIK', aliases: ['No KTP', 'Nomor KTP', 'NIK KTP', 'No. KTP'], required: true, example: '3273161612840002', width: 20 },
  { key: 'fullName', label: 'Nama Lengkap', aliases: ['Nama', 'Nama Karyawan'], required: true, example: 'Budi Santoso', width: 26 },
  { key: 'birthDate', label: 'Tanggal Lahir', aliases: ['Tgl Lahir'], required: true, example: '1990-05-17', width: 14 },
  { key: 'phone', label: 'Nomor HP', aliases: ['No HP', 'HP', 'Nomor Handphone', 'No Telepon', 'Telepon'], required: true, example: '081234567890', width: 16 },
  { key: 'email', label: 'Email', aliases: ['E-mail'], example: 'budi@email.com', width: 24 },
  { key: 'address', label: 'Alamat', example: 'Jl. Contoh No. 1, Bandung', width: 34 },
  { key: 'emergencyContactPhone', label: 'Kontak Darurat', aliases: ['Nomor Kontak Darurat', 'No Kontak Darurat', 'HP Darurat'], example: '081298765432', width: 16 },
  { key: 'employeeType', label: 'Tipe Karyawan', aliases: ['Tipe', 'Jenis Karyawan'], example: 'Harian', width: 14 },
];

const mapEmployee = (e: any): Employee => ({
  id: e.employeeId, nik: e.nik, fullName: e.fullName, birthDate: e.birthDate, phone: e.phone,
  email: e.email || '', address: e.address || '', emergencyContactPhone: e.emergencyContactPhone || '',
  role: e.role || undefined, project: e.project || undefined, employeeType: e.employeeType || undefined,
});

export function EmployeeImport({ onClose }: { onClose: () => void }) {
  const { employees, setEmployees } = useAppContext();
  const nikTerdaftar = new Set(employees.map((e) => e.nik.replace(/\D/g, '')));

  const buildRow = (raw: Record<string, CellValue>): BuiltRow<EmployeeRow> => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const nik = cellText(raw.nik).replace(/\D/g, '');
    const fullName = cellText(raw.fullName);
    const birthDate = parseExcelDate(raw.birthDate);
    let phone = cellText(raw.phone).replace(/\D/g, '');
    // No. HP yang diketik sebagai ANGKA di Excel kehilangan 0 di depan
    // (081234... jadi 81234...) - balikin.
    if (/^8\d{7,12}$/.test(phone)) { phone = `0${phone}`; warnings.push('Angka 0 di depan Nomor HP ditambahkan otomatis.'); }
    let email = cellText(raw.email);
    const tipe = cellText(raw.employeeType).toLowerCase();
    const employeeType: EmployeeRow['employeeType'] = tipe === 'harian' ? 'Harian' : tipe === 'bulanan' ? 'Bulanan' : '';

    if (!nik) errors.push('NIK kosong.');
    else if (nikTerdaftar.has(nik)) errors.push('NIK sudah terdaftar di Database Karyawan.');
    else {
      // Excel nyimpen angka maks 15 digit akurat - NIK 16 digit yang diketik
      // sebagai ANGKA (bukan teks) digit terakhirnya bisa berubah jadi 0.
      if (typeof raw.nik === 'number' && raw.nik >= 1e15) warnings.push('NIK tersimpan sebagai angka di Excel - cek digit terakhirnya.');
      if (nik.length !== 16) warnings.push(`NIK ${nik.length} digit (biasanya 16).`);
    }
    if (!fullName) errors.push('Nama kosong.');
    if (!cellText(raw.birthDate)) errors.push('Tanggal Lahir kosong.');
    else if (!birthDate) errors.push(`Tanggal Lahir "${cellText(raw.birthDate)}" tidak dikenali (pakai 1990-05-17 atau 17/05/1990).`);
    if (!phone) errors.push('Nomor HP kosong.');
    if (email && !email.includes('@')) { warnings.push('Email tidak valid, dikosongkan.'); email = ''; }
    if (tipe && !employeeType) warnings.push(`Tipe Karyawan "${cellText(raw.employeeType)}" tidak dikenali (Harian/Bulanan), dikosongkan.`);

    return {
      value: errors.length ? null : {
        nik, fullName, birthDate: birthDate!, phone, email,
        address: cellText(raw.address),
        emergencyContactPhone: cellText(raw.emergencyContactPhone).replace(/\D/g, ''),
        employeeType,
      },
      errors,
      warnings,
      summary: [nik, fullName, birthDate || cellText(raw.birthDate), phone, employeeType],
    };
  };

  const onImport = async (rows: EmployeeRow[]) => {
    const res = await api.post('/api/employees/bulk', { rows });
    const created: Employee[] = (res.created || []).map(mapEmployee);
    setEmployees((prev) => [...created, ...prev.filter((e) => !created.some((c) => c.id === e.id))]);
    return { created: created.length, skipped: res.skipped || [] };
  };

  return (
    <ImportExcelModal<EmployeeRow>
      title="Import Karyawan dari Excel"
      description="Tambah banyak karyawan sekaligus. NIK yang sudah terdaftar dilewati (tidak ditimpa). Gaji/rate & posisi tetap diatur per project di Modul Proyek."
      columns={COLUMNS}
      templateFileName="Template-Import-Karyawan.xlsx"
      previewColumns={['NIK', 'Nama', 'Tgl Lahir', 'No. HP', 'Tipe']}
      buildRow={buildRow}
      dedupeKey={(r) => r.nik}
      onImport={onImport}
      onClose={onClose}
    />
  );
}
