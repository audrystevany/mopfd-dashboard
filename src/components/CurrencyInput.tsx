import React from 'react';

// ============================================================================
// Input angka uang dengan pemisah ribuan otomatis.
// Yang DITAMPILKAN: "20.000". Yang DISIMPAN ke state: "20000" (angka polos).
//
// Sengaja pakai type="text" (bukan "number") karena input number bawaan
// browser nggak mau nerima titik/koma di dalamnya - jadi mustahil nampilin
// "20.000" sambil tetap bisa diketik.
// ============================================================================

const formatRibuan = (angkaPolos: string): string => {
  if (!angkaPolos) return '';
  return Number(angkaPolos).toLocaleString('id-ID');
};

// Buang semua yang bukan digit - biar aman kalau user nempel teks berisi
// "Rp", titik, spasi, dll.
const ambilDigit = (teks: string): string => teks.replace(/\D/g, '');

interface CurrencyInputProps {
  value: string | number;
  onChange: (angkaPolos: string) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export function CurrencyInput({
  value, onChange, className, placeholder = '0', disabled, title, autoFocus, onKeyDown,
}: CurrencyInputProps) {
  const polos = String(value ?? '').replace(/\D/g, '');

  return (
    <input
      type="text"
      inputMode="numeric"
      value={formatRibuan(polos)}
      onChange={(e) => onChange(ambilDigit(e.target.value))}
      placeholder={placeholder}
      className={className}
      disabled={disabled}
      title={title}
      autoFocus={autoFocus}
      onKeyDown={onKeyDown}
    />
  );
}