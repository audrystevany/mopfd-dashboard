import React, { useEffect, useRef, useState } from "react";
import { Plus, ArrowLeft, FileText, Trash2, Download, Save, Pencil } from "lucide-react";
import { Role } from "../types";
import { Card, CardTitle } from "./Card";
import { CurrencyInput } from './CurrencyInput';
import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";
import { useAppContext } from "../store";
import { useSocket } from "../context/SocketContext";
import { api } from "../lib/api";
import { cn } from "../lib/utils";
import { useConfirm } from '../context/ConfirmContext';

// ============================================================================
// Quotation (Penawaran Harga) - polanya sama kayak Paklaring: isi form ->
// lihat pratinjau -> download PDF. Semua isi surat diinput manual, KECUALI
// dropdown Posisi (ambil dari master Role) & nama PT tujuan (2 pilihan tetap).
//
// Baris item bisa ditambah/dikurangi sendiri. Management Fee 5% dihitung
// OTOMATIS dari subtotal semua baris item (bagian A), terus Total = Subtotal +
// Management Fee.
// ============================================================================

const COMPANY_OPTIONS = [
  {
    name: 'PT. Syntek Otomasi Indonesia',
    address: 'Jl Mampang Perapatan Raya No.17\nBlok G-H Lt.2, RT.4/RW.6, Mampang\nPrapatan, South Jakarta City, Jakarta\n12790',
  },
  {
    name: 'PT. Arkhadaya Energi Baru',
    address: 'Gedung Masindo Lantai 3 Jl. Mampang Prapatan Raya No. 73 A RT 010 RW 002\nKel. Tegal Parang Kec. Mampang Prapatan Jakarta Selatan 12790',
  },
];

const UNIT_OPTIONS = ['MD', 'MM', 'Lot', 'Org', 'Bln'];

// Template surat = perusahaan KITA sebagai pengirim penawaran: nentuin logo &
// nama di kop surat, plus nama perusahaan di bawah tanda tangan. Disimpan ke
// database lewat kolom signCompany (pakai `name`), jadi surat lama yang
// dibuka lagi otomatis kebuka dengan template yang sama.
const TEMPLATE_OPTIONS = [
  {
    id: 'kdl',
    name: 'PT. Karya Daya Lentera',
    headerName: 'PT Karya Daya Lentera',
    // Versi transparan dari stampel.jpeg (latar abu-abunya dihapus).
    logo: '/logo-kdl.png',
    logoClass: 'w-44',
    address: 'Sovereign Plaza, Lt 12, Jl. TB Simatupang No 36, Cilandak, Jakarta Selatan',
  },
  {
    id: 'ike',
    name: 'PT. Insan Karya Energi',
    headerName: 'PT Insan Karya Energi',
    logo: '/logo.png',
    logoClass: 'w-24',
    address: 'Jl. Mampang Prapatan Raya, No. 17 Blok G-H Lt.1\nKel. Mampang Prapatan, Kec. Mampang Prapatan, Jakarta Selatan, 12790',
  },
];
type TemplateId = typeof TEMPLATE_OPTIONS[number]['id'];
// Surat lama (sebelum ada pilihan template) semuanya Karya Daya Lentera.
const templateFromSignCompany = (signCompany: string): TemplateId =>
  TEMPLATE_OPTIONS.find((t) => t.name === signCompany)?.id ?? 'kdl';

interface QuotationItem {
  id: string;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
}

