import React, { useMemo, useState, useRef } from 'react';
import {
  ChevronLeft, ChevronRight, X, Plus, Trash2, Wallet, Clock, ShieldCheck, Receipt, FileDown
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { RatePeriodManager } from './RatePeriodManager';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role, Manpower, InvoiceData } from '../types';
import { resolveHarianRate } from '../lib/rateResolver';

// ============================================================================
// Gaji Harian & Kasbon - KHUSUS karyawan Harian (bayaran mingguan).
// Variabel: Gaji Harian, Standby, Overtime, Allowance - rate diambil dari
// Riwayat Rate (RateHistoryEntry), bisa beda per project (lihat tab "Rate"
// di detail karyawan), fallback ke rate default/master di Database Karyawan.
//
// Formula per hari:
// - Gaji Harian dihitung KALAU status Hadir. Shift Pagi & Siang (Full Day)
//   = 100% Gaji Harian. Shift cuma Pagi ATAU cuma Siang = 50% Gaji Harian.
// - Standby dihitung KALAU status Standby, pakai Rate Standby (nominal
//   sendiri, TERPISAH dari Gaji Harian - bukan dari shift).
// - Overtime: satuan 0.5 jam, Total Overtime = (jam overtime / 0.5) x Rate
//   Overtime (Rate Overtime = harga PER 0.5 JAM).
// - Allowance ditambahkan HANYA kalau ditandai "diberikan" di attendance hari
//   itu (toggle "Allowance" di Kelola Absensi).
// Total per hari = Gaji Harian (sesuai shift) + Standby (kalau ada) +
//                  Overtime + Allowance.
//
// Absensi (status/shift/overtime/allowance) ditarik OTOMATIS dari
// attendanceHistory (read-only di sini, diisi/diubah lewat menu Absensi).
// Cuma Kasbon yang masih diatur di modul ini.
//
// Subtotal Payroll (semua karyawan Harian minggu ini) -> Management Fee 5% ->
// Grand Total Invoice. Bisa langsung di-generate jadi Invoice (snapshot,
// nggak ikut berubah lagi walau attendance/rate diedit belakangan).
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

interface KasbonEntry {
  id: string;
  date: string;
  amount: number;
  note: string;
}

