import { Server as SocketIOServer } from "socket.io";
import type { Server as HTTPServer } from "http";
import { verifyUserToken } from "../middleware/authMiddleware";
import { env } from "./env";
import {
  ROLES,
  canReadResource,
  canSeeFinance,
  moduleAccess,
  projectsOfEmployee,
  scopeFor,
  scopeKindForRole,
  stripFinance,
  type Resource,
} from "./access";

// ============================================================================
// Socket.IO - cuma buat ngasih tau client LAIN bahwa ada data berubah (REST
// API tetap sumber kebenaran).
//
// Siapa dapat event apa mengikuti aturan yang SAMA dengan REST API
// (lib/access.ts):
//   - socket dimasukkan ke room sesuai peran/proyek/dirinya saat konek;
//   - event cuma dikirim ke room yang berhak, dengan kolom gaji/budget
//     dikosongkan untuk peran tanpa modul keuangan.
// Room:
//   role:<peran>   - peran ber-cakupan "semua" (Super Admin/Admin/HR)
//   proj:<proyek>  - Project Manager yang memegang proyek itu
//   emp:<EMP-ID>   - Staff, data dirinya sendiri
//   nik:<NIK>      - Staff, data dirinya yang cuma tercatat per NIK (paklaring)
//   user:<id>      - semua koneksi milik satu akun (buat diputus paksa)
//   known:<peran>  - semua koneksi per peran (event yang nggak sensitif)
// ============================================================================

let io: SocketIOServer | null = null;

// Batas event yang dikirim CLIENT (saat ini client memang nggak mengirim
// event apa pun - semua penulisan lewat REST). Kalau ada yang membanjiri,
// koneksinya diputus.
const SOCKET_EVENT_LIMIT = 30;
const SOCKET_EVENT_WINDOW_MS = 10_000;

export function initSocket(httpServer: HTTPServer): SocketIOServer {
  // CORS: default hanya origin yang sama. Origin lain harus didaftarkan di
  // ALLOWED_ORIGINS (.env). Tidak pernah "*".
  io = new SocketIOServer(httpServer, {
    ...(env.ALLOWED_ORIGINS.length > 0 ? { cors: { origin: env.ALLOWED_ORIGINS, credentials: true } } : {}),
    maxHttpBufferSize: 100_000, // pesan dari client maks 100 KB
  });

  // WAJIB login: token dicek saat handshake.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== "string" || !token) return next(new Error("unauthorized"));
      const user = await verifyUserToken(token);
      if (!user) return next(new Error("unauthorized"));
      socket.data.userId = user.id;
      socket.data.role = user.role;

      const rooms = [`user:${user.id}`, `known:${user.role}`];
      const scope = await scopeFor(user);
      if (scope.kind === "all") rooms.push(`role:${user.role}`);
      if (scope.kind === "projects") rooms.push(...scope.projects.map((p) => `proj:${p}`));
      if (scope.kind === "self") {
        if (scope.employeeId) rooms.push(`emp:${scope.employeeId}`);
        if (scope.nik) rooms.push(`nik:${scope.nik}`);
      }
      socket.data.rooms = rooms;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(socket.data.rooms || []);

    let count = 0;
    let windowStart = Date.now();
    socket.use((_packet, next) => {
      const now = Date.now();
      if (now - windowStart > SOCKET_EVENT_WINDOW_MS) {
        windowStart = now;
        count = 0;
      }
      count += 1;
      if (count > SOCKET_EVENT_LIMIT) {
        socket.disconnect(true);
        return;
      }
      next();
    });
  });

  return io;
}

// Putus paksa semua koneksi realtime satu akun (logout-semua, ganti password,
// dinonaktifkan, ganti role/proyek). Client akan konek ulang dengan token
// baru - dan masuk room yang sesuai hak terbarunya.
export function disconnectUserSockets(userId: string) {
  io?.in(`user:${userId}`).disconnectSockets(true);
}

export type ResourceName = Resource;
export type ChangeAction = "created" | "updated" | "deleted";

// Data tanpa orang/proyek (aman dikirim ke semua yang punya modulnya).
const GLOBAL_RESOURCES: Resource[] = ["reference-list", "rbac", "kpi", "invoice", "quotation"];

// Dipanggil controller SETELAH operasi database sukses. Event TIDAK dikirim
// balik ke client pembuat perubahan (dikenali lewat header X-Socket-Id) -
// client itu sudah update tampilannya sendiri.
export function broadcastChange(
  resource: ResourceName,
  action: ChangeAction,
  data: any,
  req?: { headers: Record<string, any> }
) {
  if (!io) return;
  const sender = typeof req?.headers?.["x-socket-id"] === "string" ? (req!.headers["x-socket-id"] as string) : undefined;
  deliver(resource, action, data, sender).catch((err) => console.error("[socket] broadcast gagal:", err));
}

async function deliver(resource: Resource, action: ChangeAction, data: any, sender?: string) {
  const server = io;
  if (!server) return;
  const event = `${resource}:${action}`;
  const isGlobal = GLOBAL_RESOURCES.includes(resource) || resource === "project-meta" && action === "deleted";
  // Event "deleted" yang cuma berisi id nggak membocorkan isi data.
  const idOnly = action === "deleted" && data && typeof data === "object" && !("employeeId" in data) && !("project" in data);

  let employeeProjects: string[] | null = null;
  const projectsForData = async (): Promise<string[]> => {
    if (resource === "project-meta") return data?.projectName ? [data.projectName] : [];
    if (typeof data?.project === "string" && data.project) return [data.project];
    if (typeof data?.employeeId === "string" && data.employeeId) {
      employeeProjects ??= await projectsOfEmployee(data.employeeId);
      return employeeProjects;
    }
    return [];
  };

  for (const role of ROLES) {
    const access = await moduleAccess(role);
    if (!canReadResource(access, resource)) continue;
    const payload = stripFinance(resource, data, canSeeFinance(access));
    const kind = scopeKindForRole(role);

    let rooms: string[] = [];
    if (kind === "all") rooms = [`role:${role}`];
    else if (isGlobal || idOnly) rooms = [`known:${role}`];
    else if (kind === "projects") rooms = (await projectsForData()).map((p) => `proj:${p}`);
    else if (kind === "self") {
      if (resource === "project-meta") {
        // Staff cuma tahu meta proyek tempat dia bekerja - dikirim lewat
        // room proyek nggak ada untuk staff, jadi cukup minta refresh.
        continue;
      }
      if (typeof data?.employeeId === "string" && data.employeeId) rooms = [`emp:${data.employeeId}`];
      else if (resource === "paklaring" && typeof data?.nik === "string" && data.nik) rooms = [`nik:${data.nik}`];
    }
    if (rooms.length === 0) continue;

    // Room proj:/emp:/nik: cuma diisi socket peran PM/Staff, jadi aman.
    let target = server.to(rooms);
    if (sender) target = target.except(sender);
    target.emit(event, payload);
  }
}
