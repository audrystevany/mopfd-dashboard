import React, { useMemo, useState } from 'react';
import { ShieldCheck, ArrowLeft, Search, RefreshCw, Users, CalendarDays } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role, InsuranceData } from '../types';

// ============================================================================
// Kepatuhan & Asuransi (BPJS) - disusun PER PROYEK.
//
// Alur: pilih proyek -> muncul daftar karyawan di proyek itu -> status BPJS
// Ketenagakerjaan & Kesehatan diisi manual per orang, begitu juga tanggal
// terakhir didaftarkan.
//
// Kolom "Mulai di Proyek" ditarik OTOMATIS dari data absensi & riwayat
// penempatan - jadi ketahuan sejak kapan orang itu ada di proyek tersebut,
// yang jadi acuan sejak bulan apa BPJS-nya mesti didaftarkan.
//
// BPJS diperpanjang tiap bulan, TAPI prosesnya manual - sistem cuma mencatat,
// nggak otomatis memperpanjang sendiri.
// ============================================================================

const STATUS_OPTIONS: InsuranceData['bpjsKetenagakerjaan'][] = ['Aktif', 'Masa Tenggang', 'Tidak Aktif'];

const STATUS_STYLE: Record<string, string> = {
  'Aktif': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Masa Tenggang': 'bg-amber-100 text-amber-700 border-amber-200',
  'Tidak Aktif': 'bg-rose-100 text-rose-700 border-rose-200',
};

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const formatTanggal = (iso: string) => {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${NAMA_BULAN[m - 1]} ${y}`;
};

const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function InsuranceWidget({ role }: { role: Role }) {
  const {
    insuranceList, setInsuranceList, manpowerList, projectHistory,
    attendanceHistory, availableProjects, setEmployeeDetailTarget,
  } = useAppContext();

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [notif, setNotif] = useState<string | null>(null);

  const flash = (t: string) => { setNotif(t); setTimeout(() => setNotif(null), 3000); };

  const daftarProyek = useMemo(
    () => availableProjects.filter((p) => p && p !== 'Semua'),
    [availableProjects]
  );

  // Karyawan di satu proyek
  const karyawanProyek = (proyek: string) => manpowerList.filter((m) => m.project === proyek);

  // Tanggal paling awal orang ini tercatat di proyek tsb - dicari dari Riwayat
  // Penempatan dulu, kalau nggak ada baru dari absensi paling awal.
  const mulaiDiProyek = (manpowerId: string, proyek: string): string => {
    const penempatan = projectHistory
      .filter((p) => p.manpowerId === manpowerId && p.project === proyek)
      .map((p) => p.dateStart)
      .sort();
    if (penempatan.length > 0) return penempatan[0];

    const tanggalAbsensi = attendanceHistory
      .filter((h) => h.records.some((r) => r.id === manpowerId && r.project === proyek))
      .map((h) => h.date)
      .sort();
    return tanggalAbsensi[0] || '';
  };

  const getData = (manpowerId: string): InsuranceData | undefined =>
    insuranceList.find((i) => i.manpowerId === manpowerId);

  const simpan = (manpowerId: string, nama: string, patch: Partial<InsuranceData>) => {
    const lama = getData(manpowerId);
    const baru: InsuranceData = {
      manpowerId,
      manpowerName: nama,
      bpjsKetenagakerjaan: lama?.bpjsKetenagakerjaan || 'Tidak Aktif',
      bpjsKesehatan: lama?.bpjsKesehatan || 'Tidak Aktif',
      lastChecked: lama?.lastChecked || '',
      ...patch,
    };
    setInsuranceList((prev) => {
      const idx = prev.findIndex((i) => i.manpowerId === manpowerId);
      if (idx >= 0) { const next = [...prev]; next[idx] = baru; return next; }
      return [...prev, baru];
    });
    api.put(`/api/insurance/${manpowerId}`, {
      employeeId: manpowerId,
      employeeName: baru.manpowerName,
      bpjsKetenagakerjaan: baru.bpjsKetenagakerjaan,
      bpjsKesehatan: baru.bpjsKesehatan,
      lastChecked: baru.lastChecked,
    }).catch((err) => {
      console.error('Gagal simpan data BPJS ke backend:', err);
      alert(`Gagal menyimpan ke database: ${err.message}`);
    });
  };

  // Ringkasan kepatuhan satu proyek
  const ringkasProyek = (proyek: string) => {
    const orang = karyawanProyek(proyek);
    let aktif = 0, tenggang = 0, belum = 0;
    orang.forEach((m) => {
      const d = getData(m.id);
      const tk = d?.bpjsKetenagakerjaan || 'Tidak Aktif';
      const kes = d?.bpjsKesehatan || 'Tidak Aktif';
      if (tk === 'Aktif' && kes === 'Aktif') aktif++;
      else if (tk === 'Masa Tenggang' || kes === 'Masa Tenggang') tenggang++;
      else belum++;
    });
    return { total: orang.length, aktif, tenggang, belum };
  };

  // ======================= HALAMAN DAFTAR PROYEK =======================
  if (!selectedProject) {
    return (
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Kepatuhan & Asuransi (BPJS)
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              Pilih proyek untuk mengelola BPJS karyawannya
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nama Project</th>
                <th className="py-3 px-4 text-center">Jumlah Karyawan</th>
                <th className="py-3 px-4 text-center text-emerald-600">BPJS Lengkap</th>
                <th className="py-3 px-4 text-center text-amber-600">Masa Tenggang</th>
                <th className="py-3 px-4 text-center text-rose-600">Belum Terdaftar</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {daftarProyek.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">Belum ada proyek terdaftar.</td></tr>
              ) : (
                daftarProyek.map((proyek) => {
                  const s = ringkasProyek(proyek);
                  return (
                    <tr key={proyek} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{proyek}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{s.total} org</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-600">{s.aktif}</td>
                      <td className="py-3 px-4 text-center font-bold text-amber-600">{s.tenggang}</td>
                      <td className="py-3 px-4 text-center font-bold text-rose-600">{s.belum}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => { setSelectedProject(proyek); setSearch(''); }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Kelola BPJS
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
    );
  }

  // ======================= HALAMAN DETAIL PROYEK =======================
  const orang = karyawanProyek(selectedProject).filter((m) =>
    search.trim() === '' ||
    m.name.toLowerCase().includes(search.trim().toLowerCase()) ||
    m.role.toLowerCase().includes(search.trim().toLowerCase())
  );
  const s = ringkasProyek(selectedProject);

  return (
    <Card>
      {notif && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
          {notif}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <button
            onClick={() => setSelectedProject(null)}
            className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
          >
            <ArrowLeft className="w-3 h-3" /> Kembali ke Daftar Project
          </button>
          <CardTitle className="mb-0">BPJS - {selectedProject}</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
            Diperpanjang tiap bulan - pencatatan dilakukan manual
          </span>
        </div>
        <div className="relative shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama karyawan..."
            className="bg-slate-50 border border-slate-200 text-xs rounded-lg pl-8 pr-3 py-1.5 w-56 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
          />
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Karyawan</span>
          <span className="text-lg font-bold text-slate-800">{s.total}</span>
        </div>
        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
          <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">BPJS Lengkap</span>
          <span className="text-lg font-bold text-emerald-700">{s.aktif}</span>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-3">
          <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider block">Masa Tenggang</span>
          <span className="text-lg font-bold text-amber-700">{s.tenggang}</span>
        </div>
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-3">
          <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider block">Belum Terdaftar</span>
          <span className="text-lg font-bold text-rose-700">{s.belum}</span>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full min-w-200 text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">Nama Karyawan</th>
              <th className="py-3 px-4">Jabatan</th>
              <th className="py-3 px-4">Mulai di Proyek</th>
              <th className="py-3 px-4 text-center">BPJS Ketenagakerjaan</th>
              <th className="py-3 px-4 text-center">BPJS Kesehatan</th>
              <th className="py-3 px-4">Terakhir Didaftarkan</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {orang.length === 0 ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-400">
                {search ? 'Tidak ada karyawan yang cocok dengan pencarian.' : 'Belum ada karyawan di proyek ini.'}
              </td></tr>
            ) : (
              orang.map((m) => {
                const d = getData(m.id);
                const mulai = mulaiDiProyek(m.id, selectedProject);
                const tk = d?.bpjsKetenagakerjaan || 'Tidak Aktif';
                const kes = d?.bpjsKesehatan || 'Tidak Aktif';
                return (
                  <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4">
                      <button
                        onClick={() => setEmployeeDetailTarget(m.id)}
                        className="font-bold text-slate-800 hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer"
                      >
                        {m.name}
                      </button>
                      <span className="text-[10px] text-slate-400 font-mono block">{m.id}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{m.role}</td>
                    <td className="py-3 px-4">
                      {mulai ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-mono text-[11px]">
                          <CalendarDays className="w-3 h-3 text-slate-400" />
                          {formatTanggal(mulai)}
                        </span>
                      ) : (
                        <span className="text-slate-300">belum ada catatan</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <select
                        value={tk}
                        onChange={(e) => simpan(m.id, m.name, { bpjsKetenagakerjaan: e.target.value as InsuranceData['bpjsKetenagakerjaan'] })}
                        className={cn("px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer focus:ring-2 focus:ring-blue-500 focus:outline-none", STATUS_STYLE[tk])}
                      >
                        {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <select
                        value={kes}
                        onChange={(e) => simpan(m.id, m.name, { bpjsKesehatan: e.target.value as InsuranceData['bpjsKesehatan'] })}
                        className={cn("px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer focus:ring-2 focus:ring-blue-500 focus:outline-none", STATUS_STYLE[kes])}
                      >
                        {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="date"
                        value={d?.lastChecked || ''}
                        onChange={(e) => simpan(m.id, m.name, { lastChecked: e.target.value })}
                        className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => {
                          simpan(m.id, m.name, {
                            bpjsKetenagakerjaan: 'Aktif',
                            bpjsKesehatan: 'Aktif',
                            lastChecked: hariIni(),
                          });
                          flash(`BPJS ${m.name} diperpanjang per hari ini.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[10px] font-bold rounded-lg transition-colors"
                        title="Tandai sudah diperpanjang hari ini (kedua BPJS jadi Aktif)"
                      >
                        <RefreshCw className="w-3 h-3" /> Perpanjang
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <span className="text-[9px] text-slate-400 font-medium block mt-3 leading-relaxed">
        <Users className="w-3 h-3 inline mr-1" />
        Kolom "Mulai di Proyek" diambil otomatis dari Riwayat Penempatan &amp; Absensi - jadi ketahuan sejak kapan karyawan ini ada di proyek tersebut. Status BPJS &amp; tanggal pendaftaran diisi manual. Tombol "Perpanjang" menandai kedua BPJS jadi Aktif dengan tanggal hari ini.
      </span>
    </Card>
  );
}