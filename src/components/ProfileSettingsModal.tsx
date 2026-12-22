import React, { useState } from 'react';
import { X, User, Mail, IdCard, ShieldCheck, KeyRound, Save, Smartphone, Download, Copy } from 'lucide-react';
import { cn } from '../lib/utils';
import { getAccessToken, setAccessToken, refreshAccessToken } from '../lib/auth';
import { TWO_FACTOR_ENABLED } from '../lib/features';

// ============================================================================
// Pengaturan Profil - dibuka dari kartu user di sidebar.
// Isinya: lihat/ubah data diri, lihat email & role (read-only), ganti password,
// dan verifikasi 2 langkah (Google Authenticator).
//
// Email login & Role SENGAJA nggak bisa diubah sendiri sama user:
//  - Email dipakai buat login & reset password, gantinya harus lewat admin
//    supaya nggak ada yang kekunci di luar akunnya sendiri.
//  - Role nentuin hak akses, jadi cuma admin yang boleh ngatur.
//  - ID Karyawan nentuin data karyawan mana yang boleh dilihat akun Staff,
//    jadi juga cuma Super Admin yang boleh mengubah (Manajemen Pengguna).
// ============================================================================

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  employeeId: string | null;
  role: string;
}

interface Props {
  user: AuthUser;
  onClose: () => void;
  onUpdated: (u: AuthUser) => void;
}

const roleLabel = (r: string) => r;


