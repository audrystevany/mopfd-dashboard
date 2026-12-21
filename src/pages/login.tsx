import React, { useState } from "react";
import { setAccessToken } from "../lib/auth";

// ============================================================================
// Halaman Login - desain "ledger/arsip" (dua panel: panel gelap kiri + form
// kanan). Styling-nya pakai <style> tag sendiri, BUKAN Tailwind, supaya
// tampilannya persis sama kayak rancangan HTML aslinya dan nggak kebawa/
// bentrok sama style dashboard.
//
// Setelah login sukses: access token disimpan DI MEMORI (src/lib/auth.ts),
// sesi panjang dipegang cookie httpOnly dari server (8 jam, atau 30 hari
// kalau "Ingat saya"), lalu onLogin() dipanggil biar App nampilin dashboard.
// ============================================================================

interface LoginProps {
  onLogin?: (user: any) => void;
}

const CSS = `
.lgn-root{
  --ink:#1B2A4A; --ink-soft:#33456B; --paper:#E6E7E2; --panel:#FAFAF8;
  --brass:#A9763E; --brass-dark:#8B5F2E; --slate:#5B6B7D;
  --line:#CDD1CA; --line-soft:#DEE1DA; --error:#AE4A3B; --radius:2px;
  background:var(--paper);
  color:var(--ink);
  font-family:'IBM Plex Sans', system-ui, sans-serif;
  min-height:100vh;
  display:flex; align-items:center; justify-content:center;
  padding:24px;
}
.lgn-root *{ box-sizing:border-box; margin:0; padding:0; }
.lgn-frame{
  width:100%; max-width:980px;
  background:var(--panel);
  border:1px solid var(--line);
  box-shadow:0 1px 0 var(--line), 0 12px 40px -20px rgba(27,42,74,0.35);
  display:grid; grid-template-columns:1fr 1.15fr; min-height:560px;
}
.lgn-ledger{
  background:linear-gradient(160deg, #1F3054 0%, var(--ink) 60%);
  color:#EDE9E0; padding:44px 38px;
  display:flex; flex-direction:column; justify-content:space-between;
  position:relative; overflow:hidden;
}
.lgn-mark{ display:flex; align-items:center; gap:12px; }
.lgn-mark-glyph{
  width:34px; height:34px; border:1.5px solid var(--brass); border-radius:50%;
  display:flex; align-items:center; justify-content:center;
  font-family:'Fraunces', Georgia, serif; font-size:15px; color:var(--brass); flex-shrink:0;
}
.lgn-mark-text{
  font-family:'IBM Plex Mono', monospace; font-size:11px;
  letter-spacing:0.14em; color:#C7CBD6; line-height:1.5;
}
.lgn-mark-text b{ color:#EDE9E0; font-weight:500; display:block; letter-spacing:0.08em; }
.lgn-title{
  margin-top:52px; font-family:'Fraunces', Georgia, serif; font-weight:500;
  font-size:clamp(28px, 3vw, 34px); line-height:1.2; max-width:280px;
}
.lgn-sub{ margin-top:14px; font-size:13.5px; color:#B7BECF; line-height:1.6; max-width:260px; }
.lgn-tabs{ margin-top:40px; border-top:1px solid rgba(237,233,224,0.18); }
.lgn-tab{
  display:flex; align-items:center; justify-content:space-between;
  padding:13px 2px; border-bottom:1px solid rgba(237,233,224,0.18);
  font-size:12.5px; letter-spacing:0.03em; color:#D6D9E0;
}
.lgn-tab .n{ font-family:'IBM Plex Mono', monospace; font-size:11px; color:#8A93A8; }
.lgn-seal{
  position:absolute; right:-30px; bottom:-30px; width:150px; height:150px;
  opacity:0.55; animation:lgn-stamp 0.7s cubic-bezier(.2,.8,.2,1) 0.15s both;
}
@keyframes lgn-stamp{
  0%{ transform:scale(1.4) rotate(-14deg); opacity:0; }
  100%{ transform:scale(1) rotate(-8deg); opacity:0.55; }
}
@media (prefers-reduced-motion: reduce){
  .lgn-seal{ animation:none; transform:rotate(-8deg); opacity:0.55; }
}
.lgn-form-side{ padding:52px 56px; display:flex; flex-direction:column; justify-content:center; }
.lgn-eyebrow{
  font-family:'IBM Plex Mono', monospace; font-size:11px; letter-spacing:0.16em;
  color:var(--brass-dark); text-transform:uppercase; margin-bottom:10px;
}
.lgn-form-side h1{
  font-family:'Fraunces', Georgia, serif; font-weight:500; font-size:27px;
  color:var(--ink); margin-bottom:6px;
}
.lgn-lede{ font-size:13.5px; color:var(--slate); margin-bottom:32px; }
.lgn-form{ display:flex; flex-direction:column; gap:18px; }
.lgn-field label{
  display:block; font-size:12px; font-weight:500; color:var(--ink-soft);
  margin-bottom:6px; letter-spacing:0.02em;
}
.lgn-input-wrap{ position:relative; }
.lgn-field input[type="text"], .lgn-field input[type="password"]{
  width:100%; padding:11px 13px; background:#fff;
  border:1px solid var(--line); border-radius:var(--radius);
  font-family:'IBM Plex Sans', system-ui, sans-serif; font-size:14px; color:var(--ink);
  transition:border-color .15s ease, box-shadow .15s ease;
}
.lgn-field input::placeholder{ color:#A9AEB8; }
.lgn-field input:focus{
  outline:none; border-color:var(--brass); box-shadow:0 0 0 3px rgba(169,118,62,0.18);
}
.lgn-field.lgn-error input{ border-color:var(--error); }
.lgn-error-msg{
  display:none; font-size:11.5px; color:var(--error);
  margin-top:6px; font-family:'IBM Plex Mono', monospace;
}
.lgn-field.lgn-error .lgn-error-msg{ display:block; }
.lgn-server-error{
  background:#FBEDEA; border:1px solid #E4C4BD; color:var(--error);
  font-family:'IBM Plex Mono', monospace; font-size:11.5px;
  padding:10px 12px; border-radius:var(--radius); line-height:1.5;
}
.lgn-toggle-pw{
  position:absolute; right:11px; top:50%; transform:translateY(-50%);
  background:none; border:none; font-family:'IBM Plex Mono', monospace;
  font-size:10.5px; letter-spacing:0.04em; color:var(--slate);
  cursor:pointer; padding:4px 6px;
}
.lgn-toggle-pw:hover{ color:var(--ink); }
.lgn-toggle-pw:focus-visible{ outline:2px solid var(--brass); outline-offset:2px; border-radius:2px; }
.lgn-row-between{
  display:flex; align-items:center; justify-content:space-between;
  font-size:12.5px; margin-top:2px;
}
.lgn-remember{ display:flex; align-items:center; gap:7px; color:var(--slate); cursor:pointer; }
.lgn-remember input{ accent-color:var(--brass); width:14px; height:14px; }
.lgn-row-between a{ color:var(--brass-dark); text-decoration:none; }
.lgn-row-between a:hover{ text-decoration:underline; }
.lgn-submit{
  margin-top:8px; background:var(--ink); color:#F3F1EA; border:none;
  padding:13px 18px; font-family:'IBM Plex Sans', system-ui, sans-serif;
  font-weight:500; font-size:14px; letter-spacing:0.02em;
  border-radius:var(--radius); cursor:pointer;
  transition:background .15s ease, transform .1s ease;
}
.lgn-submit:hover:not(:disabled){ background:var(--brass-dark); }
.lgn-submit:active:not(:disabled){ transform:translateY(1px); }
.lgn-submit:disabled{ opacity:0.6; cursor:not-allowed; }
.lgn-submit:focus-visible{ outline:2px solid var(--brass); outline-offset:3px; }
.lgn-footer-note{
  margin-top:18px; font-family:'IBM Plex Mono', monospace; font-size:10.5px;
  color:var(--slate); line-height:1.6;
  border-top:1px solid var(--line-soft); padding-top:16px;
}
@media (max-width: 760px){
  .lgn-frame{ grid-template-columns:1fr; min-height:auto; }
  .lgn-ledger{ padding:32px 28px; }
  .lgn-title{ margin-top:28px; font-size:24px; }
  .lgn-tabs{ margin-top:24px; }
  .lgn-seal{ display:none; }
  .lgn-form-side{ padding:36px 28px 44px; }
}

.lgn-switch{
  margin-top:20px; padding-top:16px; border-top:1px solid var(--line-soft);
  font-size:12.5px; color:var(--slate); text-align:center;
}
.lgn-link-btn{
  background:none; border:none; padding:0; cursor:pointer;
  color:var(--brass-dark); font-family:'IBM Plex Sans', system-ui, sans-serif;
  font-size:12.5px; font-weight:500; text-decoration:none;
}
.lgn-link-btn:hover{ text-decoration:underline; }
.lgn-ok{
  background:#EAF3EC; border:1px solid #BFD9C6; color:#2F6B44;
  font-family:'IBM Plex Mono', monospace; font-size:11.5px;
  padding:10px 12px; border-radius:var(--radius); line-height:1.5;
}
.lgn-back{
  background:none; border:none; padding:0; cursor:pointer; margin-bottom:14px;
  font-family:'IBM Plex Mono', monospace; font-size:10.5px; letter-spacing:0.08em;
  color:var(--slate); text-transform:uppercase; text-align:left;
}
.lgn-back:hover{ color:var(--ink); }

/* ----- Verifikasi 2 langkah ----- */
.lgn-field input.lgn-code{
  font-family:'IBM Plex Mono', monospace; font-size:20px; letter-spacing:0.3em; text-align:center;
}
.lgn-steps{ font-size:12.5px; color:var(--ink-soft); line-height:1.65; padding-left:18px; }
.lgn-steps li{ margin-bottom:4px; }
.lgn-qr{
  display:flex; gap:18px; align-items:center;
  border:1px solid var(--line); background:#fff; padding:12px; border-radius:var(--radius);
}
.lgn-qr img{ width:150px; height:150px; flex-shrink:0; image-rendering:pixelated; }
.lgn-qr .lgn-secret-label{ font-size:11px; color:var(--slate); margin-bottom:6px; }
.lgn-qr code{
  font-family:'IBM Plex Mono', monospace; font-size:12px; color:var(--ink);
  word-break:break-all; line-height:1.6; user-select:all;
}
.lgn-codes{
  display:grid; grid-template-columns:1fr 1fr; gap:6px 18px;
  border:1px dashed var(--brass); background:#fff; padding:14px 18px; border-radius:var(--radius);
  font-family:'IBM Plex Mono', monospace; font-size:14px; color:var(--ink); user-select:all;
}
.lgn-warn{
  background:#FBF4E8; border:1px solid #E7D3B0; color:#7A5320;
  font-size:12px; padding:10px 12px; border-radius:var(--radius); line-height:1.55;
}
.lgn-row-actions{ display:flex; gap:10px; }
.lgn-ghost{
  flex:1; background:#fff; border:1px solid var(--line); color:var(--ink);
  padding:9px 12px; font-size:12.5px; border-radius:var(--radius); cursor:pointer;
  font-family:'IBM Plex Sans', system-ui, sans-serif;
}
.lgn-ghost:hover{ border-color:var(--brass); }
`;

