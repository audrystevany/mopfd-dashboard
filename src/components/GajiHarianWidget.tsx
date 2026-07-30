import React, { useMemo, useState } from 'react';
import {
  ChevronLeft, ChevronRight, X, Plus, Trash2, Wallet, Clock, ShieldCheck
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';

// ============================================================================
// Gaji Harian & Kasbon - untuk karyawan Harian (bayaran mingguan berdasarkan
// Daily Rate x kehadiran, ditambah Overtime & Standby, dikurangi Kasbon).
// Kehadiran & Shift DITARIK OTOMATIS dari data Absensi Harian (attendanceHistory)
// - jadi kalau di sini "0 hari hadir", cek dulu apa udah diisi di menu Absensi.
// Overtime & Standby tetap INPUT MANUAL di modul ini (tidak ada datanya di Absensi).
// ============================================================================

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const formatRupiah = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;
const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const getMonday = (d: Date) => {
  const day = d.getDay(); // 0=Minggu
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(d, diff);
};

// Hanya overtime & standby yang manual - hadir/shift ditarik dari attendanceHistory
interface DayEntry {
  overtimeHours: number;
  standby: boolean;
}

const EMPTY_DAY: DayEntry = { overtimeHours: 0, standby: false };

interface KasbonEntry {
  id: string;
  date: string;
  amount: number;
  note: string;
}

export function GajiHarianWidget({ role }: { role: Role }) {
  const { manpowerList, attendanceHistory } = useAppContext();
  const harianList = manpowerList.filter((m) => m.employeeType === 'Harian');

  const [weekStart, setWeekStart] = useState<Date>(getMonday(new Date()));
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => toDateStr(addDays(weekStart, i))), [weekStart]);
  const weekKey = toDateStr(weekStart);
  const weekLabel = `${weekDates[0]} s/d ${weekDates[6]}`;

  // key = `${employeeId}|${weekKey}` - cuma nyimpen overtime & standby (manual)
  const [attendanceData, setAttendanceData] = useState<Record<string, Record<string, DayEntry>>>({});
  const [kasbonData, setKasbonData] = useState<Record<string, KasbonEntry[]>>({});

  // Rate (Daily/Overtime/Standby) DIKUNCI per minggu begitu minggu itu pertama kali dibuka/dihitung.
  // Ini supaya kalau nanti rate dinaikkan di Database Karyawan, minggu-minggu LAMA yang sudah pernah
  // dihitung tetap pakai rate yang berlaku saat itu - tidak ikut berubah. Cuma minggu yang belum
  // pernah dibuka yang bakal ambil rate terbaru sebagai titik awal.
  interface RateSnapshot { dailyRate: number; overtimeRate: number; standbyRate: number }
  const [rateSnapshots, setRateSnapshots] = useState<Record<string, RateSnapshot>>({});

  const [detailEmployeeId, setDetailEmployeeId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'absensi' | 'kasbon'>('absensi');
  const [kasbonForm, setKasbonForm] = useState({ date: toDateStr(new Date()), amount: '', note: '' });

  const getEntryKey = (employeeId: string) => `${employeeId}|${weekKey}`;

  // Kunci rate untuk minggu yang sedang dibuka, kalau belum pernah dikunci sebelumnya.
  React.useEffect(() => {
    setRateSnapshots((prev) => {
      let changed = false;
      const next = { ...prev };
      harianList.forEach((m) => {
        const key = getEntryKey(m.id);
        if (!next[key]) {
          next[key] = {
            dailyRate: m.dailyRate || 0,
            overtimeRate: m.overtimeRate || 0,
            standbyRate: m.standbyRate || 0,
          };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekKey, manpowerList.length]);

  // Rate yang BENERAN dipakai buat hitung minggu ini (snapshot yang terkunci, bukan data live)
  const getRates = (employeeId: string): RateSnapshot => {
    const snap = rateSnapshots[getEntryKey(employeeId)];
    if (snap) return snap;
    const m = manpowerList.find((mp) => mp.id === employeeId);
    return { dailyRate: m?.dailyRate || 0, overtimeRate: m?.overtimeRate || 0, standbyRate: m?.standbyRate || 0 };
  };

  // Edit rate DI SINI cuma ngubah rate untuk minggu yang sedang dibuka (snapshot), bukan data master
  // di Database Karyawan - jadi minggu lain (sebelum/sesudahnya) tidak ikut berubah.
  const updateWeekRate = (employeeId: string, field: keyof RateSnapshot, value: number) => {
    setRateSnapshots((prev) => ({
      ...prev,
      [getEntryKey(employeeId)]: { ...getRates(employeeId), [field]: value },
    }));
  };

  const getDayEntry = (employeeId: string, date: string): DayEntry =>
    attendanceData[getEntryKey(employeeId)]?.[date] ?? EMPTY_DAY;

  const updateDayEntry = (employeeId: string, date: string, patch: Partial<DayEntry>) => {
    setAttendanceData((prev) => {
      const key = getEntryKey(employeeId);
      const weekData = { ...(prev[key] || {}) };
      weekData[date] = { ...(weekData[date] || EMPTY_DAY), ...patch };
      return { ...prev, [key]: weekData };
    });
  };

  // Ambil status Hadir & Shift dari data Absensi Harian asli (attendanceHistory) - read-only di sini.
  const getAbsensi = (employeeId: string, date: string): { hadir: boolean; shift: 'Pagi' | 'Siang' | null } => {
    const day = attendanceHistory.find((h) => h.date === date);
    const record = day?.records.find((r) => r.id === employeeId);
    if (!record) return { hadir: false, shift: null };
    return { hadir: record.status === 'Hadir', shift: record.shift || null };
  };

  const getKasbonEntries = (employeeId: string): KasbonEntry[] => kasbonData[getEntryKey(employeeId)] || [];

  const addKasbon = (employeeId: string) => {
    const amount = parseInt(kasbonForm.amount, 10);
    if (!amount || amount <= 0) return;
    const entry: KasbonEntry = { id: `KB-${Date.now()}`, date: kasbonForm.date, amount, note: kasbonForm.note || '-' };
    setKasbonData((prev) => ({ ...prev, [getEntryKey(employeeId)]: [...(prev[getEntryKey(employeeId)] || []), entry] }));
    setKasbonForm({ date: toDateStr(new Date()), amount: '', note: '' });
  };

  const removeKasbon = (employeeId: string, entryId: string) => {
    setKasbonData((prev) => ({ ...prev, [getEntryKey(employeeId)]: (prev[getEntryKey(employeeId)] || []).filter((k) => k.id !== entryId) }));
  };

  const computeSummary = (m: Manpower) => {
    const days = weekDates.map((d) => getDayEntry(m.id, d));
    const totalKehadiran = weekDates.filter((d) => getAbsensi(m.id, d).hadir).length;
    const totalJamOvertime = days.reduce((sum, d) => sum + (d.overtimeHours || 0), 0);
    const totalStandbyHari = days.filter((d) => d.standby).length;

    const rates = getRates(m.id);
    const gajiPokok = totalKehadiran * rates.dailyRate;
    const totalOvertimeRp = totalJamOvertime * rates.overtimeRate;
    const totalStandbyRp = totalStandbyHari * rates.standbyRate;
    const totalGajiMinggu = gajiPokok + totalOvertimeRp + totalStandbyRp;

    const kasbonEntries = getKasbonEntries(m.id);
    const totalKasbon = kasbonEntries.reduce((sum, k) => sum + k.amount, 0);
    const totalGajiBersih = totalGajiMinggu - totalKasbon;

    return { totalKehadiran, totalJamOvertime, totalStandbyHari, gajiPokok, totalOvertimeRp, totalStandbyRp, totalGajiMinggu, totalKasbon, totalGajiBersih };
  };

  const grandTotalBersih = harianList.reduce((sum, m) => sum + computeSummary(m).totalGajiBersih, 0);

  const detailEmployee = harianList.find((m) => m.id === detailEmployeeId) || null;

  return (
    <div className="space-y-6">
      {/* Week Navigator */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="mb-0 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-blue-500" />
              Gaji Harian & Kasbon
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Perhitungan Mingguan - Karyawan Harian</span>
          </div>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1.5 w-fit">
            <button onClick={() => setWeekStart((w) => addDays(w, -7))} className="p-1 rounded hover:bg-slate-200 transition-colors">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <span className="text-xs font-bold text-slate-800 min-w-[190px] text-center">{weekLabel}</span>
            <button onClick={() => setWeekStart((w) => addDays(w, 7))} className="p-1 rounded hover:bg-slate-200 transition-colors">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-0.5" />
            <input
              type="date"
              value={weekKey}
              onChange={(e) => { if (e.target.value) setWeekStart(getMonday(new Date(e.target.value))); }}
              className="bg-white border border-slate-200 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              title="Lompat ke minggu lain"
            />
          </div>
        </div>
      </Card>

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Karyawan Harian</p>
          <h3 className="text-lg font-bold text-slate-900">{harianList.length} Orang</h3>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Minggu Berjalan</p>
          <h3 className="text-sm font-bold text-slate-900 mt-1">{weekLabel}</h3>
        </div>
        <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm">
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Gaji Bersih Minggu Ini</p>
          <h3 className="text-lg font-bold text-emerald-400 mt-1">{formatRupiah(grandTotalBersih)}</h3>
        </div>
      </div>

      {/* Tabel Utama */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0">Rekap Gaji Mingguan</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Klik "Kelola" untuk isi absensi, overtime, standby & kasbon per orang</span>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Posisi</th>
                <th className="py-3 px-4 text-right">Daily Rate</th>
                <th className="py-3 px-4 text-center">Kehadiran</th>
                <th className="py-3 px-4 text-center">Jam OT</th>
                <th className="py-3 px-4 text-center">Standby</th>
                <th className="py-3 px-4 text-right">Total Gaji 1 Minggu</th>
                <th className="py-3 px-4 text-right">Total Kasbon</th>
                <th className="py-3 px-4 text-right">Gaji Bersih</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {harianList.length === 0 ? (
                <tr><td colSpan={10} className="py-10 text-center text-slate-400">Belum ada karyawan dengan tipe Harian.</td></tr>
              ) : (
                harianList.map((m) => {
                  const s = computeSummary(m);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{m.name}</td>
                      <td className="py-3 px-4 text-slate-600">{m.role}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">{formatRupiah(getRates(m.id).dailyRate)}</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-600">{s.totalKehadiran}</td>
                      <td className="py-3 px-4 text-center font-bold text-blue-600">{s.totalJamOvertime}</td>
                      <td className="py-3 px-4 text-center font-bold text-amber-600">{s.totalStandbyHari}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">{formatRupiah(s.totalGajiMinggu)}</td>
                      <td className="py-3 px-4 text-right font-mono text-rose-600">{s.totalKasbon > 0 ? `- ${formatRupiah(s.totalKasbon)}` : formatRupiah(0)}</td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-700">{formatRupiah(s.totalGajiBersih)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => { setDetailEmployeeId(m.id); setDetailTab('absensi'); }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Kelola
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* MODAL DETAIL PER KARYAWAN */}
      {detailEmployee && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[88vh] overflow-y-auto shadow-xl flex flex-col">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100 shrink-0">
              <div>
                <h2 className="font-bold text-base text-slate-800">{detailEmployee.name}</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{detailEmployee.role} &middot; Minggu {weekLabel}</span>
              </div>
              <button onClick={() => setDetailEmployeeId(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Rate settings - INI CUMA BERLAKU UNTUK MINGGU YANG SEDANG DIBUKA (terkunci per minggu) */}
            <div className="px-6 pt-4">
              <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider block mb-1.5">
                ⓘ Rate di bawah ini khusus untuk minggu {weekLabel} - tidak mengubah rate default karyawan maupun minggu lain
              </span>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Daily Rate</label>
                  <input
                    type="number"
                    value={getRates(detailEmployee.id).dailyRate}
                    onChange={(e) => updateWeekRate(detailEmployee.id, 'dailyRate', parseInt(e.target.value) || 0)}
                    className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Overtime / Jam</label>
                  <input
                    type="number"
                    value={getRates(detailEmployee.id).overtimeRate}
                    onChange={(e) => updateWeekRate(detailEmployee.id, 'overtimeRate', parseInt(e.target.value) || 0)}
                    className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Standby Rate</label>
                  <input
                    type="number"
                    value={getRates(detailEmployee.id).standbyRate}
                    onChange={(e) => updateWeekRate(detailEmployee.id, 'standbyRate', parseInt(e.target.value) || 0)}
                    className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 px-6 mt-4">
              <button
                onClick={() => setDetailTab('absensi')}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
                  detailTab === 'absensi' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                )}
              >
                Absensi, Overtime & Standby
              </button>
              <button
                onClick={() => setDetailTab('kasbon')}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
                  detailTab === 'kasbon' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                )}
              >
                Kasbon
              </button>
            </div>
            <div className="border-b border-slate-100 mx-6" />

            <div className="p-6 flex-1 overflow-y-auto">
              {detailTab === 'absensi' ? (
                <div className="space-y-2">
                  <span className="text-[10px] text-slate-400 font-medium block">
                    Kolom "Hadir" & "Shift" ditarik otomatis dari data Absensi Harian (read-only). Kalau kosong, isi dulu di menu Absensi &rarr; Kelola Absensi.
                  </span>
                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2.5 px-3">Hari</th>
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-3 text-center">Hadir</th>
                          <th className="py-2.5 px-3 text-center">Shift</th>
                          <th className="py-2.5 px-3 text-center">Jam Overtime</th>
                          <th className="py-2.5 px-3 text-center">Standby</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium divide-y divide-slate-100">
                        {weekDates.map((date, i) => {
                          const entry = getDayEntry(detailEmployee.id, date);
                          const absensi = getAbsensi(detailEmployee.id, date);
                          return (
                            <tr key={date} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-2 px-3 font-bold text-slate-700">{DAY_NAMES[i]}</td>
                              <td className="py-2 px-3 font-mono text-slate-500">{date}</td>
                              <td className="py-2 px-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[9px] font-bold inline-block",
                                  absensi.hadir ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"
                                )}>
                                  {absensi.hadir ? 'Hadir' : '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600 inline-block">
                                  {absensi.shift || '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={entry.overtimeHours}
                                  onChange={(e) => updateDayEntry(detailEmployee.id, date, { overtimeHours: parseInt(e.target.value) || 0 })}
                                  className="w-16 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[10px] font-bold text-slate-700 text-center focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              </td>
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={entry.standby}
                                  onChange={(e) => updateDayEntry(detailEmployee.id, date, { standby: e.target.checked })}
                                className="w-4 h-4 accent-amber-600 cursor-pointer"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-slate-50 border border-slate-100 rounded-lg px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase">Tanggal</label>
                      <input
                        type="date"
                        value={kasbonForm.date}
                        onChange={(e) => setKasbonForm((f) => ({ ...f, date: e.target.value }))}
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase">Jumlah (Rp)</label>
                      <input
                        type="number"
                        placeholder="Contoh: 100000"
                        value={kasbonForm.amount}
                        onChange={(e) => setKasbonForm((f) => ({ ...f, amount: e.target.value }))}
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none w-32"
                      />
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-[140px]">
                      <label className="text-[9px] font-bold text-slate-400 uppercase">Keterangan</label>
                      <input
                        type="text"
                        placeholder="Opsional"
                        value={kasbonForm.note}
                        onChange={(e) => setKasbonForm((f) => ({ ...f, note: e.target.value }))}
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <button
                      onClick={() => addKasbon(detailEmployee.id)}
                      disabled={!kasbonForm.amount}
                      className={cn(
                        "flex items-center gap-1 px-4 py-1.5 text-xs font-bold rounded-lg transition-colors shrink-0",
                        !kasbonForm.amount ? "bg-slate-200 text-slate-400 cursor-not-allowed" : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      )}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-3">Keterangan</th>
                          <th className="py-2.5 px-3 text-right">Jumlah</th>
                          <th className="py-2.5 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium divide-y divide-slate-100">
                        {getKasbonEntries(detailEmployee.id).length === 0 ? (
                          <tr><td colSpan={4} className="py-8 text-center text-slate-400">Belum ada kasbon minggu ini.</td></tr>
                        ) : (
                          getKasbonEntries(detailEmployee.id).map((k) => (
                            <tr key={k.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-2.5 px-3 font-mono text-slate-600">{k.date}</td>
                              <td className="py-2.5 px-3 text-slate-600">{k.note}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-rose-600">{formatRupiah(k.amount)}</td>
                              <td className="py-2.5 px-3 text-right">
                                <button onClick={() => removeKasbon(detailEmployee.id, k.id)} className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition-colors">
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
              )}
            </div>

            {/* Footer summary */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl shrink-0">
              {(() => {
                const s = computeSummary(detailEmployee);
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Gaji Pokok</span>
                      <span className="font-bold text-slate-800">{formatRupiah(s.gajiPokok)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Overtime + Standby</span>
                      <span className="font-bold text-slate-800">{formatRupiah(s.totalOvertimeRp + s.totalStandbyRp)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Total Kasbon</span>
                      <span className="font-bold text-rose-600">- {formatRupiah(s.totalKasbon)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Gaji Bersih</span>
                      <span className="font-bold text-emerald-700">{formatRupiah(s.totalGajiBersih)}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}