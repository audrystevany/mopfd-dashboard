import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { sendMail } from "../lib/mailer";

// ============================================================================
// Autentikasi - login pakai ID Karyawan ATAU email + password.
//
// Password NGGAK PERNAH disimpan sebagai teks asli, cuma hash bcrypt-nya.
// Setelah login sukses, server ngasih JWT yang dipakai frontend buat nandain
// sesi. Token disimpan di localStorage sama frontend.
// ============================================================================

const JWT_SECRET = process.env.JWT_SECRET || 'ganti-secret-ini-di-file-env-ya';
const TOKEN_TTL = '12h';

export async function login(req: Request, res: Response) {
  try {
    const { username, password } = req.body as { username?: string; password?: string };

    if (!username?.trim() || !password) {
      res.status(400).json({ error: 'ID Karyawan/email dan kata sandi wajib diisi.' });
      return;
    }

    const key = username.trim();
    // Boleh login pakai email ATAU employeeId - dicari dua-duanya.
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: key.toLowerCase() },
          { employeeId: key.toUpperCase() },
        ],
      },
    });

    // Pesan error SENGAJA disamakan (nggak dibedain "user nggak ada" vs
    // "password salah") supaya nggak bisa dipakai buat nebak-nebak akun mana
    // yang beneran terdaftar.
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'ID Karyawan atau kata sandi salah.' });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({ error: 'Email Anda belum diverifikasi. Cek inbox (dan folder spam) untuk link verifikasi.', needVerification: true });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda belum disetujui admin. Silakan tunggu atau hubungi administrator.' });
      return;
    }

    const cocok = await bcrypt.compare(password, user.passwordHash);
    if (!cocok) {
      res.status(401).json({ error: 'ID Karyawan atau kata sandi salah.' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_TTL }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        employeeId: user.employeeId,
        role: user.role,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// Dipakai frontend pas app dibuka: cek token yang tersimpan masih valid apa
// nggak (mis. udah kedaluwarsa atau akunnya dinonaktifkan).
export async function me(req: Request, res: Response) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }

    let payload: any;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch {
      res.status(401).json({ error: 'Sesi sudah berakhir, silakan login ulang.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Akun tidak ditemukan atau sudah dinonaktifkan.' });
      return;
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        employeeId: user.employeeId,
        role: user.role,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// Bikin/registrasi akun baru. Sengaja dipisah dari login - dipakai admin buat
// nambahin user, atau sekali di awal buat bikin akun admin pertama.
export async function register(req: Request, res: Response) {
  try {
    const { email, password, name, employeeId, role } = req.body as {
      email?: string; password?: string; name?: string; employeeId?: string; role?: string;
    };

    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (existing) {
      res.status(409).json({ error: 'Email ini sudah terdaftar.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email: email.trim().toLowerCase(),
        passwordHash,
        name: name || null,
        employeeId: employeeId ? employeeId.trim().toUpperCase() : null,
        role: role || 'Manpower / Staff',
      },
    });

    res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name, employeeId: user.employeeId, role: user.role },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// ============================================================================
// SIGNUP MANDIRI - user daftar sendiri (beda dari register() di atas yang
// dipakai admin). Akun hasil signup SENGAJA dibikin nonaktif (isActive:false)
// dan role paling rendah, jadi harus diaktifkan admin dulu sebelum bisa masuk.
// Ini biar orang luar nggak bisa bikin akun terus langsung lihat data payroll.
// ============================================================================
export async function signup(req: Request, res: Response) {
  try {
    const { email, password, name, employeeId } = req.body as {
      email?: string; password?: string; name?: string; employeeId?: string;
    };

    if (!email?.trim() || !password || !name?.trim()) {
      res.status(400).json({ error: 'Nama, email, dan kata sandi wajib diisi.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const emailBersih = email.trim().toLowerCase();
    const sudahAda = await prisma.user.findUnique({ where: { email: emailBersih } });
    if (sudahAda) {
      res.status(409).json({ error: 'Email ini sudah terdaftar. Silakan login atau gunakan email lain.' });
      return;
    }

    if (employeeId?.trim()) {
      const idKepakai = await prisma.user.findUnique({ where: { employeeId: employeeId.trim().toUpperCase() } });
      if (idKepakai) {
        res.status(409).json({ error: 'ID Karyawan ini sudah dipakai akun lain.' });
        return;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email: emailBersih,
        passwordHash,
        name: name.trim(),
        employeeId: employeeId?.trim() ? employeeId.trim().toUpperCase() : null,
        role: 'Manpower / Staff',
        isActive: false,      // <- nunggu diaktifkan admin
        emailVerified: false, // <- nunggu user klik link di emailnya
      },
    });

    // Akun UDAH kesimpen di atas. Kalau pengiriman email gagal (SMTP salah
    // konfigurasi, Gmail nolak, dll), pendaftarannya JANGAN ikut dianggap
    // gagal - user tetap terdaftar, tinggal minta kirim ulang link
    // verifikasi nanti. Errornya cukup dicatat di log server.
    let emailTerkirim = true;
    try {
      await kirimEmailVerifikasi(user.id, user.email, user.name);
    } catch (mailErr) {
      emailTerkirim = false;
      console.error('[signup] Akun berhasil dibuat TAPI email verifikasi gagal dikirim:', mailErr);
    }

    res.status(201).json({
      message: emailTerkirim
        ? 'Pendaftaran berhasil! Cek email Anda dan klik link verifikasi. Setelah itu, akun menunggu persetujuan admin sebelum bisa digunakan.'
        : 'Pendaftaran berhasil, tapi email verifikasi gagal dikirim. Hubungi admin untuk verifikasi manual.',
      emailTerkirim,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// ============================================================================
// LUPA PASSWORD - kirim link reset ke email user.
// ============================================================================
export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Email wajib diisi.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

    // Responsnya SELALU sama, mau emailnya terdaftar atau nggak - supaya
    // halaman ini nggak bisa dipakai buat ngecek email siapa aja yang punya akun.
    const jawabanNetral = {
      message: 'Kalau email tersebut terdaftar, kami sudah mengirim link untuk mengatur ulang kata sandi.',
    };

    if (!user) {
      res.json(jawabanNetral);
      return;
    }

    // Token acak 32 byte; yang DIKIRIM ke user token aslinya, yang DISIMPAN
    // di database cuma hash-nya.
    const tokenAsli = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(tokenAsli).digest('hex');

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // berlaku 1 jam
      },
    });

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const link = `${appUrl}/reset-password?token=${tokenAsli}`;

    try {
    await sendMail({
      to: user.email,
      subject: 'Atur Ulang Kata Sandi - Sistem Data Internal',
      text: `Halo ${user.name || ''},\n\nKlik link berikut untuk mengatur ulang kata sandi Anda:\n${link}\n\nLink ini berlaku 1 jam. Kalau Anda tidak meminta ini, abaikan saja email ini.`,
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:520px;line-height:1.6;color:#1B2A4A">
          <p>Halo ${user.name || ''},</p>
          <p>Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.</p>
          <p style="margin:24px 0">
            <a href="${link}" style="background:#1B2A4A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:2px;display:inline-block;font-weight:500">
              Atur Ulang Kata Sandi
            </a>
          </p>
          <p style="font-size:13px;color:#5B6B7D">
            Link ini berlaku <b>1 jam</b>. Kalau Anda tidak meminta ini, abaikan saja email ini &mdash; kata sandi Anda tidak akan berubah.
          </p>
          <p style="font-size:12px;color:#8A93A8;word-break:break-all">Kalau tombol tidak bisa diklik, salin link ini:<br>${link}</p>
        </div>
      `,
    });
    } catch (mailErr) {
      console.error('[forgot-password] Email gagal dikirim:', mailErr);
    }

    res.json(jawabanNetral);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// ============================================================================
// RESET PASSWORD - tukar token dari email jadi password baru.
// ============================================================================
export async function resetPassword(req: Request, res: Response) {
  try {
    const { token, password } = req.body as { token?: string; password?: string };

    if (!token || !password) {
      res.status(400).json({ error: 'Token dan kata sandi baru wajib diisi.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      res.status(400).json({ error: 'Link sudah kedaluwarsa atau tidak berlaku. Silakan minta link baru.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.update({ where: { id: record.userId }, data: { passwordHash } });
    // Tandai token udah kepakai, biar link yang sama nggak bisa dipakai 2x
    await prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });

    res.json({ message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// Helper: bikin token verifikasi + kirim emailnya. Dipakai saat signup dan
// saat user minta kirim ulang link verifikasi.
async function kirimEmailVerifikasi(userId: string, email: string, nama: string | null) {
  const tokenAsli = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(tokenAsli).digest('hex');

  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // berlaku 24 jam
    },
  });

  const appUrl = process.env.APP_URL || 'http://localhost:3000';
  const link = `${appUrl}/verify-email?token=${tokenAsli}`;

  await sendMail({
    to: email,
    subject: 'Verifikasi Email Anda - Sistem Data Internal',
    text: `Halo ${nama || ''},\n\nKlik link berikut untuk memverifikasi email Anda:\n${link}\n\nLink berlaku 24 jam.`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:520px;line-height:1.6;color:#1B2A4A">
        <p>Halo ${nama || ''},</p>
        <p>Terima kasih sudah mendaftar. Klik tombol di bawah untuk memverifikasi alamat email Anda.</p>
        <p style="margin:24px 0">
          <a href="${link}" style="background:#1B2A4A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:2px;display:inline-block;font-weight:500">
            Verifikasi Email
          </a>
        </p>
        <p style="font-size:13px;color:#5B6B7D">
          Link berlaku <b>24 jam</b>. Setelah email terverifikasi, akun Anda masih perlu disetujui admin sebelum bisa digunakan.
        </p>
        <p style="font-size:12px;color:#8A93A8;word-break:break-all">Kalau tombol tidak bisa diklik, salin link ini:<br>${link}</p>
      </div>
    `,
  });
}

// ============================================================================
// VERIFIKASI EMAIL - user klik link dari email, token ditukar jadi status
// terverifikasi.
// ============================================================================
export async function verifyEmail(req: Request, res: Response) {
  try {
    const { token } = req.body as { token?: string };
    if (!token) {
      res.status(400).json({ error: 'Token verifikasi tidak ada.' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record = await prisma.emailVerificationToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      res.status(400).json({ error: 'Link verifikasi sudah kedaluwarsa atau tidak berlaku. Silakan minta kirim ulang.' });
      return;
    }

    await prisma.user.update({ where: { id: record.userId }, data: { emailVerified: true } });
    await prisma.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });

    res.json({ message: 'Email berhasil diverifikasi! Akun Anda sekarang menunggu persetujuan admin.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// Kirim ulang link verifikasi (kalau emailnya nggak masuk / link kedaluwarsa)
export async function resendVerification(req: Request, res: Response) {
  try {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Email wajib diisi.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const jawabanNetral = { message: 'Kalau email tersebut terdaftar dan belum terverifikasi, kami sudah mengirim ulang link verifikasi.' };

    if (!user || user.emailVerified) {
      res.json(jawabanNetral);
      return;
    }

    await kirimEmailVerifikasi(user.id, user.email, user.name);
    res.json(jawabanNetral);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

// ============================================================================
// PROFIL - update data diri & ganti password oleh user yang sedang login.
// ============================================================================

// Ambil user dari token Authorization. Balikin null kalau nggak valid.
async function userDariToken(req: Request) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload: any = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    return user && user.isActive ? user : null;
  } catch {
    return null;
  }
}

export async function updateProfile(req: Request, res: Response) {
  try {
    const user = await userDariToken(req);
    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid, silakan login ulang.' });
      return;
    }

    const { name, employeeId } = req.body as { name?: string; employeeId?: string };
    if (name !== undefined && !name.trim()) {
      res.status(400).json({ error: 'Nama tidak boleh kosong.' });
      return;
    }

    // Pastikan ID Karyawan belum dipakai akun lain
    if (employeeId?.trim()) {
      const idBersih = employeeId.trim().toUpperCase();
      const dipakai = await prisma.user.findUnique({ where: { employeeId: idBersih } });
      if (dipakai && dipakai.id !== user.id) {
        res.status(409).json({ error: 'ID Karyawan ini sudah dipakai akun lain.' });
        return;
      }
    }

    const data: any = {};
    if (name !== undefined) data.name = name.trim();
    if (employeeId !== undefined) data.employeeId = employeeId.trim() ? employeeId.trim().toUpperCase() : null;

    const updated = await prisma.user.update({ where: { id: user.id }, data });

    res.json({
      message: 'Profil berhasil diperbarui.',
      user: {
        id: updated.id, email: updated.email, name: updated.name,
        employeeId: updated.employeeId, role: updated.role,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}

export async function changePassword(req: Request, res: Response) {
  try {
    const user = await userDariToken(req);
    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid, silakan login ulang.' });
      return;
    }

    const { passwordLama, passwordBaru } = req.body as { passwordLama?: string; passwordBaru?: string };
    if (!passwordLama || !passwordBaru) {
      res.status(400).json({ error: 'Kata sandi lama dan baru wajib diisi.' });
      return;
    }
    if (passwordBaru.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    // Wajib verifikasi password lama - biar orang yang cuma "nemu" sesi
    // kebuka nggak bisa langsung ambil alih akunnya.
    const cocok = user.passwordHash ? await bcrypt.compare(passwordLama, user.passwordHash) : false;
    if (!cocok) {
      res.status(401).json({ error: 'Kata sandi lama salah.' });
      return;
    }

    const passwordHash = await bcrypt.hash(passwordBaru, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    res.json({ message: 'Kata sandi berhasil diubah.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  }
}