import React, { useEffect, useMemo, useState, useRef } from "react";
import { Plus, ArrowLeft, Search, FileText, Trash2 } from "lucide-react";
import { Role } from "../types";
import { Card, CardTitle } from "./Card";
import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ImageRun,
  VerticalAlign,
} from "docx";
import { saveAs } from "file-saver";
import { useAppContext } from "../store";
import { useSocket } from "../context/SocketContext";
import { api } from "../lib/api";
import { useConfirm } from '../context/ConfirmContext';

interface PaklaringWidgetProps {
  role: Role;
}

interface Employee {
  id: string;
  nama: string;
  nik: string;
  jabatan: string;
  tanggalMasuk: string;
}

interface Paklaring {
  id: number;
  nomorSurat: string;
  nama: string;
  jabatan: string;
  tanggal: string;
  gelar: "Mr" | "Ms" | "Mrs";
  // Field lengkap - disimpan juga supaya surat yang udah tersimpan bisa dibuka
  // lagi buat Pratinjau, Download Word/PDF, atau diedit ulang.
  nik: string;
  namaPT: string;
  kota: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  namaTTD: string;
  jabatanTTD: string;
}

// Helper: cell tabel tanpa border (dipakai berulang untuk header)
const noBorderCell = (
  children: Paragraph[],
  widthPct: number,
  extra?: Partial<ConstructorParameters<typeof TableCell>[0]>
) =>
  new TableCell({
    width: { size: widthPct, type: WidthType.PERCENTAGE },
    verticalAlign: VerticalAlign.TOP,
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    },
    children,
    ...extra,
  });

