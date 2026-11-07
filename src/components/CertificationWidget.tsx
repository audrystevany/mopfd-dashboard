import React, { useEffect, useMemo, useState } from 'react';
import { Award, Plus, Trash2, Search, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { useSocket } from '../context/SocketContext';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { useConfirm } from '../context/ConfirmContext';

// ============================================================================
// Sertifikasi Karyawan.
//
// Satu orang bisa punya BANYAK sertifikat, jadi datanya disimpan per-sertifikat
// (bukan per-orang). Kolom Nama, Project Terakhir, dan Tanggal Absensi Terakhir
// ditarik OTOMATIS dari data yang sudah ada - jadi nggak perlu diketik ulang
// dan selalu ikut ter-update kalau karyawannya pindah proyek atau absen lagi.
//
// Yang diisi manual cuma: jenis sertifikat, nomor, tanggal terbit, dan masa
// berlakunya.
// ============================================================================

interface Certification {
  id: string;
  employeeId: string;
  employeeName: string;
  jenis: string;
  nomorSertifikat: string;
  tanggalTerbit: string;
  masaBerlaku: string;
  catatan: string;
}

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

// Sisa hari sampai kedaluwarsa (negatif = sudah lewat)
const sisaHari = (masaBerlaku: string): number | null => {
  if (!masaBerlaku) return null;
  const target = new Date(masaBerlaku + 'T00:00:00');
  const now = new Date(hariIni() + 'T00:00:00');
  return Math.round((target.getTime() - now.getTime()) / 86400000);
};

export function CertificationWidget({ role }: { role: Role }) {
  const { manpowerList, employees, attendanceHistory, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();

  const [list, setList] = useState<Certification[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [notif, setNotif] = useState<string | null>(null);

  const [form, setForm] = useState({
    employeeId: '', jenis: '', nomorSertifikat: '', tanggalTerbit: '', masaBerlaku: '', catatan: '',
  });

  const flash = (t: string) => { setNotif(t); setTimeout(() => setNotif(null), 3000); };

  useEffect(() => {
    api.get('/api/certifications')
      .then((data) => data)
      .then((data: any[]) => setList(data.map((c) => ({
        id: c.certId, employeeId: c.employeeId, employeeName: c.employeeName,
        jenis: c.jenis, nomorSertifikat: c.nomorSertifikat || '',
        tanggalTerbit: c.tanggalTerbit || '', masaBerlaku: c.masaBerlaku,
        catatan: c.catatan || '',
      }))))
      .catch(() => console.warn('Gagal ambil data Sertifikasi dari backend.'));
  }, []);

  // ---- Sinkronisasi realtime: dengarkan perubahan dari pengguna lain ----
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const petakan = (c: any): Certification => ({
      id: c.certId, employeeId: c.employeeId, employeeName: c.employeeName,
      jenis: c.jenis, nomorSertifikat: c.nomorSertifikat || '',
      tanggalTerbit: c.tanggalTerbit || '', masaBerlaku: c.masaBerlaku,
      catatan: c.catatan || '',
    });
    const onUbah = (raw: any) => {
      const item = petakan(raw);
      setList((prev) => {
        const i = prev.findIndex((x) => x.id === item.id);
        if (i >= 0) { const next = [...prev]; next[i] = item; return next; }
        return [item, ...prev];
      });
    };
    const onHapus = (p: { id: string }) => setList((prev) => prev.filter((x) => x.id !== p.id));
    socket.on('certification:created', onUbah);
    socket.on('certification:updated', onUbah);
    socket.on('certification:deleted', onHapus);
    return () => {
      socket.off('certification:created', onUbah);
      socket.off('certification:updated', onUbah);
      socket.off('certification:deleted', onHapus);
    };
  }, [socket]);

  // ---- Data yang ditarik otomatis dari modul lain ----
  const projectTerakhir = (employeeId: string): string => {
    const m = manpowerList.find((x) => x.id === employeeId);
    if (m?.project) return m.project;
    const e = employees.find((x) => x.id === employeeId);
    return e?.project || '-';
  };

  const absensiTerakhir = (employeeId: string): string => {
    const tanggal = attendanceHistory
      .filter((h) => h.records.some((r) => r.id === employeeId))
      .map((h) => h.date)
      .sort();
    return tanggal.length ? tanggal[tanggal.length - 1] : '';
  };

  // Daftar orang buat dropdown - gabungan manpower & employee, tanpa duplikat
  const daftarOrang = useMemo(() => {
    const peta = new Map<string, string>();
    employees.forEach((e) => peta.set(e.id, e.fullName));
    manpowerList.forEach((m) => peta.set(m.id, m.name));
    return Array.from(peta.entries())
      .map(([id, nama]) => ({ id, nama }))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [employees, manpowerList]);

  const handleTambah = () => {
    if (!form.employeeId || !form.jenis.trim() || !form.masaBerlaku) {
      alert('Karyawan, jenis sertifikat, dan masa berlaku wajib diisi.');
      return;
    }
    const orang = daftarOrang.find((o) => o.id === form.employeeId);
    const certId = `CERT-${form.employeeId}-${Date.now()}`;
    const baru: Certification = {
      id: certId,
      employeeId: form.employeeId,
      employeeName: orang?.nama || form.employeeId,
      jenis: form.jenis.trim(),
      nomorSertifikat: form.nomorSertifikat.trim(),
      tanggalTerbit: form.tanggalTerbit,
      masaBerlaku: form.masaBerlaku,
      catatan: form.catatan.trim(),
    };
    setList((prev) => [baru, ...prev]);
    api.post('/api/certifications', {
      certId, employeeId: baru.employeeId, employeeName: baru.employeeName,
      jenis: baru.jenis, nomorSertifikat: baru.nomorSertifikat || null,
      tanggalTerbit: baru.tanggalTerbit || null, masaBerlaku: baru.masaBerlaku,
      catatan: baru.catatan || null,
    }).catch((err) => {
      console.error('Gagal simpan sertifikat:', err);
      setList((prev) => prev.filter((c) => c.id !== certId));
      alert(`Gagal menyimpan ke database: ${err.message}`);
    });
    setForm({ employeeId: '', jenis: '', nomorSertifikat: '', tanggalTerbit: '', masaBerlaku: '', catatan: '' });
    setShowForm(false);
    flash('Sertifikat berhasil ditambahkan.');
  };

  const handleHapus = async (c: Certification) => {
    if (!(await askConfirm(`Apakah kamu yakin mau menghapus sertifikat "${c.jenis}" milik ${c.employeeName}?`, { title: 'Hapus Sertifikat', danger: true }))) return;
    setList((prev) => prev.filter((x) => x.id !== c.id));
    api.delete(`/api/certifications/${c.id}`).catch((err) => {
      if (err?.message?.includes('(404)')) return;
      setList((prev) => [c, ...prev]);
      alert(`Gagal menghapus: ${err.message}`);
    });
  };

  const terfilter = list.filter((c) =>
    search.trim() === '' ||
    c.employeeName.toLowerCase().includes(search.trim().toLowerCase()) ||
    c.jenis.toLowerCase().includes(search.trim().toLowerCase()) ||
    projectTerakhir(c.employeeId).toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a, b) => (a.masaBerlaku || '').localeCompare(b.masaBerlaku || ''));

  const jumlahKedaluwarsa = list.filter((c) => (sisaHari(c.masaBerlaku) ?? 99) < 0).length;
  const jumlahSegeraHabis = list.filter((c) => {
    const s = sisaHari(c.masaBerlaku);
    return s !== null && s >= 0 && s <= 30;
  }).length;

  const inputClass = "w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none";
  const labelClass = "text-[10px] font-bold text-slate-500 uppercase tracking-wider";

  return (
    <div className="space-y-6">
      {notif && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
          {notif}
        </div>
      )}

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Sertifikat</span>
          <span className="text-xl font-bold text-slate-800">{list.length}</span>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider block">Segera Habis (&le; 30 hari)</span>
          <span className="text-xl font-bold text-amber-700">{jumlahSegeraHabis}</span>
        </div>
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-3.5">
          <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider block">Sudah Kedaluwarsa</span>
          <span className="text-xl font-bold text-rose-700">{jumlahKedaluwarsa}</span>
        </div>
      </div>

      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0 flex items-center gap-2">
              <Award className="w-4 h-4 text-blue-500" />
              Sertifikasi Karyawan
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              Satu karyawan bisa punya lebih dari satu sertifikat
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama / jenis / proyek..."
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg pl-8 pr-3 py-2 w-56 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
              />
            </div>
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Sertifikat
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full min-w-200 text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Project Terakhir</th>
                <th className="py-3 px-4">Absensi Terakhir</th>
                <th className="py-3 px-4">Jenis Sertifikat</th>
                <th className="py-3 px-4">Masa Berlaku</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {terfilter.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400">
                  {search ? 'Tidak ada sertifikat yang cocok.' : 'Belum ada sertifikat tercatat. Klik "Tambah Sertifikat" untuk mulai.'}
                </td></tr>
              ) : (
                terfilter.map((c) => {
                  const sisa = sisaHari(c.masaBerlaku);
                  const absen = absensiTerakhir(c.employeeId);
                  const kedaluwarsa = sisa !== null && sisa < 0;
                  const segera = sisa !== null && sisa >= 0 && sisa <= 30;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => setEmployeeDetailTarget(c.employeeId)}
                          className="font-bold text-slate-800 hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer"
                        >
                          {c.employeeName}
                        </button>
                        <span className="text-[10px] text-slate-400 font-mono block">{c.employeeId}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{projectTerakhir(c.employeeId)}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {absen ? formatTanggal(absen) : <span className="text-slate-300">belum ada</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800 block">{c.jenis}</span>
                        {c.nomorSertifikat && <span className="text-[10px] text-slate-400 font-mono">{c.nomorSertifikat}</span>}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">{formatTanggal(c.masaBerlaku)}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase",
                          kedaluwarsa ? "bg-rose-100 text-rose-700"
                            : segera ? "bg-amber-100 text-amber-700"
                            : "bg-emerald-100 text-emerald-700"
                        )}>
                          {kedaluwarsa ? <><AlertTriangle className="w-3 h-3" /> Kedaluwarsa</>
                            : segera ? <><AlertTriangle className="w-3 h-3" /> {sisa} hari lagi</>
                            : <><CheckCircle2 className="w-3 h-3" /> Berlaku</>}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleHapus(c)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
                          title="Hapus sertifikat"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <span className="text-[9px] text-slate-400 font-medium block mt-3">
          Kolom Nama, Project Terakhir, dan Absensi Terakhir ditarik otomatis dari data karyawan &amp; absensi - ikut berubah sendiri kalau karyawannya pindah proyek atau absen lagi.
        </span>
      </Card>

      {/* ---------- FORM TAMBAH ---------- */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">Tambah Sertifikat</h2>
                <p className="text-[11px] text-slate-400 mt-1">
                  Satu karyawan boleh punya beberapa sertifikat - tambahkan satu per satu.
                </p>
              </div>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className={labelClass}>Karyawan</label>
                <select
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className={cn(inputClass, "mt-1 cursor-pointer")}
                >
                  <option value="">Pilih karyawan...</option>
                  {daftarOrang.map((o) => <option key={o.id} value={o.id}>{o.nama} ({o.id})</option>)}
                </select>
                {form.employeeId && (
                  <span className="text-[9px] text-blue-500 mt-1 block">
                    Project terakhir: {projectTerakhir(form.employeeId)} &middot; Absensi terakhir: {absensiTerakhir(form.employeeId) ? formatTanggal(absensiTerakhir(form.employeeId)) : 'belum ada'}
                  </span>
                )}
              </div>

              <div>
                <label className={labelClass}>Jenis Sertifikat</label>
                <input
                  type="text"
                  value={form.jenis}
                  onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                  placeholder="cth. K3 Umum, Rigger, Confined Space"
                  className={cn(inputClass, "mt-1")}
                />
              </div>

              <div>
                <label className={labelClass}>Nomor Sertifikat <span className="text-slate-400 font-normal">(opsional)</span></label>
                <input
                  type="text"
                  value={form.nomorSertifikat}
                  onChange={(e) => setForm({ ...form, nomorSertifikat: e.target.value })}
                  placeholder="Nomor registrasi"
                  className={cn(inputClass, "mt-1")}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Tanggal Terbit <span className="text-slate-400 font-normal">(opsional)</span></label>
                  <input type="date" value={form.tanggalTerbit} onChange={(e) => setForm({ ...form, tanggalTerbit: e.target.value })} className={cn(inputClass, "mt-1")} />
                </div>
                <div>
                  <label className={labelClass}>Masa Berlaku</label>
                  <input type="date" value={form.masaBerlaku} onChange={(e) => setForm({ ...form, masaBerlaku: e.target.value })} className={cn(inputClass, "mt-1")} />
                </div>
              </div>

              <div>
                <label className={labelClass}>Catatan <span className="text-slate-400 font-normal">(opsional)</span></label>
                <textarea
                  rows={2}
                  value={form.catatan}
                  onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                  className={cn(inputClass, "mt-1 resize-none")}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">Batal</button>
              <button onClick={handleTambah} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors">Simpan Sertifikat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}