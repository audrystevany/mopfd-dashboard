import React, { useMemo, useState } from 'react';
import { X, Download, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { saveAs } from 'file-saver';
import { cn } from '../lib/utils';
import { readXlsx, writeXlsx, CellValue } from '../lib/xlsx';

// ============================================================================
// Popup Import Excel - dipakai bareng Database Karyawan & Sanksi.
// Alurnya: (1) download template, (2) pilih file .xlsx, (3) pratinjau - tiap
// baris dicek dulu (wajib diisi, format tanggal, NIK, duplikat), (4) import
// cuma baris yang valid. Baris yang bermasalah ditandai merah + alasannya,
// jadi bisa dibetulin di Excel lalu diupload ulang.
//
// Kolom dicocokkan lewat NAMA HEADER (bukan urutan), boleh pakai nama lain
// yang umum (aliases), dan baris header boleh ada di 10 baris pertama -
// jadi file Excel yang udah ada (mis. "Sanksi Manpower") bisa langsung
// dipakai tanpa harus disalin ke template.
// ============================================================================

export interface ImportColumn {
  key: string;
  label: string;          // nama header di template
  aliases?: string[];     // nama header lain yang juga diterima
  required?: boolean;
  example?: string;       // contoh isi di baris kedua template
  width?: number;         // lebar kolom di template
  ignore?: boolean;       // diterima tapi tidak diimport (mis. "No", "Lampiran")
}

export interface BuiltRow<T> {
  value: T | null;
  errors: string[];
  warnings: string[];
  summary: string[];      // isi kolom pratinjau, urutannya sama dengan previewColumns
}

export interface ImportResult {
  created: number;
  skipped: { label: string; reason: string }[];
}

interface Props<T> {
  title: string;
  description: string;
  columns: ImportColumn[];
  templateFileName: string;
  previewColumns: string[];
  buildRow: (raw: Record<string, CellValue>) => BuiltRow<T>;
  dedupeKey?: (value: T) => string | null;   // baris dengan kunci sama di file yang sama = duplikat
  onImport: (rows: T[]) => Promise<ImportResult>;
  onClose: () => void;
}

const MAX_ROWS = 2000;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

type ParsedRow<T> = BuiltRow<T> & { rowNumber: number };

export function ImportExcelModal<T>({ title, description, columns, templateFileName, previewColumns, buildRow, dedupeKey, onImport, onClose }: Props<T>) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedRow<T>[] | null>(null);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [filter, setFilter] = useState<'semua' | 'error'>('semua');

  const downloadTemplate = () => {
    const header = columns.filter((c) => !c.ignore).map((c) => c.label);
    const example = columns.filter((c) => !c.ignore).map((c) => c.example || '');
    saveAs(writeXlsx([header, example], 'Data', columns.filter((c) => !c.ignore).map((c) => c.width || 18)), templateFileName);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setParseError('');
    setRows(null);
    setResult(null);
    setFileName(file.name);
    if (!/\.xlsx$/i.test(file.name)) {
      setParseError('Format file harus .xlsx (Excel). File .xls lama atau .csv: buka di Excel lalu "Save As" Excel Workbook (.xlsx).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setParseError('File terlalu besar (maks 15 MB). Kalau ada foto di dalam Excel, hapus dulu fotonya - foto tidak ikut diimport.');
      return;
    }
    try {
      const sheet = await readXlsx(file);
      // Cari baris header: baris (di 10 baris pertama) yang paling banyak
      // cocok dengan nama kolom.
      const matchers = columns.map((c) => ({ key: c.key, names: [c.label, ...(c.aliases || [])].map(norm) }));
      let headerIdx = -1, best = 0;
      sheet.slice(0, 10).forEach((r, i) => {
        const hit = r.filter((cell) => typeof cell === 'string' && matchers.some((m) => m.names.includes(norm(cell)))).length;
        if (hit > best) { best = hit; headerIdx = i; }
      });
      if (headerIdx < 0 || best < 2) {
        setParseError('Baris judul kolom tidak ditemukan. Pakai template, atau pastikan baris pertama berisi nama kolom (mis. "Nama", "NIK").');
        return;
      }
      const colKey: (string | null)[] = sheet[headerIdx].map((cell) => {
        if (typeof cell !== 'string') return null;
        return matchers.find((m) => m.names.includes(norm(cell)))?.key ?? null;
      });
      const missing = columns.filter((c) => c.required && !colKey.includes(c.key)).map((c) => c.label);
      if (missing.length > 0) {
        setParseError(`Kolom wajib tidak ada di file: ${missing.join(', ')}.`);
        return;
      }

      const dataRows = sheet.slice(headerIdx + 1)
        .map((r, i) => ({ r, rowNumber: headerIdx + 2 + i }))
        .filter(({ r }) => r.some((c) => c !== null && String(c).trim() !== ''));
      if (dataRows.length === 0) { setParseError('File tidak berisi data (cuma judul kolom).'); return; }
      if (dataRows.length > MAX_ROWS) { setParseError(`Maksimal ${MAX_ROWS} baris sekali import. Pecah file-nya jadi beberapa bagian.`); return; }

      const seen = new Map<string, number>();
      const parsed: ParsedRow<T>[] = dataRows.map(({ r, rowNumber }) => {
        const raw: Record<string, CellValue> = {};
        colKey.forEach((k, i) => { if (k) raw[k] = r[i] ?? null; });
        const built = buildRow(raw);
        if (built.value && dedupeKey) {
          const k = dedupeKey(built.value);
          if (k) {
            if (seen.has(k)) built.errors.push(`Duplikat dengan baris ${seen.get(k)} di file ini.`);
            else seen.set(k, rowNumber);
          }
        }
        return { ...built, rowNumber };
      });
      setRows(parsed);
    } catch (err: any) {
      console.error('Gagal baca Excel:', err);
      setParseError(err?.message || 'Gagal membaca file Excel.');
    }
  };

  const valid = useMemo(() => (rows || []).filter((r) => r.errors.length === 0 && r.value), [rows]);
  const invalidCount = (rows?.length || 0) - valid.length;
  const warnCount = valid.filter((r) => r.warnings.length > 0).length;
  const shown = (rows || []).filter((r) => filter === 'semua' || r.errors.length > 0).slice(0, 500);

  const handleImport = async () => {
    if (valid.length === 0) return;
    setImporting(true);
    try {
      setResult(await onImport(valid.map((r) => r.value as T)));
    } catch (err: any) {
      setParseError(`Import gagal: ${err?.message || err}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-base text-slate-800 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-emerald-600" /> {title}</h2>
            <p className="text-[11px] text-slate-400 mt-1 max-w-2xl leading-relaxed">{description}</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {result ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="w-5 h-5" /> {result.created} data berhasil diimport.
              </div>
              {result.skipped.length > 0 && (
                <div className="border border-amber-200 rounded-xl overflow-hidden">
                  <div className="bg-amber-50 px-4 py-2 text-xs font-bold text-amber-700">{result.skipped.length} baris dilewati</div>
                  <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                    {result.skipped.map((s, i) => (
                      <li key={i} className="px-4 py-1.5"><span className="font-bold text-slate-700">{s.label}</span> <span className="text-slate-500">— {s.reason}</span></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Langkah 1 & 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-xl p-4">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">1. Siapkan file</span>
                  <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
                    Pakai template, atau file Excel sendiri asal judul kolomnya sama. Kolom wajib: {columns.filter((c) => c.required).map((c) => c.label).join(', ')}.
                  </p>
                  <button onClick={downloadTemplate} className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors">
                    <Download className="w-3.5 h-3.5" /> Download Template
                  </button>
                </div>
                <label className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors">
                  <Upload className="w-5 h-5 text-slate-400 mb-1" />
                  <span className="text-xs font-bold text-slate-700">2. Pilih file Excel (.xlsx)</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">{fileName || 'Klik untuk memilih file'}</span>
                  <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
              </div>

              {parseError && (
                <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-700">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" /> {parseError}
                </div>
              )}

              {/* Langkah 3: pratinjau */}
              {rows && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">{rows.length} baris</span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">{valid.length} siap diimport</span>
                    {invalidCount > 0 && <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-100">{invalidCount} bermasalah (dilewati)</span>}
                    {warnCount > 0 && <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-100">{warnCount} perlu dicek</span>}
                    <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="ml-auto bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 cursor-pointer">
                      <option value="semua">Tampilkan semua</option>
                      <option value="error">Hanya yang bermasalah</option>
                    </select>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">Status</th>
                          {previewColumns.map((c) => <th key={c} className="py-2 px-3 whitespace-nowrap">{c}</th>)}
                          <th className="py-2 px-3 min-w-[220px]">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {shown.map((r) => (
                          <tr key={r.rowNumber} className={cn(r.errors.length > 0 ? 'bg-rose-50/60' : r.warnings.length > 0 ? 'bg-amber-50/50' : '')}>
                            <td className="py-1.5 px-3 font-mono text-slate-400">{r.rowNumber}</td>
                            <td className="py-1.5 px-3">
                              {r.errors.length > 0
                                ? <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                : r.warnings.length > 0 ? <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                            </td>
                            {r.summary.map((v, i) => <td key={i} className="py-1.5 px-3 text-slate-700 max-w-[220px] truncate" title={v}>{v || <span className="text-slate-300">-</span>}</td>)}
                            <td className="py-1.5 px-3">
                              {r.errors.map((e, i) => <div key={`e${i}`} className="text-rose-700">{e}</div>)}
                              {r.warnings.map((w, i) => <div key={`w${i}`} className="text-amber-700">{w}</div>)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(rows.filter((r) => filter === 'semua' || r.errors.length > 0).length > 500) && (
                    <p className="text-[10px] text-slate-400">Pratinjau menampilkan 500 baris pertama.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
          <button onClick={onClose} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">
            {result ? 'Tutup' : 'Batal'}
          </button>
          {!result && (
            <button
              onClick={handleImport}
              disabled={importing || valid.length === 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
            >
              {importing ? 'Mengimport...' : `Import ${valid.length} Data`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