const emptyItem = (): QuotationItem => ({
  id: `ITM-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  description: '',
  qty: '',
  unit: 'MD',
  unitPrice: '',
});

// Bentuk data satu surat yang tersimpan di database (item-nya disimpan
// sebagai array JSON, tanpa field `id` lokal yang cuma dipakai buat React key)
interface SavedQuotation {
  id: string;
  quotationNo: string;
  companyName: string;
  companyAddress: string;
  projectName: string;
  tanggal: string;
  attention: string;
  email: string;
  telephone: string;
  currency: string;
  validity: string;
  salesName: string;
  sectionATitle: string;
  items: { description: string; qty: string; unit: string; unitPrice: string }[];
  caraPembayaran: string;
  jamKerja: string;
  jamLembur: string;
  exclude: string;
  signName: string;
  signCompany: string;
  signPhone: string;
}

const formatRupiah = (v: number) => Math.round(v).toLocaleString('id-ID');

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatTanggalPanjang = (iso: string) => {
  if (!iso) return '';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

export function QuotationWidget({ role }: { role: Role }) {
  const { availableRoles } = useAppContext();
  const askConfirm = useConfirm();
  const previewRef = useRef<HTMLDivElement>(null);

  const [showForm, setShowForm] = useState(false);
  // null = mode bikin baru, diisi = mode edit surat yang udah tersimpan
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedQuotation[]>([]);
  const [notif, setNotif] = useState<string | null>(null);

  const flashNotif = (text: string) => {
    setNotif(text);
    setTimeout(() => setNotif(null), 3000);
  };

  // Ambil daftar quotation tersimpan dari backend pas komponen dibuka
  useEffect(() => {
    api.get('/api/quotations')
      .then((data) => data)
      .then((data: any[]) => {
        setSavedList(data.map((q) => ({
          id: q.quotationId,
          quotationNo: q.quotationNo,
          companyName: q.companyName,
          companyAddress: q.companyAddress,
          projectName: q.projectName,
          tanggal: q.tanggal,
          attention: q.attention || '',
          email: q.email || '',
          telephone: q.telephone || '',
          currency: q.currency,
          validity: q.validity,
          salesName: q.salesName || '',
          sectionATitle: q.sectionATitle,
          items: Array.isArray(q.items) ? q.items : [],
          caraPembayaran: q.caraPembayaran || '',
          jamKerja: q.jamKerja || '',
          jamLembur: q.jamLembur || '',
          exclude: q.exclude || '',
          signName: q.signName || '',
          signCompany: q.signCompany || '',
          signPhone: q.signPhone || '',
        })));
      })
      .catch(() => console.warn('Gagal ambil daftar Quotation dari backend.'));
  }, []);

  // --- Header surat ---
  const [companyName, setCompanyName] = useState(COMPANY_OPTIONS[0].name);
  const [companyAddress, setCompanyAddress] = useState(COMPANY_OPTIONS[0].address);
  const [projectName, setProjectName] = useState('');
  const [quotationNo, setQuotationNo] = useState('');
  const [tanggal, setTanggal] = useState(todayStr());
  const [attention, setAttention] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [currency, setCurrency] = useState('IDR');
  const [validity, setValidity] = useState('30 Days');
  const [salesName, setSalesName] = useState('');

  // --- Item ---
  const [items, setItems] = useState<QuotationItem[]>([emptyItem()]);
  const [sectionATitle, setSectionATitle] = useState('Mandays');

  // --- Notes ---
  const [caraPembayaran, setCaraPembayaran] = useState('Progress perbulan');
  const [jamKerja, setJamKerja] = useState('Dimulai dari jam 08.00 sampai jam 17.00 dengan waktu istirahat jam 12.00 sampai 13.00');
  const [jamLembur, setJamLembur] = useState('jam 17.00-18.00 (terhitung 1 jam)\njam 19.00-22.00 (terhitung 3 jam)');
  const [exclude, setExclude] = useState('Asuransi Manpower');

  // --- Tanda tangan (bawah) ---
  const [signName, setSignName] = useState('');
  // Perusahaan penanda tangan = perusahaan dari template yang dipilih.
  const [templateId, setTemplateId] = useState<TemplateId>('kdl');
  const template = TEMPLATE_OPTIONS.find((t) => t.id === templateId) ?? TEMPLATE_OPTIONS[0];
  const PERUSAHAAN_KITA = template.name;
  const [signPhone, setSignPhone] = useState('');

  const updateItem = (id: string, patch: Partial<QuotationItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };
  const addItem = () => setItems((prev) => [...prev, emptyItem()]);
  const removeItem = (id: string) => setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));

  const itemTotals = items.map((it) => (parseFloat(it.qty) || 0) * (parseFloat(it.unitPrice) || 0));
  const subtotal = itemTotals.reduce((s, t) => s + t, 0);
  const managementFee = subtotal * 0.05;
  const grandTotal = subtotal + managementFee;

  // ---- Sinkronisasi realtime ----
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const petakan = (q: any): SavedQuotation => ({
      id: q.quotationId, quotationNo: q.quotationNo, companyName: q.companyName,
      companyAddress: q.companyAddress, projectName: q.projectName, tanggal: q.tanggal,
      attention: q.attention || '', email: q.email || '', telephone: q.telephone || '',
      currency: q.currency, validity: q.validity, salesName: q.salesName || '',
      sectionATitle: q.sectionATitle, items: Array.isArray(q.items) ? q.items : [],
      caraPembayaran: q.caraPembayaran || '', jamKerja: q.jamKerja || '',
      jamLembur: q.jamLembur || '', exclude: q.exclude || '',
      signName: q.signName || '', signCompany: q.signCompany || '', signPhone: q.signPhone || '',
    });
    const onUbah = (raw: any) => {
      const item = petakan(raw);
      setSavedList((prev) => {
        const i = prev.findIndex((x) => x.id === item.id);
        if (i >= 0) { const next = [...prev]; next[i] = item; return next; }
        return [item, ...prev];
      });
    };
    const onHapus = (p: { id: string }) => setSavedList((prev) => prev.filter((x) => x.id !== p.id));
    socket.on('quotation:created', onUbah);
    socket.on('quotation:updated', onUbah);
    socket.on('quotation:deleted', onHapus);
    return () => {
      socket.off('quotation:created', onUbah);
      socket.off('quotation:updated', onUbah);
      socket.off('quotation:deleted', onHapus);
    };
  }, [socket]);

  const handleCompanyChange = (name: string) => {
    setCompanyName(name);
    const found = COMPANY_OPTIONS.find((c) => c.name === name);
    if (found) setCompanyAddress(found.address);
  };

  const resetForm = () => {
    setCompanyName(COMPANY_OPTIONS[0].name);
    setCompanyAddress(COMPANY_OPTIONS[0].address);
    setProjectName('');
    setQuotationNo('');
    setTanggal(todayStr());
    setAttention('');
    setEmail('');
    setTelephone('');
    setCurrency('IDR');
    setValidity('30 Days');
    setSalesName('');
    setItems([emptyItem()]);
    setSectionATitle('Mandays');
    setCaraPembayaran('Progress perbulan');
    setJamKerja('Dimulai dari jam 08.00 sampai jam 17.00 dengan waktu istirahat jam 12.00 sampai 13.00');
    setJamLembur('jam 17.00-18.00 (terhitung 1 jam)\njam 19.00-22.00 (terhitung 3 jam)');
    setExclude('Asuransi Manpower');
    setSignName('');
    setSignPhone('');
    setTemplateId('kdl');
    setEditingId(null);
  };

  // Kumpulin semua isi form jadi satu payload buat dikirim ke backend
  const buildPayload = (id: string) => ({
    quotationId: id,
    quotationNo,
    companyName,
    companyAddress,
    projectName,
    tanggal,
    attention: attention || null,
    email: email || null,
    telephone: telephone || null,
    currency,
    validity,
    salesName: salesName || null,
    sectionATitle,
    items: items.map((it) => ({ description: it.description, qty: it.qty, unit: it.unit, unitPrice: it.unitPrice })),
    caraPembayaran: caraPembayaran || null,
    jamKerja: jamKerja || null,
    jamLembur: jamLembur || null,
    exclude: exclude || null,
    signName: signName || null,
    signCompany: PERUSAHAAN_KITA,
    signPhone: signPhone || null,
  });

  const toSavedShape = (id: string): SavedQuotation => ({
    id, quotationNo, companyName, companyAddress, projectName, tanggal,
    attention, email, telephone, currency, validity, salesName, sectionATitle,
    items: items.map((it) => ({ description: it.description, qty: it.qty, unit: it.unit, unitPrice: it.unitPrice })),
    caraPembayaran, jamKerja, jamLembur, exclude, signName, signCompany: PERUSAHAAN_KITA, signPhone,
  });

  const handleSave = () => {
    if (!quotationNo.trim() && !projectName.trim()) {
      alert('Isi minimal Quotation No. atau Project Name dulu sebelum menyimpan.');
      return;
    }

    if (editingId) {
      // --- Mode edit: update surat yang udah ada ---
      const updated = toSavedShape(editingId);
      setSavedList((prev) => prev.map((q) => (q.id === editingId ? updated : q)));
      api.put(`/api/quotations/${editingId}`, buildPayload(editingId)).catch((err) => {
        console.error('Gagal update Quotation ke backend:', err);
        alert(`Gagal menyimpan perubahan ke database: ${err.message}`);
      });
      flashNotif('Quotation berhasil diperbarui.');
      return;
    }

    // --- Mode baru: bikin surat baru ---
    const newId = `QUO-${Date.now()}`;
    const created = toSavedShape(newId);
    setSavedList((prev) => [created, ...prev]);
    setEditingId(newId); // lanjut di mode edit, biar klik Simpan lagi nggak bikin duplikat
    api.post('/api/quotations', buildPayload(newId)).catch((err) => {
      console.error('Gagal simpan Quotation ke backend:', err);
      setSavedList((prev) => prev.filter((q) => q.id !== newId));
      setEditingId(null);
      alert(`Gagal menyimpan ke database: ${err.message}\n\nData TIDAK tersimpan.`);
    });
    flashNotif('Quotation berhasil disimpan.');
  };

  // Buka surat tersimpan ke form + pratinjau (mode edit)
  const handleOpenSaved = (q: SavedQuotation) => {
    setEditingId(q.id);
    setCompanyName(q.companyName);
    setCompanyAddress(q.companyAddress);
    setProjectName(q.projectName);
    setQuotationNo(q.quotationNo);
    setTanggal(q.tanggal);
    setAttention(q.attention);
    setEmail(q.email);
    setTelephone(q.telephone);
    setCurrency(q.currency);
    setValidity(q.validity);
    setSalesName(q.salesName);
    setSectionATitle(q.sectionATitle);
    setItems(
      q.items.length > 0
        ? q.items.map((it, i) => ({ ...it, id: `ITM-${q.id}-${i}` }))
        : [emptyItem()]
    );
    setCaraPembayaran(q.caraPembayaran);
    setJamKerja(q.jamKerja);
    setJamLembur(q.jamLembur);
    setExclude(q.exclude);
    setSignName(q.signName);
    setSignPhone(q.signPhone);
    setTemplateId(templateFromSignCompany(q.signCompany));
    setShowForm(true);
  };

  const handleDelete = async (q: SavedQuotation) => {
    if (!(await askConfirm(`Hapus Quotation "${q.quotationNo || q.projectName}"?\n\nTindakan ini tidak bisa dibatalkan.`, { title: 'Hapus Quotation', danger: true }))) return;
    setSavedList((prev) => prev.filter((x) => x.id !== q.id));
    if (editingId === q.id) {
      resetForm();
      setShowForm(false);
    }
    api.delete(`/api/quotations/${q.id}`).catch((err) => {
      if (err?.message?.includes('(404)')) return;
      console.error('Gagal hapus Quotation di backend:', err);
      setSavedList((prev) => [q, ...prev]);
      alert(`Gagal menghapus dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };

  const downloadPDF = async () => {
    if (!previewRef.current) return;
    try {
      if ((document as any).fonts?.ready) await (document as any).fonts.ready;
      const images = Array.from(previewRef.current.querySelectorAll('img'));
      await Promise.all(
        images.map((img) =>
          img.complete ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; })
        )
      );
      const canvas = await html2canvas(previewRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: previewRef.current.scrollWidth,
        windowHeight: previewRef.current.scrollHeight,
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
      pdf.save(`Quotation-${quotationNo || projectName || 'Penawaran'}.pdf`);
    } catch (err) {
      console.error('Gagal export PDF Quotation:', err);
      alert('Gagal membuat PDF. Coba lagi.');
    }
  };

  const inputClass = "w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none";
  const labelClass = "text-[10px] font-bold text-slate-500 uppercase tracking-wider";

  if (!showForm) {
    return (
      <Card>
        {notif && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            {notif}
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">Quotation (Penawaran Harga)</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{savedList.length} surat tersimpan</span>
          </div>
          <button
            onClick={() => { resetForm(); setShowForm(true); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Quotation Baru
          </button>
        </div>

        {savedList.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
              Belum ada Quotation tersimpan. Klik "Buat Quotation Baru" untuk mengisi form penawaran, menyimpannya, lalu mengunduhnya sebagai PDF.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Quotation No.</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Template</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {savedList.map((q) => {
                  const sub = q.items.reduce((s, it) => s + (parseFloat(it.qty) || 0) * (parseFloat(it.unitPrice) || 0), 0);
                  const total = sub * 1.05;
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{q.quotationNo || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">{q.projectName || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">{q.companyName}</td>
                      <td className="py-3 px-4 text-slate-600">{TEMPLATE_OPTIONS.find((t) => t.id === templateFromSignCompany(q.signCompany))?.headerName}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{q.tanggal}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">Rp {formatRupiah(total)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenSaved(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold rounded-lg transition-colors"
                            title="Buka & edit"
                          >
                            <Pencil className="w-3 h-3" /> Buka
                          </button>
                          <button
                            onClick={() => handleDelete(q)}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {notif && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
          {notif}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setShowForm(false); resetForm(); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali
          </button>
          {editingId && (
            <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full border border-blue-100">
              Mode Edit - surat tersimpan
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
          >
            <Save className="w-3.5 h-3.5" /> {editingId ? 'Simpan Perubahan' : 'Simpan'}
          </button>
          <button
            onClick={downloadPDF}
            className="flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* ================= FORM ================= */}
        <Card>
          <CardTitle className="mb-4">Isi Data Quotation</CardTitle>
          <div className="space-y-4">
            <div>
              <label className={labelClass}>Template (Perusahaan Pengirim)</label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {TEMPLATE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplateId(t.id)}
                    className={cn(
                      "flex items-center gap-2 p-2 rounded-lg border text-left transition-colors",
                      templateId === t.id ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500/20" : "border-slate-200 bg-white hover:bg-slate-50"
                    )}
                  >
                    <img src={t.logo} alt="" className="w-10 h-10 object-contain shrink-0" />
                    <span className={cn("text-[11px] font-bold leading-tight", templateId === t.id ? "text-blue-700" : "text-slate-700")}>{t.headerName}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className={labelClass}>Company (Klien)</label>
                <select value={companyName} onChange={(e) => handleCompanyChange(e.target.value)} className={cn(inputClass, "mt-1 cursor-pointer")}>
                  {COMPANY_OPTIONS.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Alamat Klien</label>
                <textarea rows={4} value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} className={cn(inputClass, "mt-1 resize-none")} placeholder="Alamat lengkap klien..." />
              </div>
              <div>
                <label className={labelClass}>Project Name</label>
                <input type="text" value={projectName} onChange={(e) => setProjectName(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="Manpower Project ..." />
              </div>
              <div>
                <label className={labelClass}>Quotation No.</label>
                <input type="text" value={quotationNo} onChange={(e) => setQuotationNo(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="CKL096k-QUO-..." />
              </div>
              <div>
                <label className={labelClass}>Date</label>
                <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={cn(inputClass, "mt-1")} />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <input type="text" value={currency} onChange={(e) => setCurrency(e.target.value)} className={cn(inputClass, "mt-1")} />
              </div>
              <div>
                <label className={labelClass}>Attention</label>
                <input type="text" value={attention} onChange={(e) => setAttention(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="Nama PIC klien" />
              </div>
              <div>
                <label className={labelClass}>Validity</label>
                <input type="text" value={validity} onChange={(e) => setValidity(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="30 Days" />
              </div>
              <div>
                <label className={labelClass}>Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="pic@klien.co.id" />
              </div>
              <div>
                <label className={labelClass}>Sales Name</label>
                <input type="text" value={salesName} onChange={(e) => setSalesName(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="Nama sales" />
              </div>
              <div>
                <label className={labelClass}>Telephone</label>
                <input type="text" value={telephone} onChange={(e) => setTelephone(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="Opsional" />
              </div>
            </div>

            {/* Item */}
            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between mb-2">
                <span className={labelClass}>Item Penawaran (Bagian A)</span>
                <button onClick={addItem} className="flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded-lg transition-colors border border-emerald-100">
                  <Plus className="w-3 h-3" /> Tambah Baris
                </button>
              </div>
              <div className="mb-3">
                <label className={labelClass}>Judul Bagian A</label>
                <input type="text" value={sectionATitle} onChange={(e) => setSectionATitle(e.target.value)} className={cn(inputClass, "mt-1")} placeholder="Mandays" />
              </div>
              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div key={it.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400">Baris {idx + 1}</span>
                      {items.length > 1 && (
                        <button onClick={() => removeItem(it.id)} className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase">Posisi / Deskripsi</label>
                      <select value={it.description} onChange={(e) => updateItem(it.id, { description: e.target.value })} className={cn(inputClass, "mt-0.5 bg-white cursor-pointer")}>
                        <option value="">Pilih posisi...</option>
                        {availableRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 uppercase">Qty</label>
                        <input type="number" min="0" value={it.qty} onChange={(e) => updateItem(it.id, { qty: e.target.value })} className={cn(inputClass, "mt-0.5 bg-white")} placeholder="0" />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 uppercase">Unit</label>
                        <select value={it.unit} onChange={(e) => updateItem(it.id, { unit: e.target.value })} className={cn(inputClass, "mt-0.5 bg-white cursor-pointer")}>
                          {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 uppercase">Unit Price</label>
                        <CurrencyInput value={it.unitPrice} onChange={(v) => updateItem(it.id, { unitPrice: v })} className={cn(inputClass, "mt-0.5 bg-white")} placeholder="0" />
                      </div>
                    </div>
                    <div className="text-right text-[11px] font-bold text-slate-700">
                      Total: Rp {formatRupiah(itemTotals[idx])}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 bg-blue-50 border border-blue-100 rounded-lg p-3 space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-blue-600/70">Subtotal (A)</span><span className="font-bold text-blue-800">Rp {formatRupiah(subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-blue-600/70">Management Fee 5% (B)</span><span className="font-bold text-blue-800">Rp {formatRupiah(managementFee)}</span></div>
                <div className="flex justify-between border-t border-blue-200 pt-1 mt-1"><span className="font-bold text-blue-700">Total</span><span className="font-bold text-blue-900">Rp {formatRupiah(grandTotal)}</span></div>
              </div>
            </div>

            {/* Notes */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <span className={labelClass}>Notes</span>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">Cara Pembayaran</label>
                <input type="text" value={caraPembayaran} onChange={(e) => setCaraPembayaran(e.target.value)} className={cn(inputClass, "mt-0.5")} />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">Jam Kerja</label>
                <textarea rows={2} value={jamKerja} onChange={(e) => setJamKerja(e.target.value)} className={cn(inputClass, "mt-0.5 resize-none")} />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">Jam Lembur</label>
                <textarea rows={2} value={jamLembur} onChange={(e) => setJamLembur(e.target.value)} className={cn(inputClass, "mt-0.5 resize-none")} />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">Exclude</label>
                <input type="text" value={exclude} onChange={(e) => setExclude(e.target.value)} className={cn(inputClass, "mt-0.5")} />
              </div>
            </div>

            {/* Tanda tangan */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <span className={labelClass}>Tanda Tangan (Bagian Bawah)</span>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">Nama Penanda Tangan</label>
                <input type="text" value={signName} onChange={(e) => setSignName(e.target.value)} className={cn(inputClass, "mt-0.5")} placeholder="Nama lengkap" />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase">No. Telepon</label>
                <input type="text" value={signPhone} onChange={(e) => setSignPhone(e.target.value)} className={cn(inputClass, "mt-0.5")} placeholder="+62..." />
              </div>
            </div>
          </div>
        </Card>

        {/* ================= PRATINJAU ================= */}
        <Card>
          <CardTitle className="mb-4">Pratinjau Surat</CardTitle>
          <div className="overflow-x-auto">
            <div ref={previewRef} className="bg-white p-10 text-slate-900 min-w-160" style={{ fontFamily: 'Calibri, Arial, sans-serif', fontSize: '11px' }}>
              {/* Kop */}
              <div className="flex items-start gap-4 mb-8">
                <img src={template.logo} alt="Logo" className={cn(template.logoClass, "h-auto object-contain shrink-0")} />
                <div className="pt-1">
                  <div className="font-bold text-[12px]">{template.headerName}</div>
                  <div className="text-[11px] leading-snug whitespace-pre-line">{template.address}</div>
                </div>
              </div>

              <div className="text-center font-bold text-[15px] mb-6">QUOTATION</div>

              {/* Info header 2 kolom */}
              <div className="grid grid-cols-2 gap-6 mb-5">
                <div className="space-y-0.5">
                  <div className="flex">
                    <span className="w-20 shrink-0 font-bold">Company</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="font-bold">{companyName}</span>
                  </div>
                  <div className="flex">
                    <span className="w-20 shrink-0" />
                    <span className="w-3 shrink-0" />
                    <span className="whitespace-pre-line leading-snug">{companyAddress}</span>
                  </div>
                  <div className="flex pt-1">
                    <span className="w-20 shrink-0">Attention</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{attention || '-'}</span>
                  </div>
                  <div className="flex">
                    <span className="w-20 shrink-0">Email</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="text-blue-700 underline">{email || '-'}</span>
                  </div>
                  <div className="flex">
                    <span className="w-20 shrink-0">Telephone</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{telephone || ''}</span>
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="flex">
                    <span className="w-28 shrink-0 font-bold">Project Name</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="font-bold">{projectName || '-'}</span>
                  </div>
                  <div className="flex pt-3">
                    <span className="w-28 shrink-0 font-bold">Quotation No.</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="font-bold">{quotationNo || '-'}</span>
                  </div>
                  <div className="flex">
                    <span className="w-28 shrink-0">Date</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{formatTanggalPanjang(tanggal)}</span>
                  </div>
                  <div className="flex">
                    <span className="w-28 shrink-0">Currency</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{currency}</span>
                  </div>
                  <div className="flex">
                    <span className="w-28 shrink-0">Validity</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{validity}</span>
                  </div>
                  <div className="flex">
                    <span className="w-28 shrink-0 font-bold">Sales Name</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{salesName || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Tabel item */}
              <table className="w-full border-collapse mb-6" style={{ fontSize: '10.5px' }}>
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold w-8">No.</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold">Description</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold w-12">Qty</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold w-14">Unit</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold w-28">Unit Price (Rp)</th>
                    <th className="border border-slate-800 px-1.5 py-1 text-center font-bold w-28">Price Total (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-800 px-1.5 py-1 text-center font-bold align-top">A</td>
                    <td className="border border-slate-800 px-1.5 py-1 font-bold" colSpan={5}>{sectionATitle}</td>
                  </tr>
                  {items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="border border-slate-800 px-1.5 py-1" />
                      <td className="border border-slate-800 px-1.5 py-1 pl-6">
                        <span className="inline-block w-5">{idx + 1}</span>
                        {it.description || '-'}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 text-center">{it.qty || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-center">{it.unit}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-right">{it.unitPrice ? formatRupiah(parseFloat(it.unitPrice)) : '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-right">{itemTotals[idx] ? formatRupiah(itemTotals[idx]) : '-'}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="border border-slate-800 px-1.5 py-1 text-center font-bold">B</td>
                    <td className="border border-slate-800 px-1.5 py-1 font-bold">Management Fee&nbsp;&nbsp;&nbsp;&nbsp;5%</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">1</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-center">Lot</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-right">{formatRupiah(managementFee)}</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-right">{formatRupiah(managementFee)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 px-1.5 py-4" colSpan={6} />
                  </tr>
                  <tr>
                    <td className="px-1.5 py-1" colSpan={4} />
                    <td className="border border-slate-800 px-1.5 py-1 font-bold">Total</td>
                    <td className="border border-slate-800 px-1.5 py-1 text-right font-bold">{formatRupiah(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>

              {/* Notes */}
              <div className="mb-6">
                <div className="font-bold underline mb-3">Notes</div>
                <div className="space-y-2">
                  <div className="flex">
                    <span className="w-32 shrink-0">Cara Pembayaran</span>
                    <span className="w-3 shrink-0">:</span>
                    <span>{caraPembayaran}</span>
                  </div>
                  <div className="flex">
                    <span className="w-32 shrink-0">Jam Kerja</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="whitespace-pre-line">{jamKerja}</span>
                  </div>
                  <div className="flex">
                    <span className="w-32 shrink-0">Jam Lembur</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="whitespace-pre-line">{jamLembur}</span>
                  </div>
                  <div className="flex pt-1">
                    <span className="w-32 shrink-0 font-bold">Exclude</span>
                    <span className="w-3 shrink-0">:</span>
                    <span className="font-bold">{exclude}</span>
                  </div>
                </div>
              </div>

              <div className="mb-4">We believe that our offer suits your requirement and we are looking forward to your favorable reply.</div>
              <div className="mb-6">Thank you and best regards,</div>

              <div className="leading-snug">
                <div>{signName || '-'}</div>
                <div>{PERUSAHAAN_KITA}</div>
                <div>{signPhone || '-'}</div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}