type Mode = 'login' | 'signup' | 'forgot' | 'reset' | 'verify' | 'mfa' | 'mfaSetup' | 'codes';

export default function Login({ onLogin }: LoginProps) {
  // Kalau URL-nya /reset-password?token=... langsung buka mode reset
  const tokenDariUrl = React.useMemo(() => {
    if (typeof window === 'undefined') return '';
    const p = new URLSearchParams(window.location.search);
    return p.get('token') || '';
  }, []);

  // /verify-email?token=... -> mode verifikasi; /reset-password?token=... -> mode reset
  const isVerifyUrl = typeof window !== 'undefined' && window.location.pathname.includes('verify-email');
  const [mode, setMode] = useState<Mode>(
    tokenDariUrl ? (isVerifyUrl ? 'verify' : 'reset') : 'login'
  );

  // Mode verifikasi: langsung tembak ke server begitu halaman kebuka
  const [verifyStatus, setVerifyStatus] = useState<'proses' | 'sukses' | 'gagal'>('proses');
  React.useEffect(() => {
    if (mode !== 'verify' || !tokenDariUrl) return;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenDariUrl }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setVerifyStatus('sukses');
          setOkMsg(data?.message || 'Email berhasil diverifikasi.');
        } else {
          setVerifyStatus('gagal');
          setServerError(data?.error || 'Link verifikasi tidak berlaku.');
        }
        window.history.replaceState({}, '', '/');
      })
      .catch(() => {
        setVerifyStatus('gagal');
        setServerError('Tidak bisa menghubungi server.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(false);

  // Field khusus signup
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // Verifikasi 2 langkah
  const [mfaToken, setMfaToken] = useState("");
  const [code, setCode] = useState("");
  const [pakaiCadangan, setPakaiCadangan] = useState(false);
  const [setupInfo, setSetupInfo] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [sudahSimpan, setSudahSimpan] = useState(false);
  const [userSetelahSetup, setUserSetelahSetup] = useState<any>(null);

  const resetPesan = () => { setServerError(""); setOkMsg(""); };
  const gantiMode = (m: Mode) => {
    setMode(m); setTouched(false); resetPesan();
    setPassword(""); setConfirmPw("");
    setCode(""); setPakaiCadangan(false);
    if (m === 'login') { setMfaToken(""); setSetupInfo(null); }
  };

  // Tiket langkah ke-2 kedaluwarsa / akun terkunci -> balik ke form login.
  const ulangDariAwal = (pesan: string) => {
    gantiMode('login');
    setServerError(pesan);
  };

  const mulaiSetup = async (ticket: string) => {
    const { ok, data } = await post('/api/auth/login/mfa-setup/start', { mfaToken: ticket });
    if (!ok) { ulangDariAwal(data?.error || 'Gagal menyiapkan verifikasi 2 langkah.'); return; }
    setSetupInfo(data);
  };

  const unduhKodeCadangan = () => {
    const isi = `Kode cadangan verifikasi 2 langkah - IKAGI\n` +
      `Akun: ${userSetelahSetup?.email || ''}\nDibuat: ${new Date().toLocaleString('id-ID')}\n\n` +
      `Tiap kode hanya bisa dipakai SEKALI, untuk masuk saat HP tidak ada.\n\n${recoveryCodes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([isi], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'kode-cadangan-ikagi.txt'; a.click();
    URL.revokeObjectURL(url);
  };

  const post = async (url: string, body: any) => {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    resetPesan();
    setLoading(true);

    try {
      // ---------- LOGIN ----------
      if (mode === 'login') {
        if (!username.trim() || !password.trim()) return;
        const { ok, data } = await post('/api/auth/login', { username: username.trim(), password, remember });
        if (!ok) { setServerError(data?.error || 'Gagal masuk. Coba lagi.'); return; }
        if (data.mfaRequired) {
          setMfaToken(data.mfaToken); setPassword(""); setTouched(false); setMode('mfa');
          return;
        }
        if (data.mfaSetupRequired) {
          setMfaToken(data.mfaToken); setPassword(""); setTouched(false); setMode('mfaSetup');
          await mulaiSetup(data.mfaToken);
          return;
        }
        setAccessToken(data.token);
        onLogin?.(data.user);
        return;
      }

      // ---------- LANGKAH 2: KODE AUTHENTICATOR / KODE CADANGAN ----------
      if (mode === 'mfa') {
        if (!code.trim()) return;
        const { ok, data } = await post('/api/auth/login/mfa', { mfaToken, code: code.trim() });
        if (!ok) {
          if (data?.restart) { ulangDariAwal(data?.error || 'Silakan masuk ulang.'); return; }
          setServerError(data?.error || 'Kode salah.'); setCode('');
          return;
        }
        setAccessToken(data.token);
        if (data.recoveryCodeUsed) {
          window.alert(
            `Anda masuk memakai kode cadangan. Sisa kode cadangan: ${data.recoveryCodesLeft}.` +
            (data.recoveryCodesLeft <= 3 ? '\n\nSegera buat kode cadangan baru di Pengaturan Akun → Keamanan.' : '')
          );
        }
        onLogin?.(data.user);
        return;
      }

      // ---------- PASANG AUTHENTICATOR (wajib untuk peran tertentu) ----------
      if (mode === 'mfaSetup') {
        if (!code.trim()) return;
        const { ok, data } = await post('/api/auth/login/mfa-setup/confirm', { mfaToken, code: code.trim() });
        if (!ok) {
          if (data?.restart) { ulangDariAwal(data?.error || 'Silakan masuk ulang.'); return; }
          setServerError(data?.error || 'Kode salah.'); setCode('');
          return;
        }
        setAccessToken(data.token);
        setUserSetelahSetup(data.user);
        setRecoveryCodes(data.recoveryCodes || []);
        setSetupInfo(null); setMfaToken(""); setCode("");
        setMode('codes');
        return;
      }

      // ---------- SIGNUP ----------
      if (mode === 'signup') {
        if (!name.trim() || !email.trim() || !password.trim()) return;
        if (password.length < 8) { setServerError('Kata sandi minimal 8 karakter.'); return; }
        if (password !== confirmPw) { setServerError('Konfirmasi kata sandi tidak cocok.'); return; }
        const { ok, data } = await post('/api/auth/signup', {
          name: name.trim(), email: email.trim(), password, employeeId: employeeId.trim() || undefined,
        });
        if (!ok) { setServerError(data?.error || 'Pendaftaran gagal.'); return; }
        setOkMsg(data?.message || 'Pendaftaran berhasil.');
        setName(""); setEmail(""); setEmployeeId(""); setPassword(""); setConfirmPw(""); setTouched(false);
        return;
      }

      // ---------- LUPA PASSWORD ----------
      if (mode === 'forgot') {
        if (!email.trim()) return;
        const { ok, data } = await post('/api/auth/forgot-password', { email: email.trim() });
        if (!ok) { setServerError(data?.error || 'Gagal mengirim permintaan.'); return; }
        setOkMsg(data?.message || 'Link sudah dikirim ke email Anda.');
        return;
      }

      // ---------- RESET PASSWORD ----------
      if (mode === 'reset') {
        if (!password.trim()) return;
        if (password.length < 8) { setServerError('Kata sandi minimal 8 karakter.'); return; }
        if (password !== confirmPw) { setServerError('Konfirmasi kata sandi tidak cocok.'); return; }
        const { ok, data } = await post('/api/auth/reset-password', { token: tokenDariUrl, password });
        if (!ok) { setServerError(data?.error || 'Gagal mengatur ulang kata sandi.'); return; }
        setOkMsg(data?.message || 'Kata sandi berhasil diperbarui.');
        setPassword(""); setConfirmPw("");
        // Bersihin token dari URL biar nggak kepakai/kebuka lagi
        window.history.replaceState({}, '', window.location.pathname);
        setTimeout(() => gantiMode('login'), 2500);
        return;
      }
    } catch (err) {
      console.error('Auth error:', err);
      setServerError('Tidak bisa menghubungi server. Periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  };

  const JUDUL: Record<Mode, { eyebrow: string; h1: string; lede: string; tombol: string }> = {
    login:  { eyebrow: 'Akses Personel', h1: 'Masuk ke akun Anda', lede: 'Gunakan ID karyawan dan kata sandi yang terdaftar di sistem.', tombol: 'Masuk' },
    signup: { eyebrow: 'Pendaftaran Akun', h1: 'Daftar akun baru', lede: 'Isi data Anda. Akun akan aktif setelah disetujui admin.', tombol: 'Daftar' },
    forgot: { eyebrow: 'Pemulihan Akses', h1: 'Lupa kata sandi', lede: 'Masukkan email terdaftar. Kami kirim link untuk mengatur ulang.', tombol: 'Kirim Link Reset' },
    reset:  { eyebrow: 'Pemulihan Akses', h1: 'Atur kata sandi baru', lede: 'Masukkan kata sandi baru untuk akun Anda.', tombol: 'Simpan Kata Sandi' },
    verify: { eyebrow: 'Verifikasi Email', h1: 'Memverifikasi email Anda', lede: 'Mohon tunggu sebentar...', tombol: '' },
    mfa: pakaiCadangan
      ? { eyebrow: 'Verifikasi 2 Langkah', h1: 'Masukkan kode cadangan', lede: 'Gunakan salah satu kode cadangan yang Anda simpan saat memasang authenticator. Tiap kode hanya berlaku sekali.', tombol: 'Verifikasi' }
      : { eyebrow: 'Verifikasi 2 Langkah', h1: 'Masukkan kode verifikasi', lede: 'Buka aplikasi Google Authenticator di HP Anda, lalu masukkan 6 digit kode untuk IKAGI.', tombol: 'Verifikasi' },
    mfaSetup: { eyebrow: 'Wajib untuk Peran Anda', h1: 'Pasang verifikasi 2 langkah', lede: 'Akun Anda punya akses ke data sensitif, jadi wajib memakai Google Authenticator sebelum masuk.', tombol: 'Aktifkan & Masuk' },
    codes: { eyebrow: 'Verifikasi 2 Langkah Aktif', h1: 'Simpan kode cadangan', lede: 'Kalau HP hilang atau aplikasi terhapus, kode ini satu-satunya cara masuk tanpa bantuan Super Admin.', tombol: 'Lanjut ke Dashboard' },
  };
  const t = JUDUL[mode];

  const kosong = (v: string) => touched && v.trim() === '';

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
        rel="stylesheet"
      />
      <style>{CSS}</style>

      <div className="lgn-root">
        <div className="lgn-frame">
          {/* ---------- KIRI: PANEL LEDGER ---------- */}
          <div className="lgn-ledger">
            <div>
              <div className="lgn-mark">
                <div className="lgn-mark-glyph">S</div>
                <div className="lgn-mark-text">
                  <b>SISTEM DATA INTERNAL</b>Portal Karyawan &amp; Keuangan
                </div>
              </div>

              <div className="lgn-title">Akses tercatat, data terjaga.</div>
              <div className="lgn-sub">
                Masuk untuk mengelola arsip karyawan, penggajian, dan data keuangan perusahaan.
              </div>

              <div className="lgn-tabs">
                <div className="lgn-tab"><span>Data Karyawan</span><span className="n">01</span></div>
                <div className="lgn-tab"><span>Data Keuangan</span><span className="n">02</span></div>
                <div className="lgn-tab"><span>SDM &amp; Penggajian</span><span className="n">03</span></div>
              </div>
            </div>

            <svg className="lgn-seal" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="50" cy="50" r="46" fill="none" stroke="#A9763E" strokeWidth="1.2" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#A9763E" strokeWidth="0.8" />
              <text x="50" y="53" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="7" fill="#C9A876" letterSpacing="1">
                TERVERIFIKASI
              </text>
            </svg>
          </div>

          {/* ---------- KANAN: FORM ---------- */}
          <div className="lgn-form-side">
            {(mode === 'signup' || mode === 'forgot') && (
              <button type="button" className="lgn-back" onClick={() => gantiMode('login')}>
                &larr; Kembali ke halaman masuk
              </button>
            )}
            {(mode === 'mfa' || mode === 'mfaSetup') && (
              <button type="button" className="lgn-back" onClick={() => gantiMode('login')}>
                &larr; Batal, masuk dengan akun lain
              </button>
            )}

            <div className="lgn-eyebrow">{t.eyebrow}</div>
            <h1>{t.h1}</h1>
            <p className="lgn-lede">{t.lede}</p>

            {mode === 'verify' ? (
              <div className="lgn-form">
                {verifyStatus === 'proses' && (
                  <div className="lgn-ok">Sedang memverifikasi email Anda...</div>
                )}
                {okMsg && <div className="lgn-ok">{okMsg}</div>}
                {serverError && <div className="lgn-server-error">{serverError}</div>}
                {verifyStatus !== 'proses' && (
                  <button type="button" className="lgn-submit" onClick={() => gantiMode('login')}>
                    Ke Halaman Masuk
                  </button>
                )}
              </div>
            ) : mode === 'codes' ? (
              <div className="lgn-form">
                <div className="lgn-codes">
                  {recoveryCodes.map((c) => <span key={c}>{c}</span>)}
                </div>
                <div className="lgn-row-actions">
                  <button type="button" className="lgn-ghost" onClick={unduhKodeCadangan}>Unduh (.txt)</button>
                  <button type="button" className="lgn-ghost"
                    onClick={() => navigator.clipboard?.writeText(recoveryCodes.join('\n')).then(() => setOkMsg('Kode cadangan disalin.'))}>
                    Salin
                  </button>
                </div>
                {okMsg && <div className="lgn-ok">{okMsg}</div>}
                <div className="lgn-warn">
                  Simpan di tempat aman (pengelola kata sandi atau dicetak). Kode ini <b>tidak akan ditampilkan lagi</b>.
                  Tiap kode hanya bisa dipakai sekali.
                </div>
                <label className="lgn-remember">
                  <input type="checkbox" checked={sudahSimpan} onChange={(e) => setSudahSimpan(e.target.checked)} />
                  Saya sudah menyimpan kode cadangan ini
                </label>
                <button type="button" className="lgn-submit" disabled={!sudahSimpan}
                  onClick={() => { setRecoveryCodes([]); onLogin?.(userSetelahSetup); }}>
                  {t.tombol}
                </button>
              </div>
            ) : (
            <form className="lgn-form" onSubmit={handleSubmit} noValidate>
              {serverError && <div className="lgn-server-error">{serverError}</div>}
              {okMsg && <div className="lgn-ok">{okMsg}</div>}

              {/* ----- PASANG AUTHENTICATOR: langkah + QR ----- */}
              {mode === 'mfaSetup' && (
                <>
                  <ol className="lgn-steps">
                    <li>Pasang <b>Google Authenticator</b> dari Play Store / App Store.</li>
                    <li>Di aplikasi, ketuk <b>+</b> lalu <b>Pindai kode QR</b>, arahkan ke gambar di bawah.</li>
                    <li>Masukkan 6 digit kode yang muncul untuk <b>IKAGI</b>.</li>
                  </ol>
                  {setupInfo ? (
                    <div className="lgn-qr">
                      <img src={setupInfo.qrDataUrl} alt="Kode QR untuk Google Authenticator" />
                      <div>
                        <div className="lgn-secret-label">Tidak bisa memindai? Pilih "Masukkan kunci penyiapan" lalu ketik:</div>
                        <code>{setupInfo.secret}</code>
                      </div>
                    </div>
                  ) : (
                    <div className="lgn-ok">Menyiapkan kode QR...</div>
                  )}
                </>
              )}

              {/* ----- KODE 6 DIGIT / KODE CADANGAN ----- */}
              {(mode === 'mfa' || mode === 'mfaSetup') && (
                <div className={`lgn-field${kosong(code) ? ' lgn-error' : ''}`}>
                  <label htmlFor="lgn-code">{pakaiCadangan ? 'Kode Cadangan' : 'Kode 6 Digit'}</label>
                  <div className="lgn-input-wrap">
                    {pakaiCadangan ? (
                      <input type="text" id="lgn-code" className="lgn-code" placeholder="xxxxx-xxxxx"
                        autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus
                        maxLength={20} value={code} disabled={loading}
                        onChange={(e) => setCode(e.target.value)} />
                    ) : (
                      <input type="text" id="lgn-code" className="lgn-code" placeholder="000000"
                        inputMode="numeric" autoComplete="one-time-code" autoFocus
                        maxLength={7} value={code} disabled={loading}
                        onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} />
                    )}
                  </div>
                  <div className="lgn-error-msg">Kode wajib diisi.</div>
                </div>
              )}

              {mode === 'mfa' && (
                <div className="lgn-row-between">
                  <button type="button" className="lgn-link-btn"
                    onClick={() => { setPakaiCadangan((v) => !v); setCode(''); resetPesan(); setTouched(false); }}>
                    {pakaiCadangan ? 'Pakai kode dari aplikasi' : 'HP tidak ada? Pakai kode cadangan'}
                  </button>
                </div>
              )}

              {/* ----- LOGIN: ID/email ----- */}
              {mode === 'login' && (
                <div className={`lgn-field${kosong(username) ? ' lgn-error' : ''}`}>
                  <label htmlFor="lgn-username">ID Karyawan / Email</label>
                  <div className="lgn-input-wrap">
                    <input type="text" id="lgn-username" placeholder="cth. EMP-00214 atau nama@perusahaan.com"
                      autoComplete="username" value={username} disabled={loading}
                      onChange={(e) => setUsername(e.target.value)} />
                  </div>
                  <div className="lgn-error-msg">Kolom ini wajib diisi.</div>
                </div>
              )}

              {/* ----- SIGNUP: nama + ID karyawan ----- */}
              {mode === 'signup' && (
                <>
                  <div className={`lgn-field${kosong(name) ? ' lgn-error' : ''}`}>
                    <label htmlFor="lgn-name">Nama Lengkap</label>
                    <div className="lgn-input-wrap">
                      <input type="text" id="lgn-name" placeholder="Nama sesuai data kepegawaian"
                        autoComplete="name" value={name} disabled={loading}
                        onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className="lgn-error-msg">Kolom ini wajib diisi.</div>
                  </div>
                  <div className="lgn-field">
                    <label htmlFor="lgn-empid">ID Karyawan <span style={{ color: '#8A93A8', fontWeight: 400 }}>(opsional)</span></label>
                    <div className="lgn-input-wrap">
                      <input type="text" id="lgn-empid" placeholder="cth. EMP-00214"
                        value={employeeId} disabled={loading}
                        onChange={(e) => setEmployeeId(e.target.value)} />
                    </div>
                  </div>
                </>
              )}

              {/* ----- SIGNUP & FORGOT: email ----- */}
              {(mode === 'signup' || mode === 'forgot') && (
                <div className={`lgn-field${kosong(email) ? ' lgn-error' : ''}`}>
                  <label htmlFor="lgn-email">Email</label>
                  <div className="lgn-input-wrap">
                    <input type="text" id="lgn-email" placeholder="nama@perusahaan.com"
                      autoComplete="email" value={email} disabled={loading}
                      onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="lgn-error-msg">Kolom ini wajib diisi.</div>
                </div>
              )}

              {/* ----- Password (semua mode kecuali forgot) ----- */}
              {(mode === 'login' || mode === 'signup' || mode === 'reset') && (
                <div className={`lgn-field${kosong(password) ? ' lgn-error' : ''}`}>
                  <label htmlFor="lgn-password">
                    {mode === 'reset' ? 'Kata Sandi Baru' : 'Kata Sandi'}
                    {mode !== 'login' && <span style={{ color: '#8A93A8', fontWeight: 400 }}> (min. 8 karakter)</span>}
                  </label>
                  <div className="lgn-input-wrap">
                    <input type={showPw ? 'text' : 'password'} id="lgn-password"
                      placeholder={mode === 'reset' ? 'Masukkan kata sandi baru' : 'Masukkan kata sandi'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password} disabled={loading}
                      onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" className="lgn-toggle-pw" onClick={() => setShowPw((v) => !v)}>
                      {showPw ? 'SEMBUNYIKAN' : 'TAMPILKAN'}
                    </button>
                  </div>
                  <div className="lgn-error-msg">Kata sandi wajib diisi.</div>
                </div>
              )}

              {/* ----- Konfirmasi password (signup & reset) ----- */}
              {(mode === 'signup' || mode === 'reset') && (
                <div className="lgn-field">
                  <label htmlFor="lgn-confirm">Konfirmasi Kata Sandi</label>
                  <div className="lgn-input-wrap">
                    <input type={showPw ? 'text' : 'password'} id="lgn-confirm"
                      placeholder="Ulangi kata sandi" autoComplete="new-password"
                      value={confirmPw} disabled={loading}
                      onChange={(e) => setConfirmPw(e.target.value)} />
                  </div>
                </div>
              )}

              {/* ----- Baris "ingat saya" + lupa sandi (login saja) ----- */}
              {mode === 'login' && (
                <div className="lgn-row-between">
                  <label className="lgn-remember">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    Ingat saya
                  </label>
                  <button type="button" className="lgn-link-btn" onClick={() => gantiMode('forgot')}>
                    Lupa kata sandi?
                  </button>
                </div>
              )}

              <button type="submit" className="lgn-submit" disabled={loading}>
                {loading ? 'Memproses...' : t.tombol}
              </button>
            </form>
            )}

            {/* ----- Ganti antara login & daftar ----- */}
            {mode === 'login' && (
              <div className="lgn-switch">
                Belum punya akun?{' '}
                <button type="button" className="lgn-link-btn" onClick={() => gantiMode('signup')}>
                  Daftar di sini
                </button>
              </div>
            )}
            {mode === 'signup' && (
              <div className="lgn-switch">
                Sudah punya akun?{' '}
                <button type="button" className="lgn-link-btn" onClick={() => gantiMode('login')}>
                  Masuk di sini
                </button>
              </div>
            )}
            {mode === 'reset' && (
              <div className="lgn-switch">
                <button type="button" className="lgn-link-btn" onClick={() => gantiMode('login')}>
                  Kembali ke halaman masuk
                </button>
              </div>
            )}

            <div className="lgn-footer-note">
              HANYA UNTUK PERSONEL BERWENANG — Aktivitas login dicatat untuk keperluan audit dan keamanan data.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}