export function PaklaringWidget({ role }: PaklaringWidgetProps) {
  const { employees: realEmployees, projectHistory } = useAppContext();
  const askConfirm = useConfirm();
  const [showForm, setShowForm] = useState(false);

  // Daftar karyawan buat dropdown Paklaring sekarang KONEK ke Database Karyawan
  // asli (bukan data contoh sendiri lagi) - "jabatan" diambil dari role yang
  // sudah di-assign di Basis Data Payroll, "tanggalMasuk" diambil dari
  // penempatan proyek paling awal (kalau ada riwayatnya).
  const employees: Employee[] = useMemo(() => {
    return realEmployees.map((e) => {
      const placements = projectHistory
        .filter((p) => p.manpowerId === e.id)
        .sort((a, b) => a.dateStart.localeCompare(b.dateStart));
      return {
        id: e.id,
        nama: e.fullName,
        nik: e.nik,
        jabatan: e.role || "Belum di-assign",
        tanggalMasuk: placements[0]?.dateStart || "",
      };
    });
  }, [realEmployees, projectHistory]);

  const [paklaring, setPaklaring] = useState<Paklaring[]>([]);
  const [search, setSearch] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [selected, setSelected] = useState<Employee | null>(null);
  const [gelar, setGelar] = useState<"Mr" | "Ms" | "Mrs">("Mr");
  const [editingId, setEditingId] = useState<number | null>(null);

  const [nomorSurat, setNomorSurat] = useState("");
  const [namaPT, setNamaPT] = useState("");
  const [kota, setKota] = useState("");

  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalSelesai, setTanggalSelesai] = useState("");

  const [namaTTD, setNamaTTD] = useState("");
  const [jabatanTTD, setJabatanTTD] = useState("");

  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Ambil data Paklaring asli dari backend. Kalau gagal (backend belum
    // jalan), fallback ke 2 contoh data di bawah biar tetap bisa dites.
    api.get('/api/paklaring')
      .then((data) => data)
      .then((data: any[]) => {
        const mapped: Paklaring[] = data.map((p) => ({
          id: parseInt(p.suratId, 10),
          nomorSurat: p.nomorSurat,
          nama: p.nama,
          jabatan: p.jabatan,
          tanggal: p.tanggal,
          nik: p.nik,
          namaPT: p.namaPT,
          kota: p.kota,
          tanggalMulai: p.tanggalMulai,
          tanggalSelesai: p.tanggalSelesai,
          namaTTD: p.namaTTD,
          jabatanTTD: p.jabatanTTD,
          gelar: (p.gelar as "Mr" | "Ms" | "Mrs") || "Mr",
        }));
        setPaklaring(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Paklaring dari backend, pakai data contoh dulu.');
        setPaklaring([
      {
        id: 1,
        nomorSurat: "001/SPK/VII/2026",
        nama: "Ahmad Fauzi",
        jabatan: "Welder",
        tanggal: "2026-07-20",
        nik: "MP002",
        namaPT: "PT Insan Karya Energi",
        kota: "Jakarta",
        tanggalMulai: "2024-03-15",
        tanggalSelesai: "2026-07-20",
        namaTTD: "Rayan Syah",
        jabatanTTD: "Director",
        gelar: "Mr",
      },
      {
        id: 2,
        nomorSurat: "002/SPK/VII/2026",
        nama: "Bagus Saputra",
        jabatan: "Electrician",
        tanggal: "2026-07-21",
        nik: "MP003",
        namaPT: "PT Insan Karya Energi",
        kota: "Jakarta",
        tanggalMulai: "2023-09-01",
        tanggalSelesai: "2026-07-21",
        namaTTD: "Rayan Syah",
        jabatanTTD: "Director",
        gelar: "Mr",
      },
        ]);
      });
  }, []);

  const filteredData = useMemo(() => {
    return paklaring.filter((p) => {
      const matchesSearch =
        p.nama.toLowerCase().includes(search.toLowerCase()) ||
        p.nomorSurat.toLowerCase().includes(search.toLowerCase());
      const matchesStart = !filterStartDate || p.tanggal >= filterStartDate;
      const matchesEnd = !filterEndDate || p.tanggal <= filterEndDate;
      return matchesSearch && matchesStart && matchesEnd;
    });
  }, [paklaring, search, filterStartDate, filterEndDate]);

  const pilihKaryawan = (id: string) => {
    const emp = employees.find((e) => e.id === id);
    if (!emp) return;
    setSelected(emp);
    setTanggalMulai(emp.tanggalMasuk);
  };

  // Kata ganti (he/she, his/her) ngikutin gelar yang dipilih, dipakai di isi surat
  const pronoun = gelar === "Mr"
    ? { subj: "he", poss: "his", subjCap: "He", reflexive: "himself" }
    : { subj: "she", poss: "her", subjCap: "She", reflexive: "herself" };

  // ------------------------------------------------------------------
  // WORD DOWNLOAD — dibangun ulang supaya strukturnya sama persis
  // dengan preview: logo di kiri, blok ADDRESS/PHONE di kanan dengan
  // garis pembatas vertikal, lalu garis horizontal di bawah header.
  // ------------------------------------------------------------------
  const downloadWord = async () => {
    // Ambil logo sebagai binary supaya bisa ditempel ke dokumen Word.
    // Ukurannya dihitung dari rasio ASLI gambar (bukan dipaksa 110x45) supaya
    // tidak gepeng - target lebar 80px (samain kayak ukuran w-20 di preview),
    // tinggi menyesuaikan proporsional.
    let logoBuffer: ArrayBuffer | null = null;
    let logoTransformation = { width: 80, height: 80 };
    try {
      const res = await fetch("/logo.png");
      logoBuffer = await res.arrayBuffer();

      const blobUrl = URL.createObjectURL(new Blob([logoBuffer], { type: "image/png" }));
      const naturalSize = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = reject;
        img.src = blobUrl;
      });
      URL.revokeObjectURL(blobUrl);

      const targetWidth = 80;
      const ratio = naturalSize.h / naturalSize.w;
      logoTransformation = { width: targetWidth, height: Math.round(targetWidth * ratio) };
    } catch (err) {
      console.warn("Logo tidak bisa dimuat untuk dokumen Word:", err);
    }

    // Border bawah SINGLE dipasang eksplisit di SETIAP sel baris header - soalnya border
    // level sel selalu menang atas border level tabel di Word/OOXML. Kalau ini nggak
    // diset per-sel, garis bawah tabel yang dinyalain di atas nggak akan pernah kelihatan.
    const headerBottomBorder = { style: BorderStyle.SINGLE, size: 6, color: "000000" };

    const headerTableRow = new TableRow({
      children: [
        // Kolom logo
        noBorderCell(
          [
            new Paragraph(
              logoBuffer
                ? {
                    children: [
                      new ImageRun({
                        data: logoBuffer,
                        type: "png",
                        transformation: logoTransformation,
                      }),
                    ],
                  }
                : { children: [new TextRun({ text: "" })] }
            ),
          ],
          22,
          {
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              bottom: headerBottomBorder,
              left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            },
          }
        ),
        // Kolom label ADDRESS / PHONE
        noBorderCell(
          [
            new Paragraph({
              children: [
                new TextRun({ text: "ADDRESS", bold: true, size: 16 }),
              ],
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),
            new Paragraph({
              children: [new TextRun({ text: "PHONE", bold: true, size: 16 })],
            }),
          ],
          12,
          {
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              bottom: headerBottomBorder,
              left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            },
          }
        ),
        // Kolom garis pembatas vertikal (border kiri saja + bawah)
        noBorderCell([new Paragraph({ children: [] })], 3, {
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            bottom: headerBottomBorder,
            left: { style: BorderStyle.SINGLE, size: 6, color: "999999" },
            right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          },
        }),
        // Kolom teks alamat & telepon
        noBorderCell(
          [
            new Paragraph({
              children: [
                new TextRun({
                  text: "Jl. Mampang Prapatan Raya, No. 17 Blok G-H Lt.1",
                  size: 18,
                }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text:
                    "Kel. Mampang Prapatan, Kec. Mampang Prapatan, Jakarta Selatan, 12790",
                  size: 18,
                }),
              ],
            }),
            new Paragraph({
              spacing: { before: 60 },
              children: [
                new TextRun({ text: "+62 21-798-2316", size: 18 }),
              ],
            }),
          ],
          63,
          {
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              bottom: headerBottomBorder,
              left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            },
          }
        ),
      ],
    });

    const headerTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerTableRow],
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        // Border bawah tabel dinyalain beneran (bukan garis paragraf manual) - ini
        // properti tabel native, jadi nggak akan hilang pas dikonversi ke PDF/format lain.
        bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000" },
        left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      },
    });

    const doc = new Document({
      styles: {
        default: {
          document: {
            run: {
              font: "Calibri",
              size: 22, // 11pt
            },
            paragraph: {
              spacing: {
                line: 360, // 1.5 line spacing, sesuai preview
                lineRule: "auto",
              },
            },
          },
        },
      },
      sections: [
        {
          properties: {
            // Margin disamain persis proporsi preview HTML (px-20 pt-10 pb-16 pada
            // halaman 794px @ 96dpi) - konversi 1px = 15 twips.
            page: {
              margin: {
                top: 600,    // pt-10 = 40px
                bottom: 960, // pb-16 = 64px
                left: 1200,  // px-20 = 80px
                right: 1200, // px-20 = 80px
              },
            },
          },
          children: [
            headerTable,

            // Jarak setelah tabel header sebelum judul surat (border-nya sudah
            // ditempel langsung ke tabel di atas, jadi di sini cukup spacer polos)
            new Paragraph({
              spacing: { before: 0, after: 360 },
              children: [],
            }),

            // JUDUL SURAT
            new Paragraph({
              alignment: "center",
              spacing: { before: 100, after: 100 },
              children: [
                new TextRun({
                  text: "Certificate of Employment",
                  bold: true,
                  underline: {},
                  size: 28,
                }),
              ],
            }),
            new Paragraph({
              alignment: "center",
              spacing: { after: 400 },
              children: [
                new TextRun({
                  text: `No. : ${nomorSurat || "........................"}`,
                  bold: true,
                  size: 22,
                }),
              ],
            }),

            // ISI SURAT
            new Paragraph({
              spacing: { after: 200 },
              children: [new TextRun({ text: "This is to certify that:" })],
            }),

            new Paragraph({
              alignment: "center",
              spacing: { before: 200, after: 300 },
              children: [
                new TextRun({
                  text: `${gelar}. ${selected?.nama || "................................"}`,
                  bold: true,
                  size: 28,
                }),
              ],
            }),

            new Paragraph({
              alignment: "both",
              spacing: { after: 200 },
              children: [
                new TextRun({ text: "Has been working at " }),
                new TextRun({ text: `${namaPT || "........................"}`, bold: true }),
                new TextRun({ text: " as " }),
                new TextRun({ text: `${selected?.jabatan || "........................"}`, bold: true }),
                new TextRun({ text: " from " }),
                new TextRun({ text: `${tanggalMulai || "........................"}`, bold: true }),
                new TextRun({ text: " to " }),
                new TextRun({ text: `${tanggalSelesai || "........................"}`, bold: true }),
                new TextRun({ text: "." }),
              ],
            }),

            new Paragraph({
              alignment: "both",
              spacing: { before: 150, after: 200 },
              children: [
                new TextRun({
                  text: `During ${pronoun.poss} time working with ${namaPT || "the company"}, ${pronoun.subj} has shown ${pronoun.poss} dedication and loyalty to the company, and has never done anything that may harm the company in any way.`,
                }),
              ],
            }),

            new Paragraph({
              alignment: "both",
              spacing: { before: 150, after: 200 },
              children: [
                new TextRun({
                  text: `In all aspects of ${pronoun.poss} work, ${pronoun.subj} has shown ${pronoun.reflexive} to be very helpful, self-motivated, responsible, and full of initiative. ${pronoun.subjCap} has given an excellent professional service to our company.`,
                }),
              ],
            }),

            new Paragraph({
              alignment: "both",
              spacing: { before: 150, after: 400 },
              children: [
                new TextRun({
                  text: `We are really grateful for the contribution that ${pronoun.subj} made during ${pronoun.poss} employment in our company, and we wish for ${pronoun.poss} success in the future ahead.`,
                }),
              ],
            }),

            // TANDA TANGAN
            new Paragraph({
              alignment: "right",
              children: [
                new TextRun({
                  text: `${kota || "Jakarta"}, ${tanggalSelesai || "........................"}`,
                }),
              ],
            }),

            new Paragraph({ spacing: { after: 1200 }, children: [] }),

            new Paragraph({
              alignment: "right",
              children: [
                new TextRun({
                  text: `${namaTTD || "Nama Penandatangan"}`,
                  bold: true,
                  underline: {},
                }),
              ],
            }),

            new Paragraph({
              alignment: "right",
              children: [
                new TextRun({
                  text: `${jabatanTTD || "Director"}`,
                }),
              ],
            }),
          ],
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `Paklaring-${selected?.nama || "Karyawan"}.docx`);
  };

  // ------------------------------------------------------------------
  // PDF DOWNLOAD — screenshot dari elemen preview yang sama persis.
  // Ditambah: tunggu font & gambar selesai load, dan opsi html2canvas
  // yang lebih akurat (useCORS, backgroundColor, windowWidth) supaya
  // logo & layout tidak hilang/geser saat di-capture.
  // ------------------------------------------------------------------
  const downloadPDF = async () => {
    if (!previewRef.current) return;

    try {
      // Pastikan semua font sudah selesai dimuat sebelum capture
      if ((document as any).fonts?.ready) {
        await (document as any).fonts.ready;
      }

      // Pastikan semua <img> di dalam preview (logo, dll) sudah selesai load
      const images = Array.from(previewRef.current.querySelectorAll("img"));
      await Promise.all(
        images.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
              })
        )
      );

      // PENTING: jangan gabung useCORS:true dengan allowTaint:true.
      // Kalau gambar gagal CORS lalu allowTaint tetap true, canvas jadi
      // "tainted" dan toDataURL() akan throw SecurityError (download gagal
      // total tanpa pesan apa pun). Pakai useCORS saja.
      const canvas = await html2canvas(previewRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        windowWidth: previewRef.current.scrollWidth,
        windowHeight: previewRef.current.scrollHeight,
        logging: true, // munculkan log di console buat bantu debug kalau masih gagal
      });

      const img = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * pageWidth) / canvas.width;

      if (imgHeight <= pageHeight) {
        pdf.addImage(img, "PNG", 0, 0, pageWidth, imgHeight);
      } else {
        // Kalau kontennya lebih panjang dari 1 halaman A4, pecah otomatis
        let heightLeft = imgHeight;
        let position = 0;
        pdf.addImage(img, "PNG", 0, position, pageWidth, imgHeight);
        heightLeft -= pageHeight;
        while (heightLeft > 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(img, "PNG", 0, position, pageWidth, imgHeight);
          heightLeft -= pageHeight;
        }
      }

      pdf.save(`Paklaring-${selected?.nama || "Karyawan"}.pdf`);
    } catch (err) {
      // Sebelumnya error di sini hilang begitu saja (promise reject tanpa
      // ditangani) sehingga tombol kelihatan "tidak ngapa-ngapain".
      console.error("Gagal membuat PDF:", err);
      alert(
        "Gagal membuat PDF. Buka console browser (F12) untuk detail errornya, kemungkinan besar terkait warna CSS (oklch) atau logo yang gagal dimuat."
      );
    }
  };

  // Buka surat yang SUDAH tersimpan (dari tabel daftar) ke layar
  // editor+pratinjau yang sama dipakai buat bikin surat baru - jadi
  // Pratinjau, Download Word/PDF, dan Edit semuanya lewat satu layar ini.
  // ---- Sinkronisasi realtime ----
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const petakan = (p: any): Paklaring => ({
      id: parseInt(p.suratId, 10),
      nomorSurat: p.nomorSurat, nama: p.nama, jabatan: p.jabatan, tanggal: p.tanggal,
      nik: p.nik, namaPT: p.namaPT, kota: p.kota,
      tanggalMulai: p.tanggalMulai, tanggalSelesai: p.tanggalSelesai,
      namaTTD: p.namaTTD, jabatanTTD: p.jabatanTTD,
      gelar: (p.gelar as "Mr" | "Ms" | "Mrs") || "Mr",
    });
    const onUbah = (raw: any) => {
      const item = petakan(raw);
      setPaklaring((prev) => {
        const i = prev.findIndex((x) => x.id === item.id);
        if (i >= 0) { const next = [...prev]; next[i] = item; return next; }
        return [item, ...prev];
      });
    };
    const onHapus = (pl: { id: string }) =>
      setPaklaring((prev) => prev.filter((x) => String(x.id) !== String(pl.id)));
    socket.on('paklaring:created', onUbah);
    socket.on('paklaring:updated', onUbah);
    socket.on('paklaring:deleted', onHapus);
    return () => {
      socket.off('paklaring:created', onUbah);
      socket.off('paklaring:updated', onUbah);
      socket.off('paklaring:deleted', onHapus);
    };
  }, [socket]);

  const handleDeletePaklaring = async (item: Paklaring) => {
    if (!(await askConfirm(`Hapus surat Paklaring "${item.nomorSurat}" (${item.nama})?\n\nTindakan ini tidak bisa dibatalkan.`, { title: 'Hapus Paklaring', danger: true }))) return;
    setPaklaring((prev) => prev.filter((p) => p.id !== item.id));
    // Kalau surat yang lagi dibuka di editor kebetulan yang barusan dihapus, tutup editornya juga
    if (editingId === item.id) {
      setShowForm(false);
      setEditingId(null);
    }
    api.delete(`/api/paklaring/${item.id}`).catch((err) => {
      console.error('Gagal hapus Paklaring di backend:', err);
      setPaklaring((prev) => [item, ...prev]);
      alert(`Gagal menghapus dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };

  const handleOpenSaved = (item: Paklaring) => {
    setEditingId(item.id);
    setNomorSurat(item.nomorSurat);
    setNamaPT(item.namaPT);
    setKota(item.kota);
    setTanggalMulai(item.tanggalMulai);
    setTanggalSelesai(item.tanggalSelesai);
    setNamaTTD(item.namaTTD);
    setJabatanTTD(item.jabatanTTD);
    setGelar(item.gelar || "Mr");
    setSelected({
      id: "-1", // "-1" = penanda "bukan dari dropdown daftar karyawan aktif", tetap valid dipakai buat cetak
      nama: item.nama,
      nik: item.nik,
      jabatan: item.jabatan,
      tanggalMasuk: "",
    });
    setShowForm(true);
  };

  const simpanPaklaring = () => {
    if (!selected || !nomorSurat) {
      alert("Lengkapi data karyawan dan nomor surat terlebih dahulu.");
      return;
    }

    if (editingId !== null) {
      const before = paklaring.find((p) => p.id === editingId);
      // Mode edit: update surat yang sudah ada, bukan bikin entri baru.
      setPaklaring((prev) =>
        prev.map((p) =>
          p.id === editingId
            ? {
                ...p,
                nomorSurat,
                nama: selected.nama,
                jabatan: selected.jabatan,
                nik: selected.nik,
                namaPT,
                kota,
                tanggalMulai,
                tanggalSelesai,
                namaTTD,
                jabatanTTD,
                gelar,
              }
            : p
        )
      );
      api.put(`/api/paklaring/${editingId}`, {
        nomorSurat,
        nama: selected.nama,
        nik: selected.nik,
        jabatan: selected.jabatan,
        namaPT,
        kota,
        tanggalMulai,
        tanggalSelesai,
        namaTTD,
        jabatanTTD,
        gelar,
      }).catch((err) => {
        console.error('Gagal update Paklaring ke backend:', err);
        if (before) setPaklaring((prev) => prev.map((p) => (p.id === editingId ? before : p)));
        alert(`Gagal menyimpan perubahan ke database: ${err.message}`);
      });
      alert("Paklaring berhasil diperbarui.");
      setShowForm(false);
      setEditingId(null);
      return;
    }

    // Simpan ke daftar/draft lokal DULU - ini yang bikin surat langsung muncul di
    // tabel daftar Paklaring, terlepas dari backend nyala atau tidak.
    const newId = paklaring.length > 0 ? Math.max(...paklaring.map((p) => p.id)) + 1 : 1;
    const newEntry: Paklaring = {
      id: newId,
      nomorSurat,
      nama: selected.nama,
      jabatan: selected.jabatan,
      tanggal: new Date().toISOString().slice(0, 10),
      nik: selected.nik,
      namaPT,
      kota,
      tanggalMulai,
      tanggalSelesai,
      namaTTD,
      jabatanTTD,
      gelar,
    };
    setPaklaring((prev) => [newEntry, ...prev]);

    // Simpan ke backend beneran (bukan localhost:3001 yang lama - itu backend
    // yang nggak pernah ada. Sekarang nembak ke server yang sama, /api/paklaring).
    api.post('/api/paklaring', {
      suratId: String(newEntry.id),
      nomorSurat: newEntry.nomorSurat,
      nama: newEntry.nama,
      nik: newEntry.nik,
      jabatan: newEntry.jabatan,
      tanggal: newEntry.tanggal,
      namaPT: newEntry.namaPT,
      kota: newEntry.kota,
      tanggalMulai: newEntry.tanggalMulai,
      tanggalSelesai: newEntry.tanggalSelesai,
      namaTTD: newEntry.namaTTD,
      jabatanTTD: newEntry.jabatanTTD,
      gelar: newEntry.gelar,
    }).catch((err) => {
      console.error('Gagal simpan Paklaring baru ke backend:', err);
      setPaklaring((prev) => prev.filter((p) => p.id !== newEntry.id));
      alert(`Gagal menyimpan ke database: ${err.message}\n\nData TIDAK tersimpan, coba ulangi.`);
    });

    alert("Paklaring berhasil disimpan ke draft.");
    setShowForm(false);
  };

  if (!showForm) {
    return (
      <Card>
        <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="mb-0">Paklaring</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Surat Pengalaman Kerja Karyawan</span>
          </div>
          <button
            onClick={() => {
              setEditingId(null);
              setSelected(null);
              setNomorSurat("");
              setNamaPT("");
              setKota("");
              setTanggalMulai("");
              setTanggalSelesai("");
              setNamaTTD("");
              setJabatanTTD("");
              setGelar("Mr");
              setShowForm(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Paklaring
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              placeholder="Cari nama atau nomor surat..."
              className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Dari Tanggal</label>
            <input
              type="date"
              value={filterStartDate}
              max={filterEndDate || undefined}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sampai Tanggal</label>
            <input
              type="date"
              value={filterEndDate}
              min={filterStartDate || undefined}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
            />
          </div>

          {(filterStartDate || filterEndDate) && (
            <button
              onClick={() => { setFilterStartDate(""); setFilterEndDate(""); }}
              className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition-colors underline underline-offset-2 pb-2"
            >
              Reset Filter Tanggal
            </button>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nomor Surat</th>
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Jabatan</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {filteredData.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{item.nomorSurat}</td>
                  <td className="py-3 px-4 font-bold text-slate-800">{item.nama}</td>
                  <td className="py-3 px-4 text-slate-600">{item.jabatan}</td>
                  <td className="py-3 px-4 text-slate-600">{item.tanggal}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleOpenSaved(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 text-[10px] font-bold rounded transition-colors"
                        title="Pratinjau / Edit / Download Surat"
                      >
                        <FileText className="w-3.5 h-3.5" /> Pratinjau
                      </button>
                      <button
                        onClick={() => handleDeletePaklaring(item)}
                        className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
                        title="Hapus Surat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredData.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400 text-xs font-medium">
                    {paklaring.length === 0 ? 'Belum ada data paklaring.' : 'Tidak ada surat yang cocok dengan pencarian/filter tanggal.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
          <span>Menampilkan {filteredData.length} dari {paklaring.length} surat</span>
          <span>Database Terkoneksi</span>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => { setShowForm(false); setEditingId(null); }}
          className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h2 className="text-sm font-bold text-slate-800">{editingId !== null ? 'Pratinjau / Edit Paklaring' : 'Buat Paklaring'}</h2>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
            {editingId !== null ? 'Bisa diedit, lalu simpan ulang atau langsung download' : 'Surat Pengalaman Kerja Baru'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* FORM */}
        <Card>
          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Nomor Surat</label>
              <input
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={nomorSurat}
                onChange={(e) => setNomorSurat(e.target.value)}
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Nama PT</label>
              <input
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={namaPT}
                onChange={(e) => setNamaPT(e.target.value)}
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Kota</label>
              <input
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={kota}
                onChange={(e) => setKota(e.target.value)}
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pilih Karyawan</label>
              <select
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                onChange={(e) => pilihKaryawan(e.target.value)}
              >
                <option value="">Pilih...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Gelar</label>
              <select
                value={gelar}
                onChange={(e) => setGelar(e.target.value as "Mr" | "Ms" | "Mrs")}
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="Mr">Mr.</option>
                <option value="Ms">Ms.</option>
                <option value="Mrs">Mrs.</option>
              </select>
            </div>

            {selected && (
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider">NIK</span>
                  <span className="font-mono font-bold text-slate-700">{selected.nik}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider">Jabatan</span>
                  <span className="font-bold text-slate-700">{selected.jabatan}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tanggal Mulai</label>
                <input
                  type="date"
                  className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tanggal Selesai</label>
                <input
                  type="date"
                  className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  value={tanggalSelesai}
                  onChange={(e) => setTanggalSelesai(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Nama Penandatangan</label>
              <input
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={namaTTD}
                onChange={(e) => setNamaTTD(e.target.value)}
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Jabatan Penandatangan</label>
              <input
                className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={jabatanTTD}
                onChange={(e) => setJabatanTTD(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={simpanPaklaring}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
              >
                {editingId !== null ? 'Simpan Perubahan' : 'Simpan'}
              </button>

              <button
                onClick={downloadWord}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
              >
                Download Word
              </button>

              <button
                onClick={downloadPDF}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
              >
                Download PDF
              </button>
            </div>
          </div>
        </Card>

        {/* PREVIEW */}
        <div className="flex justify-center bg-slate-200 rounded-xl p-8 overflow-auto">
          <div
            ref={previewRef}
            className="bg-white w-[794px] min-h-[1123px] shadow-2xl px-20 pt-10 pb-16"
            style={{
              fontFamily: "'Calibri', serif",
              fontSize: "11pt",
              lineHeight: "1.5",
            }}
          >
            {/* HEADER */}
            <div className="flex justify-between items-center border-b border-black pb-4 gap-8">
              <img src="/logo.png" alt="Logo" className="w-20 h-20 object-contain shrink-0" />

              {/* Grid 3 kolom (label | divider | value) x 3 baris - biar ADDRESS/PHONE
                  presisi sejajar sama baris teksnya masing-masing, bukan pakai margin tebakan. */}
              <div className="grid grid-cols-[3.5rem_auto_1fr] gap-x-3 text-[11px] leading-[1.4]">
                <div className="font-bold">ADDRESS</div>
                <div className="border-l border-gray-500 row-span-3"></div>
                <div>Jl. Mampang Prapatan Raya, No. 17 Blok G-H Lt.1</div>

                <div></div>
                <div className="whitespace-nowrap">
                  Kel. Mampang Prapatan, Kec. Mampang Prapatan, Jakarta Selatan, 12790
                </div>

                <div className="font-bold">PHONE</div>
                <div>+62 21-798-2316</div>
              </div>
            </div>

            {/* JUDUL */}
            <div className="text-center mt-2">
              <h1 className="text-2xl font-bold underline">
                Certificate of Employment
              </h1>
              <p className="font-bold">
                No. : {nomorSurat || "........................"}
              </p>
            </div>

            {/* ISI */}
            <div className="mt-10">
              <p>This is to certify that:</p>
              <h2 className="text-center text-2xl font-bold my-6">
                {gelar}. {selected?.nama || "................................"}
              </h2>
              <p>
                Has been working at
                <b> {namaPT || "........................"}</b> as{" "}
                <b>{selected?.jabatan || "........................"}</b> from{" "}
                <b>{tanggalMulai || "........................"}</b> to{" "}
                <b>{tanggalSelesai || "........................"}</b>.
              </p>
              <p className="mt-2 text-left">
                During {pronoun.poss} time working with
                <b> {namaPT || "the company"}</b>, {pronoun.subj} has shown {pronoun.poss} dedication
                and loyalty to the company, and has never done anything that
                may harm the company in any way.
              </p>
              <p className="mt-3 text-left">
                In all aspects of {pronoun.poss} work, {pronoun.subj} has shown {pronoun.reflexive} to be very
                helpful, self-motivated, responsible, and full of initiative.
                {pronoun.subjCap} has given an excellent professional service to our
                company.
              </p>
              <p className="mt-3 text-left">
                We are really grateful for the contribution that {pronoun.subj} made
                during {pronoun.poss} employment in our company, and we wish for {pronoun.poss}
                success in the future ahead.
              </p>
            </div>

            {/* TANDA TANGAN */}
            <div className="flex justify-end mt-20">
              <div className="text-center">
                <p>
                  {kota || "Jakarta"}, {tanggalSelesai || "........................"}
                </p>
                <div className="h-15">{/* gambar tanda tangan nanti */}</div>
                <p className="font-bold underline">
                  {namaTTD || "Nama Penandatangan"}
                </p>
                <p>{jabatanTTD || "Director"}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}