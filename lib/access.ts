import type { Request, Response, NextFunction } from "express";
import { prisma } from "./prisma";
import { effectiveAccess, ROLES, type Role } from "../src/lib/rbacMatrix";

// ============================================================================
// Hak BACA data per peran.
//
//   1. Modul: peran harus punya minimal satu modul (matriks Konfigurator RBAC,
//      dibatasi HARD_DENY di src/lib/rbacMatrix.ts) yang memakai data itu.
//   2. Cakupan (scope) - disaring LANGSUNG di query Prisma:
//        Super Admin, Admin, HR & Payroll Mgr -> semua data
//        Project Manager  -> hanya proyek yang ditugaskan (tabel UserProject)
//        Manpower / Staff -> hanya data dirinya (User.employeeId)
//   3. Kolom gaji/rate/budget dikosongkan untuk peran tanpa modul keuangan.
//
// Hak TULIS tetap: hanya Super Admin & Admin (requireRole di routes).
// ============================================================================

export type Resource =
  | "employee" | "manpower" | "attendance" | "attendance-log" | "warning-letter" | "sanction"
  | "invoice" | "paklaring" | "fit-to-work" | "role-history" | "project-placement"
  | "salary-history" | "kpi" | "insurance" | "recruitment" | "rate-history" | "project-meta"
  | "reference-list" | "quotation" | "rbac" | "certification";

// Data ini boleh dibaca kalau peran punya SALAH SATU modul berikut.
// [] = cukup login (data referensi yang nggak sensitif).
export const RESOURCE_MODULES: Record<Resource, string[]> = {
  "employee":          ["m16", "m11", "m14", "m1", "m9"],
  "manpower":          ["m11", "m16", "m14", "m1", "m9"],
  "attendance":        ["m1", "m9", "m3"],
  "attendance-log":    ["m1"],
  "warning-letter":    ["m12"],
  "sanction":          ["m12"],
  "invoice":           ["m7"],
  "quotation":         ["m7"],
  "paklaring":         ["m15"],
  "fit-to-work":       ["m6"],
  "insurance":         ["m6"],
  "salary-history":    ["m3", "m5"],
  "rate-history":      ["m3", "m5"],
  "kpi":               ["m2"],
  "recruitment":       ["m8"],
  "certification":     ["m16", "m11", "m14"],
  "role-history":      ["m16", "m11", "m14"],
  "project-placement": ["m16", "m11", "m14", "m9"],
  "project-meta":      [],
  "reference-list":    [],
  "rbac":              [],
};

// ---------------------------------------------------------------------------
// Matriks RBAC tersimpan (cache 30 detik; dibuang saat Super Admin mengubah)
// ---------------------------------------------------------------------------
let rbacCache: Map<string, Record<string, boolean>> | null = null;
let rbacCacheAt = 0;

export function invalidateRbacCache() {
  rbacCache = null;
}

async function savedMatrix(): Promise<Map<string, Record<string, boolean>>> {
  if (!rbacCache || Date.now() - rbacCacheAt > 30_000) {
    const rows = await prisma.rbacSetting.findMany();
    rbacCache = new Map(rows.map((r) => [r.role, (r.access as Record<string, boolean>) || {}]));
    rbacCacheAt = Date.now();
  }
  return rbacCache;
}

export async function moduleAccess(role: string): Promise<Record<string, boolean>> {
  const saved = await savedMatrix();
  return effectiveAccess(role, saved.get(role));
}

export function canReadResource(access: Record<string, boolean>, resource: Resource): boolean {
  const mods = RESOURCE_MODULES[resource];
  if (mods.length === 0) return Object.keys(access).length > 0; // peran dikenal
  return mods.some((m) => access[m] === true);
}

// Boleh lihat angka gaji/rate/budget?
export function canSeeFinance(access: Record<string, boolean>): boolean {
  return access.m3 === true || access.m5 === true;
}

// ---------------------------------------------------------------------------
// Cakupan data
// ---------------------------------------------------------------------------
export type ScopeKind = "all" | "projects" | "self" | "none";

export function scopeKindForRole(role: string): ScopeKind {
  switch (role as Role) {
    case "Super Admin":
    case "Admin":
    case "HR & Payroll Mgr":
      return "all";
    case "Project Manager":
      return "projects";
    case "Manpower / Staff":
      return "self";
    default:
      return "none";
  }
}

export type Scope =
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "projects"; projects: string[]; employeeIds: string[] }
  | { kind: "self"; employeeId: string | null; nik: string | null; projects: string[] };

const uniq = (xs: (string | null | undefined)[]) =>
  [...new Set(xs.filter((x): x is string => typeof x === "string" && x.length > 0))];

// Proyek tempat seorang karyawan tercatat (data master, penempatan aktif,
// dan base data manpower).
export async function projectsOfEmployee(employeeId: string): Promise<string[]> {
  const [emp, mp, placements] = await Promise.all([
    prisma.employee.findUnique({ where: { employeeId }, select: { project: true } }),
    prisma.manpower.findUnique({ where: { employeeId }, select: { project: true } }),
    prisma.projectPlacementEntry.findMany({ where: { employeeId, isActive: true }, select: { project: true } }),
  ]);
  return uniq([emp?.project, mp?.project, ...placements.map((p) => p.project)]);
}