export function GajiHarianWidget({ role }: { role: Role }) {
  const { manpowerList, attendanceHistory, employees, rateHistory, invoiceList, setInvoiceList, availableProjects, setEmployeeDetailTarget } = useAppContext();
  const harianList = manpowerList.filter((m) => m.employeeType === 'Harian');

  const getEmployee = (id: string) => employees.find((e) => e.id === id);

  // Rate Harian efektif utk tanggal & project tertentu - urutan prioritas ada
  // di src/lib/rateResolver.ts: rate khusus project (kalau ada baris di
  // Riwayat Rate dgn project itu) -> rate default employee di tanggal itu ->
  // fallback ke master Employee. Behavior lama (sebelum fitur rate-per-project)
  // persis tercakup di jalur "rate default" ini.
  const getRateForDate = (employeeId: string, date: string, project?: string | null, position?: string | null) =>
    resolveHarianRate(getEmployee(employeeId), rateHistory, employeeId, date, project, position);

  const [weekStart, setWeekStart] = useState<Date>(getMonday(new Date()));
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => toDateStr(addDays(weekStart, i))), [weekStart]);
  const weekKey = toDateStr(weekStart);
  const weekLabel = `${weekDates[0]} s/d ${weekDates[6]}`;

  const [kasbonData, setKasbonData] = useState<Record<string, KasbonEntry[]>>({});

  // ---- Cetak Rekap Absensi & Gaji (PDF) ----
  // Filter bebas: pilih Project (wajib, karena rate & keanggotaan proyek
  // ditentukan per project), Periode (bebas, nggak harus minggu yang lagi
  // dilihat di tabel atas), dan Karyawan ("Semua" = semua yang tercatat
  // hadir/standby di project itu selama periode itu, atau satu nama spesifik).
  const [showPdfPanel, setShowPdfPanel] = useState(false);
  const [pdfProject, setPdfProject] = useState('');
  const [pdfFrom, setPdfFrom] = useState('');
  const [pdfTo, setPdfTo] = useState('');
  const [pdfEmployeeId, setPdfEmployeeId] = useState(''); // '' = semua
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const pdfPreviewRef = useRef<HTMLDivElement>(null);

  const pdfDateRange = useMemo(() => {
    if (!pdfFrom || !pdfTo || pdfTo < pdfFrom) return [] as string[];
    const dates: string[] = [];
    let cursor = new Date(pdfFrom + 'T00:00:00');
    const end = new Date(pdfTo + 'T00:00:00');
    while (cursor <= end) {
      dates.push(toDateStr(cursor));
      cursor = addDays(cursor, 1);
    }
    return dates;
  }, [pdfFrom, pdfTo]);

  // Karyawan yang PUNYA record absensi di project itu, di periode itu -
  // "Semua" di sini artinya semua yang beneran tercatat, bukan semua
  // karyawan Harian di perusahaan (banyak yang nggak relevan sama project ini).
  const pdfEligibleEmployees = useMemo(() => {
    if (!pdfProject || pdfDateRange.length === 0) return [] as Manpower[];
    const idsInProject = new Set<string>();
    pdfDateRange.forEach((d) => {
      const day = attendanceHistory.find((h) => h.date === d);
      day?.records.forEach((r) => { if (r.project === pdfProject) idsInProject.add(r.id); });
    });
    return harianList.filter((m) => idsInProject.has(m.id));
  }, [pdfProject, pdfDateRange, attendanceHistory, harianList]);

  // Sama kayak computeDayPay, tapi DIPAKSA scoped ke SATU project - ambil
  // record absensi yang project-nya PERSIS project ini (bukan "record
  // pertama yang ketemu utk tanggal itu"). Dipakai khusus di rekap PDF biar
  // rekap per-project nggak salah ambil hari yang sebenernya punya karyawan
  // itu di project lain (kasus jarang: kerja di 2 project hari yang sama).
  const computeDayPayForProject = (employeeId: string, date: string, project: string) => {
    const day = attendanceHistory.find((h) => h.date === date);
    const record = day?.records.find((r) => r.id === employeeId && r.project === project);
    if (!record) return null;
    const rate = getRateForDate(employeeId, date, project, record.role);
    const hadir = record.status === 'Hadir';
    const standby = record.status === 'Standby';
    const shift = record.shift || null;
    const overtimeHours = record.overtimeHours || 0;
    const allowanceGiven = !!record.allowanceGiven;

    let dailyPay = 0;
    if (hadir) {
      const pct = shift === 'Pagi & Siang' ? 1 : (shift === 'Pagi' || shift === 'Siang') ? 0.5 : 0;
      dailyPay = (rate.dailyRate || 0) * pct;
    }
    const standbyPay = standby ? (rate.standbyRate || 0) : 0;
    const overtimePay = (hadir || standby) && overtimeHours > 0 ? (overtimeHours / 0.5) * (rate.overtimeRate || 0) : 0;
    const allowancePay = (hadir || standby) && allowanceGiven ? (rate.allowance || 0) : 0;
    return { hadir, standby, shift, overtimeHours, allowanceGiven, dailyPay, standbyPay, overtimePay, allowancePay, total: dailyPay + standbyPay + overtimePay + allowancePay };
  };

  const handleGeneratePdf = async () => {
    if (!pdfPreviewRef.current) return;
    setIsGeneratingPdf(true);
    try {
      if ((document as any).fonts?.ready) await (document as any).fonts.ready;
      const canvas = await html2canvas(pdfPreviewRef.current, {
        scale: 2, useCORS: true, backgroundColor: '#ffffff',
        windowWidth: pdfPreviewRef.current.scrollWidth, windowHeight: pdfPreviewRef.current.scrollHeight,
      });
      const img = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      if (imgHeight <= pageHeight) {
        pdf.addImage(img, 'PNG', 0, 0, pageWidth, imgHeight);
      } else {
        let heightLeft = imgHeight;
        let position = 0;
        pdf.addImage(img, 'PNG', 0, position, pageWidth, imgHeight);
        heightLeft -= pageHeight;
        while (heightLeft > 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(img, 'PNG', 0, position, pageWidth, imgHeight);
          heightLeft -= pageHeight;
        }
      }
      const namaBagian = pdfEmployeeId ? (harianList.find((m) => m.id === pdfEmployeeId)?.name || 'Karyawan') : 'Semua-Karyawan';
      pdf.save(`Rekap-Absensi-${pdfProject}-${pdfFrom}_${pdfTo}-${namaBagian}.pdf`);
      setShowPdfPanel(false);
    } catch (err) {
      console.error('Gagal membuat PDF rekap absensi:', err);
      alert('Gagal membuat PDF. Buka console browser (F12) untuk detail errornya.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const [detailEmployeeId, setDetailEmployeeId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'absensi' | 'kasbon' | 'rate'>('absensi');
  const [kasbonForm, setKasbonForm] = useState({ date: toDateStr(new Date()), amount: '', note: '' });

  const [showGenerateInvoice, setShowGenerateInvoice] = useState(false);
  const [invoiceProject, setInvoiceProject] = useState('');
  const [invoiceBudget, setInvoiceBudget] = useState('');
  const [invoiceRek, setInvoiceRek] = useState('BCA Ikagi');

  const getEntryKey = (employeeId: string) => `${employeeId}|${weekKey}`;

  // Ambil status Hadir/Standby, Shift, jam Overtime, Allowance, & PROJECT dari
  // data Absensi Harian asli (attendanceHistory) - read-only di sini. Project
  // dibawa serta supaya rate yang dipakai adalah rate KHUSUS project tempat
  // dia tercatat hadir hari itu (bukan cuma rate default employee).
  const getAbsensi = (employeeId: string, date: string): {
    hadir: boolean; standby: boolean; shift: 'Pagi' | 'Siang' | 'Pagi & Siang' | null;
    overtimeHours: number; allowanceGiven: boolean; project: string | null; role: string | null;
  } => {
    const day = attendanceHistory.find((h) => h.date === date);
    const record = day?.records.find((r) => r.id === employeeId);
    if (!record) return { hadir: false, standby: false, shift: null, overtimeHours: 0, allowanceGiven: false, project: null, role: null };
    return {
      hadir: record.status === 'Hadir',
      standby: record.status === 'Standby',
      shift: record.shift || null,
      overtimeHours: record.overtimeHours || 0,
      allowanceGiven: !!record.allowanceGiven,
      project: record.project || null,
      role: record.role || null,
    };
  };

  // Hitung gaji SATU HARI buat satu karyawan - ini jantung dari seluruh
  // perhitungan payroll. Rate diambil per PROJECT tempat dia absen hari itu
  // (fallback ke rate default employee kalau project itu belum punya rate
  // sendiri) - histori yang sudah di-generate jadi Invoice baru dikunci di
  // level Invoice, bukan di level harian.
  //
  // CATATAN/BATASAN: satu baris di tabel ini = satu employee, jadi kalau
  // seorang karyawan sampai absen di DUA project berbeda pada tanggal yang
  // SAMA, cuma satu record yang kebaca (sisa dari batasan lama attendance
  // per hari yang belum pernah didesain multi-project). Ini bukan regresi
  // baru dari perubahan rate ini, tapi belum diperbaiki di sini.
  const computeDayPay = (employeeId: string, date: string) => {
    const a = getAbsensi(employeeId, date);
    const rate = getRateForDate(employeeId, date, a.project, a.role);

    let dailyPay = 0;
    if (a.hadir) {
      const pct = a.shift === 'Pagi & Siang' ? 1 : (a.shift === 'Pagi' || a.shift === 'Siang') ? 0.5 : 0;
      dailyPay = (rate.dailyRate || 0) * pct;
    }

    const standbyPay = a.standby ? (rate.standbyRate || 0) : 0;

    // Rate Overtime = harga PER 0.5 JAM, jadi dikali (jam / 0.5)
    const overtimePay = (a.hadir || a.standby) && a.overtimeHours > 0
      ? (a.overtimeHours / 0.5) * (rate.overtimeRate || 0)
      : 0;

    const allowancePay = (a.hadir || a.standby) && a.allowanceGiven ? (rate.allowance || 0) : 0;

    return {
      ...a,
      dailyPay,
      standbyPay,
      overtimePay,
      allowancePay,
      total: dailyPay + standbyPay + overtimePay + allowancePay,
    };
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
    let totalKehadiran = 0;
    let totalJamOvertime = 0;
    let totalStandbyHari = 0;
    let gajiPokok = 0;
    let totalOvertimeRp = 0;
    let totalStandbyRp = 0;
    let totalAllowanceRp = 0;

    weekDates.forEach((d) => {
      const dp = computeDayPay(m.id, d);
      if (dp.hadir) { totalKehadiran += 1; gajiPokok += dp.dailyPay; }
      if (dp.standby) { totalStandbyHari += 1; totalStandbyRp += dp.standbyPay; }
      if (dp.overtimeHours > 0) { totalJamOvertime += dp.overtimeHours; totalOvertimeRp += dp.overtimePay; }
      totalAllowanceRp += dp.allowancePay;
    });

    const totalGajiMinggu = gajiPokok + totalOvertimeRp + totalStandbyRp + totalAllowanceRp;

    const kasbonEntries = getKasbonEntries(m.id);
    const totalKasbon = kasbonEntries.reduce((sum, k) => sum + k.amount, 0);
    const totalGajiBersih = totalGajiMinggu - totalKasbon;

    return { totalKehadiran, totalJamOvertime, totalStandbyHari, gajiPokok, totalOvertimeRp, totalStandbyRp, totalAllowanceRp, totalGajiMinggu, totalKasbon, totalGajiBersih };
  };

  const grandTotalBersih = harianList.reduce((sum, m) => sum + computeSummary(m).totalGajiBersih, 0);

  // Subtotal Payroll (dipakai buat Invoice) = jumlah gaji KOTOR (sebelum
  // potongan kasbon pribadi) semua karyawan Harian minggu ini.
  const subtotalPayroll = harianList.reduce((sum, m) => sum + computeSummary(m).totalGajiMinggu, 0);
  const managementFee = Math.round(subtotalPayroll * 0.05);
  const grandTotalInvoice = subtotalPayroll + managementFee;

  const detailEmployee = harianList.find((m) => m.id === detailEmployeeId) || null;

  const handleGenerateInvoice = () => {
    if (!invoiceProject) {
      alert('Pilih proyek dulu buat invoice ini.');
      return;
    }
    const budget = parseInt(invoiceBudget) || 0;
    const newInvoice: InvoiceData = {
      id: `INV-${Date.now()}`,
      tanggal: toDateStr(new Date()),
      kodeProject: invoiceProject,
      rekTujuan: invoiceRek,
      fixCost: 0,
      varCost: 0,
      remark: `Payroll Harian - Minggu ${weekLabel}`,
      status: 'Draft',
      subtotalPayroll,
      managementFee,
      grandTotalInvoice,
      budget,
      realisasi: grandTotalInvoice,
      selisihBudget: budget - grandTotalInvoice,
    };
    setInvoiceList((prev) => [newInvoice, ...prev]);
    api.post('/api/invoices', {
      invoiceId: newInvoice.id,
      tanggal: newInvoice.tanggal,
      kodeProject: newInvoice.kodeProject,
      rekTujuan: newInvoice.rekTujuan,
      fixCost: 0,
      varCost: 0,
      remark: newInvoice.remark,
      status: newInvoice.status,
      subtotalPayroll,
      managementFee,
      grandTotalInvoice,
      budget,
      realisasi: grandTotalInvoice,
      selisihBudget: budget - grandTotalInvoice,
    }).catch((err) => {
      console.error('Gagal simpan Invoice hasil generate ke backend:', err);
      alert(`Invoice tersimpan di tampilan tapi GAGAL disimpan ke database: ${err.message}`);
    });
    setShowGenerateInvoice(false);
    setInvoiceProject('');
    setInvoiceBudget('');
  };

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
          <button
            onClick={() => { setPdfProject(availableProjects[0] || ''); setPdfFrom(weekDates[0]); setPdfTo(weekDates[6]); setPdfEmployeeId(''); setShowPdfPanel(true); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" /> Cetak Rekap PDF
          </button>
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

      {/* Subtotal Payroll -> Management Fee -> Grand Total Invoice */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="grid grid-cols-3 gap-6">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Subtotal Payroll</p>
              <h3 className="text-base font-bold text-slate-800 mt-0.5">{formatRupiah(subtotalPayroll)}</h3>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Management Fee (5%)</p>
              <h3 className="text-base font-bold text-slate-800 mt-0.5">{formatRupiah(managementFee)}</h3>
            </div>
            <div>
              <p className="text-[10px] text-blue-500 font-bold uppercase tracking-wider">Grand Total Invoice</p>
              <h3 className="text-base font-bold text-blue-700 mt-0.5">{formatRupiah(grandTotalInvoice)}</h3>
            </div>
          </div>
          <button
            onClick={() => setShowGenerateInvoice(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" /> Generate Invoice
          </button>
        </div>
      </Card>

      {/* Tabel Utama */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0">Rekap Gaji Mingguan</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Klik "Kelola" untuk lihat detail absensi & atur kasbon per orang</span>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Posisi</th>
                <th className="py-3 px-4 text-right">Gaji Harian</th>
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
                  const emp = getEmployee(m.id);
                  const todayStr = toDateStr(new Date());
                  const displayRate = resolveHarianRate(emp, rateHistory, m.id, todayStr, m.project);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800"><button onClick={() => setEmployeeDetailTarget(m.id)} className="hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{m.name}</button></td>
                      <td className="py-3 px-4 text-slate-600">{m.role}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600" title={`Gaji Harian Full Day di project ${m.project} - rate khusus project ini kalau ada, kalau tidak dari rate default Database Karyawan`}>{formatRupiah(displayRate.dailyRate)}</td>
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

      {/* MODAL GENERATE INVOICE */}
      {showGenerateInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">Generate Invoice</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Minggu {weekLabel}</span>
              </div>
              <button onClick={() => setShowGenerateInvoice(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-1">
                <div className="flex justify-between text-xs"><span className="text-slate-500">Subtotal Payroll</span><span className="font-bold text-slate-800">{formatRupiah(subtotalPayroll)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Management Fee (5%)</span><span className="font-bold text-slate-800">{formatRupiah(managementFee)}</span></div>
                <div className="flex justify-between text-xs border-t border-slate-200 pt-1 mt-1"><span className="text-blue-600 font-bold">Grand Total Invoice</span><span className="font-bold text-blue-700">{formatRupiah(grandTotalInvoice)}</span></div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Proyek</label>
                <select value={invoiceProject} onChange={(e) => setInvoiceProject(e.target.value)} className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer">
                  <option value="">Pilih proyek...</option>
                  {availableProjects.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rekening Tujuan</label>
                <input type="text" value={invoiceRek} onChange={(e) => setInvoiceRek(e.target.value)} className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Budget dari Kantor (opsional)</label>
                <CurrencyInput value={invoiceBudget} onChange={setInvoiceBudget} placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button onClick={() => setShowGenerateInvoice(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">Batal</button>
              <button onClick={handleGenerateInvoice} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors">Generate</button>
            </div>
          </div>
        </div>
      )}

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

            <div className="px-6 pt-4">
              <span className="text-[9px] text-blue-600 font-bold uppercase tracking-wider block mb-1.5">
                ⓘ Kelola rate (termasuk rate khusus per project) di tab "Rate" di bawah. Status/Shift/Overtime/Allowance harian diatur di menu Absensi &rarr; Kelola Absensi.
              </span>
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
                Absensi, Overtime & Allowance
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
              <button
                onClick={() => setDetailTab('rate')}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
                  detailTab === 'rate' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                )}
              >
                Rate
              </button>
            </div>
            <div className="border-b border-slate-100 mx-6" />

            <div className="p-6 flex-1 overflow-y-auto">
              {detailTab === 'absensi' ? (
                <div className="space-y-2">
                  <span className="text-[10px] text-slate-400 font-medium block">
                    Kolom "Status", "Shift", "Jam Overtime", & "Allowance" ditarik otomatis dari data Absensi Harian (read-only). Kalau kosong/salah, ubah dulu di menu Absensi &rarr; Kelola Absensi. "Total Hari Ini" dihitung otomatis: Gaji Harian (sesuai shift) + Standby + Overtime + Allowance.
                  </span>
                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2.5 px-3">Hari</th>
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                          <th className="py-2.5 px-3 text-center">Shift</th>
                          <th className="py-2.5 px-3 text-center">Jam OT</th>
                          <th className="py-2.5 px-3 text-center">Allowance</th>
                          <th className="py-2.5 px-3 text-right">Total Hari Ini</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium divide-y divide-slate-100">
                        {weekDates.map((date, i) => {
                          const dp = computeDayPay(detailEmployee.id, date);
                          return (
                            <tr key={date} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-2 px-3 font-bold text-slate-700">{DAY_NAMES[i]}</td>
                              <td className="py-2 px-3 font-mono text-slate-500">{date}</td>
                              <td className="py-2 px-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[9px] font-bold inline-block",
                                  dp.hadir ? "bg-emerald-100 text-emerald-700" : dp.standby ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-400"
                                )}>
                                  {dp.hadir ? 'Hadir' : dp.standby ? 'Standby' : '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600 inline-block">
                                  {dp.shift || '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[9px] font-bold inline-block",
                                  dp.overtimeHours > 0 ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-400"
                                )}>
                                  {dp.overtimeHours > 0 ? `${dp.overtimeHours} jam` : '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[9px] font-bold inline-block",
                                  dp.allowanceGiven ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"
                                )}>
                                  {dp.allowanceGiven ? 'Ya' : '-'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                                {dp.total > 0 ? formatRupiah(dp.total) : '-'}
                              </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>
              ) : detailTab === 'kasbon' ? (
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
                      <CurrencyInput
                        placeholder="Contoh: 100000"
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none w-32"
                        value={kasbonForm.amount}
                        onChange={(v) => setKasbonForm((f) => ({ ...f, amount: v }))}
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
              ) : (
                <RatePeriodManager employeeId={detailEmployee.id} role={role} />
              )}
            </div>

            {/* Footer summary */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl shrink-0">
              {(() => {
                const s = computeSummary(detailEmployee);
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Gaji Harian</span>
                      <span className="font-bold text-slate-800">{formatRupiah(s.gajiPokok)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">Overtime + Standby + Allowance</span>
                      <span className="font-bold text-slate-800">{formatRupiah(s.totalOvertimeRp + s.totalStandbyRp + s.totalAllowanceRp)}</span>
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

      {/* Panel filter Cetak Rekap PDF */}
      {showPdfPanel && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><FileDown className="w-4 h-4 text-blue-500" /> Cetak Rekap Absensi (PDF)</h3>
              <button onClick={() => setShowPdfPanel(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Project</label>
                <select value={pdfProject} onChange={(e) => { setPdfProject(e.target.value); setPdfEmployeeId(''); }} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                  <option value="">- Pilih Project -</option>
                  {availableProjects.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dari</label>
                  <input type="date" value={pdfFrom} onChange={(e) => setPdfFrom(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sampai</label>
                  <input type="date" value={pdfTo} onChange={(e) => setPdfTo(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Karyawan</label>
                <select value={pdfEmployeeId} onChange={(e) => setPdfEmployeeId(e.target.value)} disabled={!pdfProject} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400">
                  <option value="">Semua Karyawan di project ini</option>
                  {pdfEligibleEmployees.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                {pdfProject && pdfDateRange.length > 0 && (
                  <span className="text-[10px] text-slate-400 block mt-1">{pdfEligibleEmployees.length} karyawan tercatat di project ini pada periode tersebut.</span>
                )}
              </div>
              <button
                onClick={handleGeneratePdf}
                disabled={!pdfProject || pdfDateRange.length === 0 || pdfEligibleEmployees.length === 0 || isGeneratingPdf}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-lg transition-colors mt-2"
              >
                <FileDown className="w-3.5 h-3.5" /> {isGeneratingPdf ? 'Membuat PDF...' : 'Download PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template PDF - dirender di luar layar (bukan display:none, biar
          html2canvas tetap bisa ngukur & nge-capture layout-nya) SETIAP KALI
          panel filter kebuka, supaya isinya selalu ikut filter terbaru. */}
      {showPdfPanel && pdfProject && pdfDateRange.length > 0 && (
        <div style={{ position: 'fixed', top: 0, left: '-99999px', width: '780px' }}>
          <div ref={pdfPreviewRef} className="bg-white p-8" style={{ fontFamily: 'sans-serif' }}>
            <div className="text-center mb-6 pb-4 border-b-2 border-slate-800">
              <h1 className="text-lg font-bold text-slate-900">REKAP ABSENSI & GAJI HARIAN</h1>
              <p className="text-xs text-slate-600 mt-1">Project: <b>{pdfProject}</b></p>
              <p className="text-xs text-slate-600">Periode: <b>{pdfFrom}</b> s/d <b>{pdfTo}</b></p>
              <p className="text-[10px] text-slate-400 mt-1">Dicetak pada {toDateStr(new Date())}</p>
            </div>

            {(pdfEmployeeId ? pdfEligibleEmployees.filter((m) => m.id === pdfEmployeeId) : pdfEligibleEmployees).map((m) => {
              const rows = pdfDateRange.map((d) => ({ date: d, pay: computeDayPayForProject(m.id, d, pdfProject) })).filter((r) => r.pay);
              const subtotal = rows.reduce((sum, r) => ({
                dailyPay: sum.dailyPay + (r.pay?.dailyPay || 0),
                standbyPay: sum.standbyPay + (r.pay?.standbyPay || 0),
                overtimePay: sum.overtimePay + (r.pay?.overtimePay || 0),
                allowancePay: sum.allowancePay + (r.pay?.allowancePay || 0),
                total: sum.total + (r.pay?.total || 0),
              }), { dailyPay: 0, standbyPay: 0, overtimePay: 0, allowancePay: 0, total: 0 });
              return (
                <div key={m.id} className="mb-6" style={{ breakInside: 'avoid' }}>
                  <h3 className="text-xs font-bold text-slate-800 bg-slate-100 px-2 py-1.5 rounded">{m.name} <span className="font-normal text-slate-500">- {m.role}</span></h3>
                  <table className="w-full text-[10px] mt-1.5">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="text-left py-1 font-bold uppercase">Tanggal</th>
                        <th className="text-left py-1 font-bold uppercase">Shift/Status</th>
                        <th className="text-right py-1 font-bold uppercase">Gaji Harian</th>
                        <th className="text-right py-1 font-bold uppercase">Standby</th>
                        <th className="text-right py-1 font-bold uppercase">Overtime</th>
                        <th className="text-right py-1 font-bold uppercase">Allowance</th>
                        <th className="text-right py-1 font-bold uppercase">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.date} className="border-b border-slate-100">
                          <td className="py-1 text-slate-700">{r.date}</td>
                          <td className="py-1 text-slate-700">{r.pay!.standby ? 'Standby' : (r.pay!.shift || '-')}</td>
                          <td className="py-1 text-right text-slate-700">{formatRupiah(r.pay!.dailyPay)}</td>
                          <td className="py-1 text-right text-slate-700">{formatRupiah(r.pay!.standbyPay)}</td>
                          <td className="py-1 text-right text-slate-700">{formatRupiah(r.pay!.overtimePay)}</td>
                          <td className="py-1 text-right text-slate-700">{formatRupiah(r.pay!.allowancePay)}</td>
                          <td className="py-1 text-right font-bold text-slate-900">{formatRupiah(r.pay!.total)}</td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-slate-400 font-bold">
                        <td colSpan={2} className="py-1.5 text-slate-800">Subtotal {m.name}</td>
                        <td className="py-1.5 text-right text-slate-800">{formatRupiah(subtotal.dailyPay)}</td>
                        <td className="py-1.5 text-right text-slate-800">{formatRupiah(subtotal.standbyPay)}</td>
                        <td className="py-1.5 text-right text-slate-800">{formatRupiah(subtotal.overtimePay)}</td>
                        <td className="py-1.5 text-right text-slate-800">{formatRupiah(subtotal.allowancePay)}</td>
                        <td className="py-1.5 text-right text-blue-700">{formatRupiah(subtotal.total)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })}

            {!pdfEmployeeId && (
              <div className="mt-4 pt-3 border-t-2 border-slate-800 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-800">TOTAL KESELURUHAN ({pdfEligibleEmployees.length} karyawan)</span>
                <span className="text-sm font-bold text-blue-700">
                  {formatRupiah(
                    pdfEligibleEmployees.reduce((sum, m) => {
                      const total = pdfDateRange.reduce((s, d) => s + (computeDayPayForProject(m.id, d, pdfProject)?.total || 0), 0);
                      return sum + total;
                    }, 0)
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}