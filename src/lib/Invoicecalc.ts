// ============================================================================
// Helper perhitungan Invoice - dipakai bareng di "Pelacakan Invoice Klien"
// (master/editable) dan "List Invoice" di tiap Project (recap/read-only),
// supaya rumusnya selalu konsisten di kedua tempat.
//
//   Management Fee = 5% x (Fix Cost + Var Cost)
//   Pph23 (2%)      = 2% x Management Fee
//   Total Invoice   = Fix Cost + Var Cost + Management Fee - Pph23
// ============================================================================

export const REK_TUJUAN_OPTIONS = ['BCA Ikagi', 'Mandiri Ikagi', 'BCA Lainnya', 'Mandiri Lainnya'];

export function computeInvoiceFee(entry: { fixCost: number; varCost: number }) {
  const base = entry.fixCost + entry.varCost;
  const managementFee = Math.round(base * 0.05);
  const pph23 = Math.round(managementFee * 0.02);
  const totalInvoice = base + managementFee - pph23;
  return { managementFee, pph23, totalInvoice };
}