import React, { useState } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip
} from 'recharts';
import {
  CheckCircle2, XCircle, Search, Plus, Filter,
  ArrowLeft, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Check, X, Pencil, FileDown, Loader2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { resolveHarianRate, getPositionsOnDate } from '../lib/rateResolver';
import { useSocket } from '../context/SocketContext';
import { Role, Manpower, WarningLetter, AttendanceLogEntry } from '../types';
import { STATUS_COLORS, COLORS } from './constants';
import { useConfirm } from '../context/ConfirmContext';

// ============================================================================
// Payroll period helpers: periode gajian TETAP tanggal 12-25 dan 26-11 (bulan
// berikutnya) - bukan bulan kalender. Semua proses generate/kelola/rekap
// mengikuti periode ini.
// ============================================================================
const PAYROLL_CUTOFFS = [12, 26];

interface PayrollPeriod {
  key: string;        // tanggal mulai periode, format YYYY-MM-DD -> id unik periode
  label: string;       // "12 - 25 Juli 2026"
  startDate: Date;
  endDate: Date;
  dates: string[];      // semua tanggal (YYYY-MM-DD) dalam periode ini, urut naik
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const formatRp = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function buildPeriod(startDate: Date, endDate: Date): PayrollPeriod {
  const dates: string[] = [];
  const cur = new Date(startDate);
  while (cur <= endDate) {
    dates.push(toDateStr(cur));
    cur.setDate(cur.getDate() + 1);
  }
  const sameMonth = startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear();
  const label = sameMonth
    ? `${startDate.getDate()} - ${endDate.getDate()} ${endDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`
    : `${startDate.getDate()} ${startDate.toLocaleDateString('id-ID', { month: 'short' })} - ${endDate.getDate()} ${endDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}`;
  return { key: toDateStr(startDate), label, startDate, endDate, dates };
}

function getPeriodForDate(dateStr: string): PayrollPeriod {
  const [y, m, d] = dateStr.split('-').map(Number);
  const monthIdx = m - 1;
  const candidates = PAYROLL_CUTOFFS.filter(c => c <= d);
  let startDay: number, startYear: number, startMonthIdx: number;
  if (candidates.length > 0) {
    startDay = Math.max(...candidates);
    startYear = y;
    startMonthIdx = monthIdx;
  } else {
    startDay = Math.max(...PAYROLL_CUTOFFS);
    startYear = monthIdx === 0 ? y - 1 : y;
    startMonthIdx = monthIdx === 0 ? 11 : monthIdx - 1;
  }
  const startDate = new Date(startYear, startMonthIdx, startDay);

  const idx = PAYROLL_CUTOFFS.indexOf(startDay);
  const nextIdx = (idx + 1) % PAYROLL_CUTOFFS.length;
  const nextDay = PAYROLL_CUTOFFS[nextIdx];
  let nextYear = startYear, nextMonthIdx = startMonthIdx;
  if (nextIdx <= idx) {
    nextMonthIdx += 1;
    if (nextMonthIdx > 11) { nextMonthIdx = 0; nextYear += 1; }
  }
  const nextStartDate = new Date(nextYear, nextMonthIdx, nextDay);
  const endDate = new Date(nextStartDate);
  endDate.setDate(endDate.getDate() - 1);

  return buildPeriod(startDate, endDate);
}

function shiftPeriod(period: PayrollPeriod, direction: 1 | -1): PayrollPeriod {
  if (direction === 1) {
    const nextStart = new Date(period.endDate);
    nextStart.setDate(nextStart.getDate() + 1);
    return getPeriodForDate(toDateStr(nextStart));
  }
  const prevDate = new Date(period.startDate);
  prevDate.setDate(prevDate.getDate() - 1);
  return getPeriodForDate(toDateStr(prevDate));
}

const getEmployeeType = (m: Manpower): 'Harian' | 'Bulanan' => m.employeeType ?? 'Bulanan';

const STATUS_OPTIONS: Array<'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir'> = ['Hadir', 'Standby', 'Cuti', 'Tidak Hadir'];

// Opsi jam overtime: 0 (tidak ada), lalu 1, 1.5, 2, 2.5, ... sampai 12
// Kelipatan 0.5 jam, mulai dari 0.5 (bukan 1) - sesuai satuan rate overtime
// yang emang dihitung per setengah jam.
const OVERTIME_OPTIONS: number[] = [0, ...Array.from({ length: 24 }, (_, i) => 0.5 + i * 0.5)];

const statusBadgeClass = (status: string) => cn(
  "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
  status === 'Hadir' && "bg-emerald-100 text-emerald-800",
  status === 'Standby' && "bg-purple-100 text-purple-800",
  status === 'Cuti' && "bg-amber-100 text-amber-800",
  status === 'Tidak Hadir' && "bg-rose-100 text-rose-800",
  (status === 'Dinas Luar') && "bg-blue-100 text-blue-800",
  (status === 'Sakit/Izin') && "bg-rose-100 text-rose-800"
);

// --- Status disiplin (SP/Blacklist) karyawan, ditarik dari data Surat Peringatan ---
// Dicocokkan lewat ID atau nama (fallback) - sama seperti di Database Karyawan, supaya tetap
// konek walau ID di beberapa data lama formatnya beda.
const SP_SEVERITY: Record<string, number> = { 'SP 1': 1, 'SP 2': 2, 'SP 3': 3, 'Blacklist': 4 };

const matchesManpower = (letter: WarningLetter, entity: { id: string; name: string }) =>
  letter.manpowerId === entity.id || letter.manpowerName.trim().toLowerCase() === entity.name.trim().toLowerCase();

const getActiveDisciplineStatus = (entity: { id: string; name: string }, warningLetters: WarningLetter[]): WarningLetter | null => {
  const active = warningLetters.filter(l => l.status === 'Aktif' && matchesManpower(l, entity));
  if (active.length === 0) return null;
  return [...active].sort((a, b) => (SP_SEVERITY[b.type] ?? 0) - (SP_SEVERITY[a.type] ?? 0))[0];
};

const disciplineBadgeClass = (type: string) => cn(
  "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase inline-block",
  type === 'SP 1' && "bg-amber-100 text-amber-700 border border-amber-200",
  type === 'SP 2' && "bg-orange-100 text-orange-700 border border-orange-200",
  type === 'SP 3' && "bg-rose-100 text-rose-700 border border-rose-200",
  type === 'Blacklist' && "bg-slate-900 text-white border border-slate-900"
);

// Komponen navigator periode payroll (dipakai di tab Harian, Bulanan, & Rekap)
function PeriodNavigator({ period, onChange }: { period: PayrollPeriod; onChange: (p: PayrollPeriod) => void }) {
  return (
    <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1.5">
      <button
        type="button"
        onClick={() => onChange(shiftPeriod(period, -1))}
        className="p-1 rounded hover:bg-slate-200 transition-colors"
        aria-label="Periode sebelumnya"
      >
        <ChevronLeft className="w-4 h-4 text-slate-600" />
      </button>
      <span className="text-xs font-bold text-slate-800 min-w-40 text-center">{period.label}</span>
      <button
        type="button"
        onClick={() => onChange(shiftPeriod(period, 1))}
        className="p-1 rounded hover:bg-slate-200 transition-colors"
        aria-label="Periode berikutnya"
      >
        <ChevronRight className="w-4 h-4 text-slate-600" />
      </button>
      <div className="w-px h-4 bg-slate-200 mx-0.5" />
      {/* Lompat langsung ke periode manapun (termasuk tahun-tahun sebelumnya) tanpa geser satu-satu */}
      <input
        type="date"
        value={toDateStr(period.startDate)}
        onChange={(e) => { if (e.target.value) onChange(getPeriodForDate(e.target.value)); }}
        title="Lompat ke periode lain"
        className="bg-white border border-slate-200 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
      />
    </div>
  );
}

export function AttendanceWidget({ role, detailed = false }: { role: Role; detailed?: boolean }) {
  const { manpowerList, attendanceHistory: history, setAttendanceHistory: setHistory, warningLetters, projectHistory, employees, rateHistory, salaryHistory, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();
  const todayStr = toDateStr(new Date());

  React.useEffect(() => {
    if (history.length === 0) {
      setHistory([{
        date: todayStr,
        records: JSON.parse(JSON.stringify(manpowerList))
      }]);
    }
  }, [history.length, manpowerList, setHistory, todayStr]);

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [projectPickerSearch, setProjectPickerSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'harian' | 'bulanan' | 'rekap'>('harian');
  const [period, setPeriod] = useState<PayrollPeriod>(() => getPeriodForDate(todayStr));
  const [expandedRekapId, setExpandedRekapId] = useState<string | null>(null);
  const [rekapType, setRekapType] = useState<'Harian' | 'Bulanan'>('Harian');

  // ---- Cetak PDF Rekap Absensi: per PROYEK saja (semua karyawan tipe
  // rekapType di proyek ini), bisa dipilih cakupannya per HARI (satu tanggal)
  // atau per PERIODE (periode payroll yang lagi aktif). Dibuat pakai
  // jsPDF + jspdf-autotable (teks/vector asli, bukan screenshot html2canvas)
  // supaya ukuran filenya kecil dan rapi.
  const [showPdfPanel, setShowPdfPanel] = useState(false);
  const [pdfMode, setPdfMode] = useState<'periode' | 'hari'>('periode');
  const [pdfDate, setPdfDate] = useState<string>(todayStr);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [shiftFilter, setShiftFilter] = useState<'Semua' | 'Pagi' | 'Siang' | 'Pagi & Siang'>('Semua');
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Tipe karyawan yang sedang dikelola, ditentukan dari tab aktif (harian/bulanan)
  const activeEmployeeType: 'Harian' | 'Bulanan' = viewMode === 'bulanan' ? 'Bulanan' : 'Harian';

  const currentData = selectedDate ? history.find(h => h.date === selectedDate) : (history.length > 0 ? history[0] : null);

  // Karyawan cuma dianggap "aktif" di proyek ini pada tanggal tertentu kalau
  // ada entri Riwayat Penempatan (ProjectPlacementEntry) yang nyakup tanggal
  // itu. Kalau belum ada histori penempatan sama sekali buat orang itu di
  // proyek ini (data lama sebelum fitur ini ada), tetap ditampilkan sebagai
  // fallback biar nggak tiba-tiba "ilang" dari Absensi.
  const isActiveInProjectOnDate = (manpowerId: string, project: string, date: string): boolean => {
    const entries = projectHistory.filter((p) => p.manpowerId === manpowerId && p.project === project);
    if (entries.length === 0) return true;
    return entries.some((e) => e.dateStart <= date && (!e.dateEnd || e.dateEnd >= date));
  };

  // Saat lagi Kelola Absensi tanggal tertentu (bukan mini-widget/rekap), tampilkan
  // OTOMATIS seluruh roster karyawan proyek ini (sesuai tipe Harian/Bulanan aktif) -
  // digabung sama data yang udah pernah diisi utk tanggal itu (kalau ada). Jadi admin
  // nggak perlu tambah/hapus karyawan manual lagi - tinggal atur status per orang.
  // Roster JUGA difilter sesuai periode penugasan masing-masing karyawan, biar
  // nama karyawan yang belum mulai/udah selesai penugasannya nggak nongol.
  //
  // FIX: dulu roster-nya difilter pakai `m.project === selectedProject`, padahal
  // Manpower.project cuma nyimpen SATU proyek per karyawan. Karyawan yang megang
  // 2+ proyek sekaligus jadi CUMA nongol di absensi salah satu proyeknya aja
  // (proyek yang kebetulan tersimpan di kolom itu), ilang dari absensi proyek
  // yang lain. Sekarang keanggotaan proyek ditentukan dari projectHistory
  // (ProjectPlacementEntry, bisa banyak baris per karyawan) - bukan dari
  // manpowerList.project.
  const projectMemberIds = React.useMemo(() => {
    if (!selectedProject) return new Set<string>();
    const withHistory = new Set(projectHistory.filter((p) => p.project === selectedProject).map((p) => p.manpowerId));
    // Fallback buat data lama (sebelum fitur Riwayat Penempatan ada): karyawan
    // yang manpower.project-nya = proyek ini TAPI belum pernah punya baris
    // projectHistory sama sekali, tetap dianggap anggota proyek ini.
    manpowerList.forEach((m) => {
      if (m.project === selectedProject && !projectHistory.some((p) => p.manpowerId === m.id)) {
        withHistory.add(m.id);
      }
    });
    return withHistory;
  }, [projectHistory, manpowerList, selectedProject]);

  // Roster gabungan (anggota aktif proyek + data yang udah tersimpan) buat
  // SATU tanggal tertentu - dipakai baik di "Kelola Absensi" (currentRecords)
  // MAUPUN di ringkasan per-tanggal (periodDatesSummary), biar "Total
  // Karyawan" selalu keitung dari SELURUH anggota proyek hari itu (bukan cuma
  // yang kebetulan udah punya baris absensi tersimpan). Yang belum pernah
  // diisi otomatis dianggap "Tidak Hadir" (default), bukan nggak kehitung
  // sama sekali.
  // Posisi-posisi yang berlaku utk orang ini di project ini PADA tanggal itu
  // (diisi di Modul Proyek -> Gaji & Posisi). Kalau >1, admin milih posisi
  // yang dikerjakan hari itu - disimpan di kolom `role` record absensi, dan
  // rate-nya ikut posisi itu.
  const getPositionsFor = (m: Pick<Manpower, 'id' | 'employeeType'>, date: string): string[] => {
    if (!selectedProject) return [];
    const source = getEmployeeType(m as Manpower) === 'Bulanan' ? salaryHistory : rateHistory;
    return getPositionsOnDate(source, m.id, selectedProject, date);
  };

  const getRosterForDate = (date: string): Manpower[] => {
    if (!selectedProject) return [];
    const dayData = history.find(h => h.date === date);
    return manpowerList
      .filter(m => projectMemberIds.has(m.id) && getEmployeeType(m) === activeEmployeeType && isActiveInProjectOnDate(m.id, selectedProject, date))
      .map(m => {
        const override = dayData?.records.find(r => r.id === m.id && r.project === selectedProject);
        if (override) return override;
        return {
          ...m,
          role: getPositionsFor(m, date)[0] || m.role,
          project: selectedProject,
          status: 'Tidak Hadir' as const,
          shift: undefined,
          overtimeHours: 0,
          allowanceGiven: false,
        };
      });
  };

  // Sama kayak getRosterForDate di atas, tapi tipe karyawannya (Harian/Bulanan)
  // bisa dipilih bebas (bukan cuma ngikut tab aktif) - dipakai buat cetak PDF
  // Rekap Absensi per-hari, yang harus ngikut rekapType (bisa beda dari
  // viewMode Harian/Bulanan yang lagi kebuka di tab sebelah).
  const getRosterForDateByType = (date: string, type: 'Harian' | 'Bulanan'): Manpower[] => {
    if (!selectedProject) return [];
    const dayData = history.find(h => h.date === date);
    return manpowerList
      .filter(m => projectMemberIds.has(m.id) && getEmployeeType(m) === type && isActiveInProjectOnDate(m.id, selectedProject, date))
      .map(m => {
        const override = dayData?.records.find(r => r.id === m.id && r.project === selectedProject);
        if (override) return override;
        return {
          ...m,
          role: getPositionsFor(m, date)[0] || m.role,
          project: selectedProject,
          status: 'Tidak Hadir' as const,
          shift: undefined,
          overtimeHours: 0,
          allowanceGiven: false,
        };
      });
  };

  const currentRecords = (selectedDate && selectedProject && viewMode !== 'rekap')
    ? getRosterForDate(selectedDate)
    : (currentData?.records || []).filter(m => {
        if (!selectedProject) return true;
        if (m.project !== selectedProject) return false;
        return true;
      });

  const absensiCounts: Record<string, number> = { 'Hadir': 0, 'Standby': 0, 'Cuti': 0, 'Tidak Hadir': 0 };
  currentRecords.forEach(m => {
    if (absensiCounts[m.status] !== undefined) absensiCounts[m.status]++;
  });

  // Upsert: kalau record buat orang ini di tanggal tsb belum ada di history (karena
  // tadinya cuma "virtual" dari roster), otomatis dibuatkan sekalian pas statusnya diubah.
  // Kirim satu record absensi (upsert) ke backend - dipanggil abis local
  // state di-update, biar tampilan tetap responsif nggak nunggu network dulu.
  // Kirim absensi ke backend. Return promise-nya biar pemanggil bisa nunggu
  // beneran sukses/gagal - SEBELUMNYA gagal cuma di-console.warn (nggak
  // kelihatan sama sekali di UI), jadi status/overtime/dll bisa keliatan
  // "berhasil diubah" padahal nggak pernah kesimpen ke database - dan ilang
  // lagi begitu aplikasi ditutup/dibuka ulang. Sekarang tiap handler di
  // bawah nunggu hasil promise ini dan kasih tau ADMIN kalau gagal.
  const attendancePayload = (date: string, person: Manpower) => ({
    date,
    employeeId: person.id,
    name: person.name,
    role: person.role,
    project: person.project,
    employeeType: person.employeeType || null,
    status: person.status,
    shift: person.shift || null,
    overtimeHours: person.overtimeHours || 0,
    allowanceGiven: !!person.allowanceGiven,
  });
  const syncAttendanceToBackend = (date: string, person: Manpower) =>
    api.post('/api/attendance', attendancePayload(date, person));

  // ---- Riwayat perubahan absensi (siapa ngubah apa & kapan) utk tanggal +
  // project yang lagi dibuka. Dicatat SERVER (nama user diambil dari akun
  // login), di sini cuma ditampilkan.
  const { socket } = useSocket();
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const fetchLogs = React.useCallback(() => {
    if (!selectedDate || !selectedProject) return;
    api.get(`/api/attendance/logs?date=${encodeURIComponent(selectedDate)}&project=${encodeURIComponent(selectedProject)}`)
      .then((data: AttendanceLogEntry[]) => setAttendanceLogs(data))
      .catch((err) => console.error('Gagal ambil riwayat absensi:', err));
  }, [selectedDate, selectedProject]);
  React.useEffect(() => {
    setAttendanceLogs([]);
    fetchLogs();
  }, [fetchLogs]);
  React.useEffect(() => {
    if (!socket) return;
    const onLog = (log: AttendanceLogEntry) => {
      if (log.date === selectedDate && log.project === selectedProject) {
        setAttendanceLogs((prev) => (prev.some((l) => l.id === log.id) ? prev : [log, ...prev]));
      }
    };
    socket.on('attendance-log:created', onLog);
    return () => { socket.off('attendance-log:created', onLog); };
  }, [socket, selectedDate, selectedProject]);

  // Checklist: karyawan yang dicentang buat diubah statusnya sekaligus.
  // Direset tiap ganti tanggal/proyek/tab biar nggak nyangkut ke hari lain.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  React.useEffect(() => { setSelectedIds(new Set()); }, [selectedDate, selectedProject, viewMode]);

  // Terapkan patch ke beberapa orang SEKALIGUS di state lokal (1x setHistory).
  // Match id DAN project - orang yang sama bisa punya record lain di proyek
  // lain pada tanggal yang sama, jangan sampai ketimpa.
  const applyLocal = (date: string, updates: Manpower[]) => {
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === date);
      if (idx < 0) return [...prev, { date, records: updates }].sort((a, b) => b.date.localeCompare(a.date));
      let records = prev[idx].records;
      updates.forEach((u) => {
        const exists = records.some(m => m.id === u.id && m.project === u.project);
        records = exists ? records.map(m => (m.id === u.id && m.project === u.project) ? u : m) : [...records, u];
      });
      const next = [...prev];
      next[idx] = { ...next[idx], records };
      return next;
    });
  };

  // Simpan 1 orang (dipanggil semua handler per baris). Upsert: kalau record
  // buat orang ini di tanggal tsb belum ada (tadinya cuma "virtual" dari
  // roster), otomatis dibuatkan. Abis sukses, info "terakhir diubah oleh"
  // diambil dari balasan server + riwayat di-refresh.
  const savePerson = (id: string, patch: Partial<Manpower>, successText?: string) => {
    if (!selectedDate) return;
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    const date = selectedDate;
    const updated = { ...person, ...patch };
    applyLocal(date, [updated]);
    syncAttendanceToBackend(date, updated)
      .then((saved: any) => {
        applyLocal(date, [{ ...updated, updatedBy: saved?.updatedBy || undefined, updatedAt: saved?.updatedAt || undefined }]);
        fetchLogs();
        if (successText) triggerNotification(successText);
      })
      .catch((err) => {
        console.error('Gagal simpan absensi ke backend:', err);
        triggerNotification(`GAGAL simpan ke database: ${err.message}. Coba ubah lagi.`, 'error');
      });
  };

  // Shift cuma relevan buat status Hadir (nentuin 50%/100% gaji harian).
  // Overtime tetap relevan buat Hadir & Standby, direset kalau Cuti/Tidak Hadir.
  // `defaultShift` = shift yang dipakai kalau orangnya belum punya shift:
  // ubah satu-satu default 'Pagi', checklist massal default 'Pagi & Siang'
  // (hadir penuh). Yang udah Hadir dengan shift tertentu nggak ditimpa.
  const statusPatch = (person: Manpower, nextStatus: 'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir', defaultShift: 'Pagi' | 'Pagi & Siang' = 'Pagi'): Partial<Manpower> =>
    nextStatus === 'Hadir'
      ? { status: nextStatus, shift: (person.status === 'Hadir' && person.shift) || defaultShift }
      : nextStatus === 'Standby'
        ? { status: nextStatus, shift: undefined }
        : { status: nextStatus, shift: undefined, overtimeHours: 0 };

  const handleStatusChange = (id: string, nextStatus: 'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir') => {
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    savePerson(id, statusPatch(person, nextStatus), `Status berhasil diubah menjadi ${nextStatus}`);
  };

  const handleShiftChange = (id: string, nextShift: 'Pagi' | 'Siang' | 'Pagi & Siang') =>
    savePerson(id, { shift: nextShift }, `Shift berhasil diubah menjadi ${nextShift}`);

  const handleOvertimeChange = (id: string, hours: number) =>
    savePerson(id, { overtimeHours: hours }, `Overtime berhasil diubah menjadi ${hours} jam`);

  // Toggle Allowance "diberikan" buat tanggal & orang ini aja - dijumlahkan
  // ke Gaji Harian di Gaji Harian & Kasbon kalau dicentang. Nominal
  // Allowance-nya ikut rate project + posisi hari itu.
  const updateAllowance = (id: string, given: boolean) => savePerson(id, { allowanceGiven: given });

  // Ganti posisi yang dikerjakan hari itu (kalau orangnya punya >1 posisi di
  // project ini) - rate gaji hari itu ikut posisi ini.
  const handlePositionChange = (id: string, position: string) =>
    savePerson(id, { role: position }, `Posisi berhasil diubah menjadi ${position}`);

  // Ubah status SEMUA yang dicentang sekaligus (1 request ke server).
  const handleBulkStatus = async (nextStatus: 'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir') => {
    if (!selectedDate) return;
    const date = selectedDate;
    const targets = currentRecords.filter(m => selectedIds.has(m.id));
    if (targets.length === 0) return;
    // Konfirmasi dulu - ubah massal gampang kepencet & langsung kepake di
    // rekap gaji. Sebut tanggal, status, & (sebagian) nama yang kena.
    const names = targets.slice(0, 5).map(m => `- ${m.name}`).join('\n') + (targets.length > 5 ? `\n...dan ${targets.length - 5} lainnya` : '');
    const shiftNote = nextStatus === 'Hadir' ? ' (shift Pagi & Siang)' : '';
    const dateLabel = new Date(date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!(await askConfirm(`Apakah kamu yakin mau menandai ${targets.length} karyawan sebagai ${nextStatus}${shiftNote} pada ${dateLabel}?\n\n${names}`, { title: 'Ubah Absensi Sekaligus', confirmText: `Ya, Tandai ${nextStatus}` }))) return;
    const updates = targets.map(m => ({ ...m, ...statusPatch(m, nextStatus, 'Pagi & Siang') }));
    applyLocal(date, updates);
    api.post('/api/attendance/bulk', { records: updates.map(u => attendancePayload(date, u)) })
      .then((saved: any[]) => {
        const byId = new Map((saved || []).map((r) => [r.employeeId, r]));
        applyLocal(date, updates.map(u => ({ ...u, updatedBy: byId.get(u.id)?.updatedBy || undefined, updatedAt: byId.get(u.id)?.updatedAt || undefined })));
        fetchLogs();
        setSelectedIds(new Set());
        triggerNotification(`${updates.length} karyawan ditandai ${nextStatus}`);
      })
      .catch((err) => {
        console.error('Gagal simpan absensi massal ke backend:', err);
        triggerNotification(`GAGAL simpan ke database: ${err.message}. Coba ulangi lagi.`, 'error');
      });
  };

  // Filtering untuk halaman Kelola Absensi
  const filteredList = currentRecords.filter(m => {
    const matchesSearch =
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "Semua" || m.status === statusFilter;
    const matchesShift = viewMode !== 'harian' || shiftFilter === 'Semua' || m.shift === shiftFilter;
    return matchesSearch && matchesStatus && matchesShift;
  });

  const total = currentRecords.length;
  const chartData = Object.entries(absensiCounts).map(([status, count]) => ({ status, count }));

  // Gabungan proyek dari manpowerList (proyek utama tiap karyawan) DAN
  // projectHistory (semua proyek yang pernah/sedang dipegang, termasuk yang
  // ke-2/ke-3 dst per karyawan) - biar proyek yang cuma jadi "penempatan
  // tambahan" seseorang tetap muncul di daftar proyek Absensi.
  const availableProjects = Array.from(new Set([
    ...manpowerList.map(m => m.project),
    ...projectHistory.map(p => p.project),
  ]));

  // Ringkasan per tanggal dalam periode terpilih, untuk tab Harian/Bulanan.
  // Selalu tampilkan semua tanggal dalam periode (walau masih 0 karyawan) - admin bisa masuk ke
  // "Kelola Absensi" tanggal manapun untuk menambahkan karyawan pada tanggal itu.
  //
  // FIX: "Total Karyawan" dulu cuma ngitung baris yang UDAH KESIMPEN di
  // absensi tanggal itu (h?.records) - jadi kalau admin belum sempat klik
  // status siapa pun di hari itu, orangnya kehitung 0 padahal dia anggota
  // aktif proyek ini hari itu. Sekarang pakai roster gabungan yang sama
  // kayak "Kelola Absensi" (getRosterForDate) - semua anggota proyek hari
  // itu SELALU kehitung di Total, terlepas dari status Hadir/Tidak
  // Hadir/dll-nya (itu bedanya cuma di kolom status, bukan di Total).
  const periodDatesSummary = selectedProject ? period.dates.map(date => {
    const recs = getRosterForDate(date);
    const hadir = recs.filter(r => r.status === 'Hadir').length;
    const standby = recs.filter(r => r.status === 'Standby').length;
    const cuti = recs.filter(r => r.status === 'Cuti').length;
    const tidakHadir = recs.filter(r => r.status === 'Tidak Hadir').length;
    return { date, total: recs.length, hadir, standby, cuti, tidakHadir };
  }) : [];

  // Rekap Absensi: kumpulkan seluruh karyawan (Harian & Bulanan) yang punya data di periode ini.
  // Dikelompokkan berdasarkan ID + JENIS (bukan cuma ID) - soalnya secara teori 1 orang yang sama
  // bisa punya catatan Harian di sebagian tanggal dan Bulanan di tanggal lain dalam periode yang
  // sama (kalau ditambahkan lewat tab yang beda-beda). Kalau itu terjadi, dia tetap ditampilkan
  // sebagai 2 baris terpisah (mis. "Bambang Tri - Harian" & "Bambang Tri - Bulanan") supaya hitungan
  // Hadir/Cuti/Tidak Hadir dan info Shift-nya tidak kecampur/salah tampil.
  // ------------------------------------------------------------------
  // KASBON per karyawan per periode. Disimpan lokal di komponen ini dengan
  // kunci "groupKey|tanggalAwalPeriode", jadi tiap periode punya catatan
  // kasbonnya sendiri dan nggak kecampur antar minggu/bulan.
  // ------------------------------------------------------------------
  const [kasbonMap, setKasbonMap] = React.useState<Record<string, number>>({});
  const [editKasbonKey, setEditKasbonKey] = React.useState<string | null>(null);
  const [kasbonDraft, setKasbonDraft] = React.useState('');

  const kasbonKey = (groupKey: string) => `${groupKey}|${period.dates[0] || ''}`;
  const getKasbon = (groupKey: string) => kasbonMap[kasbonKey(groupKey)] || 0;
  const simpanKasbon = (groupKey: string) => {
    const nilai = parseInt(kasbonDraft, 10) || 0;
    setKasbonMap(prev => ({ ...prev, [kasbonKey(groupKey)]: nilai }));
    setEditKasbonKey(null);
    setKasbonDraft('');
  };

  // Rate yang berlaku PADA tanggal tertentu utk project yang lagi direkap -
  // lewat resolveHarianRate (lib/rateResolver.ts), sama persis kayak Gaji
  // Harian & Rekap Gaji: rate KHUSUS project ini dulu, kalau nggak ada baru
  // rate Default, terakhir rate master Employee. Dulu di sini ambil baris
  // PERTAMA yang tanggalnya cocok tanpa lihat project - jadi karyawan yang
  // punya rate Default + rate Project A di tanggal yang sama bisa kehitung
  // pakai rate Default di rekap Project A.
  const getRateForDate = (employeeId: string, date: string, project: string | null = selectedProject, position?: string | null) =>
    resolveHarianRate(employees.find(x => x.id === employeeId), rateHistory, employeeId, date, project, position);

  // Sama kayak getRateForDate di atas, tapi buat karyawan BULANAN - dibaca
  // dari Riwayat Gaji (salaryHistory) dgn prioritas project yang sama.
  // Resolusinya per TANGGAL (bukan per bulan) biar kalau gaji berubah di
  // tengah bulan, tiap hari tetap kena nominal yang berlaku di hari itu.
  const getSalaryRateForDate = (employeeId: string, date: string, project: string | null = selectedProject, position?: string | null) => {
    const emp = employees.find(x => x.id === employeeId);
    const effective = (x: { effectiveFrom: string; effectiveTo?: string | null }) =>
      x.effectiveFrom <= date && (x.effectiveTo == null || x.effectiveTo >= date);
    const latest = <T extends { effectiveFrom: string }>(list: T[]) =>
      list.reduce<T | undefined>((a, b) => (!a || b.effectiveFrom >= a.effectiveFrom ? b : a), undefined);
    const forEmp = salaryHistory.filter(s => s.manpowerId === employeeId && effective(s));
    const inProject = project ? forEmp.filter(s => s.project === project) : [];
    const entry = (position ? latest(inProject.filter(s => s.position === position)) : undefined)
      || latest(inProject)
      || latest(forEmp.filter(s => s.project == null));
    if (entry) {
      // Baris Riwayat Gaji LAMA (dibuat sebelum standbyRate/overtimeRate/
      // allowance ada di tabel ini) nyimpen ketiganya sebagai 0 default -
      // kalau ketiganya 0 BARENGAN, pakai punya master buat 3 field itu.
      const legacyUnset = entry.standbyRate === 0 && entry.overtimeRate === 0 && entry.allowance === 0;
      return {
        basicSalary: entry.amount,
        standbyRate: legacyUnset ? (emp?.standbyRate || 0) : (entry.standbyRate || 0),
        overtimeRate: legacyUnset ? (emp?.overtimeRate || 0) : (entry.overtimeRate || 0),
        allowance: legacyUnset ? (emp?.allowance || 0) : (entry.allowance || 0),
      };
    }
    return {
      basicSalary: emp?.basicSalary || 0,
      standbyRate: emp?.standbyRate || 0,
      overtimeRate: emp?.overtimeRate || 0,
      allowance: emp?.allowance || 0,
    };
  };

  const rekapEmployees = (() => {
    if (!selectedProject) return [];
    const map = new Map<string, {
      groupKey: string; id: string; name: string; role: string; employeeType: 'Harian' | 'Bulanan';
      records: { date: string; role?: string; status: string; shift?: string; overtimeHours?: number; allowanceGiven?: boolean }[];
    }>();
    period.dates.forEach(date => {
      const h = history.find(x => x.date === date);
      if (!h) return;
      h.records.filter(r => r.project === selectedProject).forEach(r => {
        const type = getEmployeeType(r);
        const groupKey = `${r.id}__${type}`;
        if (!map.has(groupKey)) {
          map.set(groupKey, { groupKey, id: r.id, name: r.name, role: r.role, employeeType: type, records: [] });
        }
        map.get(groupKey)!.records.push({
          date, role: r.role, status: r.status, shift: r.shift,
          overtimeHours: r.overtimeHours || 0,
          allowanceGiven: !!r.allowanceGiven,
        });
      });
    });
    return Array.from(map.values())
      .map(e => {
        const sortedRecords = [...e.records].sort((a, b) => a.date.localeCompare(b.date));
        const hadir = sortedRecords.filter(r => r.status === 'Hadir').length;
        const standby = sortedRecords.filter(r => r.status === 'Standby').length;
        const cuti = sortedRecords.filter(r => r.status === 'Cuti').length;
        const tidakHadir = sortedRecords.filter(r => r.status === 'Tidak Hadir').length;

        // ---- Hitung gaji periode ini, formula SAMA PERSIS dengan Gaji Harian
        // & Kasbon: shift 'Pagi & Siang' = 100% gaji harian, cuma 'Pagi' ATAU
        // 'Siang' = 50%. Standby pakai rate sendiri. Overtime per 0.5 jam.
        // Allowance cuma kalau ditandai di absensi hari itu. Rate diambil
        // sesuai TANGGAL-nya (dari Riwayat Rate), bukan rate master sekarang.
        let gajiHarian = 0, gajiStandby = 0, gajiOvertime = 0, gajiAllowance = 0;

        if (e.employeeType === 'Bulanan') {
          // Karyawan BULANAN: gaji pokok tetap flat per bulan (nggak dihitung
          // per hari hadir). Tapi Allowance, Standby, & Overtime tetap
          // dihitung PER HARI sesuai absensi - sama persis kayak karyawan
          // Harian - soalnya kolom Allowance sekarang muncul juga di absensi
          // Bulanan (dicentang per hari, bukan otomatis flat sebulan).
          const periodEndDate = period.dates[period.dates.length - 1] || sortedRecords[sortedRecords.length - 1]?.date || toDateStr(new Date());
          gajiHarian = getSalaryRateForDate(e.id, periodEndDate, selectedProject, sortedRecords[sortedRecords.length - 1]?.role).basicSalary;
          sortedRecords.forEach(r => {
            const rate = getSalaryRateForDate(e.id, r.date, selectedProject, r.role);
            if (r.status === 'Standby') gajiStandby += rate.standbyRate;
            if ((r.status === 'Hadir' || r.status === 'Standby')) {
              if ((r.overtimeHours || 0) > 0) gajiOvertime += ((r.overtimeHours || 0) / 0.5) * rate.overtimeRate;
              if (r.allowanceGiven) gajiAllowance += rate.allowance || 0;
            }
          });
        } else {
          // Karyawan HARIAN: semuanya dihitung per hari sesuai absensi.
          sortedRecords.forEach(r => {
            const rate = getRateForDate(e.id, r.date, selectedProject, r.role);
            if (r.status === 'Hadir') {
              const pct = r.shift === 'Pagi & Siang' ? 1 : (r.shift === 'Pagi' || r.shift === 'Siang') ? 0.5 : 0;
              gajiHarian += (rate.dailyRate || 0) * pct;
            }
            if (r.status === 'Standby') gajiStandby += rate.standbyRate || 0;
            if ((r.status === 'Hadir' || r.status === 'Standby')) {
              if ((r.overtimeHours || 0) > 0) gajiOvertime += ((r.overtimeHours || 0) / 0.5) * (rate.overtimeRate || 0);
              if (r.allowanceGiven) gajiAllowance += rate.allowance || 0;
            }
          });
        }

        const totalGaji = gajiHarian + gajiStandby + gajiOvertime + gajiAllowance;
        const kasbon = getKasbon(e.groupKey);
        const totalBersih = totalGaji - kasbon;

        return {
          ...e, records: sortedRecords, hadir, standby, cuti, tidakHadir,
          hariTercatat: sortedRecords.length,
          gajiHarian, gajiStandby, gajiOvertime, gajiAllowance, totalGaji, kasbon, totalBersih,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.employeeType.localeCompare(b.employeeType));
  })();

  // Hitung gaji SATU HARI aja buat satu karyawan - dipakai khusus cetak PDF
  // mode "Per Hari". Formulanya sama persis dengan loop per-record di dalam
  // rekapEmployees di atas, cuma dipisah jadi fungsi sendiri karena di sini
  // cuma butuh 1 tanggal, bukan direduce sepanjang periode.
  const computeSingleDayPay = (
    employeeId: string,
    type: 'Harian' | 'Bulanan',
    date: string,
    record: { role?: string; status: string; shift?: string; overtimeHours?: number; allowanceGiven?: boolean }
  ) => {
    let gajiHarian = 0, gajiStandby = 0, gajiOvertime = 0, gajiAllowance = 0;
    if (type === 'Bulanan') {
      const rate = getSalaryRateForDate(employeeId, date, selectedProject, record.role);
      if (record.status === 'Standby') gajiStandby += rate.standbyRate;
      if (record.status === 'Hadir' || record.status === 'Standby') {
        if ((record.overtimeHours || 0) > 0) gajiOvertime += ((record.overtimeHours || 0) / 0.5) * rate.overtimeRate;
        if (record.allowanceGiven) gajiAllowance += rate.allowance || 0;
      }
    } else {
      const rate = getRateForDate(employeeId, date, selectedProject, record.role);
      if (record.status === 'Hadir') {
        const pct = record.shift === 'Pagi & Siang' ? 1 : (record.shift === 'Pagi' || record.shift === 'Siang') ? 0.5 : 0;
        gajiHarian += (rate.dailyRate || 0) * pct;
      }
      if (record.status === 'Standby') gajiStandby += rate.standbyRate || 0;
      if (record.status === 'Hadir' || record.status === 'Standby') {
        if ((record.overtimeHours || 0) > 0) gajiOvertime += ((record.overtimeHours || 0) / 0.5) * (rate.overtimeRate || 0);
        if (record.allowanceGiven) gajiAllowance += rate.allowance || 0;
      }
    }
    return { gajiHarian, gajiStandby, gajiOvertime, gajiAllowance, total: gajiHarian + gajiStandby + gajiOvertime + gajiAllowance };
  };

  // Cetak PDF Rekap Absensi - PER PROYEK SAJA (seluruh karyawan tipe
  // rekapType di proyek terpilih, tanpa pilih nama satu-satu), cakupan bisa
  // per HARI (satu tanggal, pdfDate) atau per PERIODE (periode payroll aktif).
  // Dibangun pakai jsPDF + autoTable (tabel teks asli) - BUKAN screenshot
  // html2canvas - supaya hasilnya rapi dan ukuran filenya kecil (beberapa
  // puluh KB, bukan beberapa MB kayak PDF hasil capture gambar).
  const handleDownloadRekapPdf = () => {
    if (!selectedProject) return;
    setIsGeneratingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 12;
      const isHarian = rekapType === 'Harian';
      const scopeLabel = pdfMode === 'hari'
        ? new Date(pdfDate).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        : period.label;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('REKAP ABSENSI', marginX, 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(`Proyek: ${selectedProject}`, marginX, 23);
      doc.text(`${pdfMode === 'hari' ? 'Tanggal' : 'Periode'}: ${scopeLabel}`, marginX, 28.5);
      doc.text(`Jenis Karyawan: ${rekapType}`, marginX, 34);
      doc.setFontSize(8);
      doc.setTextColor(130);
      doc.text(`Dicetak: ${new Date().toLocaleString('id-ID')}`, pageWidth - marginX, 16, { align: 'right' });
      doc.setTextColor(0);

      let head: string[][] = [];
      let rows: (string | number)[][] = [];
      let totalGaji = 0, totalAllowance = 0, totalOvertime = 0, totalKasbon = 0, totalBersih = 0, totalMandays = 0;

      // Mandays: jumlah hari kerja orang tsb (Hadir/Standby dihitung 1 manday/hari,
      // sama seperti definisi "manday" di Rekap Mandays & Payroll - bukan
      // di-pecah 0.5/1 berdasarkan shift, murni jumlah hari dia tercatat kerja).
      if (pdfMode === 'periode') {
        const list = rekapEmployees.filter(e => e.employeeType === rekapType);
        head = [['No', 'Nama Karyawan', 'Hadir', 'Standby', 'Cuti', 'Tdk Hadir', 'Mandays', rekapType === 'Bulanan' ? 'Gaji Pokok' : 'Gaji', 'Allowance', 'Overtime', 'Kasbon', 'Total']];
        rows = list.map((e, i) => {
          const mandays = e.hadir + e.standby;
          totalGaji += e.gajiHarian + e.gajiStandby;
          totalAllowance += e.gajiAllowance;
          totalOvertime += e.gajiOvertime;
          totalKasbon += e.kasbon;
          totalBersih += e.totalBersih;
          totalMandays += mandays;
          return [
            i + 1, e.name, e.hadir, e.standby, e.cuti, e.tidakHadir, `${mandays} MD`,
            formatRp(e.gajiHarian + e.gajiStandby), formatRp(e.gajiAllowance), formatRp(e.gajiOvertime),
            e.kasbon > 0 ? `-${formatRp(e.kasbon)}` : formatRp(0), formatRp(e.totalBersih),
          ];
        });
        if (list.length === 0) rows = [];
      } else {
        const roster = getRosterForDateByType(pdfDate, rekapType);
        head = isHarian
          ? [['No', 'Nama Karyawan', 'Shift', 'Status', 'Mandays', 'OT (jam)', 'Allowance', 'Gaji', 'Upah OT', 'Total']]
          : [['No', 'Nama Karyawan', 'Status', 'Mandays', 'OT (jam)', 'Allowance', 'Gaji Pokok', 'Upah OT', 'Total']];
        rows = roster.map((m, i) => {
          const pay = computeSingleDayPay(m.id, rekapType, pdfDate, m);
          const mandays = (m.status === 'Hadir' || m.status === 'Standby') ? 1 : 0;
          totalGaji += pay.gajiHarian + pay.gajiStandby;
          totalAllowance += pay.gajiAllowance;
          totalOvertime += pay.gajiOvertime;
          totalBersih += pay.total;
          totalMandays += mandays;
          return isHarian
            ? [i + 1, m.name, m.shift || '-', m.status, `${mandays} MD`, m.overtimeHours || 0, m.allowanceGiven ? 'Ya' : '-', formatRp(pay.gajiHarian + pay.gajiStandby), formatRp(pay.gajiOvertime), formatRp(pay.total)]
            : [i + 1, m.name, m.status, `${mandays} MD`, m.overtimeHours || 0, m.allowanceGiven ? 'Ya' : '-', formatRp(pay.gajiHarian + pay.gajiStandby), formatRp(pay.gajiOvertime), formatRp(pay.total)];
        });
      }

      if (rows.length === 0) {
        doc.setFontSize(10);
        doc.setTextColor(150);
        doc.text('Belum ada data absensi untuk cakupan ini.', marginX, 44);
      } else {
        autoTable(doc, {
          head, body: rows, startY: 39, margin: { left: marginX, right: marginX },
          styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 1.6, textColor: 30 },
          headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 34 } },
          didDrawPage: () => {
            doc.setFontSize(7.5);
            doc.setTextColor(140);
            doc.text(
              `Halaman ${doc.getCurrentPageInfo().pageNumber} / ${doc.getNumberOfPages()}`,
              pageWidth - marginX, pageHeight - 8, { align: 'right' }
            );
          },
        });

        const finalY = (doc as any).lastAutoTable?.finalY || 39;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(30);
        const summaryLines = pdfMode === 'periode'
          ? [
              `Total Mandays: ${totalMandays} MD`,
              `Total Gaji: ${formatRp(totalGaji)}`,
              `Total Allowance: ${formatRp(totalAllowance)}`,
              `Total Overtime: ${formatRp(totalOvertime)}`,
              `Total Kasbon: ${totalKasbon > 0 ? '-' + formatRp(totalKasbon) : formatRp(0)}`,
              `TOTAL BERSIH: ${formatRp(totalBersih)}`,
            ]
          : [
              `Total Mandays: ${totalMandays} MD`,
              `Total Gaji: ${formatRp(totalGaji)}`,
              `Total Allowance: ${formatRp(totalAllowance)}`,
              `Total Overtime: ${formatRp(totalOvertime)}`,
              `TOTAL: ${formatRp(totalBersih)}`,
            ];
        const summaryY = Math.min(finalY + 7, pageHeight - 8 - (summaryLines.length - 1) * 4.6);
        summaryLines.forEach((line, idx) => {
          doc.text(line, pageWidth - marginX, summaryY + idx * 4.6, { align: 'right' });
        });
      }

      const scopeFile = pdfMode === 'hari' ? pdfDate : `${period.dates[0] || ''}_${period.dates[period.dates.length - 1] || ''}`;
      const safeProject = selectedProject.replace(/[^a-zA-Z0-9]+/g, '-');
      doc.save(`Rekap-Absensi-${safeProject}-${rekapType}-${scopeFile}.pdf`);
      setShowPdfPanel(false);
    } catch (err) {
      console.error('Gagal generate PDF rekap absensi:', err);
      triggerNotification('Gagal membuat PDF rekap. Coba lagi.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!detailed) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="mb-0">Monitoring Kegiatan & Absensi</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Update: {currentData ? new Date(currentData.date).toLocaleDateString('id-ID') : 'N/A'}</span>
          </div>
          <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">Summary</span>
        </div>
        <div className="h-64 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="count"
                nameKey="status"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status as keyof typeof STATUS_COLORS] || COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip formatter={(value) => `${value} orang`} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4">
          {chartData.map(item => (
            <div key={item.status} className="flex justify-between text-sm">
              <span className="flex items-center">
                <span
                  className="w-3 h-3 rounded-full mr-2"
                  style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }}
                />
                {item.status}
              </span>
              <span className="font-semibold">{item.count}</span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  // Detailed Module view rendering
  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className={cn(
          "fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border text-xs font-bold flex items-center space-x-2 animate-bounce transition-all",
          notification.type === 'success'
            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
            : "bg-rose-50 border-rose-200 text-rose-800"
        )}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
          <span>{notification.text}</span>
        </div>
      )}

      {selectedProject === null ? (
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="mb-0">Manajemen Absensi Proyek</CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Pilih Proyek Untuk Mengelola Absensi</span>
            </div>
          </div>

          <div className="relative max-w-sm mb-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={projectPickerSearch}
              onChange={(e) => setProjectPickerSearch(e.target.value)}
              placeholder="Cari nama proyek..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
            />
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Proyek</th>
                  <th className="py-3 px-4 text-center">Total Karyawan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {availableProjects.filter(p => p.toLowerCase().includes(projectPickerSearch.toLowerCase())).map(p => {
                  // Sama kayak fix headcount di Modul Proyek - hitung dari
                  // penempatan aktif (projectHistory), bukan manpowerList.project,
                  // supaya karyawan yang megang proyek ini SEKALIGUS proyek lain
                  // tetap kehitung di sini.
                  const count = new Set(projectHistory.filter(ph => ph.project === p && ph.isActive).map(ph => ph.manpowerId)).size
                    || manpowerList.filter(m => m.project === p).length;
                  return (
                    <tr key={p} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{p}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{count} org</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedProject(p);
                            setViewMode('harian');
                            setPeriod(getPeriodForDate(todayStr));
                            setExpandedRekapId(null);
                            setRekapType('Harian');
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Lihat Absensi
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="mb-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <button
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
              >
                <ArrowLeft className="w-3 h-3" />
                Kembali ke Daftar Proyek
              </button>
              <CardTitle className="mb-0">
                {viewMode === 'harian' && `Absensi Harian - ${selectedProject}`}
                {viewMode === 'bulanan' && `Absensi Bulanan - ${selectedProject}`}
                {viewMode === 'rekap' && `Rekap Absensi - ${selectedProject}`}
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
                {viewMode === 'rekap' ? 'Lihat Hasil Absensi Berdasarkan Periode Payroll' : 'Karyawan ' + activeEmployeeType + ' - Periode Payroll'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Toggle Harian / Bulanan / Rekap */}
              <div className="flex items-center bg-slate-100 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => { setViewMode('harian'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Harian
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('bulanan'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('rekap'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'rekap' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Rekap Absensi
                </button>
              </div>
            </div>
          </div>

          {/* Navigator periode payroll (tidak ada tombol generate/tambah di sini - itu ada di dalam dropdown Kelola Absensi per tanggal) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-5">
            <PeriodNavigator period={period} onChange={(p) => { setPeriod(p); setSelectedDate(null); }} />
            {viewMode !== 'rekap' && (
              <span className="text-[10px] text-slate-400 font-medium">Klik "Kelola Absensi" pada tanggal tertentu untuk buka/tutup detail hari itu langsung di sini.</span>
            )}
          </div>

          {viewMode !== 'rekap' ? (
            /* ================= Tab Harian / Bulanan: ringkasan per tanggal + dropdown Kelola Absensi inline ================= */
            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-center">Total Karyawan</th>
                    <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                    <th className="py-3 px-4 text-center text-purple-600">Standby</th>
                    <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                    <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-medium divide-y divide-slate-100">
                  {periodDatesSummary.map(d => {
                    const isOpen = selectedDate === d.date;
                    return (
                      <React.Fragment key={d.date}>
                        <tr className={cn("hover:bg-slate-50/50 transition-colors", isOpen && "bg-blue-50/40")}>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">
                            {new Date(d.date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-700">{d.total}</td>
                          <td className="py-3 px-4 text-center font-bold text-emerald-600">{d.hadir}</td>
                          <td className="py-3 px-4 text-center font-bold text-purple-600">{d.standby}</td>
                          <td className="py-3 px-4 text-center font-bold text-amber-600">{d.cuti}</td>
                          <td className="py-3 px-4 text-center font-bold text-rose-600">{d.tidakHadir}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => {
                                if (isOpen) {
                                  setSelectedDate(null);
                                } else {
                                  setSelectedDate(d.date);
                                  setSearchQuery(""); setStatusFilter("Semua"); setShiftFilter("Semua");
                                }
                              }}
                              className={cn(
                                "inline-flex items-center gap-1 px-3 py-1.5 rounded text-[10px] font-bold transition-colors",
                                isOpen ? "bg-slate-900 text-white hover:bg-slate-800" : "bg-blue-600 text-white hover:bg-blue-700"
                              )}
                            >
                              {isOpen ? <>Tutup <ChevronUp className="w-3 h-3" /></> : <>Kelola Absensi <ChevronDown className="w-3 h-3" /></>}
                            </button>
                          </td>
                        </tr>

                        {isOpen && (
                          <tr>
                            <td colSpan={7} className="p-0 bg-slate-50/60">
                              <div className="p-4">
                                {/* Ringkasan singkat status kehadiran hari ini */}
                                <div className="flex flex-wrap items-center gap-3 mb-3">
                                  {chartData.map(item => (
                                    <span key={item.status} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full"
                                        style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }}
                                      />
                                      {item.status}: <span className="text-slate-900">{item.count}</span>
                                    </span>
                                  ))}
                                </div>

                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-3">
                                  <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                    <input
                                      type="text"
                                      placeholder="Cari nama, ID, jabatan..."
                                      value={searchQuery}
                                      onChange={(e) => setSearchQuery(e.target.value)}
                                      className="pl-9 pr-4 py-1.5 w-full bg-white border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
                                    />
                                  </div>

                                  <div className="flex items-center gap-2 w-full sm:w-auto">
                                    {viewMode === 'harian' && (
                                      <div className="flex items-center space-x-1.5">
                                        <Filter className="w-3.5 h-3.5 text-slate-400 hidden xs:block" />
                                        <select
                                          value={shiftFilter}
                                          onChange={(e) => setShiftFilter(e.target.value as any)}
                                          className="bg-white border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                                        >
                                          <option value="Semua">Semua Shift</option>
                                          <option value="Pagi">Pagi</option>
                                          <option value="Siang">Siang</option>
                                          <option value="Pagi & Siang">Pagi & Siang</option>
                                        </select>
                                      </div>
                                    )}
                                    <select
                                      value={statusFilter}
                                      onChange={(e) => setStatusFilter(e.target.value)}
                                      className="bg-white border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                                    >
                                      <option value="Semua">Semua Status</option>
                                      <option value="Hadir">Hadir</option>
                                      <option value="Standby">Standby</option>
                                      <option value="Cuti">Cuti</option>
                                      <option value="Tidak Hadir">Tidak Hadir</option>
                                    </select>
                                  </div>
                                </div>

                                {/* Aksi massal: centang beberapa/semua karyawan, lalu tandai
                                    statusnya sekaligus. Status per orang tetap bisa diubah
                                    satu-satu lewat dropdown di tiap baris. */}
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                  <span className="text-[10px] font-bold text-slate-500">
                                    {selectedIds.size > 0 ? `${selectedIds.size} dipilih` : 'Centang karyawan untuk ubah status sekaligus'}
                                  </span>
                                  {selectedIds.size > 0 && (
                                    <>
                                      {(['Hadir', 'Standby', 'Cuti', 'Tidak Hadir'] as const).map((st) => (
                                        <button
                                          key={st}
                                          onClick={() => handleBulkStatus(st)}
                                          className={cn(
                                            "px-2.5 py-1 rounded text-[10px] font-bold transition-colors",
                                            st === 'Hadir' && "bg-emerald-600 hover:bg-emerald-700 text-white",
                                            st === 'Standby' && "bg-purple-100 hover:bg-purple-200 text-purple-800",
                                            st === 'Cuti' && "bg-amber-100 hover:bg-amber-200 text-amber-800",
                                            st === 'Tidak Hadir' && "bg-rose-100 hover:bg-rose-200 text-rose-800"
                                          )}
                                        >
                                          Tandai {st}
                                        </button>
                                      ))}
                                      <button onClick={() => setSelectedIds(new Set())} className="px-2.5 py-1 rounded text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600">
                                        Batal Pilih
                                      </button>
                                    </>
                                  )}
                                </div>

                                <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                                  <table className="w-full text-left border-collapse">
                                    <thead>
                                      <tr className="bg-slate-100 border-b border-slate-200 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2.5 px-3 w-8">
                                          {(() => {
                                            const allChecked = filteredList.length > 0 && filteredList.every(m => selectedIds.has(m.id));
                                            const someChecked = filteredList.some(m => selectedIds.has(m.id));
                                            return (
                                              <input
                                                type="checkbox"
                                                title="Pilih semua"
                                                checked={allChecked}
                                                ref={(el) => { if (el) el.indeterminate = someChecked && !allChecked; }}
                                                onChange={(e) => setSelectedIds(prev => {
                                                  const next = new Set(prev);
                                                  filteredList.forEach(m => (e.target.checked ? next.add(m.id) : next.delete(m.id)));
                                                  return next;
                                                })}
                                                className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                              />
                                            );
                                          })()}
                                        </th>
                                        <th className="py-2.5 px-3">ID</th>
                                        <th className="py-2.5 px-3">Nama Manpower</th>
                                        <th className="py-2.5 px-3">Posisi</th>
                                        {viewMode === 'harian' && <th className="py-2.5 px-3 text-center">Shift</th>}
                                        <th className="py-2.5 px-3 text-center">Status</th>
                                        <th className="py-2.5 px-3 text-center">Overtime</th>
                                        <th className="py-2.5 px-3 text-center">Allowance</th>
                                        <th className="py-2.5 px-3">Terakhir Diubah</th>
                                      </tr>
                                    </thead>
                                    <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                                      {filteredList.length === 0 ? (
                                        <tr>
                                          <td colSpan={viewMode === 'harian' ? 9 : 8} className="py-8 text-center text-slate-400 font-medium">
                                            Belum ada karyawan {activeEmployeeType.toLowerCase()} yang terdaftar di proyek ini.
                                          </td>
                                        </tr>
                                      ) : (
                                        filteredList.map((m) => {
                                          const isWorking = m.status === 'Hadir' || m.status === 'Standby';
                                          return (
                                          <tr key={m.id} className={cn("hover:bg-slate-50/50 transition-colors", selectedIds.has(m.id) && "bg-blue-50/50")}>
                                            <td className="py-2 px-3">
                                              <input
                                                type="checkbox"
                                                checked={selectedIds.has(m.id)}
                                                onChange={(e) => setSelectedIds(prev => {
                                                  const next = new Set(prev);
                                                  if (e.target.checked) next.add(m.id); else next.delete(m.id);
                                                  return next;
                                                })}
                                                className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                              />
                                            </td>
                                            <td className="py-2 px-3 font-mono font-bold text-slate-400 text-[10px]">{m.id}</td>
                                            <td className="py-2 px-3">
                                              <button onClick={() => setEmployeeDetailTarget(m.id)} className="font-bold text-slate-800 block hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{m.name}</button>
                                              {(() => {
                                                const discipline = getActiveDisciplineStatus(m, warningLetters);
                                                return discipline ? (
                                                  <span className={cn(disciplineBadgeClass(discipline.type), "mt-1")}>{discipline.type}</span>
                                                ) : null;
                                              })()}
                                            </td>
                                            <td className="py-2 px-3">
                                              {(() => {
                                                // >1 posisi aktif di project ini hari itu -> pilih posisi
                                                // yang dikerjakan (rate ikut posisi ini).
                                                const positions = selectedDate ? getPositionsFor(m, selectedDate) : [];
                                                const options = positions.includes(m.role) ? positions : [m.role, ...positions];
                                                return positions.length > 1 ? (
                                                  <select
                                                    value={m.role}
                                                    onChange={(e) => handlePositionChange(m.id, e.target.value)}
                                                    className="px-2 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 cursor-pointer outline-none shadow-sm bg-indigo-50 text-indigo-700"
                                                  >
                                                    {options.map(o => <option key={o} value={o}>{o}</option>)}
                                                  </select>
                                                ) : (
                                                  <span className="text-slate-700 block">{m.role}</span>
                                                );
                                              })()}
                                            </td>
                                            {viewMode === 'harian' && (
                                              <td className="py-2 px-3 text-center">
                                                {m.status === 'Hadir' ? (
                                                  <select
                                                    value={m.shift || 'Pagi'}
                                                    onChange={(e) => handleShiftChange(m.id, e.target.value as 'Pagi' | 'Siang' | 'Pagi & Siang')}
                                                    className="px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm bg-slate-100 text-slate-600"
                                                  >
                                                    <option value="Pagi">Pagi</option>
                                                    <option value="Siang">Siang</option>
                                                    <option value="Pagi & Siang">Pagi & Siang</option>
                                                  </select>
                                                ) : (
                                                  <span className="text-slate-300">-</span>
                                                )}
                                              </td>
                                            )}
                                            <td className="py-2 px-3 text-center">
                                              <select
                                                value={m.status}
                                                onChange={(e) => handleStatusChange(m.id, e.target.value as any)}
                                                className={cn(
                                                  "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                                                  m.status === 'Hadir' && "bg-emerald-100 text-emerald-800",
                                                  m.status === 'Standby' && "bg-purple-100 text-purple-800",
                                                  m.status === 'Cuti' && "bg-amber-100 text-amber-800",
                                                  m.status === 'Tidak Hadir' && "bg-rose-100 text-rose-800"
                                                )}
                                              >
                                                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                                              </select>
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                              {isWorking ? (
                                                <select
                                                  value={m.overtimeHours || 0}
                                                  onChange={(e) => handleOvertimeChange(m.id, parseFloat(e.target.value))}
                                                  className={cn(
                                                    "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                                                    (m.overtimeHours || 0) > 0 ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-500"
                                                  )}
                                                >
                                                  {OVERTIME_OPTIONS.map(h => (
                                                    <option key={h} value={h}>{h === 0 ? '0 (Tidak ada)' : `${h} jam`}</option>
                                                  ))}
                                                </select>
                                              ) : (
                                                <span className="text-slate-300">-</span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                                {isWorking ? (
                                                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                                    <input
                                                      type="checkbox"
                                                      checked={!!m.allowanceGiven}
                                                      onChange={(e) => updateAllowance(m.id, e.target.checked)}
                                                      className="w-3.5 h-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                                    />
                                                    <span className={cn("text-[10px] font-bold", m.allowanceGiven ? "text-amber-700" : "text-slate-400")}>
                                                      {m.allowanceGiven ? 'Diberikan' : 'Tidak'}
                                                    </span>
                                                  </label>
                                                ) : (
                                                  <span className="text-slate-300">-</span>
                                                )}
                                              </td>
                                            <td className="py-2 px-3 text-[10px] text-slate-500 whitespace-nowrap">
                                              {m.updatedBy ? (
                                                <>
                                                  <span className="font-bold text-slate-700 block">{m.updatedBy}</span>
                                                  {m.updatedAt && <span className="font-mono">{new Date(m.updatedAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
                                                </>
                                              ) : (
                                                <span className="text-slate-300">-</span>
                                              )}
                                            </td>
                                          </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400 font-mono font-medium">
                                  <span>Menampilkan {filteredList.length} dari {currentRecords.length} manpower</span>
                                  <span>Live Sync Active</span>
                                </div>

                                {/* Riwayat perubahan absensi tanggal ini (siapa, kapan, apa). */}
                                <div className="mt-3 border border-slate-200 rounded-xl bg-white">
                                  <button
                                    onClick={() => setShowLogs(v => !v)}
                                    className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 rounded-xl"
                                  >
                                    <span>Riwayat Perubahan Absensi ({attendanceLogs.length})</span>
                                    {showLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </button>
                                  {showLogs && (
                                    <div className="overflow-x-auto border-t border-slate-100">
                                      <table className="w-full text-left border-collapse">
                                        <thead>
                                          <tr className="bg-slate-50 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                            <th className="py-2 px-3">Waktu</th>
                                            <th className="py-2 px-3">Diubah Oleh</th>
                                            <th className="py-2 px-3">Karyawan</th>
                                            <th className="py-2 px-3">Perubahan</th>
                                          </tr>
                                        </thead>
                                        <tbody className="text-[10px] divide-y divide-slate-100">
                                          {attendanceLogs.length === 0 ? (
                                            <tr><td colSpan={4} className="py-4 text-center text-slate-400">Belum ada perubahan tercatat di tanggal ini.</td></tr>
                                          ) : attendanceLogs.map(log => (
                                            <tr key={log.id}>
                                              <td className="py-1.5 px-3 font-mono text-slate-500 whitespace-nowrap">{new Date(log.createdAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
                                              <td className="py-1.5 px-3 font-bold text-slate-700 whitespace-nowrap">{log.changedBy}</td>
                                              <td className="py-1.5 px-3 text-slate-700 whitespace-nowrap">{log.name}</td>
                                              <td className="py-1.5 px-3 text-slate-600">{log.changes}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* ================= Tab Rekap Absensi: ringkasan per karyawan ================= */
            <div className="space-y-4">
              {/* Toggle Rekap Harian / Bulanan + tombol Cetak PDF */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit">
                  <button
                    type="button"
                    onClick={() => { setRekapType('Harian'); setExpandedRekapId(null); }}
                    className={cn(
                      "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                      rekapType === 'Harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    Rekap Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRekapType('Bulanan'); setExpandedRekapId(null); }}
                    className={cn(
                      "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                      rekapType === 'Bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    Rekap Bulanan
                  </button>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setPdfDate(selectedDate || todayStr); setShowPdfPanel(v => !v); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-[10px] font-bold hover:bg-emerald-700 transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Cetak PDF
                  </button>

                  {showPdfPanel && (
                    <div className="absolute right-0 z-20 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-4">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                        Cetak Rekap Absensi - {selectedProject}
                      </span>

                      <div className="mb-3">
                        <span className="text-[10px] font-bold text-slate-600 block mb-1">Cakupan</span>
                        <div className="flex items-center bg-slate-100 rounded-lg p-1 w-full">
                          <button
                            type="button"
                            onClick={() => setPdfMode('periode')}
                            className={cn(
                              "flex-1 px-2 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                              pdfMode === 'periode' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                            )}
                          >
                            Per Periode
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfMode('hari')}
                            className={cn(
                              "flex-1 px-2 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                              pdfMode === 'hari' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                            )}
                          >
                            Per Hari
                          </button>
                        </div>
                      </div>

                      {pdfMode === 'periode' ? (
                        <div className="mb-3 text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                          Periode: {period.label}
                        </div>
                      ) : (
                        <div className="mb-3">
                          <span className="text-[10px] font-bold text-slate-600 block mb-1">Tanggal</span>
                          <input
                            type="date"
                            value={pdfDate}
                            min={period.dates[0]}
                            max={period.dates[period.dates.length - 1]}
                            onChange={(e) => e.target.value && setPdfDate(e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      )}

                      <span className="text-[9px] text-slate-400 font-medium block mb-3">
                        Mencakup seluruh karyawan {rekapType.toLowerCase()} di proyek ini pada cakupan di atas.
                      </span>

                      <button
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={handleDownloadRekapPdf}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 text-white rounded-lg text-[11px] font-bold hover:bg-slate-800 transition-colors disabled:opacity-60"
                      >
                        {isGeneratingPdf ? (
                          <>Membuat PDF... <Loader2 className="w-3.5 h-3.5 animate-spin" /></>
                        ) : (
                          <>Download PDF <FileDown className="w-3.5 h-3.5" /></>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Nama Karyawan</th>
                      <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                      <th className="py-3 px-4 text-center text-purple-600">Standby</th>
                      <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                      <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                      <th className="py-3 px-4 text-right">{rekapType === 'Bulanan' ? 'Gaji Pokok' : 'Gaji'}</th>
                      <th className="py-3 px-4 text-right">Allowance</th>
                      <th className="py-3 px-4 text-right">Overtime</th>
                      <th className="py-3 px-4 text-right">Kasbon</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-medium divide-y divide-slate-100">
                    {rekapEmployees.filter(e => e.employeeType === rekapType).length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-10 text-center text-slate-400">
                          Belum ada data absensi {rekapType} untuk periode {period.label}. Generate terlebih dahulu di menu Absensi {rekapType}.
                        </td>
                      </tr>
                    ) : (
                      rekapEmployees.filter(e => e.employeeType === rekapType).map(e => (
                        <React.Fragment key={e.groupKey}>
                          <tr className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{e.id}</td>
                            <td className="py-3 px-4">
                              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                {e.name}
                                {(() => {
                                  const discipline = getActiveDisciplineStatus(e, warningLetters);
                                  return discipline ? <span className={disciplineBadgeClass(discipline.type)}>{discipline.type}</span> : null;
                                })()}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-bold text-emerald-600">{e.hadir}</td>
                            <td className="py-3 px-4 text-center font-bold text-purple-600">{e.standby}</td>
                            <td className="py-3 px-4 text-center font-bold text-amber-600">{e.cuti}</td>
                            <td className="py-3 px-4 text-center font-bold text-rose-600">{e.tidakHadir}</td>
                            <>
                              {/* Gaji = pokok/harian + standby SAJA (Overtime & Allowance
                                  dipisah di kolomnya sendiri masing-masing) */}
                              <td className="py-3 px-4 text-right font-mono text-slate-700" title={`Harian ${formatRp(e.gajiHarian)} + Standby ${formatRp(e.gajiStandby)}`}>
                                {formatRp(e.gajiHarian + e.gajiStandby)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-amber-600">{formatRp(e.gajiAllowance)}</td>
                              <td className="py-3 px-4 text-right font-mono text-blue-600">{formatRp(e.gajiOvertime)}</td>
                              <td className="py-3 px-4 text-right">
                                {editKasbonKey === e.groupKey ? (
                                  <div className="flex items-center justify-end gap-1">
                                    <CurrencyInput
                                      autoFocus
                                      value={kasbonDraft}
                                      onChange={setKasbonDraft}
                                      onKeyDown={(ev) => { if (ev.key === 'Enter') simpanKasbon(e.groupKey); if (ev.key === 'Escape') setEditKasbonKey(null); }}
                                      className="w-24 bg-white border border-blue-300 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                                    />
                                    <button onClick={() => simpanKasbon(e.groupKey)} className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded" title="Simpan">
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button onClick={() => setEditKasbonKey(null)} className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded" title="Batal">
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => { setEditKasbonKey(e.groupKey); setKasbonDraft(String(e.kasbon || '')); }}
                                    className="inline-flex items-center gap-1 font-mono text-rose-600 hover:bg-rose-50 px-2 py-1 rounded transition-colors"
                                    title="Klik untuk isi/ubah kasbon"
                                  >
                                    {e.kasbon > 0 ? `- ${formatRp(e.kasbon)}` : <span className="text-slate-300">isi kasbon</span>}
                                    <Pencil className="w-3 h-3 text-slate-300" />
                                  </button>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatRp(e.totalBersih)}</td>
                            </>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setExpandedRekapId(expandedRekapId === e.groupKey ? null : e.groupKey)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                              >
                                {expandedRekapId === e.groupKey ? (
                                  <>Tutup Detail <ChevronUp className="w-3 h-3" /></>
                                ) : (
                                  <>Lihat Detail <ChevronDown className="w-3 h-3" /></>
                                )}
                              </button>
                            </td>
                          </tr>
                          {expandedRekapId === e.groupKey && (
                            <tr>
                              <td colSpan={12} className="p-0 bg-slate-50/60">
                                <div className="p-3">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                                    Rincian Absensi - {e.name} ({e.employeeType}, {e.hariTercatat} hari tercatat, total {e.records.reduce((s, r) => s + (r.overtimeHours || 0), 0)} jam overtime)
                                  </span>
                                  <div className="overflow-x-auto">
                                  <table className="w-full min-w-125 text-left border-collapse border border-slate-100 rounded-lg overflow-hidden bg-white">
                                    <thead>
                                      <tr className="bg-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2 px-3">Tanggal</th>
                                        {e.employeeType === 'Harian' && <th className="py-2 px-3">Shift</th>}
                                        <th className="py-2 px-3 text-center">Status</th>
                                        <th className="py-2 px-3 text-center">Allowance</th>
                                        <th className="py-2 px-3 text-center">Overtime</th>
                                        <th className="py-2 px-3 text-right">Upah Overtime</th>
                                      </tr>
                                    </thead>
                                    <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                                      {e.records.map(r => (
                                        <tr key={r.date} className="hover:bg-slate-50/50 transition-colors">
                                          <td className="py-2 px-3 font-mono font-bold text-slate-800">
                                            {new Date(r.date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                          </td>
                                          {e.employeeType === 'Harian' && (
                                            <td className="py-2 px-3">
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">{r.shift}</span>
                                            </td>
                                          )}
                                          <td className="py-2 px-3 text-center">
                                            <span className={statusBadgeClass(r.status)}>{r.status}</span>
                                          </td>
                                          <td className="py-2 px-3 text-center">
                                            {r.allowanceGiven ? (
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700">Diberikan</span>
                                            ) : (
                                              <span className="text-slate-300">-</span>
                                            )}
                                          </td>
                                          <td className="py-2 px-3 text-center">
                                            {(r.overtimeHours || 0) > 0 ? (
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-700">
                                                {r.overtimeHours} jam
                                              </span>
                                            ) : (
                                              <span className="text-slate-300">-</span>
                                            )}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono text-blue-600">
                                            {(r.overtimeHours || 0) > 0
                                              ? formatRp(((r.overtimeHours || 0) / 0.5) * (
                                                  e.employeeType === 'Bulanan'
                                                    ? getSalaryRateForDate(e.id, r.date).overtimeRate
                                                    : (getRateForDate(e.id, r.date).overtimeRate || 0)
                                                ))
                                              : <span className="text-slate-300">-</span>}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                  {rekapEmployees.filter(e => e.employeeType === rekapType).length > 0 && (() => {
                    const list = rekapEmployees.filter(e => e.employeeType === rekapType);
                    const tGaji = list.reduce((s, e) => s + e.gajiHarian + e.gajiStandby, 0);
                    const tAllowance = list.reduce((s, e) => s + e.gajiAllowance, 0);
                    const tOt = list.reduce((s, e) => s + e.gajiOvertime, 0);
                    const tKasbon = list.reduce((s, e) => s + e.kasbon, 0);
                    const tBersih = list.reduce((s, e) => s + e.totalBersih, 0);
                    return (
                      <tfoot>
                        <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs font-bold">
                          <td className="py-3 px-4 text-slate-600" colSpan={6}>TOTAL KESELURUHAN ({list.length} karyawan)</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-800">{formatRp(tGaji)}</td>
                          <td className="py-3 px-4 text-right font-mono text-amber-600">{formatRp(tAllowance)}</td>
                          <td className="py-3 px-4 text-right font-mono text-blue-700">{formatRp(tOt)}</td>
                          <td className="py-3 px-4 text-right font-mono text-rose-600">{tKasbon > 0 ? `- ${formatRp(tKasbon)}` : formatRp(0)}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700">{formatRp(tBersih)}</td>
                          <td className="py-3 px-4" />
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
              <span className="text-[9px] text-slate-400 font-medium block">*Rekap hanya menampilkan data yang sudah di-generate pada menu Absensi Harian/Bulanan, tidak membuat data baru. Karyawan HARIAN: gaji dihitung dari absensi (shift Pagi&Siang = gaji harian penuh, cuma Pagi atau Siang saja = 50%) + Standby + Allowance. Karyawan BULANAN: gaji pokok & allowance bersifat tetap per bulan, sedangkan Standby & Overtime tetap dihitung dari absensi. Kasbon diisi manual per periode dengan mengklik kolomnya.</span>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}