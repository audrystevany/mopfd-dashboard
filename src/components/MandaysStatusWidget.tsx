import React, { useMemo, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { Activity, CalendarDays, Layers } from 'lucide-react';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { DIVISION_OPTIONS } from '../lib/divisions';

// ============================================================================
// Status Mandays - rekap mandays SELURUH PROYEK, ditarik langsung dari data
// Absensi Harian yang asli (attendanceHistory), jadi otomatis ikut berubah
// begitu absensi diisi/diubah di modul manapun.
//
// Filter periode: Harian / Bulanan / Tahunan.
// Filter Divisi (divisi project, dari info proyek di Modul Proyek) & Proyek.
// Mode angka: Total (jumlah semua) atau Rata-rata PER HARI = total dibagi
// jumlah hari dalam rentang tanggal yang dipilih (dipotong sampai hari ini,
// biar hari yang belum lewat nggak ikut membagi).
//
// Definisi mandays SAMA dengan yang dipakai di Rekap Mandays: status 'Hadir'
// dihitung 1 manday. Standby dilacak terpisah (bukan manday penuh, tapi tetap
// ditampilkan biar kelihatan berapa orang yang standby).
// ============================================================================

type Periode = 'harian' | 'bulanan' | 'tahunan';
type ModeAngka = 'total' | 'rata';

const pad2 = (n: number) => String(n).padStart(2, '0');

const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
// Hari dalam minggu dari "YYYY-MM-DD" (pakai UTC biar nggak geser karena zona waktu)
const hariKe = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const labelRentang = "text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1";
const inputRentang = "bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer";

export function MandaysStatusWidget({ role }: { role: Role }) {
  const { attendanceHistory, manpowerList, projectMeta } = useAppContext();

  const [periode, setPeriode] = useState<Periode>('bulanan');
  const [mode, setMode] = useState<ModeAngka>('total');
  const [proyekFilter, setProyekFilter] = useState<string>('Semua');
  const [divisiFilter, setDivisiFilter] = useState<string>('Semua');
  const divisiOf = (project: string) => projectMeta[project]?.divisi || '';

  // ------------------------------------------------------------------
  // RENTANG PERIODE - tiap mode punya kontrolnya sendiri:
  //   Harian  : tanggal Dari - Sampai
  //   Bulanan : bulan & tahun Dari - Sampai (dropdown terpisah)
  //   Tahunan : tahun Dari - Sampai
  // Default: 30 hari terakhir / 12 bulan terakhir / 5 tahun terakhir.
  // ------------------------------------------------------------------
  const kini = new Date();
  const tglStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  const [tglDari, setTglDari] = useState<string>(tglStr(new Date(kini.getTime() - 29 * 86400000)));
  const [tglSampai, setTglSampai] = useState<string>(tglStr(kini));

  const [blnDari, setBlnDari] = useState<number>(kini.getMonth() + 1);
  const [thnBlnDari, setThnBlnDari] = useState<number>(kini.getFullYear() - 1);
  const [blnSampai, setBlnSampai] = useState<number>(kini.getMonth() + 1);
  const [thnBlnSampai, setThnBlnSampai] = useState<number>(kini.getFullYear());

  const [thnDari, setThnDari] = useState<number>(kini.getFullYear() - 4);
  const [thnSampai, setThnSampai] = useState<number>(kini.getFullYear());

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    const out: number[] = [];
    for (let i = y + 1; i >= y - 8; i--) out.push(i);
    return out;
  }, []);

  // Batas rentang dalam bentuk string "YYYY-MM-DD" biar gampang dibandingin
  // (format tanggal ISO aman dibandingkan sebagai teks).
  const { batasAwal, batasAkhir } = useMemo(() => {
    if (periode === 'harian') {
      return { batasAwal: tglDari, batasAkhir: tglSampai };
    }
    if (periode === 'bulanan') {
      return {
        batasAwal: `${thnBlnDari}-${pad2(blnDari)}-01`,
        batasAkhir: `${thnBlnSampai}-${pad2(blnSampai)}-31`,
      };
    }
    return { batasAwal: `${thnDari}-01-01`, batasAkhir: `${thnSampai}-12-31` };
  }, [periode, tglDari, tglSampai, blnDari, thnBlnDari, blnSampai, thnBlnSampai, thnDari, thnSampai]);

  // Divisi yang tersedia: daftar baku + divisi lain yang kebetulan udah
  // tersimpan di info proyek.
  const daftarDivisi = useMemo(
    () => ['Semua', ...Array.from(new Set([...DIVISION_OPTIONS, ...Object.values(projectMeta).map((m) => m?.divisi || '').filter(Boolean)]))],
    [projectMeta]
  );

  // Daftar proyek ikut nyaring sesuai divisi yang dipilih.
  const daftarProyek = useMemo(() => {
    const semua = Array.from(new Set([
      ...manpowerList.map((m) => m.project),
      ...attendanceHistory.flatMap((h) => h.records.map((r) => r.project)),
    ].filter(Boolean))).sort();
    return ['Semua', ...semua.filter((p) => divisiFilter === 'Semua' || divisiOf(p) === divisiFilter)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manpowerList, attendanceHistory, divisiFilter, projectMeta]);

  // Ganti divisi -> proyek yang dipilih nggak masuk divisi itu, balik ke Semua.
  React.useEffect(() => {
    if (!daftarProyek.includes(proyekFilter)) setProyekFilter('Semua');
  }, [daftarProyek, proyekFilter]);

  // Jumlah hari kalender dalam rentang (inklusif), dipotong sampai hari ini.
  // Dipakai buat Rata-rata per hari. Tanggal "-31" di mode Bulanan
  // dinormalkan ke tanggal terakhir bulan itu.
  const jumlahHari = useMemo(() => {
    const keUtc = (iso: string) => {
      const [y, m, d] = iso.split('-').map(Number);
      const akhirBulan = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return Date.UTC(y, m - 1, Math.min(d, akhirBulan));
    };
    const hariIni = tglStr(new Date());
    const awal = keUtc(batasAwal);
    const akhir = keUtc(batasAkhir < hariIni ? batasAkhir : hariIni);
    return Math.max(1, Math.round((akhir - awal) / 86400000) + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batasAwal, batasAkhir]);

  // --------------------------------------------------------------------
  // Kelompokkan absensi jadi baris per periode (tanggal / bulan / tahun)
  // --------------------------------------------------------------------
  const { rows, peak, ringkasan } = useMemo(() => {
    const bucket = new Map<string, { mandays: number; standby: number; alpha: number; cuti: number }>();
    // Jumlah orang Hadir per TANGGAL (setelah filter divisi/proyek) - dasar
    // perhitungan PEAK: hari dengan orang hadir terbanyak.
    const hadirPerTanggal = new Map<string, number>();

    attendanceHistory.forEach((hari) => {
      // Buang tanggal di luar rentang yang dipilih
      if (hari.date < batasAwal || hari.date > batasAkhir) return;

      hari.records.forEach((r) => {
        if (proyekFilter !== 'Semua' && r.project !== proyekFilter) return;
        if (divisiFilter !== 'Semua' && divisiOf(r.project) !== divisiFilter) return;

        // Kunci pengelompokan sesuai periode yang dipilih
        const [y, m, d] = hari.date.split('-');
        const key =
          periode === 'harian' ? hari.date :
          periode === 'bulanan' ? `${y}-${m}` :
          y;

        if (!bucket.has(key)) bucket.set(key, { mandays: 0, standby: 0, alpha: 0, cuti: 0 });
        const b = bucket.get(key)!;

        if (r.status === 'Hadir') {
          b.mandays += 1;
          hadirPerTanggal.set(hari.date, (hadirPerTanggal.get(hari.date) || 0) + 1);
        }
        else if (r.status === 'Standby') b.standby += 1;
        else if (r.status === 'Cuti' || r.status === 'Sakit/Izin') b.cuti += 1;
        else if (r.status === 'Tidak Hadir') b.alpha += 1;
      });
    });

    // PEAK per periode = jumlah orang hadir TERBANYAK dalam SATU HARI di
    // periode itu (bukan total sebulan). Kalau ada beberapa tanggal dengan
    // angka sama, diambil tanggal paling akhir.
    const keyOf = (date: string) => {
      const [y, m] = date.split('-');
      return periode === 'harian' ? date : periode === 'bulanan' ? `${y}-${m}` : y;
    };
    const peakPerKey = new Map<string, { value: number; date: string }>();
    Array.from(hadirPerTanggal.entries()).sort(([a], [b]) => a.localeCompare(b)).forEach(([date, n]) => {
      const k = keyOf(date);
      const cur = peakPerKey.get(k);
      if (!cur || n >= cur.value) peakPerKey.set(k, { value: n, date });
    });

    const semua = Array.from(bucket.entries())
      .map(([key, v]) => ({ key, ...v, peak: peakPerKey.get(key) || null }))
      .sort((a, b) => a.key.localeCompare(b.key));

    // Semua periode dalam rentang dipakai - rentangnya udah dibatasi user
    // lewat kontrol Dari-Sampai di atas.
    const terpakai = semua;

    // Label sumbu X, bentuknya nyesuaiin periode yang dipilih
    const labelKey = (key: string) => {
      if (periode === 'harian') {
        const [, m, d] = key.split('-');
        return `${d}/${m}`;
      }
      if (periode === 'bulanan') {
        const [y, m] = key.split('-');
        return `${BULAN_SINGKAT[parseInt(m, 10) - 1]} '${y.slice(2)}`;
      }
      return key;
    };

    // "Selasa, 15 September 2026" (tooltip & kartu) / "Sel, 15 Sep" (label titik)
    const tanggalPanjang = (iso: string) => {
      const [y, m, d] = iso.split('-');
      return `${NAMA_HARI[hariKe(iso)]}, ${parseInt(d, 10)} ${NAMA_BULAN[parseInt(m, 10) - 1]} ${y}`;
    };
    const tanggalSingkat = (iso: string) => {
      const [, m, d] = iso.split('-');
      return `${HARI_SINGKAT[hariKe(iso)]}, ${parseInt(d, 10)} ${BULAN_SINGKAT[parseInt(m, 10) - 1]}`;
    };

    // `peak` & `peakDate` per baris = peak harian periode itu - nggak
    // digambar sebagai garis, cuma dipakai label titik & tooltip.
    const rows = terpakai.map((r) => ({
      label: labelKey(r.key),
      Mandays: Math.round(r.mandays),
      Standby: Math.round(r.standby),
      'Cuti/Sakit': Math.round(r.cuti),
      'Tidak Hadir': Math.round(r.alpha),
      peak: r.peak?.value ?? 0,
      peakDate: r.peak ? tanggalPanjang(r.peak.date) : '',
      peakDateShort: r.peak ? tanggalSingkat(r.peak.date) : '',
    }));

    // PEAK TERTINGGI di seluruh rentang = hari dengan orang hadir terbanyak.
    const tertinggi = Array.from(hadirPerTanggal.entries())
      .filter(([date]) => terpakai.some((t) => t.key === keyOf(date)))
      .reduce<[string, number] | null>((best, cur) => (!best || cur[1] >= best[1] ? cur : best), null);
    const peak = tertinggi && tertinggi[1] > 0
      ? { value: tertinggi[1], date: tanggalPanjang(tertinggi[0]), label: labelKey(keyOf(tertinggi[0])) }
      : null;

    const jumlahPeriode = terpakai.length || 1;
    // Rata-rata = total dibagi JUMLAH HARI dalam rentang (bukan jumlah
    // periode/bulan yang kebetulan ada datanya).
    const bagi = (n: number) => (mode === 'rata' ? n / jumlahHari : n);

    const totMandays = terpakai.reduce((s, r) => s + r.mandays, 0);
    const totStandby = terpakai.reduce((s, r) => s + r.standby, 0);
    const totCuti = terpakai.reduce((s, r) => s + r.cuti, 0);
    const totAlpha = terpakai.reduce((s, r) => s + r.alpha, 0);

    // Mode Total: bulat (orang-hari nggak ada koma).
    // Mode Rata-rata: 1 desimal - PENTING, kalau ikut dibulatkan, angka kecil
    // (mis. rata-rata Standby 0,4) jadi 0 dan potongannya hilang dari grafik.
    const bulatkan = (n: number) => (mode === 'rata' ? Math.round(n * 10) / 10 : Math.round(n));

    return {
      rows,
      peak,
      ringkasan: {
        mandays: bulatkan(bagi(totMandays)),
        standby: bulatkan(bagi(totStandby)),
        cuti: bulatkan(bagi(totCuti)),
        alpha: bulatkan(bagi(totAlpha)),
        jumlahPeriode,
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceHistory, periode, mode, proyekFilter, divisiFilter, projectMeta, batasAwal, batasAkhir, jumlahHari]);

  const labelPeriode = periode === 'harian' ? 'hari' : periode === 'bulanan' ? 'bulan' : 'tahun';
  const suffix = mode === 'rata' ? ' / hari' : '';

  const btnKecil = (aktif: boolean) =>
    cn(
      "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
      aktif ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
    );

  return (
    <div className="space-y-5">
      {/* ---------- KONTROL FILTER ---------- */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Periode */}
          <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit">
            <button onClick={() => setPeriode('harian')} className={btnKecil(periode === 'harian')}>Harian</button>
            <button onClick={() => setPeriode('bulanan')} className={btnKecil(periode === 'bulanan')}>Bulanan</button>
            <button onClick={() => setPeriode('tahunan')} className={btnKecil(periode === 'tahunan')}>Tahunan</button>
          </div>

          {/* Mode angka */}
          <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit">
            <button onClick={() => setMode('total')} className={btnKecil(mode === 'total')}>Total</button>
            <button onClick={() => setMode('rata')} className={btnKecil(mode === 'rata')}>Rata-rata</button>
          </div>
        </div>

        {/* Filter divisi & proyek */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={divisiFilter}
            onChange={(e) => setDivisiFilter(e.target.value)}
            className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer shadow-sm shrink-0"
          >
            {daftarDivisi.map((d) => <option key={d} value={d}>{d === 'Semua' ? 'Semua Divisi' : d}</option>)}
          </select>
          <select
            value={proyekFilter}
            onChange={(e) => setProyekFilter(e.target.value)}
            className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer shadow-sm shrink-0"
          >
            {daftarProyek.map((p) => <option key={p} value={p}>{p === 'Semua' ? 'Semua Proyek' : p}</option>)}
          </select>
        </div>
      </div>

      {/* ---------- RENTANG PERIODE (nyesuaiin mode yang dipilih) ---------- */}
      <div className="flex flex-wrap items-end gap-3 bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
        {periode === 'harian' && (
          <>
            <div>
              <label className={labelRentang}>Tanggal Dari</label>
              <input type="date" value={tglDari} onChange={(e) => setTglDari(e.target.value)} className={inputRentang} />
            </div>
            <div>
              <label className={labelRentang}>Sampai</label>
              <input type="date" value={tglSampai} onChange={(e) => setTglSampai(e.target.value)} className={inputRentang} />
            </div>
          </>
        )}

        {periode === 'bulanan' && (
          <>
            <div>
              <label className={labelRentang}>Dari Bulan</label>
              <div className="flex gap-1.5">
                <select value={blnDari} onChange={(e) => setBlnDari(parseInt(e.target.value, 10))} className={inputRentang}>
                  {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
                <select value={thnBlnDari} onChange={(e) => setThnBlnDari(parseInt(e.target.value, 10))} className={inputRentang}>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className={labelRentang}>Sampai Bulan</label>
              <div className="flex gap-1.5">
                <select value={blnSampai} onChange={(e) => setBlnSampai(parseInt(e.target.value, 10))} className={inputRentang}>
                  {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
                <select value={thnBlnSampai} onChange={(e) => setThnBlnSampai(parseInt(e.target.value, 10))} className={inputRentang}>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
          </>
        )}

        {periode === 'tahunan' && (
          <>
            <div>
              <label className={labelRentang}>Dari Tahun</label>
              <select value={thnDari} onChange={(e) => setThnDari(parseInt(e.target.value, 10))} className={inputRentang}>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label className={labelRentang}>Sampai Tahun</label>
              <select value={thnSampai} onChange={(e) => setThnSampai(parseInt(e.target.value, 10))} className={inputRentang}>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </>
        )}

        <span className="text-[9px] text-slate-400 font-medium ml-auto self-center">
          {batasAwal} &rarr; {batasAkhir}
          {mode === 'rata' && <> &middot; rata-rata dibagi {jumlahHari} hari</>}
        </span>
      </div>

      {/* ---------- KARTU RINGKASAN ---------- */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-blue-500 uppercase tracking-wider block">
            {mode === 'rata' ? 'Rata-rata Mandays / Hari' : 'Total Mandays'}
          </span>
          <span className="text-xl font-bold text-blue-700 block mt-1 font-mono">{ringkasan.mandays}</span>
          <span className="text-[9px] text-blue-600/70 block mt-0.5">MD{suffix}</span>
        </div>
        <div className="bg-purple-50/50 border border-purple-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-purple-500 uppercase tracking-wider block">Standby</span>
          <span className="text-xl font-bold text-purple-700 block mt-1 font-mono">{ringkasan.standby}</span>
          <span className="text-[9px] text-purple-600/70 block mt-0.5">orang-hari{suffix}</span>
        </div>
        <div className="bg-amber-50/50 border border-amber-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-amber-500 uppercase tracking-wider block">Cuti / Sakit</span>
          <span className="text-xl font-bold text-amber-700 block mt-1 font-mono">{ringkasan.cuti}</span>
          <span className="text-[9px] text-amber-600/70 block mt-0.5">orang-hari{suffix}</span>
        </div>
        <div className="bg-rose-50/50 border border-rose-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-rose-500 uppercase tracking-wider block">Tidak Hadir</span>
          <span className="text-xl font-bold text-rose-700 block mt-1 font-mono">{ringkasan.alpha}</span>
          <span className="text-[9px] text-rose-600/70 block mt-0.5">orang-hari{suffix}</span>
        </div>
        {/* Peak: jumlah orang hadir terbanyak dalam SATU HARI di rentang ini */}
        <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3.5 col-span-2 lg:col-span-1">
          <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">Peak Harian Tertinggi</span>
          <span className="text-xl font-bold text-emerald-700 block mt-1 font-mono">{peak ? peak.value : '-'}</span>
          <span className="text-[9px] text-emerald-600/70 block mt-0.5">{peak ? `orang hadir · ${peak.date}` : 'belum ada data'}</span>
        </div>
      </div>

      {/* ---------- GRAFIK ---------- */}
      {rows.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl">
          <Activity className="w-7 h-7 text-slate-300 mx-auto mb-2" />
          <p className="text-xs text-slate-400">
            Belum ada data absensi{proyekFilter !== 'Semua' ? ` untuk ${proyekFilter}` : divisiFilter !== 'Semua' ? ` untuk divisi ${divisiFilter}` : ''}.
          </p>
        </div>
      ) : (
        <div className="h-70 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 24, right: 8, left: -12, bottom: 0 }}>
              {/* Gradasi di bawah garis - bikin tampilannya kayak grafik saham:
                  pekat di dekat garis, memudar ke bawah. */}
              <defs>
                <linearGradient id="grad-mandays" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-standby" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-cuti" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-alpha" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                allowDecimals={false}
                width={44}
              />
              {/* Tooltip custom: angka tiap status + baris Peak Mandays di
                  bawahnya (ditandai kalau titik yang di-hover itu peak-nya). */}
              <RechartsTooltip
                cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={({ active, payload, label }: any) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload;
                  return (
                    <div
                      className="bg-white px-3 py-2.5"
                      style={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '11px', boxShadow: '0 8px 24px -12px rgba(15,23,42,0.25)' }}
                    >
                      <div className="text-slate-700 mb-1.5">{label}</div>
                      {payload.map((p: any) => (
                        <div key={p.dataKey} style={{ color: p.color }} className="py-0.5">
                          {p.name} : {p.value} orang-hari
                        </div>
                      ))}
                      {row?.peak > 0 && (
                        <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-emerald-600 font-semibold">
                          {periode === 'harian'
                            ? `Peak : ${row.peak} orang hadir`
                            : `Peak : ${row.peak} orang hadir, ${row.peakDate}`}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Legend verticalAlign="bottom" iconType="plainline" wrapperStyle={{ fontSize: '11px', fontWeight: 600 }} />

              {/* Titik data: bulatan PUTIH dengan garis tepi berwarna - lebih
                  kebaca di atas area bergradasi daripada bulatan solid. */}
              {/* Titik Mandays: bulatan putih bergaris biru + tulisan "Peak: N"
                  langsung di atasnya. Bulanan/Tahunan: tiap titik nampilin
                  peak harian periode itu. Harian: tiap titik = 1 hari (peak =
                  angkanya sendiri), jadi cuma hari tertinggi yang dikasih label. */}
              <Area type="monotone" dataKey="Mandays" stroke="#2563eb" strokeWidth={2.5} fill="url(#grad-mandays)"
                dot={(props: any) => {
                  const { cx, cy, payload, index } = props;
                  if (cx == null || cy == null) return <g key={`dot-${index}`} />;
                  const tampil = periode === 'harian'
                    ? !!peak && payload?.label === peak.label
                    : (payload?.peak || 0) > 0;
                  return (
                    <g key={`dot-${index}`}>
                      <circle cx={cx} cy={cy} r={4} fill="#fff" stroke="#2563eb" strokeWidth={2.5} />
                      {tampil && (
                        <text x={cx} y={cy - 12} textAnchor="middle" fill="#047857" fontSize={11} fontWeight={700}>
                          {periode === 'harian' ? `Peak: ${payload.peak}` : `Peak ${payload.peak} · ${payload.peakDateShort}`}
                        </text>
                      )}
                    </g>
                  );
                }}
                activeDot={{ r: 6, fill: '#2563eb', stroke: '#fff', strokeWidth: 2.5 }} />
              <Area type="monotone" dataKey="Standby" stroke="#a855f7" strokeWidth={2} fill="url(#grad-standby)"
                dot={{ r: 3.5, fill: '#fff', stroke: '#a855f7', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#a855f7', stroke: '#fff', strokeWidth: 2 }} />
              <Area type="monotone" dataKey="Cuti/Sakit" stroke="#f59e0b" strokeWidth={2} fill="url(#grad-cuti)"
                dot={{ r: 3.5, fill: '#fff', stroke: '#f59e0b', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#f59e0b', stroke: '#fff', strokeWidth: 2 }} />
              <Area type="monotone" dataKey="Tidak Hadir" stroke="#f43f5e" strokeWidth={2} fill="url(#grad-alpha)"
                dot={{ r: 3.5, fill: '#fff', stroke: '#f43f5e', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#f43f5e', stroke: '#fff', strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
        <span className="text-[9px] text-slate-400 font-medium flex items-center gap-1.5">
          <Layers className="w-3 h-3" />
          {proyekFilter !== 'Semua' ? proyekFilter : divisiFilter !== 'Semua' ? `Seluruh proyek divisi ${divisiFilter}` : 'Konsolidasi seluruh proyek'} &middot; {ringkasan.jumlahPeriode} {labelPeriode} ada data
        </span>
        <span className="text-[9px] text-slate-400 font-medium flex items-center gap-1.5">
          <CalendarDays className="w-3 h-3" />
          1 Mandays = 1 orang hadir 1 hari
        </span>
      </div>
    </div>
  );
}