export async function employeesInProjects(projects: string[]): Promise<string[]> {
  if (projects.length === 0) return [];
  const [emps, mps, placements] = await Promise.all([
    prisma.employee.findMany({ where: { project: { in: projects } }, select: { employeeId: true } }),
    prisma.manpower.findMany({ where: { project: { in: projects } }, select: { employeeId: true } }),
    prisma.projectPlacementEntry.findMany({
      where: { project: { in: projects }, isActive: true },
      select: { employeeId: true },
    }),
  ]);
  return uniq([...emps, ...mps, ...placements].map((x) => x.employeeId));
}

export async function scopeFor(user: { id: string; role: string; employeeId?: string | null }): Promise<Scope> {
  const kind = scopeKindForRole(user.role);
  if (kind === "all") return { kind: "all" };
  if (kind === "projects") {
    const rows = await prisma.userProject.findMany({ where: { userId: user.id }, select: { projectName: true } });
    const projects = rows.map((r) => r.projectName);
    return { kind: "projects", projects, employeeIds: await employeesInProjects(projects) };
  }
  if (kind === "self") {
    const employeeId = user.employeeId || null;
    if (!employeeId) return { kind: "self", employeeId: null, nik: null, projects: [] };
    const emp = await prisma.employee.findUnique({ where: { employeeId }, select: { nik: true } });
    return { kind: "self", employeeId, nik: emp?.nik || null, projects: await projectsOfEmployee(employeeId) };
  }
  return { kind: "none" };
}

// Bikin filter Prisma `where` sesuai cakupan. Balikin null = user ini nggak
// boleh lihat baris apa pun (controller langsung kirim []).
//   person : nama kolom employeeId di tabel itu
//   project: nama kolom proyek (dipakai PM; data yang punya kolom proyek
//            disaring per PROYEK, bukan per orang)
//   nik    : kolom NIK (khusus tabel tanpa employeeId, mis. paklaring)
export function scopedWhere(
  scope: Scope,
  cols: { person?: string; project?: string; nik?: string }
): Record<string, any> | null {
  switch (scope.kind) {
    case "all":
      return {};
    case "projects":
      if (cols.project) return { [cols.project]: { in: scope.projects } };
      if (cols.person) return { [cols.person]: { in: scope.employeeIds } };
      return null;
    case "self":
      if (cols.person && scope.employeeId) return { [cols.person]: scope.employeeId };
      if (cols.nik && scope.nik) return { [cols.nik]: scope.nik };
      if (cols.project && !cols.person && !cols.nik) return { [cols.project]: { in: scope.projects } };
      return null;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Kolom keuangan yang dikosongkan untuk peran tanpa modul keuangan
// ---------------------------------------------------------------------------
const FINANCE_FIELDS: Partial<Record<Resource, Record<string, null | 0>>> = {
  // Employee: kolom nullable -> null
  employee: { basicSalary: null, dailyRate: null, standbyRate: null, overtimeRate: null, allowance: null },
  // Manpower: kolom wajib -> 0
  manpower: { dailyRate: 0, standbyRate: 0, basicSalary: 0, allowance: 0, overtimeRate: 0 },
  attendance: { dailyRate: null, standbyRate: null, overtimeRate: null },
  "project-meta": { budget: null },
};

export function stripFinance<T>(resource: Resource, data: T, finance: boolean): T {
  const fields = FINANCE_FIELDS[resource];
  if (finance || !fields || !data || typeof data !== "object") return data;
  const strip = (row: any) => {
    const copy = { ...row };
    for (const [k, v] of Object.entries(fields)) if (k in copy) copy[k] = v;
    return copy;
  };
  return (Array.isArray(data) ? data.map(strip) : strip(data)) as T;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
export interface ScopedRequest extends Request {
  user?: { id: string; email: string; name?: string | null; role: string; employeeId?: string | null };
  scope?: Scope;
  access?: Record<string, boolean>;
}

// Pasang SETELAH authenticateToken di setiap route GET data.
export function requireRead(resource: Resource) {
  return async (req: ScopedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const access = await moduleAccess(req.user.role);
      if (!canReadResource(access, resource)) {
        res.status(403).json({ error: "Forbidden: Anda tidak punya akses ke data ini" });
        return;
      }
      req.access = access;
      req.scope = await scopeFor(req.user);
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Helper buat controller: kirim hasil yang sudah disaring kolom keuangannya.
export function sendScoped(req: ScopedRequest, res: Response, resource: Resource, data: any) {
  res.json(stripFinance(resource, data, canSeeFinance(req.access || {})));
}

// Cakupan yang aman dipakai controller (kalau middleware lupa dipasang,
// default-nya TIDAK lihat apa-apa).
export function scopeOf(req: ScopedRequest): Scope {
  return req.scope || { kind: "none" };
}

export { ROLES };
