import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { cn } from '../lib/utils';

// ============================================================================
// ConfirmContext - popup konfirmasi "Apakah kamu yakin...?" buatan sendiri,
// pengganti window.confirm() (yang judulnya selalu "localhost says" / nama
// domain dan nggak bisa diubah tampilannya). Dipanggil dari komponen mana aja:
//
//   const confirm = useConfirm();
//   if (!(await confirm('Hapus data ini?', { danger: true }))) return;
//
// Hasilnya Promise<boolean>: true kalau klik tombol konfirmasi, false kalau
// Batal / klik di luar / tekan Esc.
// ============================================================================

export interface ConfirmOptions {
  title?: string;        // default: "Konfirmasi"
  confirmText?: string;  // default: "Ya, Lanjutkan" (atau "Ya, Hapus" kalau danger)
  cancelText?: string;   // default: "Batal"
  danger?: boolean;      // tombol merah - buat aksi hapus/nonaktifkan
}

type ConfirmFn = (message: string, options?: ConfirmOptions) => Promise<boolean>;

// Fallback kalau dipanggil di luar provider: tetap jalan pakai popup bawaan.
const ConfirmContext = createContext<ConfirmFn>((message) => Promise.resolve(window.confirm(message)));

export function useConfirm() {
  return useContext(ConfirmContext);
}

interface PendingConfirm extends ConfirmOptions {
  message: string;
  resolve: (ok: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<ConfirmFn>((message, options) => new Promise<boolean>((resolve) => {
    setPending({ message, ...options, resolve });
  }), []);

  const close = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  // Fokus ke tombol konfirmasi (Enter = lanjut), Esc = batal.
  useEffect(() => {
    if (!pending) return;
    confirmBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[200] p-4"
          onClick={() => close(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 flex gap-4">
              <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", pending.danger ? "bg-rose-50" : "bg-blue-50")}>
                {pending.danger
                  ? <AlertTriangle className="w-5 h-5 text-rose-600" />
                  : <HelpCircle className="w-5 h-5 text-blue-600" />}
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base text-slate-800">{pending.title || 'Konfirmasi'}</h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line break-words">{pending.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
              <button
                onClick={() => close(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors"
              >
                {pending.cancelText || 'Batal'}
              </button>
              <button
                ref={confirmBtnRef}
                onClick={() => close(true)}
                className={cn(
                  "px-4 py-2 text-white rounded-lg text-xs font-bold transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2",
                  pending.danger ? "bg-rose-600 hover:bg-rose-700 focus:ring-rose-500" : "bg-blue-600 hover:bg-blue-700 focus:ring-blue-500"
                )}
              >
                {pending.confirmText || (pending.danger ? 'Ya, Hapus' : 'Ya, Lanjutkan')}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
