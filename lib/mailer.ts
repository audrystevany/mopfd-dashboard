import nodemailer from "nodemailer";

// ============================================================================
// Pengirim email. Kalau kredensial SMTP DIISI di .env, email beneran dikirim.
// Kalau BELUM diisi, email nggak dikirim tapi isinya di-print ke terminal -
// jadi fitur reset password tetap bisa dites/dipakai waktu development tanpa
// harus setup SMTP dulu (tinggal copy link-nya dari terminal).
//
// Yang perlu diisi di .env kalau mau kirim email beneran:
//   SMTP_HOST=smtp.gmail.com
//   SMTP_PORT=587
//   SMTP_USER=akunkamu@gmail.com
//   SMTP_PASS=app-password-16-digit     <- BUKAN password Gmail biasa
//   SMTP_FROM="Sistem Data Internal <akunkamu@gmail.com>"
//   APP_URL=http://localhost:3000
// ============================================================================

const HOST = process.env.SMTP_HOST;
const PORT = parseInt(process.env.SMTP_PORT || "587", 10);
const USER = process.env.SMTP_USER;
const PASS = process.env.SMTP_PASS;
const FROM = process.env.SMTP_FROM || USER || "no-reply@localhost";

const smtpSiap = !!(HOST && USER && PASS);

const transporter = smtpSiap
  ? nodemailer.createTransport({
      host: HOST,
      port: PORT,
      secure: PORT === 465, // 465 = SSL, selain itu STARTTLS
      auth: { user: USER, pass: PASS },
    })
  : null;

export async function sendMail(opts: { to: string; subject: string; html: string; text?: string }) {
  if (!transporter) {
    console.log("\n========== EMAIL (MODE DEV - SMTP belum dikonfigurasi) ==========");
    console.log("Kepada :", opts.to);
    console.log("Subjek :", opts.subject);
    console.log("Isi    :\n" + (opts.text || opts.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()));
    console.log("=================================================================\n");
    return { delivered: false as const };
  }

  await transporter.sendMail({ from: FROM, to: opts.to, subject: opts.subject, html: opts.html, text: opts.text });
  return { delivered: true as const };
}

export const emailAktif = smtpSiap;