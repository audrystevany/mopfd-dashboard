import React, { useEffect, useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import {
  ArrowLeft, ChevronRight, Users, Briefcase, TrendingUp, Activity,
  Search, Download, FileSpreadsheet, RefreshCw, ChevronLeft, UserPlus, X, Trash2
} from 'lucide-react';
import jsPDF from 'jspdf';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { cn } from '../lib/utils';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { Role, Manpower, SalaryHistoryEntry, RateHistoryEntry, RoleHistoryEntry, ProjectPlacementEntry } from '../types';
import { getActiveDefaultHarianEntry, getActiveDefaultBulananEntry, getActiveProjectHarianEntry, getActiveProjectBulananEntry } from '../lib/rateResolver';
import { useConfirm } from '../context/ConfirmContext';

// ============================================================================
// DATA LAYER
// Roster (nama, jabatan) diambil dari manpowerList context yang sudah nyata,
// difilter ke proyek yang sedang dilihat. Histori kehadiran harian juga sudah
// ASLI, ditarik dari attendanceHistory (context, konek ke backend) - bukan
// simulasi lagi. Bulan/tanggal yang belum pernah diisi absensinya di menu
// Absensi otomatis kosong/nol di sini, bukan dikarang-karang.
// ============================================================================

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const addMonths = (d: Date, n: number) => { const c = new Date(d); c.setMonth(c.getMonth() + n); return c; };
const daysInMonth = (year: number, monthIdx0: number) => new Date(year, monthIdx0 + 1, 0).getDate();
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_NAMES_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha' | 'Cuti';
const STATUS_LIST: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpha', 'Cuti'];
const STATUS_COLORS: Record<AttendanceStatus, string> = {
  Hadir: '#16a34a',   // emerald-600
  Izin: '#2563eb',    // blue-600
  Sakit: '#f59e0b',   // amber-500
  Alpha: '#e11d48',   // rose-600
  Cuti: '#64748b',    // slate-500
};

interface RosterPerson {
  id: string;
  name: string;
  role: string;
  employeeTypeLabel: 'SPK Harian' | 'PKWT';
}

interface DailyRecord {
  id: string;
  personId: string;
  name: string;
  role: string;
  employeeTypeLabel: 'SPK Harian' | 'PKWT';
  shift: 'Pagi' | 'Siang' | 'Malam';
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  mandayValue: number; // 1 kalau Hadir/Standby (dianggap kerja), 0 kalau tidak
  isStandby: boolean; // status ASLI-nya Standby (bukan Hadir biasa) - dilacak terpisah dari mandayValue
}

const TODAY = new Date();
const TODAY_STR = toDateStr(TODAY);

// Ubah status Manpower asli (dari data Absensi backend) ke status yang dipahami
// widget ini. Standby & Dinas Luar dianggap tetap "Hadir" (tetap kerja, ikut
// kehitung manday), Sakit/Izin -> Sakit, Tidak Hadir -> Alpha (mangkir).
function mapRealStatus(status: Manpower['status']): AttendanceStatus {
  switch (status) {
    case 'Hadir':
    case 'Standby':
    case 'Dinas Luar':
      return 'Hadir';
    case 'Cuti':
      return 'Cuti';
    case 'Sakit/Izin':
      return 'Sakit';
    case 'Tidak Hadir':
    default:
      return 'Alpha';
  }
}

// Bangun DailyRecord[] dari data Absensi ASLI (attendanceHistory di context),
// bukan simulasi lagi. Cuma tanggal yang beneran ada isian absensinya yang
// masuk ke pool - bulan yang belum pernah diisi otomatis kosong/nol, bukan
// dikarang-karang.
function buildPoolFromRealAttendance(
  roster: RosterPerson[],
  attendanceHistory: { date: string; records: Manpower[] }[],
  projectName: string
): DailyRecord[] {
  if (roster.length === 0) return [];
  const rosterMap = new Map(roster.map((p) => [p.id, p]));
  const pool: DailyRecord[] = [];

  attendanceHistory.forEach((day) => {
    day.records.forEach((rec) => {
      if (rec.project !== projectName) return;
      const person = rosterMap.get(rec.id);
      if (!person) return;
      const status = mapRealStatus(rec.status);
      pool.push({
        id: `${day.date}-${rec.id}`,
        personId: rec.id,
        name: person.name,
        role: person.role,
        employeeTypeLabel: person.employeeTypeLabel,
        shift: rec.shift === 'Siang' ? 'Siang' : rec.shift === 'Pagi & Siang' ? 'Pagi' : 'Pagi',
        date: day.date,
        status,
        mandayValue: status === 'Hadir' ? 1 : 0,
        isStandby: rec.status === 'Standby',
      });
    });
  });

  return pool;
}

type FilterType = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface TrendPoint {
  label: string;
  mandays: number;
}

interface PeriodRow {
  id: string;
  period: string;
  headcount: number;
  totalMandays: number;
  attendance: number; // %
  utilisasi: number;  // %
  rangeStart: string;
  rangeEnd: string;
}

const getISOWeekString = (d: Date): string => {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${pad2(weekNo)}`;
};

const isoWeekToMonday = (isoWeekStr: string): Date => {
  const [yearStr, weekStr] = isoWeekStr.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekStr, 10);
  const simple = new Date(year, 0, 1 + (week - 1) * 7);
  const dow = simple.getDay();
  const monday = new Date(simple);
  if (dow <= 4) monday.setDate(simple.getDate() - dow + 1);
  else monday.setDate(simple.getDate() + 8 - dow);
  return monday;
};

const entriesInRange = (pool: DailyRecord[], start: string, end: string) => pool.filter((e) => e.date >= start && e.date <= end);
const uniquePeople = (entries: DailyRecord[]) => new Set(entries.map((e) => e.personId)).size;

function summarize(entries: DailyRecord[], headcount: number, days: number): { totalMandays: number; attendance: number; utilisasi: number } {
  const totalMandays = entries.filter((e) => e.status === 'Hadir').length;
  const totalSlots = Math.max(1, headcount * days);
  const attendance = Math.round((totalMandays / totalSlots) * 1000) / 10;
  const utilizedCount = entries.filter((e) => e.status === 'Hadir' || e.status === 'Cuti' || e.status === 'Izin').length;
  const utilisasi = Math.min(100, Math.round((utilizedCount / totalSlots) * 1000) / 10);
  return { totalMandays, attendance, utilisasi };
}

// ============================================================================
// PDF / CSV EXPORT HELPERS (client-side, sederhana - tidak butuh backend)
// ============================================================================
function exportRowsToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function exportRowsToPDF(title: string, headers: string[], rows: (string | number)[][]) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 14, 15);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Diunduh: ${new Date().toLocaleString('id-ID')}`, 14, 21);

  const startY = 28;
  const colWidth = 270 / headers.length;
  let y = startY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  headers.forEach((h, i) => doc.text(String(h), 14 + i * colWidth, y));
  doc.line(14, y + 2, 14 + colWidth * headers.length, y + 2);
  y += 7;

  doc.setFont('helvetica', 'normal');
  rows.forEach((row) => {
    if (y > 190) {
      doc.addPage();
      y = startY;
    }
    row.forEach((val, i) => doc.text(String(val), 14 + i * colWidth, y));
    y += 6;
  });

  doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

// ============================================================================
// COMPONENT
// ============================================================================
export function MandaysSiteDetailWidget({
  role,
  projectName,
  onBack,
}: {
  role: Role;
  projectName: string;
  onBack: () => void;
}) {
  const { manpowerList, employees, setEmployees, setManpowerList, salaryHistory, setSalaryHistory, rateHistory, setRateHistory, projectHistory, setProjectHistory, setRoleHistory, attendanceHistory, setAttendanceHistory, availableRoles: refRoles, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();

  const roster: RosterPerson[] = useMemo(() => {
    // FIX: sebelumnya roster (dan headcount) diambil dari manpowerList.project,
    // tapi Manpower.project cuma NYIMPEN SATU proyek per karyawan (kolom
    // tunggal). Sekarang karyawan boleh aktif di lebih dari satu proyek
    // sekaligus, jadi sumber kebenaran keanggotaan proyek harus dari
    // projectHistory (ProjectPlacementEntry) yang isActive=true untuk proyek
    // ini - itu yang mendukung banyak baris per karyawan. Makanya sebelumnya
    // headcount suka kebaca 0/1 padahal ada 2 orang: orang kedua "kalah"
    // karena Manpower.project-nya ke-overwrite jadi proyek lain waktu dia
    // ditambahin ke proyek itu juga.
    const activeIds = new Set(
      projectHistory.filter((p) => p.project === projectName && p.isActive).map((p) => p.manpowerId)
    );
    return manpowerList
      .filter((m) => activeIds.has(m.id))
      .map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        // Kedua tipe karyawan (SPK Harian & PKWT) ikut masuk ke roster proyek ini,
        // bukan cuma yang Harian - tinggal dilabelin biar kebaca di tabel.
        employeeTypeLabel: m.employeeType === 'Harian' ? 'SPK Harian' : 'PKWT',
      }));
  }, [manpowerList, projectHistory, projectName]);

  const pool = useMemo(
    () => buildPoolFromRealAttendance(roster, attendanceHistory, projectName),
    [roster, attendanceHistory, projectName]
  );
  const headcount = roster.length;

  // --------------------------------------------------------------------
  // TAMBAH KARYAWAN langsung dari halaman Rekap Mandays per-proyek ini.
  // Pilih dari Database Karyawan yang belum punya data payroll, konek
  // otomatis ke manpowerList (Basis Data Payroll) DAN ke Absensi (karena
  // Absensi Harian/Bulanan juga ambil roster dari manpowerList yang project-nya
  // sama dengan proyek ini).
  // --------------------------------------------------------------------
  const [showAddForm, setShowAddForm] = useState(false);
  // ID karyawan yang lagi dibuka popup detailnya (klik nama di tabel manapun)
  // Klik nama karyawan buka modal detail (global, lewat context - dirender sekali di App.tsx)
  const [addSearch, setAddSearch] = useState('');
  const [addEmployeeId, setAddEmployeeId] = useState('');
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const [addRole, setAddRole] = useState(refRoles[0] || 'Teknisi Lapangan');
  // Rate KHUSUS project ini - opsional. Diprefill dari rate DEFAULT yang
  // sedang aktif (Riwayat Rate/Riwayat Gaji dgn project=null), atau dari
  // master Employee kalau belum ada histori sama sekali - tapi tetap bisa
  // diedit karena rate karyawan ini BISA beda per project.
  const [addDailyRate, setAddDailyRate] = useState('');
  const [addStandbyRate, setAddStandbyRate] = useState('');
  const [addOvertimeRate, setAddOvertimeRate] = useState('');
  const [addAllowance, setAddAllowance] = useState('');
  const [addBasicSalary, setAddBasicSalary] = useState('');

  // Setiap kali karyawan yang dipilih di form "Tambah ke Proyek" berubah,
  // prefill ulang input rate-nya dari rate DEFAULT yang sedang aktif (atau
  // master Employee kalau belum ada histori) - bukan dipaksa/di-set diam-diam,
  // user tetap bisa mengubahnya sebelum simpan.
  useEffect(() => {
    const selectedEmp = employees.find((e) => e.id === addEmployeeId);
    if (!selectedEmp) {
      setAddDailyRate(''); setAddStandbyRate(''); setAddOvertimeRate(''); setAddAllowance(''); setAddBasicSalary('');
      return;
    }
    const defaultRate = getActiveDefaultHarianEntry(rateHistory, selectedEmp.id);
    const defaultSalary = getActiveDefaultBulananEntry(salaryHistory, selectedEmp.id);
    setAddDailyRate(String(defaultRate?.dailyRate ?? selectedEmp.dailyRate ?? 0));
    setAddStandbyRate(String(defaultRate?.standbyRate ?? selectedEmp.standbyRate ?? 0));
    setAddOvertimeRate(String(defaultRate?.overtimeRate ?? selectedEmp.overtimeRate ?? 0));
    setAddAllowance(String(defaultRate?.allowance ?? selectedEmp.allowance ?? 0));
    setAddBasicSalary(String(defaultSalary?.amount ?? selectedEmp.basicSalary ?? 0));
  }, [addEmployeeId, employees]);

  // Karyawan yang bisa ditambahkan ke proyek ini = SEMUA karyawan, KECUALI
  // yang penempatan aktifnya SUDAH ada di proyek ini juga. Yang lagi aktif
  // di proyek LAIN tetap boleh dipilih - dia akan MEGANG proyek ini SEKALIGUS
  // proyek lain itu (bukan pindah, penempatan lamanya tetap aktif).
  const activeProjectsByEmployee = React.useMemo(() => {
    const map = new Map<string, string[]>();
    projectHistory.filter((p) => p.isActive).forEach((p) => {
      const list = map.get(p.manpowerId) || [];
      list.push(p.project);
      map.set(p.manpowerId, list);
    });
    return map;
  }, [projectHistory]);
  const unassignedEmployees = employees.filter(
    (e) => !(activeProjectsByEmployee.get(e.id) || []).includes(projectName)
  );

  // Untuk penanda di dropdown: proyek apa aja yang lagi dipegang orang ini sekarang
  const proyekSaatIni = (id: string) => (activeProjectsByEmployee.get(id) || []).join(', ');
  const filteredUnassigned = unassignedEmployees.filter((e) =>
    e.fullName.toLowerCase().includes(addSearch.toLowerCase()) || e.nik.includes(addSearch)
  );

  // Begitu karyawan baru di-assign ke proyek ini, langsung masukin dia ke Absensi hari ini
  // (default Tidak Hadir, tinggal diubah manual di Absensi kalau orangnya beneran masuk hari itu).
  const addToTodayAttendance = (manpower: Manpower) => {
    const record: Manpower = {
      ...manpower,
      status: 'Tidak Hadir',
      shift: undefined,
      overtimeHours: 0,
    };
    setAttendanceHistory((prev) => {
      const idx = prev.findIndex((h) => h.date === TODAY_STR);
      if (idx >= 0) {
        if (prev[idx].records.some((r) => r.id === manpower.id)) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], records: [...next[idx].records, record] };
        return next;
      }
      return [...prev, { date: TODAY_STR, records: [record] }].sort((a, b) => b.date.localeCompare(a.date));
    });

    api.post('/api/attendance', {
        date: TODAY_STR,
        employeeId: record.id,
        name: record.name,
        role: record.role,
        project: record.project,
        employeeType: record.employeeType || null,
        status: record.status,
        shift: record.shift || null,
        overtimeHours: record.overtimeHours || 0,
        dailyRate: record.dailyRate ?? null,
        standbyRate: record.standbyRate ?? null,
        overtimeRate: record.overtimeRate ?? null,
      }).catch(() => console.warn('Gagal simpan absensi awal ke backend.'));
  };

  // Hapus penugasan karyawan dari proyek ini - dipanggil dari Rekap Bulanan
  // (Detail Manpower). Ini cuma menghapus SEMUA riwayat penempatan orang itu
  // di proyek ini (bukan data karyawannya), jadi dia bakal ilang dari
  // roster/absensi/rekap proyek ini mulai sekarang.
  const handleRemoveFromProject = async (personId: string, personName: string) => {
    if (!(await askConfirm(`Hapus penugasan ${personName} dari proyek "${projectName}" ini?\n\nRiwayat kehadiran yang udah tercatat TETAP ada, cuma penugasannya yang dihapus.`, { title: 'Hapus Penugasan', danger: true }))) return;
    const entriesToRemove = projectHistory.filter((p) => p.manpowerId === personId && p.project === projectName);
    if (entriesToRemove.length === 0) return;
    setProjectHistory((prev) => prev.filter((p) => !(p.manpowerId === personId && p.project === projectName)));
    entriesToRemove.forEach((entry) => {
      api.delete(`/api/project-placements/${entry.id}`).catch((err) => {
        if (err?.message?.includes('(404)')) return;
        console.error('Gagal hapus Riwayat Penempatan di backend:', err);
      });
    });
  };

  const handleAddEmployee = () => {
    const emp = employees.find((e) => e.id === addEmployeeId);
    if (!emp) return;
    if (!emp.employeeType) {
      alert('Karyawan ini belum punya Tipe Karyawan & rate gaji di Database Karyawan. Isi dulu di sana sebelum ditambahkan ke sini.');
      return;
    }

    const newManpower: Manpower = {
      id: emp.id,
      name: emp.fullName,
      role: addRole,
      project: projectName,
      employeeType: emp.employeeType,
      status: 'Tidak Hadir',
      overtimeHours: 0,
      dailyRate: emp.dailyRate || 0,
      standbyRate: emp.standbyRate || 0,
      allowance: emp.allowance || 0,
      basicSalary: emp.basicSalary || 0,
      overtimeRate: emp.overtimeRate || 0,
    };

    // Manpower.employeeId itu UNIK di database, jadi tabel Manpower cuma bisa
    // nyimpen SATU baris "status kerja hari ini" (attendance/rate context)
    // per karyawan - bukan berarti dia cuma boleh aktif di satu proyek.
    // Keanggotaan proyek (bisa lebih dari satu, simultan) sumber kebenarannya
    // ada di projectHistory/ProjectPlacementEntry di bawah, BUKAN di sini.
    // Kalau baris Manpower-nya belum ada sama sekali, baru kita CREATE
    // (supaya dia muncul di absensi/payroll).
    const existingManpower = manpowerList.find((m) => m.id === emp.id);

    // FIX: kalau existingManpower ADA tapi namanya BEDA dari master Employee
    // sekarang, itu tanda data BASI - biasanya karena ID ini dulu kepakai
    // karyawan lain yang udah dihapus, terus ID-nya kepakai lagi buat
    // karyawan baru (ID di-generate dari angka yang tersedia). Baris Manpower
    // lama yang "nyangkut" itu HARUS disinkronkan ke identitas yang baru -
    // kalau dibiarkan, nama/rate karyawan LAMA yang muncul terus di
    // Absensi/Payroll, bukan punya karyawan baru ini.
    const isStale = !!existingManpower && existingManpower.name !== emp.fullName;

    if (!existingManpower || isStale) {
      setManpowerList((prev) => isStale
        ? prev.map((m) => (m.id === emp.id ? newManpower : m))
        : [newManpower, ...prev]);
      setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, role: addRole, project: projectName } : e)));

      if (isStale) {
        console.warn(`Data Manpower ${emp.id} basi (nama lama: "${existingManpower!.name}") - disinkronkan ke "${emp.fullName}".`);
      }

      // Ini yang KELEWAT sebelumnya - data Manpower cuma kesimpen di tampilan,
      // nggak pernah dikirim ke backend. Makanya "Jumlah Manpower" balik ke 0
      // tiap kali halaman di-refresh, padahal Riwayat Gaji/Penempatan/Jabatan-nya
      // udah kesimpen duluan. Sama juga dipakai buat nyinkronin data basi -
      // pakai PUT (bukan POST) kalau barisnya udah ada tapi cuma isinya salah.
      const payload = {
        employeeId: newManpower.id,
        name: newManpower.name,
        role: newManpower.role,
        project: newManpower.project,
        employeeType: newManpower.employeeType || null,
        status: newManpower.status,
        shift: newManpower.shift || null,
        overtimeHours: newManpower.overtimeHours,
        dailyRate: newManpower.dailyRate || 0,
        standbyRate: newManpower.standbyRate || 0,
        basicSalary: newManpower.basicSalary || 0,
        allowance: newManpower.allowance || 0,
        overtimeRate: newManpower.overtimeRate || 0,
      };
      const req = isStale ? api.put(`/api/manpower/${emp.id}`, payload) : api.post('/api/manpower', payload);
      req.catch((err) => {
        console.error('Gagal simpan manpower ke backend:', err);
        if (!isStale) setManpowerList((prev) => prev.filter((m) => m.id !== newManpower.id));
        alert(`GAGAL menyimpan karyawan ke database: ${err.message}\n\nData TIDAK tersimpan, coba ulangi.`);
      });
    }

    if (emp.employeeType === 'Bulanan' && newManpower.basicSalary) {
      const genesis: SalaryHistoryEntry = {
        id: `SAL-${emp.id}-${Date.now()}`,
        manpowerId: emp.id,
        amount: newManpower.basicSalary,
        effectiveFrom: TODAY_STR,
        effectiveTo: null,
        isActive: true,
        reason: `Gaji awal saat assign ke proyek ${projectName} dari Rekap Mandays`,
        changedBy: role,
        changedAt: new Date().toISOString(),
      };
      setSalaryHistory((prev) => [genesis, ...prev]);
    }

    // Genesis Riwayat Penempatan Proyek - ini SUMBER KEBENARAN keanggotaan
    // proyek karyawan (dipakai buat roster & headcount per proyek). Guard:
    // cuma bikin kalau BELUM ada entri aktif buat kombinasi karyawan+proyek
    // ini, biar nggak numpuk duplikat kalau ditambahin berkali-kali buat
    // orang yang sama. Placement TIDAK menyimpan rate apapun - itu sekarang
    // di Riwayat Rate/Riwayat Gaji (lihat blok di bawah).
    //
    // CATATAN: sebelumnya di sini penempatan aktif karyawan di proyek LAIN
    // otomatis DITUTUP tiap kali dia ditambah ke proyek baru (dianggap
    // "pindah"). Itu SENGAJA DIHAPUS - sekarang satu karyawan boleh aktif di
    // lebih dari satu proyek sekaligus (megang beberapa proyek), jadi
    // menambahkan ke proyek baru TIDAK BOLEH menutup penempatannya di
    // proyek-proyek lain.
    const alreadyActivePlacement = projectHistory.some(
      (p) => p.manpowerId === emp.id && p.project === projectName && p.isActive
    );
    const placementEntryId = `PLC-${emp.id}-${Date.now()}`;
    if (!alreadyActivePlacement) {
      const newPlacement: ProjectPlacementEntry = {
        id: placementEntryId,
        manpowerId: emp.id,
        project: projectName,
        dateStart: TODAY_STR,
        dateEnd: null,
        isActive: true,
      };
      setProjectHistory((prev) => [newPlacement, ...prev]);
      api.post('/api/project-placements', {
        entryId: placementEntryId,
        employeeId: emp.id,
        project: projectName,
        dateStart: TODAY_STR,
        dateEnd: null,
        isActive: true,
      }).catch((err) => console.error('Gagal simpan Riwayat Penempatan genesis ke backend:', err));
    }

    // Rate KHUSUS project ini - dibuat sebagai baris BARU di Riwayat Rate
    // (Harian) / Riwayat Gaji (Bulanan) yang SUDAH ADA, dibedakan lewat field
    // `project`. Nilai yang beneran diketik/dikonfirmasi user di form (sudah
    // diprefill dari rate default, tapi bisa diedit). SAMA SEKALI TIDAK
    // menyentuh histori default (project=null) - itu tetap jalan sendiri,
    // independen. Guard: cuma bikin kalau BELUM ada entri project-specific
    // aktif utk kombinasi ini, biar nggak numpuk duplikat.
    if (emp.employeeType === 'Harian') {
      const alreadyHasProjectRate = !!getActiveProjectHarianEntry(rateHistory, emp.id, projectName);
      if (!alreadyHasProjectRate) {
        const rateEntryId = `RATE-${emp.id}-${projectName}-${Date.now()}`;
        const newRate: RateHistoryEntry = {
          id: rateEntryId,
          manpowerId: emp.id,
          dailyRate: Number(addDailyRate) || 0,
          standbyRate: Number(addStandbyRate) || 0,
          overtimeRate: Number(addOvertimeRate) || 0,
          allowance: Number(addAllowance) || 0,
          project: projectName,
          effectiveFrom: TODAY_STR,
          effectiveTo: null,
          isActive: true,
          changedBy: role,
          changedAt: new Date().toISOString(),
        };
        setRateHistory((prev) => [newRate, ...prev]);
        api.post('/api/rate-history', {
          entryId: rateEntryId,
          employeeId: emp.id,
          dailyRate: newRate.dailyRate,
          standbyRate: newRate.standbyRate,
          overtimeRate: newRate.overtimeRate,
          allowance: newRate.allowance,
          project: projectName,
          effectiveFrom: TODAY_STR,
          effectiveTo: null,
          isActive: true,
          changedBy: role,
          changedAt: newRate.changedAt,
        }).catch((err) => console.error('Gagal simpan rate khusus project ke backend:', err));
      }
    } else if (emp.employeeType === 'Bulanan') {
      const alreadyHasProjectSalary = !!getActiveProjectBulananEntry(salaryHistory, emp.id, projectName);
      if (!alreadyHasProjectSalary) {
        const salaryEntryId = `SAL-${emp.id}-${projectName}-${Date.now()}`;
        const newSalary: SalaryHistoryEntry = {
          id: salaryEntryId,
          manpowerId: emp.id,
          amount: Number(addBasicSalary) || 0,
          standbyRate: Number(addStandbyRate) || 0,
          overtimeRate: Number(addOvertimeRate) || 0,
          allowance: Number(addAllowance) || 0,
          project: projectName,
          effectiveFrom: TODAY_STR,
          effectiveTo: null,
          isActive: true,
          reason: `Rate khusus proyek ${projectName} saat ditambahkan dari Rekap Mandays`,
          changedBy: role,
          changedAt: new Date().toISOString(),
        };
        setSalaryHistory((prev) => [newSalary, ...prev]);
        api.post('/api/salary-history', {
          entryId: salaryEntryId,
          employeeId: emp.id,
          amount: newSalary.amount,
          standbyRate: newSalary.standbyRate,
          overtimeRate: newSalary.overtimeRate,
          allowance: newSalary.allowance,
          project: projectName,
          effectiveFrom: TODAY_STR,
          effectiveTo: null,
          isActive: true,
          reason: newSalary.reason,
          changedBy: role,
          changedAt: newSalary.changedAt,
        }).catch((err) => console.error('Gagal simpan gaji khusus project ke backend:', err));
      }
    }

    // Genesis Riwayat Jabatan, sama alasannya seperti Riwayat Penempatan Proyek di atas.
    setRoleHistory((prev) => [
      {
        id: `ROL-${emp.id}-${Date.now()}`,
        manpowerId: emp.id,
        role: addRole,
        dateStart: TODAY_STR,
        dateEnd: null,
        isActive: true,
      },
      ...prev,
    ]);

    // Langsung masukin ke Absensi hari ini juga - biar konek, nggak perlu tambah manual lagi.
    addToTodayAttendance(newManpower);

    setShowAddForm(false);
    setAddEmployeeId('');
    setAddSearch('');
  };

  // --------------------------------------------------------------------
  // STATE: filter periode
  // --------------------------------------------------------------------
  const [filterType, setFilterType] = useState<FilterType>('monthly');
  const [dailyDate, setDailyDate] = useState(TODAY_STR);
  const [weeklyWeek, setWeeklyWeek] = useState(getISOWeekString(TODAY));
  const [monthlyMonth, setMonthlyMonth] = useState(`${TODAY.getFullYear()}-${pad2(TODAY.getMonth() + 1)}`);
  const [yearlyYear, setYearlyYear] = useState(String(TODAY.getFullYear()));
  const [customStart, setCustomStart] = useState(toDateStr(addDays(TODAY, -13)));
  const [customEnd, setCustomEnd] = useState(TODAY_STR);

  // --------------------------------------------------------------------
  // STATE: loading skeleton (simulasi delay saat filter/refresh berubah)
  // --------------------------------------------------------------------
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 380);
    return () => clearTimeout(t);
  }, [filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd, projectName]);

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 500);
  };

  // --------------------------------------------------------------------
  // STATE: search & pagination tabel
  // --------------------------------------------------------------------
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  // Expand baris periode (Weekly/Monthly/Yearly/Custom) buat lihat siapa aja orangnya
  // di periode itu - accordion, cuma satu yang bisa kebuka dalam satu waktu.
  const [expandedPeriodId, setExpandedPeriodId] = useState<string | null>(null);

  useEffect(() => { setPage(1); setTableSearch(''); setExpandedPeriodId(null); }, [filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd]);

  const getPersonBreakdown = (rangeStart: string, rangeEnd: string) => {
    const entries = entriesInRange(pool, rangeStart, rangeEnd);
    const byPerson = new Map<string, { personId: string; name: string; role: string; employeeTypeLabel: 'SPK Harian' | 'PKWT'; mandays: number; hariHadir: number; hariStandby: number; hariTercatat: number }>();
    entries.forEach((e) => {
      if (!byPerson.has(e.personId)) {
        byPerson.set(e.personId, { personId: e.personId, name: e.name, role: e.role, employeeTypeLabel: e.employeeTypeLabel, mandays: 0, hariHadir: 0, hariStandby: 0, hariTercatat: 0 });
      }
      const p = byPerson.get(e.personId)!;
      p.mandays += e.mandayValue;
      if (e.status === 'Hadir' && !e.isStandby) p.hariHadir += 1;
      if (e.isStandby) p.hariStandby += 1;
      p.hariTercatat += 1;
    });
    return Array.from(byPerson.values()).sort((a, b) => b.mandays - a.mandays);
  };

  // --------------------------------------------------------------------
  // Bangun trend chart + period rows + (khusus daily) daftar per-orang
  // --------------------------------------------------------------------
  const { trend, periodRows, dailyRoster, periodSubtitle } = useMemo(() => {
    if (filterType === 'daily') {
      // Trend: 14 hari terakhir s/d tanggal terpilih
      const trendPts: TrendPoint[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = addDays(new Date(dailyDate), -i);
        const dateStr = toDateStr(d);
        const dayEntries = pool.filter((e) => e.date === dateStr);
        trendPts.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, mandays: dayEntries.filter((e) => e.status === 'Hadir').length });
      }
      const dayEntries = pool.filter((e) => e.date === dailyDate);
      return {
        trend: trendPts,
        periodRows: [] as PeriodRow[],
        dailyRoster: dayEntries,
        periodSubtitle: `Tren 14 hari terakhir s/d ${dailyDate}`,
      };
    }

    if (filterType === 'weekly') {
      const anchorMonday = isoWeekToMonday(weeklyWeek);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let w = 7; w >= 0; w--) {
        const monday = addDays(anchorMonday, -w * 7);
        const sunday = addDays(monday, 6);
        const rangeStart = toDateStr(monday);
        const rangeEnd = toDateStr(sunday);
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, 7);
        const label = `${monday.getDate()}/${monday.getMonth() + 1}`;
        trendPts.push({ label, mandays: stats.totalMandays });
        rows.push({
          id: `week-${rangeStart}`,
          period: `${monday.getDate()} - ${sunday.getDate()} ${MONTH_NAMES_SHORT[sunday.getMonth()]} ${sunday.getFullYear()}`,
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 8 minggu terakhir s/d minggu ${weeklyWeek}` };
    }

    if (filterType === 'monthly') {
      const [yStr, mStr] = monthlyMonth.split('-');
      const anchor = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let m = 5; m >= 0; m--) {
        const monthDate = addMonths(anchor, -m);
        const y = monthDate.getFullYear();
        const mi = monthDate.getMonth();
        const total = daysInMonth(y, mi);
        const rangeStart = `${y}-${pad2(mi + 1)}-01`;
        const rangeEnd = `${y}-${pad2(mi + 1)}-${pad2(total)}`;
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, total);
        trendPts.push({ label: `${MONTH_NAMES_SHORT[mi]} ${String(y).slice(2)}`, mandays: stats.totalMandays });
        rows.push({
          id: `month-${rangeStart}`,
          period: `${MONTH_NAMES_LONG[mi]} ${y}`,
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 6 bulan terakhir s/d ${MONTH_NAMES_LONG[anchor.getMonth()]} ${anchor.getFullYear()}` };
    }

    if (filterType === 'yearly') {
      const anchorYear = parseInt(yearlyYear, 10);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let y = 4; y >= 0; y--) {
        const year = anchorYear - y;
        const rangeStart = `${year}-01-01`;
        const rangeEnd = `${year}-12-31`;
        const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, isLeap ? 366 : 365);
        trendPts.push({ label: String(year), mandays: stats.totalMandays });
        rows.push({
          id: `year-${year}`,
          period: String(year),
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 5 tahun terakhir s/d ${yearlyYear}` };
    }

    // custom range
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    const trendPts: TrendPoint[] = [];
    const rows: PeriodRow[] = [];
    let cursor = new Date(start);
    const endDate = new Date(end);
    let guard = 0;
    while (cursor <= endDate && guard < 366) {
      const dateStr = toDateStr(cursor);
      const entries = pool.filter((e) => e.date === dateStr);
      const stats = summarize(entries, headcount, 1);
      trendPts.push({ label: dateStr.slice(5), mandays: stats.totalMandays });
      rows.push({
        id: `custom-${dateStr}`,
        period: dateStr,
        headcount,
        totalMandays: stats.totalMandays,
        attendance: stats.attendance,
        utilisasi: stats.utilisasi,
        rangeStart: dateStr,
        rangeEnd: dateStr,
      });
      cursor = addDays(cursor, 1);
      guard++;
    }
    return { trend: trendPts, periodRows: rows, dailyRoster: [], periodSubtitle: `${start} s/d ${end}` };
  }, [pool, headcount, filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd]);

  // --------------------------------------------------------------------
  // Summary cards: agregat dari seluruh rentang yang lagi ditampilkan (ikut filter)
  // --------------------------------------------------------------------
  const summaryEntries = useMemo(() => {
    if (filterType === 'daily') return pool.filter((e) => e.date === dailyDate);
    if (periodRows.length === 0) return [];
    const start = periodRows[0].rangeStart;
    const end = periodRows[periodRows.length - 1].rangeEnd;
    return entriesInRange(pool, start, end);
  }, [pool, filterType, dailyDate, periodRows]);

  const summaryDays = filterType === 'daily'
    ? 1
    : (() => {
        if (periodRows.length === 0) return 1;
        const start = new Date(periodRows[0].rangeStart);
        const end = new Date(periodRows[periodRows.length - 1].rangeEnd);
        return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
      })();

  const summaryStats = summarize(summaryEntries, headcount, summaryDays);

  // --------------------------------------------------------------------
  // Distribusi status kehadiran (pie chart) - dari rentang yang sama dengan summary
  // --------------------------------------------------------------------
  const statusDistribution = useMemo(() => {
    return STATUS_LIST.map((status) => ({
      status,
      count: summaryEntries.filter((e) => e.status === status).length,
    })).filter((s) => s.count > 0);
  }, [summaryEntries]);

  // --------------------------------------------------------------------
  // Search + pagination
  // --------------------------------------------------------------------
  const dailyFiltered = dailyRoster.filter((r) =>
    r.name.toLowerCase().includes(tableSearch.toLowerCase()) || r.role.toLowerCase().includes(tableSearch.toLowerCase())
  );
  const periodFiltered = periodRows.filter((r) => r.period.toLowerCase().includes(tableSearch.toLowerCase()));

  const isDaily = filterType === 'daily';
  const totalRows = isDaily ? dailyFiltered.length : periodFiltered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedDaily = dailyFiltered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pagedPeriod = periodFiltered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const periodColumnLabel = filterType === 'weekly' ? 'Minggu' : filterType === 'monthly' ? 'Bulan' : filterType === 'yearly' ? 'Tahun' : 'Tanggal';

  // --------------------------------------------------------------------
  // Export handlers
  // --------------------------------------------------------------------
  const handleExportExcel = () => {
    if (isDaily) {
      exportRowsToCSV(
        `Mandays_${projectName}_${dailyDate}.csv`,
        ['Nama', 'Jabatan', 'Tipe', 'Shift', 'Status', 'Nilai Manday'],
        dailyFiltered.map((r) => [r.name, r.role, r.employeeTypeLabel, r.shift, r.status, r.mandayValue])
      );
    } else {
      exportRowsToCSV(
        `Mandays_${projectName}_${filterType}.csv`,
        [periodColumnLabel, 'Headcount', 'Total Mandays', 'Attendance (%)', 'Utilisasi (%)'],
        periodFiltered.map((r) => [r.period, r.headcount, r.totalMandays, r.attendance, r.utilisasi])
      );
    }
  };

  const handleExportPDF = () => {
    if (isDaily) {
      exportRowsToPDF(
        `Mandays ${projectName} - ${dailyDate}`,
        ['Nama', 'Jabatan', 'Tipe', 'Shift', 'Status', 'Manday'],
        dailyFiltered.map((r) => [r.name, r.role, r.employeeTypeLabel, r.shift, r.status, r.mandayValue])
      );
    } else {
      exportRowsToPDF(
        `Mandays ${projectName} - ${filterType}`,
        [periodColumnLabel, 'Headcount', 'Total Mandays', 'Attendance %', 'Utilisasi %'],
        periodFiltered.map((r) => [r.period, r.headcount, r.totalMandays, `${r.attendance}%`, `${r.utilisasi}%`])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= BREADCRUMB + HEADER ================= */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            <button onClick={onBack} className="hover:text-slate-700 transition-colors flex items-center gap-1">
              <ArrowLeft className="w-3 h-3" /> Rekap Mandays
            </button>
            <ChevronRight className="w-3 h-3" />
            <span className="text-slate-600">{projectName}</span>
          </div>
          <h1 className="text-lg font-bold text-slate-800">{projectName}</h1>
          <p className="text-xs text-slate-400 mt-0.5 max-w-xl">
            Analisis mandays &amp; utilisasi manpower untuk proyek/site ini - {headcount} manpower terdaftar, diperbarui otomatis mengikuti filter periode di bawah.
          </p>
        </div>
        <button
          onClick={() => setShowAddForm((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" /> Tambah Karyawan
        </button>
      </div>

      {/* Form tambah karyawan - pilih dari Database Karyawan yang belum punya data payroll,
          langsung ditempatkan ke proyek ini & otomatis muncul juga di Absensi. */}
      {showAddForm && (
        <Card>
          <div className="mb-3">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Tambah Karyawan ke {projectName}</span>
            <span className="text-[10px] text-slate-400">Konek otomatis ke Database Karyawan & Absensi.</span>
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Pilih Karyawan (dari Database Karyawan)</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Cari nama / NIK..."
                  value={addSearch}
                  onChange={(e) => { setAddSearch(e.target.value); setAddEmployeeId(''); setAddPickerOpen(true); }}
                  onFocus={() => setAddPickerOpen(true)}
                  onBlur={() => setTimeout(() => setAddPickerOpen(false), 150)}
                  className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                {addPickerOpen && (
                  <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg">
                    {filteredUnassigned.length === 0 ? (
                      <p className="text-[10px] text-slate-400 px-3 py-2">Semua karyawan sudah ada di proyek ini. Tambah karyawan baru dulu di menu Database Karyawan.</p>
                    ) : (
                      filteredUnassigned.map((e) => {
                        const asal = proyekSaatIni(e.id);
                        return (
                          <button
                            type="button"
                            key={e.id}
                            onMouseDown={() => {
                              setAddEmployeeId(e.id);
                              setAddSearch(`${e.fullName} (${e.id})`);
                              setAddPickerOpen(false);
                            }}
                            className={cn(
                              "w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition-colors",
                              addEmployeeId === e.id ? "bg-blue-50 font-bold text-blue-700" : "text-slate-700"
                            )}
                          >
                            {e.fullName} <span className="text-slate-400 font-mono">({e.id})</span>
                            {asal && <span className="block text-[9px] text-amber-600">sekarang di {asal}</span>}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
              {!addEmployeeId && addSearch && !addPickerOpen && (
                <p className="text-[10px] text-amber-600 mt-1">Pilih salah satu karyawan dari daftar dulu.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Jabatan</label>
                <select value={addRole} onChange={(e) => setAddRole(e.target.value)} className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer">
                  {refRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                {(() => {
                  const selectedEmp = employees.find((e) => e.id === addEmployeeId);
                  if (!addEmployeeId) return null;
                  const asal = proyekSaatIni(addEmployeeId);
                  if (asal && asal !== projectName) {
                    return (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-[11px] text-blue-700 mb-2">
                        ℹ️ Karyawan ini juga sedang bertugas di <b>{asal}</b>. Menyimpan di sini akan MENAMBAH penugasan aktif di proyek ini, bukan memindahkan - penugasannya di {asal} tetap aktif.
                      </div>
                    );
                  }
                  return null;
                })()}
                {(() => {
                  const selectedEmp = employees.find((e) => e.id === addEmployeeId);
                  if (!addEmployeeId) return null;
                  if (!selectedEmp?.employeeType) {
                    return (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-700">
                        ⚠️ Karyawan ini belum punya Tipe Karyawan & rate gaji di Database Karyawan. Isi dulu di sana.
                      </div>
                    );
                  }
                  return (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                        Rate Payroll ({selectedEmp.employeeType}) khusus proyek ini - awalnya diisi dari rate default yang aktif, boleh diubah
                      </span>
                      {selectedEmp.employeeType === 'Bulanan' ? (
                        <div>
                          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Gaji Pokok</label>
                          <CurrencyInput
                            value={addBasicSalary}
                            onChange={setAddBasicSalary}
                            className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Gaji Harian</label>
                            <CurrencyInput value={addDailyRate} onChange={setAddDailyRate} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                          </div>
                          <div>
                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Standby</label>
                            <CurrencyInput value={addStandbyRate} onChange={setAddStandbyRate} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                          </div>
                          <div>
                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Overtime / 0.5 Jam</label>
                            <CurrencyInput value={addOvertimeRate} onChange={setAddOvertimeRate} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                          </div>
                          <div>
                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Allowance</label>
                            <CurrencyInput value={addAllowance} onChange={setAddAllowance} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setShowAddForm(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">Batal</button>
              <button
                onClick={handleAddEmployee}
                disabled={!addEmployeeId}
                className={cn("px-4 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm", !addEmployeeId ? "bg-slate-200 text-slate-400 cursor-not-allowed" : "bg-emerald-600 hover:bg-emerald-700 text-white")}
              >
                Simpan & Tambahkan
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* ================= SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Users className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{headcount} Orang</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><Briefcase className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Mandays</p>
            <h3 className="text-lg font-bold text-slate-900">{summaryStats.totalMandays.toLocaleString()}</h3>
          </div>
        </div>
      </div>

      {/* ================= FILTER PERIODE ================= */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between">
          <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
            {([
              ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['custom', 'Custom Range'],
            ] as [FilterType, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterType(key)}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                  filterType === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {filterType === 'daily' && (
              <input type="date" value={dailyDate} onChange={(e) => setDailyDate(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'weekly' && (
              <input type="week" value={weeklyWeek} onChange={(e) => setWeeklyWeek(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'monthly' && (
              <input type="month" value={monthlyMonth} onChange={(e) => setMonthlyMonth(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'yearly' && (
              <select value={yearlyYear} onChange={(e) => setYearlyYear(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700 cursor-pointer">
                {Array.from({ length: 6 }, (_, i) => String(TODAY.getFullYear() - 4 + i)).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {filterType === 'custom' && (
              <div className="flex items-center gap-2">
                <input type="date" value={customStart} max={customEnd} onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
                <span className="text-slate-300">&rarr;</span>
                <input type="date" value={customEnd} min={customStart} onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* ================= GRAFIK: TREND + DISTRIBUSI ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="mb-4">
            <CardTitle className="mb-0">Trend Mandays</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{periodSubtitle}</span>
          </div>
          {loading ? (
            <div className="h-72 rounded-xl bg-slate-100 animate-pulse" />
          ) : trend.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada data untuk ditampilkan.</div>
          ) : (
            <div className="h-72 animate-in fade-in duration-300">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <RechartsTooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }} formatter={(v) => [`${v} mandays`, 'Total']} />
                  <Line type="monotone" dataKey="mandays" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 2.5, fill: '#2563eb' }} activeDot={{ r: 5 }} animationDuration={500} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4">
            <CardTitle className="mb-0">Distribusi Status Kehadiran</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Periode berjalan</span>
          </div>
          {loading ? (
            <div className="h-56 rounded-xl bg-slate-100 animate-pulse" />
          ) : statusDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada data.</div>
          ) : (
            <div className="animate-in fade-in duration-300">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusDistribution} cx="50%" cy="50%" innerRadius={45} outerRadius={68} paddingAngle={4} dataKey="count" nameKey="status" animationDuration={500}>
                      {statusDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status]} />
                      ))}
                    </Pie>
                    <RechartsTooltip formatter={(v) => [`${v} orang-hari`, 'Jumlah']} contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-3">
                {statusDistribution.map((s) => (
                  <div key={s.status} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] }} />
                      <span className="font-semibold text-slate-700">{s.status}</span>
                    </span>
                    <span className="font-bold text-slate-800">{s.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ================= TABEL DETAIL ================= */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">
              {isDaily ? 'Daftar Manpower Harian' : `Rekap ${periodColumnLabel}an`}
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Menampilkan {totalRows} data</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder={isDaily ? "Cari nama/jabatan..." : "Cari periode..."}
                value={tableSearch}
                onChange={(e) => { setTableSearch(e.target.value); setPage(1); }}
                className="pl-9 pr-4 py-1.5 w-full sm:w-56 bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
              />
            </div>
            <button onClick={handleRefresh} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors" title="Refresh">
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            </button>
            <button onClick={handleExportExcel} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
            <button onClick={handleExportPDF} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl animate-in fade-in duration-300">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {isDaily ? (
                    <>
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">Jabatan</th>
                      <th className="py-3 px-4 text-center">Tipe</th>
                      <th className="py-3 px-4 text-center">Shift</th>
                      <th className="py-3 px-4 text-center">Status Kehadiran</th>
                      <th className="py-3 px-4 text-center">Nilai Manday</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4">{periodColumnLabel}</th>
                      <th className="py-3 px-4 text-center">Headcount</th>
                      <th className="py-3 px-4 text-center">Total Mandays</th>
                      <th className="py-3 px-4 text-center">Attendance</th>
                      <th className="py-3 px-4 text-center">Utilisasi</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {isDaily ? (
                  pagedDaily.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-400 font-medium">Tidak ada data untuk tanggal/pencarian ini.</td></tr>
                  ) : (
                    pagedDaily.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800">
                          <button onClick={() => setEmployeeDetailTarget(r.personId)} className="hover:text-blue-600 hover:underline transition-colors text-left">
                            {r.name}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{r.role}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={cn(
                            "px-2 py-0.5 rounded text-[9px] font-bold",
                            r.employeeTypeLabel === 'SPK Harian' ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"
                          )}>
                            {r.employeeTypeLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">{r.shift}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {r.isStandby ? (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                              Standby
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold" style={{ backgroundColor: `${STATUS_COLORS[r.status]}1a`, color: STATUS_COLORS[r.status] }}>
                              {r.status}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-blue-600">{r.mandayValue}</td>
                      </tr>
                    ))
                  )
                ) : (
                  pagedPeriod.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-400 font-medium">Tidak ada data yang cocok.</td></tr>
                  ) : (
                    pagedPeriod.map((r) => {
                      const isOpen = expandedPeriodId === r.id;
                      return (
                        <React.Fragment key={r.id}>
                          <tr className={cn("hover:bg-slate-50/50 transition-colors", isOpen && "bg-blue-50/40")}>
                            <td className="py-3 px-4 font-bold text-slate-800">{r.period}</td>
                            <td className="py-3 px-4 text-center font-bold text-slate-700">{r.headcount}</td>
                            <td className="py-3 px-4 text-center font-bold text-blue-600">{r.totalMandays}</td>
                            <td className="py-3 px-4 text-center">
                              <span className={cn(
                                "text-[10px] px-2 py-0.5 rounded-full font-bold",
                                r.attendance >= 90 ? "bg-emerald-100 text-emerald-700" : r.attendance >= 80 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                              )}>
                                {r.attendance}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={cn(
                                "text-[10px] px-2 py-0.5 rounded-full font-bold",
                                r.utilisasi >= 90 ? "bg-emerald-100 text-emerald-700" : r.utilisasi >= 80 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                              )}>
                                {r.utilisasi}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setExpandedPeriodId(isOpen ? null : r.id)}
                                className={cn(
                                  "inline-flex items-center gap-1 px-3 py-1.5 rounded text-[10px] font-bold transition-colors",
                                  isOpen ? "bg-slate-900 text-white hover:bg-slate-800" : "bg-blue-600 text-white hover:bg-blue-700"
                                )}
                              >
                                {isOpen ? 'Tutup' : 'Lihat Detail'}
                              </button>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr>
                              <td colSpan={6} className="p-0 bg-slate-50/60">
                                <div className="p-3">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                                    Detail Manpower - {r.period} ({r.rangeStart} s/d {r.rangeEnd})
                                  </span>
                                  <div className="overflow-x-auto border border-slate-100 rounded-lg bg-white">
                                    <table className="w-full text-left border-collapse">
                                      <thead>
                                        <tr className="bg-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                          <th className="py-2 px-3">Nama</th>
                                          <th className="py-2 px-3">Jabatan</th>
                                          <th className="py-2 px-3 text-center">Tipe</th>
                                          <th className="py-2 px-3 text-center">Hari Tercatat</th>
                                          <th className="py-2 px-3 text-center">Hari Hadir</th>
                                          <th className="py-2 px-3 text-center">Standby</th>
                                          <th className="py-2 px-3 text-center">Total Mandays</th>
                                          <th className="py-2 px-3 text-center">Aksi</th>
                                        </tr>
                                      </thead>
                                      <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                                        {getPersonBreakdown(r.rangeStart, r.rangeEnd).length === 0 ? (
                                          <tr><td colSpan={8} className="py-6 text-center text-slate-400">Tidak ada data manpower di periode ini.</td></tr>
                                        ) : (
                                          getPersonBreakdown(r.rangeStart, r.rangeEnd).map((p) => (
                                            <tr key={p.personId} className="hover:bg-slate-50/50 transition-colors">
                                              <td className="py-2 px-3 font-bold text-slate-800">
                                                <button onClick={() => setEmployeeDetailTarget(p.personId)} className="hover:text-blue-600 hover:underline transition-colors text-left">
                                                  {p.name}
                                                </button>
                                              </td>
                                              <td className="py-2 px-3 text-slate-600">{p.role}</td>
                                              <td className="py-2 px-3 text-center">
                                                <span className={cn(
                                                  "px-2 py-0.5 rounded text-[9px] font-bold",
                                                  p.employeeTypeLabel === 'SPK Harian' ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"
                                                )}>
                                                  {p.employeeTypeLabel}
                                                </span>
                                              </td>
                                              <td className="py-2 px-3 text-center text-slate-600">{p.hariTercatat}</td>
                                              <td className="py-2 px-3 text-center font-bold text-emerald-600">{p.hariHadir}</td>
                                              <td className="py-2 px-3 text-center font-bold text-purple-600">{p.hariStandby}</td>
                                              <td className="py-2 px-3 text-center font-bold text-blue-600">{p.mandays} MD</td>
                                              <td className="py-2 px-3 text-center">
                                                <button
                                                  onClick={() => handleRemoveFromProject(p.personId, p.name)}
                                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
                                                  title="Hapus penugasan dari proyek ini"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                              </td>
                                            </tr>
                                          ))
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between mt-4">
          <span className="text-[11px] text-slate-400 font-mono font-medium">Halaman {currentPage} dari {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage <= 1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}