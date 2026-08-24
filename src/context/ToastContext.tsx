import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Shield, XCircle, RadioTower } from 'lucide-react';

// ============================================================================
// ToastContext - notifikasi global, bisa dipanggil dari komponen MANAPUN
// (bukan cuma App.tsx) lewat `useToast().showToast(text, type)`. Dipakai buat
// notifikasi CRUD berhasil/gagal, status koneksi realtime tersambung/putus,
// dan peringatan konflik edit bareng. Visualnya SAMA PERSIS kayak toast lama
// (pill di atas tengah, background gelap) - cuma sekarang bisa numpuk lebih
// dari satu & bisa dipanggil dari mana aja.
// ============================================================================

export type ToastType = 'info' | 'success' | 'warning' | 'error' | 'realtime';

interface ToastItem {
  id: number;
  text: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (text: string, type?: ToastType, durationMs?: number) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

let toastIdCounter = 0;

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  info: <Shield className="w-4 h-4 text-blue-400 shrink-0" />,
  error: <XCircle className="w-4 h-4 text-rose-400 shrink-0" />,
  realtime: <RadioTower className="w-4 h-4 text-purple-400 shrink-0" />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((text: string, type: ToastType = 'success', durationMs: number = 3000) => {
    const id = ++toastIdCounter;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-100 flex flex-col items-center gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full shadow-xl border bg-slate-900 border-slate-800 text-white text-xs font-semibold pointer-events-auto"
            >
              {ICONS[t.type]}
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}