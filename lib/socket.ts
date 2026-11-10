import { Server as SocketIOServer } from "socket.io";
import type { Server as HTTPServer } from "http";

// ============================================================================
// Socket.IO server - SATU instance dipakai bareng oleh semua controller buat
// broadcast event realtime. REST API tetap jalan seperti biasa (sumber
// kebenaran data & respons ke client yang minta) - socket ini CUMA buat
// ngasih tau client LAIN yang lagi buka modul yang sama supaya mereka bisa
// update tampilannya tanpa perlu refresh.
// ============================================================================

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HTTPServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: "*" }, // dev-friendly; di production sebaiknya dibatasi ke origin app-nya aja
  });

  io.on("connection", (socket) => {
    console.log(`[socket] client connected: ${socket.id}`);
    socket.on("disconnect", () => {
      console.log(`[socket] client disconnected: ${socket.id}`);
    });
  });

  return io;
}

// Nama resource dipakai konsisten sebagai nama "room"/event prefix, biar
// frontend gampang tau data jenis apa yang berubah tanpa perlu parsing.
export type ResourceName =
  | "employee"
  | "manpower"
  | "attendance"
  | "attendance-log"
  | "warning-letter"
  | "sanction"
  | "invoice"
  | "paklaring"
  | "fit-to-work"
  | "role-history"
  | "project-placement"
  | "salary-history"
  | "kpi"
  | "insurance"
  | "recruitment"
  | "rate-history"
  | "project-meta"
  | "reference-list"
  | "quotation"
  | "rbac"
  | "certification";

export type ChangeAction = "created" | "updated" | "deleted";

// Dipanggil dari controller SETELAH operasi database sukses (create/update/
// delete) - bukan pengganti response HTTP, cuma broadcast tambahan ke client
// LAIN yang lagi connect.
//
// PENTING: kalau `req` dikirim, event ini TIDAK dikirim balik ke client yang
// bikin perubahan itu sendiri (dikenali lewat header X-Socket-Id). Soalnya
// client itu udah update tampilannya sendiri secara optimistis - kalau dikirimi
// event lagi, state-nya di-set ulang dan komponennya remount, yang bikin
// tampilan keliatan "glitch/refresh sendiri" tiap kali nambah data.
export function broadcastChange(resource: ResourceName, action: ChangeAction, data: any, req?: { headers: Record<string, any> }) {
  if (!io) return; // socket belum siap (mis. lagi testing tanpa initSocket) - aman diabaikan
  const senderSocketId = req?.headers?.['x-socket-id'] as string | undefined;
  if (senderSocketId) {
    io.except(senderSocketId).emit(`${resource}:${action}`, data);
  } else {
    io.emit(`${resource}:${action}`, data);
  }
}