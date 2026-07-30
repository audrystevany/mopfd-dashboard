import React, { useState } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip
} from 'recharts';
import { 
  CheckCircle2, XCircle, Search, Plus, Filter,
  ArrowLeft, ChevronDown, ChevronUp, ChevronLeft, ChevronRight
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower, WarningLetter } from '../types';
import { STATUS_COLORS, COLORS } from './constants';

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

const STATUS_OPTIONS: Array<'Hadir' | 'Cuti' | 'Tidak Hadir'> = ['Hadir', 'Cuti', 'Tidak Hadir'];

const statusBadgeClass = (status: string) => cn(
  "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
  status === 'Hadir' && "bg-emerald-100 text-emerald-800",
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
      <span className="text-xs font-bold text-slate-800 min-w-[160px] text-center">{period.label}</span>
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
  const { manpowerList, attendanceHistory: history, setAttendanceHistory: setHistory, warningLetters } = useAppContext();
  const todayStr = new Date().toISOString().split('T')[0];

  React.useEffect(() => {
    if (history.length === 0) {
      setHistory([{
        date: todayStr,
        records: JSON.parse(JSON.stringify(manpowerList))
      }]);
    }
  }, [history.length, manpowerList, setHistory, todayStr]);

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'harian' | 'bulanan' | 'rekap'>('harian');
  const [period, setPeriod] = useState<PayrollPeriod>(() => getPeriodForDate(todayStr));
  const [expandedRekapId, setExpandedRekapId] = useState<string | null>(null);
  const [rekapType, setRekapType] = useState<'Harian' | 'Bulanan'>('Harian');

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [shiftFilter, setShiftFilter] = useState<'Semua' | 'Pagi' | 'Siang'>('Semua');
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Tipe karyawan yang sedang dikelola, ditentukan dari tab aktif (harian/bulanan)
  const activeEmployeeType: 'Harian' | 'Bulanan' = viewMode === 'bulanan' ? 'Bulanan' : 'Harian';

  const currentData = selectedDate ? history.find(h => h.date === selectedDate) : (history.length > 0 ? history[0] : null);
  const currentRecords = (currentData?.records || []).filter(m => {
    if (!selectedProject) return true;
    if (m.project !== selectedProject) return false;
    if (selectedDate && viewMode !== 'rekap') return getEmployeeType(m) === activeEmployeeType;
    return true;
  });

  const absensiCounts: Record<string, number> = { 'Hadir': 0, 'Cuti': 0, 'Tidak Hadir': 0 };
  currentRecords.forEach(m => {
    if (absensiCounts[m.status] !== undefined) absensiCounts[m.status]++;
  });

  const handleStatusChange = (id: string, nextStatus: 'Hadir' | 'Cuti' | 'Tidak Hadir') => {
    if (!selectedDate) return;
    setHistory(prev => prev.map(h => h.date === selectedDate
      ? { ...h, records: h.records.map(m => m.id === id ? { ...m, status: nextStatus } : m) }
      : h));
    triggerNotification(`Status berhasil diubah menjadi ${nextStatus}`);
  };

  // Karyawan proyek ini yang BELUM ada di absensi tanggal yang sedang dikelola (selectedDate) -> bisa ditambah
  const availableToAddForDate = (selectedProject && selectedDate)
    ? manpowerList.filter(m => m.project === selectedProject && !currentRecords.some(r => r.id === m.id))
    : [];

  const [addFormOpen, setAddFormOpen] = useState(false);
  const [addEmployeeId, setAddEmployeeId] = useState("");
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [employeeDropdownOpen, setEmployeeDropdownOpen] = useState(false);

  const filteredAvailableToAdd = availableToAddForDate.filter(m => {
    const q = employeeSearchQuery.toLowerCase();
    return q === "" || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q) || m.role.toLowerCase().includes(q);
  });
  const [addShift, setAddShift] = useState<'Pagi' | 'Siang'>('Pagi');

  // Tambahkan 1 karyawan ke TANGGAL yang sedang dikelola saja (bukan seluruh periode) - soalnya
  // terutama karyawan Harian belum tentu masuk tiap hari, jadi ditambahkan per-tanggal saat dibutuhkan.
  const handleAddEmployeeToDate = () => {
    if (!selectedProject || !selectedDate || !addEmployeeId) return;
    const emp = manpowerList.find(m => m.id === addEmployeeId && m.project === selectedProject);
    if (!emp) return;
    if (currentRecords.some(r => r.id === addEmployeeId)) {
      triggerNotification(`${emp.name} sudah ada di absensi tanggal ini.`, 'error');
      return;
    }
    const newRecord: Manpower = {
      ...emp,
      employeeType: activeEmployeeType,
      status: 'Hadir',
      shift: activeEmployeeType === 'Harian' ? addShift : undefined,
      overtimeHours: 0,
    };
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === selectedDate);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], records: [...next[idx].records, newRecord] };
        return next;
      }
      return [...prev, { date: selectedDate, records: [newRecord] }].sort((a, b) => b.date.localeCompare(a.date));
    });
    triggerNotification(`${emp.name} berhasil ditambahkan ke absensi tanggal ${new Date(selectedDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}.`);
    setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false);
    setAddShift('Pagi');
    setAddFormOpen(false);
  };

  // Hapus karyawan dari absensi tanggal ini (buat koreksi kalau salah tambah)
  const handleRemoveEmployeeFromDate = (id: string, name: string) => {
    if (!selectedDate) return;
    setHistory(prev => prev.map(h => h.date === selectedDate
      ? { ...h, records: h.records.filter(m => m.id !== id) }
      : h));
    triggerNotification(`${name} dihapus dari absensi tanggal ini.`);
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

  const availableProjects = Array.from(new Set(manpowerList.map(m => m.project)));

  // Ringkasan per tanggal dalam periode terpilih, untuk tab Harian/Bulanan.
  // Selalu tampilkan semua tanggal dalam periode (walau masih 0 karyawan) - admin bisa masuk ke
  // "Kelola Absensi" tanggal manapun untuk menambahkan karyawan pada tanggal itu.
  const periodDatesSummary = selectedProject ? period.dates.map(date => {
    const h = history.find(x => x.date === date);
    const recs = (h?.records || []).filter(r => r.project === selectedProject && getEmployeeType(r) === activeEmployeeType);
    const hadir = recs.filter(r => r.status === 'Hadir').length;
    const cuti = recs.filter(r => r.status === 'Cuti').length;
    const tidakHadir = recs.length - hadir - cuti;
    return { date, total: recs.length, hadir, cuti, tidakHadir };
  }) : [];

  // Rekap Absensi: kumpulkan seluruh karyawan (Harian & Bulanan) yang punya data di periode ini.
  // Dikelompokkan berdasarkan ID + JENIS (bukan cuma ID) - soalnya secara teori 1 orang yang sama
  // bisa punya catatan Harian di sebagian tanggal dan Bulanan di tanggal lain dalam periode yang
  // sama (kalau ditambahkan lewat tab yang beda-beda). Kalau itu terjadi, dia tetap ditampilkan
  // sebagai 2 baris terpisah (mis. "Bambang Tri - Harian" & "Bambang Tri - Bulanan") supaya hitungan
  // Hadir/Cuti/Tidak Hadir dan info Shift-nya tidak kecampur/salah tampil.
  const rekapEmployees = (() => {
    if (!selectedProject) return [];
    const map = new Map<string, {
      groupKey: string; id: string; name: string; role: string; employeeType: 'Harian' | 'Bulanan';
      records: { date: string; status: string; shift?: string }[];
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
        map.get(groupKey)!.records.push({ date, status: r.status, shift: r.shift });
      });
    });
    return Array.from(map.values())
      .map(e => {
        const sortedRecords = [...e.records].sort((a, b) => a.date.localeCompare(b.date));
        const hadir = sortedRecords.filter(r => r.status === 'Hadir').length;
        const cuti = sortedRecords.filter(r => r.status === 'Cuti').length;
        const tidakHadir = sortedRecords.length - hadir - cuti;
        return { ...e, records: sortedRecords, hadir, cuti, tidakHadir, hariTercatat: sortedRecords.length };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.employeeType.localeCompare(b.employeeType));
  })();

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
                {availableProjects.map(p => {
                  const count = manpowerList.filter(m => m.project === p).length;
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
                            setAddFormOpen(false);
                            setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false);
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
      ) : selectedDate === null ? (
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
                  onClick={() => { setViewMode('harian'); setAddFormOpen(false); setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Harian
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('bulanan'); setAddFormOpen(false); setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('rekap'); setAddFormOpen(false); setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false); }}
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

          {/* Navigator periode payroll (tidak ada tombol generate/tambah di sini - itu ada di dalam Kelola Absensi per tanggal) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-5">
            <PeriodNavigator period={period} onChange={setPeriod} />
            {viewMode !== 'rekap' && (
              <span className="text-[10px] text-slate-400 font-medium">Klik "Kelola Absensi" pada tanggal tertentu untuk menambahkan karyawan di hari itu.</span>
            )}
          </div>

          {viewMode !== 'rekap' ? (
            /* ================= Tab Harian / Bulanan: ringkasan per tanggal ================= */
            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-center">Total Karyawan</th>
                    <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                    <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                    <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-medium divide-y divide-slate-100">
                  {periodDatesSummary.map(d => (
                    <tr key={d.date} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">
                        {new Date(d.date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{d.total}</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-600">{d.hadir}</td>
                      <td className="py-3 px-4 text-center font-bold text-amber-600">{d.cuti}</td>
                      <td className="py-3 px-4 text-center font-bold text-rose-600">{d.tidakHadir}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => { setSelectedDate(d.date); setSearchQuery(""); setStatusFilter("Semua"); setShiftFilter("Semua"); setAddFormOpen(false); setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false); }}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded text-[10px] font-bold hover:bg-blue-700 transition-colors"
                        >
                          Kelola Absensi
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* ================= Tab Rekap Absensi: ringkasan per karyawan ================= */
            <div className="space-y-4">
              {/* Toggle Rekap Harian / Bulanan */}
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

              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Nama Karyawan</th>
                      <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                      <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                      <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-medium divide-y divide-slate-100">
                    {rekapEmployees.filter(e => e.employeeType === rekapType).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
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
                            <td className="py-3 px-4 text-center font-bold text-amber-600">{e.cuti}</td>
                            <td className="py-3 px-4 text-center font-bold text-rose-600">{e.tidakHadir}</td>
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
                              <td colSpan={6} className="p-0 bg-slate-50/60">
                                <div className="p-3">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                                    Rincian Absensi - {e.name} ({e.employeeType}, {e.hariTercatat} hari tercatat)
                                  </span>
                                  <table className="w-full text-left border-collapse border border-slate-100 rounded-lg overflow-hidden bg-white">
                                    <thead>
                                      <tr className="bg-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2 px-3">Tanggal</th>
                                        {e.employeeType === 'Harian' && <th className="py-2 px-3">Shift</th>}
                                        <th className="py-2 px-3 text-center">Status</th>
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
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <span className="text-[9px] text-slate-400 font-medium block">*Rekap hanya menampilkan data yang sudah di-generate pada menu Absensi Harian/Bulanan, tidak membuat data baru.</span>
            </div>
          )}
        </Card>
      ) : (
        /* ================= Halaman Kelola Absensi (per tanggal) ================= */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1 h-fit">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <button
                  onClick={() => { setSelectedDate(null); setAddFormOpen(false); setAddEmployeeId(""); setEmployeeSearchQuery(""); setEmployeeDropdownOpen(false); }}
                  className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Kembali ke Daftar Tanggal
                </button>
                <CardTitle className="mb-0">Summary Absensi {activeEmployeeType}</CardTitle>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{new Date(selectedDate).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </div>
            </div>

            <div className="h-48 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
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

            <div className="space-y-3 mt-4 border-t border-slate-100 pt-4">
              {chartData.map(item => {
                const pct = total > 0 ? Math.round(((item.count as number) / total) * 100) : 0;
                return (
                  <div key={item.status} className="flex items-center justify-between">
                    <div className="flex items-center">
                      <span
                        className="w-3 h-3 rounded-full mr-2"
                        style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }}
                      />
                      <span className="text-xs font-semibold text-slate-700">{item.status}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-900">{item.count} org</span>
                      <span className="text-[10px] text-slate-400 font-mono ml-2">({pct}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
              <div>
                <CardTitle className="mb-0">Kelola Absensi {activeEmployeeType}</CardTitle>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Live Update Data - {selectedProject}</span>
              </div>
              <button
                type="button"
                onClick={() => setAddFormOpen(o => !o)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors shadow-sm bg-blue-600 hover:bg-blue-700 text-white shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Karyawan
              </button>
            </div>

            {/* Form tambah karyawan untuk tanggal ini saja: cari & pilih dari roster proyek, shift kalau Harian */}
            {addFormOpen && (
              <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-slate-50 border border-slate-100 rounded-lg px-4 py-3 mb-4">
                <div className="relative flex flex-col gap-1 flex-1 min-w-[220px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Karyawan (dari {selectedProject})</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={employeeSearchQuery}
                      onChange={(e) => { setEmployeeSearchQuery(e.target.value); setAddEmployeeId(""); setEmployeeDropdownOpen(true); }}
                      onFocus={() => setEmployeeDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setEmployeeDropdownOpen(false), 150)}
                      placeholder="Cari nama, ID, atau role..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
                    />
                  </div>
                  {employeeDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 z-10 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {filteredAvailableToAdd.length === 0 ? (
                        <div className="px-3 py-2.5 text-[11px] text-slate-400">
                          {availableToAddForDate.length === 0
                            ? `Semua karyawan ${activeEmployeeType.toLowerCase()} di proyek ini sudah ada di tanggal ini.`
                            : 'Tidak ada karyawan yang cocok dengan pencarian.'}
                        </div>
                      ) : (
                        filteredAvailableToAdd.map(m => (
                          <button
                            key={m.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setAddEmployeeId(m.id);
                              setEmployeeSearchQuery(`${m.name} (${m.role})`);
                              setEmployeeDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 border-b border-slate-50 last:border-0 transition-colors"
                          >
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                              {m.name}
                              {(() => {
                                const discipline = getActiveDisciplineStatus(m, warningLetters);
                                return discipline ? <span className={disciplineBadgeClass(discipline.type)}>{discipline.type}</span> : null;
                              })()}
                            </span>
                            <span className="text-[10px] text-slate-400">{m.id} · {m.role}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {viewMode === 'harian' && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Shift</label>
                    <select
                      value={addShift}
                      onChange={(e) => setAddShift(e.target.value as 'Pagi' | 'Siang')}
                      className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
                    >
                      <option value="Pagi">Pagi</option>
                      <option value="Siang">Siang</option>
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddEmployeeToDate}
                  disabled={!addEmployeeId}
                  className={cn(
                    "px-4 py-1.5 text-xs font-bold rounded-lg transition-colors shadow-sm",
                    !addEmployeeId ? "bg-slate-200 text-slate-400 cursor-not-allowed" : "bg-emerald-600 hover:bg-emerald-700 text-white"
                  )}
                >
                  Tambahkan
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4">
              <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama, ID, jabatan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {viewMode === 'harian' && (
                  <div className="flex items-center space-x-1.5">
                    <Filter className="w-3.5 h-3.5 text-slate-400 hidden xs:block" />
                    <select
                      value={shiftFilter}
                      onChange={(e) => setShiftFilter(e.target.value as any)}
                      className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                    >
                      <option value="Semua">Semua Shift</option>
                      <option value="Pagi">Pagi</option>
                      <option value="Siang">Siang</option>
                    </select>
                  </div>
                )}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Hadir">Hadir</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Tidak Hadir">Tidak Hadir</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Nama Manpower</th>
                    <th className="py-3 px-4">Role</th>
                    {viewMode === 'harian' && <th className="py-3 px-4 text-center">Shift</th>}
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-medium divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={viewMode === 'harian' ? 6 : 5} className="py-10 text-center text-slate-400 font-medium">
                        Belum ada karyawan di tanggal ini. Klik "Tambah Karyawan" di atas untuk menambahkan.
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{m.id}</td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-800 block">{m.name}</span>
                          {(() => {
                            const discipline = getActiveDisciplineStatus(m, warningLetters);
                            return discipline ? (
                              <span className={cn(disciplineBadgeClass(discipline.type), "mt-1")}>{discipline.type}</span>
                            ) : null;
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-slate-700 block">{m.role}</span>
                        </td>
                        {viewMode === 'harian' && (
                          <td className="py-3 px-4 text-center">
                            <span className="px-2.5 py-1 rounded text-[10px] font-bold bg-slate-100 text-slate-600">{m.shift}</span>
                          </td>
                        )}
                        <td className="py-3 px-4 text-center">
                          <select
                            value={m.status}
                            onChange={(e) => handleStatusChange(m.id, e.target.value as any)}
                            className={cn(
                              "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                              m.status === 'Hadir' && "bg-emerald-100 text-emerald-800",
                              m.status === 'Cuti' && "bg-amber-100 text-amber-800",
                              m.status === 'Tidak Hadir' && "bg-rose-100 text-rose-800"
                            )}
                          >
                            {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleRemoveEmployeeFromDate(m.id, m.name)}
                            className="text-[10px] font-bold text-rose-500 hover:text-rose-700 hover:underline transition-colors"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
              <span>Menampilkan {filteredList.length} dari {currentRecords.length} manpower</span>
              <span>Live Sync Active</span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}