export function ProfileSettingsModal({ user, onClose, onUpdated }: Props) {
  const [tab, setTab] = useState<'profil' | 'sandi' | 'keamanan'>('profil');

  const [nama, setNama] = useState(user.name || '');

  const [pwLama, setPwLama] = useState('');
  const [pwBaru, setPwBaru] = useState('');
  const [pwKonfirmasi, setPwKonfirmasi] = useState('');

  const [pesan, setPesan] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  // Sengaja nggak pakai api.ts: butuh pesan error server apa adanya
  // (mis. "Kata sandi lama salah") dan status 401 di sini artinya password
  // lama salah, bukan sesi habis.
  const kirim = async (url: string, method: string, body?: any) => {
    const go = () => fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAccessToken() || ''}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let res = await go();
    const data = await res.clone().json().catch(() => ({}));
    // Token 15 menit habis -> perbarui lalu ulangi sekali.
    if (res.status === 401 && /token|Unauthorized/i.test(String(data?.error || '')) && (await refreshAccessToken())) {
      res = await go();
    }
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  };

  const simpanProfil = async () => {
    if (!nama.trim()) { setPesan({ text: 'Nama tidak boleh kosong.', ok: false }); return; }
    setLoading(true); setPesan(null);
    try {
      const { ok, data } = await kirim('/api/auth/profile', 'PUT', { name: nama });
      if (!ok) { setPesan({ text: data?.error || 'Gagal menyimpan.', ok: false }); return; }
      onUpdated(data.user);
      setPesan({ text: data.message || 'Profil berhasil diperbarui.', ok: true });
    } catch {
      setPesan({ text: 'Tidak bisa menghubungi server.', ok: false });
    } finally { setLoading(false); }
  };

  const gantiSandi = async () => {
    if (!pwLama || !pwBaru) { setPesan({ text: 'Kata sandi lama & baru wajib diisi.', ok: false }); return; }
    if (pwBaru.length < 8) { setPesan({ text: 'Kata sandi baru minimal 8 karakter.', ok: false }); return; }
    if (pwBaru !== pwKonfirmasi) { setPesan({ text: 'Konfirmasi kata sandi tidak cocok.', ok: false }); return; }
    setLoading(true); setPesan(null);
    try {
      const { ok, data } = await kirim('/api/auth/change-password', 'POST', { passwordLama: pwLama, passwordBaru: pwBaru });
      if (!ok) { setPesan({ text: data?.error || 'Gagal mengubah kata sandi.', ok: false }); return; }
      // Server mencabut semua sesi lama & memberi token baru untuk browser ini.
      if (data?.token) setAccessToken(data.token);
      setPwLama(''); setPwBaru(''); setPwKonfirmasi('');
      setPesan({ text: data.message || 'Kata sandi berhasil diubah.', ok: true });
    } catch {
      setPesan({ text: 'Tidak bisa menghubungi server.', ok: false });
    } finally { setLoading(false); }
  };

  const inputClass = "w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none";
  const labelClass = "text-[10px] font-bold text-slate-500 uppercase tracking-wider";
  const readonlyClass = "w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 cursor-not-allowed";

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-90 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-base text-slate-800">Pengaturan Akun</h2>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              {user.email}
            </span>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-6 pt-4">
          <button
            onClick={() => { setTab('profil'); setPesan(null); }}
            className={cn("px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
              tab === 'profil' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600")}
          >
            Data Diri
          </button>
          <button
            onClick={() => { setTab('sandi'); setPesan(null); }}
            className={cn("px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
              tab === 'sandi' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600")}
          >
            Ganti Kata Sandi
          </button>
          {TWO_FACTOR_ENABLED && (
          <button
            onClick={() => { setTab('keamanan'); setPesan(null); }}
            className={cn("px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
              tab === 'keamanan' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600")}
          >
            Keamanan (2FA)
          </button>
          )}
        </div>
        <div className="border-b border-slate-100 mx-6" />

        <div className="p-6 space-y-4">
          {pesan && (
            <div className={cn("px-3 py-2 rounded-lg text-xs font-bold border",
              pesan.ok ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700")}>
              {pesan.text}
            </div>
          )}

          {tab === 'keamanan' ? (
            <TwoFactorSection
              email={user.email}
              kirim={kirim}
              setPesan={setPesan}
              inputClass={inputClass}
              labelClass={labelClass}
            />
          ) : tab === 'profil' ? (
            <>
              <div>
                <label className={labelClass}><User className="w-3 h-3 inline mr-1" />Nama Lengkap</label>
                <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} />
              </div>

              <div>
                <label className={labelClass}><IdCard className="w-3 h-3 inline mr-1" />ID Karyawan</label>
                <input type="text" value={user.employeeId || '-'} readOnly className={cn(readonlyClass, "mt-1")} />
                <span className="text-[9px] text-slate-400 mt-1 block">Bisa dipakai buat login selain email. Untuk mengubah, hubungi administrator.</span>
              </div>

              <div>
                <label className={labelClass}><Mail className="w-3 h-3 inline mr-1" />Email Login</label>
                <input type="text" value={user.email} readOnly className={cn(readonlyClass, "mt-1")} />
                <span className="text-[9px] text-slate-400 mt-1 block">Untuk mengganti email, hubungi administrator.</span>
              </div>

              <div>
                <label className={labelClass}><ShieldCheck className="w-3 h-3 inline mr-1" />Role / Hak Akses</label>
                <input type="text" value={roleLabel(user.role)} readOnly className={cn(readonlyClass, "mt-1")} />
                <span className="text-[9px] text-slate-400 mt-1 block">Hanya administrator yang dapat mengubah hak akses.</span>
              </div>

              <button
                onClick={simpanProfil}
                disabled={loading}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors"
              >
                <Save className="w-3.5 h-3.5" /> {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </>
          ) : (
            <>
              <div>
                <label className={labelClass}>Kata Sandi Lama</label>
                <input type="password" value={pwLama} onChange={(e) => setPwLama(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="current-password" />
              </div>
              <div>
                <label className={labelClass}>Kata Sandi Baru <span className="text-slate-400 font-normal">(min. 8 karakter)</span></label>
                <input type="password" value={pwBaru} onChange={(e) => setPwBaru(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="new-password" />
              </div>
              <div>
                <label className={labelClass}>Konfirmasi Kata Sandi Baru</label>
                <input type="password" value={pwKonfirmasi} onChange={(e) => setPwKonfirmasi(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="new-password" />
              </div>

              <button
                onClick={gantiSandi}
                disabled={loading}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" /> {loading ? 'Memproses...' : 'Ubah Kata Sandi'}
              </button>

              <span className="text-[9px] text-slate-400 block text-center leading-relaxed">
                Lupa kata sandi lama? Keluar dari sistem, lalu gunakan "Lupa kata sandi?" di halaman masuk untuk mengaturnya lewat email.
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
// ============================================================================
// Verifikasi 2 langkah (Google Authenticator)
// ============================================================================
type Kirim = (url: string, method: string, body?: any) => Promise<{ ok: boolean; data: any }>;

interface TwoFactorProps {
  email: string;
  kirim: Kirim;
  setPesan: (p: { text: string; ok: boolean } | null) => void;
  inputClass: string;
  labelClass: string;
}

function TwoFactorSection({ email, kirim, setPesan, inputClass, labelClass }: TwoFactorProps) {
  const [status, setStatus] = useState<{ enabled: boolean; required: boolean; recoveryCodesLeft: number } | null>(null);
  const [setup, setSetup] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [aksi, setAksi] = useState<'' | 'disable' | 'regen'>('');
  const [kode, setKode] = useState('');
  const [sandi, setSandi] = useState('');
  const [loading, setLoading] = useState(false);

  const muat = React.useCallback(async () => {
    const { ok, data } = await kirim('/api/auth/mfa/status', 'GET');
    if (ok) setStatus(data);
    else setPesan({ text: data?.error || 'Gagal memuat status 2FA.', ok: false });
  }, [kirim, setPesan]);

  React.useEffect(() => { muat(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const jalankan = async (fn: () => Promise<void>) => {
    setLoading(true); setPesan(null);
    try { await fn(); } catch { setPesan({ text: 'Tidak bisa menghubungi server.', ok: false }); }
    finally { setLoading(false); }
  };

  const mulai = () => jalankan(async () => {
    const { ok, data } = await kirim('/api/auth/mfa/setup', 'POST', {});
    if (!ok) { setPesan({ text: data?.error || 'Gagal memulai.', ok: false }); return; }
    setSetup(data); setKode('');
  });

  const aktifkan = () => jalankan(async () => {
    const { ok, data } = await kirim('/api/auth/mfa/enable', 'POST', { code: kode });
    if (!ok) { setPesan({ text: data?.error || 'Kode salah.', ok: false }); setKode(''); return; }
    if (data?.token) setAccessToken(data.token);
    setSetup(null); setKode(''); setCodes(data.recoveryCodes || []);
    setPesan({ text: 'Verifikasi 2 langkah aktif. Sesi di perangkat lain sudah dikeluarkan.', ok: true });
    await muat();
  });

  const matikan = () => jalankan(async () => {
    const { ok, data } = await kirim('/api/auth/mfa/disable', 'POST', { password: sandi, code: kode });
    if (!ok) { setPesan({ text: data?.error || 'Gagal mematikan.', ok: false }); return; }
    if (data?.token) setAccessToken(data.token);
    setAksi(''); setKode(''); setSandi(''); setCodes([]);
    setPesan({ text: data.message || 'Verifikasi 2 langkah dimatikan.', ok: true });
    await muat();
  });

  const buatUlang = () => jalankan(async () => {
    const { ok, data } = await kirim('/api/auth/mfa/recovery-codes', 'POST', { code: kode });
    if (!ok) { setPesan({ text: data?.error || 'Kode salah.', ok: false }); setKode(''); return; }
    setAksi(''); setKode(''); setCodes(data.recoveryCodes || []);
    setPesan({ text: 'Kode cadangan baru dibuat. Kode lama sudah tidak berlaku.', ok: true });
    await muat();
  });

  const unduh = () => {
    const isi = `Kode cadangan verifikasi 2 langkah - IKAGI\nAkun: ${email}\nDibuat: ${new Date().toLocaleString('id-ID')}\n\n` +
      `Tiap kode hanya bisa dipakai SEKALI, untuk masuk saat HP tidak ada.\n\n${codes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([isi], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'kode-cadangan-ikagi.txt'; a.click();
    URL.revokeObjectURL(url);
  };

  const tombol = "w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors";
  const tombolGhost = "flex-1 flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 hover:border-slate-400 text-slate-700 text-[11px] font-bold rounded-lg transition-colors";
  const inputKode = (ph: string) => (
    <input type="text" value={kode} onChange={(e) => setKode(e.target.value)} placeholder={ph}
      autoComplete="one-time-code" maxLength={20} disabled={loading}
      className={cn(inputClass, "mt-1 font-mono text-base tracking-[0.25em] text-center")} />
  );

  if (!status) return <div className="text-xs text-slate-400">Memuat...</div>;

  return (
    <div className="space-y-4">
      <div className={cn("flex items-start gap-3 p-3 rounded-lg border",
        status.enabled ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200")}>
        <Smartphone className={cn("w-5 h-5 shrink-0 mt-0.5", status.enabled ? "text-emerald-600" : "text-amber-600")} />
        <div className="text-xs">
          <div className="font-bold text-slate-800">
            {status.enabled ? 'Verifikasi 2 langkah AKTIF' : 'Verifikasi 2 langkah belum aktif'}
          </div>
          <div className="text-slate-600 mt-0.5 leading-relaxed">
            {status.enabled
              ? `Saat masuk, selain kata sandi Anda diminta kode dari Google Authenticator. Sisa kode cadangan: ${status.recoveryCodesLeft}.`
              : 'Tambahkan lapisan keamanan: walau kata sandi bocor, akun tetap aman tanpa HP Anda.'}
            {status.required && <span className="block mt-1 font-bold text-slate-700">Wajib untuk peran Anda.</span>}
          </div>
        </div>
      </div>

      {codes.length > 0 && (
        <div className="space-y-2">
          <label className={labelClass}>Kode Cadangan (tampil sekali)</label>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 p-3 border border-dashed border-amber-400 rounded-lg font-mono text-sm text-slate-800 select-all">
            {codes.map((c) => <span key={c}>{c}</span>)}
          </div>
          <div className="flex gap-2">
            <button onClick={unduh} className={tombolGhost}><Download className="w-3.5 h-3.5" /> Unduh</button>
            <button onClick={() => navigator.clipboard?.writeText(codes.join('\n'))} className={tombolGhost}><Copy className="w-3.5 h-3.5" /> Salin</button>
          </div>
          <span className="text-[10px] text-slate-500 block leading-relaxed">
            Simpan di tempat aman. Tiap kode hanya bisa dipakai sekali untuk masuk saat HP tidak ada.
          </span>
        </div>
      )}

      {!status.enabled && !setup && (
        <button onClick={mulai} disabled={loading} className={tombol}>
          <ShieldCheck className="w-3.5 h-3.5" /> {loading ? 'Menyiapkan...' : 'Aktifkan Verifikasi 2 Langkah'}
        </button>
      )}

      {!status.enabled && setup && (
        <div className="space-y-3">
          <ol className="text-xs text-slate-600 list-decimal pl-4 space-y-1 leading-relaxed">
            <li>Pasang <b>Google Authenticator</b> dari Play Store / App Store.</li>
            <li>Ketuk <b>+</b> → <b>Pindai kode QR</b>, arahkan ke gambar di bawah.</li>
            <li>Masukkan 6 digit kode yang muncul untuk <b>IKAGI</b>.</li>
          </ol>
          <div className="flex gap-3 items-center p-3 border border-slate-200 rounded-lg">
            <img src={setup.qrDataUrl} alt="Kode QR untuk Google Authenticator" className="w-32 h-32 shrink-0" style={{ imageRendering: 'pixelated' }} />
            <div className="text-[10px] text-slate-500 leading-relaxed">
              Tidak bisa memindai? Pilih "Masukkan kunci penyiapan" lalu ketik:
              <code className="block mt-1 font-mono text-[11px] text-slate-800 break-all select-all">{setup.secret}</code>
            </div>
          </div>
          <div>
            <label className={labelClass}>Kode 6 Digit</label>
            {inputKode('000000')}
          </div>
          <button onClick={aktifkan} disabled={loading || !kode.trim()} className={tombol}>
            {loading ? 'Memproses...' : 'Aktifkan'}
          </button>
          <button onClick={() => { setSetup(null); setKode(''); }} className="w-full text-[11px] text-slate-500 hover:text-slate-700">Batal</button>
        </div>
      )}

      {status.enabled && aksi === '' && (
        <div className="flex gap-2">
          <button onClick={() => { setAksi('regen'); setKode(''); setPesan(null); }} className={tombolGhost}>
            Buat Ulang Kode Cadangan
          </button>
          {!status.required && (
            <button onClick={() => { setAksi('disable'); setKode(''); setSandi(''); setPesan(null); }}
              className={cn(tombolGhost, "text-rose-600 hover:border-rose-300")}>
              Matikan 2FA
            </button>
          )}
        </div>
      )}

      {status.enabled && aksi !== '' && (
        <div className="space-y-3 p-3 border border-slate-200 rounded-lg">
          {aksi === 'disable' && (
            <div>
              <label className={labelClass}>Kata Sandi</label>
              <input type="password" value={sandi} onChange={(e) => setSandi(e.target.value)} disabled={loading}
                autoComplete="current-password" className={cn(inputClass, "mt-1")} />
            </div>
          )}
          <div>
            <label className={labelClass}>Kode dari Aplikasi (atau Kode Cadangan)</label>
            {inputKode('000000')}
          </div>
          <div className="flex gap-2">
            <button onClick={() => { setAksi(''); setKode(''); setSandi(''); }} className={tombolGhost}>Batal</button>
            <button onClick={aksi === 'disable' ? matikan : buatUlang} disabled={loading || !kode.trim() || (aksi === 'disable' && !sandi)}
              className={cn(tombol, "flex-1 w-auto", aksi === 'disable' && "bg-rose-600 hover:bg-rose-700")}>
              {loading ? 'Memproses...' : aksi === 'disable' ? 'Matikan' : 'Buat Kode Baru'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
