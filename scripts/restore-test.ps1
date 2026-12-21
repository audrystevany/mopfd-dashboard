<#
.SYNOPSIS
  Tes pemulihan: restore file backup (.dump) ke database PERCOBAAN, lalu
  tampilkan jumlah baris tabel-tabel utama untuk dicek.

.DESCRIPTION
  Dipakai untuk memastikan backup BENAR-BENAR bisa dipulihkan (lakukan rutin,
  mis. sebulan sekali). Sebaiknya dijalankan di komputer LAIN, bukan di server
  production.

  Pengaman:
  - Nama database tujuan WAJIB mengandung "test" atau "restore", dan tidak boleh
    "mopfd_dashboard" (database production).
  - Kalau database tujuan sudah ada, script berhenti - kecuali pakai -DropExisting
    (database percobaan itu akan DIHAPUS lalu dibuat ulang).

  Password akun admin database dibaca dari pgpass (%APPDATA%\postgresql\pgpass.conf),
  PGPASSFILE, atau PGPASSWORD - tidak ditulis di script ini. Akun yang dipakai
  harus punya hak CREATEDB (mis. postgres di komputer percobaan).

.EXAMPLE
  .\scripts\restore-test.ps1 -BackupFile "\\NAS-KANTOR\backup\mopfd\daily\mopfd_2026-12-18_0100.dump"

.EXAMPLE
  .\scripts\restore-test.ps1 -BackupFile ".\mopfd_2026-12-18_0100.dump" -TestDatabase mopfd_restore_test -DropExisting
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$TestDatabase = "mopfd_restore_test",
  [string]$PgBin = "C:\Program Files\PostgreSQL\18\bin",
  [string]$DbHost = "localhost",
  [int]$Port = 5432,
  [string]$AdminUser = "postgres",
  [switch]$DropExisting
)

$ErrorActionPreference = "Stop"
$psql = Join-Path $PgBin "psql.exe"
$pgRestore = Join-Path $PgBin "pg_restore.exe"
$createdb = Join-Path $PgBin "createdb.exe"
$dropdb = Join-Path $PgBin "dropdb.exe"

if ($TestDatabase -notmatch "test|restore" -or $TestDatabase -eq "mopfd_dashboard") {
  throw "DITOLAK: nama database tujuan harus mengandung 'test' atau 'restore' dan bukan 'mopfd_dashboard'."
}
if (-not (Test-Path -LiteralPath $BackupFile)) { throw "File backup tidak ditemukan: $BackupFile" }

& $pgRestore --list $BackupFile | Out-Null
if ($LASTEXITCODE -ne 0) { throw "File backup rusak / bukan format pg_dump -Fc: $BackupFile" }

$exists = & $psql -h $DbHost -p $Port -U $AdminUser -d postgres -w -tAX -c "SELECT 1 FROM pg_database WHERE datname = '$TestDatabase'"
if ($LASTEXITCODE -ne 0) { throw "Tidak bisa konek ke PostgreSQL sebagai $AdminUser (cek pgpass)." }
if ($exists -eq "1") {
  if (-not $DropExisting) { throw "Database '$TestDatabase' sudah ada. Pakai -DropExisting untuk menghapus & membuat ulang database percobaan itu." }
  & $dropdb -h $DbHost -p $Port -U $AdminUser -w $TestDatabase
  if ($LASTEXITCODE -ne 0) { throw "Gagal menghapus database percobaan '$TestDatabase'." }
}

& $createdb -h $DbHost -p $Port -U $AdminUser -w $TestDatabase
if ($LASTEXITCODE -ne 0) { throw "Gagal membuat database percobaan '$TestDatabase'." }

# --no-owner / --no-privileges: akun mopfd_* production tidak perlu ada di
# komputer percobaan.
Write-Host "Restore $BackupFile -> $TestDatabase ..."
& $pgRestore -h $DbHost -p $Port -U $AdminUser -w -d $TestDatabase --no-owner --no-privileges --exit-on-error $BackupFile
if ($LASTEXITCODE -ne 0) { throw "pg_restore gagal (exit code $LASTEXITCODE)." }

$sql = @"
SELECT 'Karyawan' AS tabel, count(*) FROM "Employee"
UNION ALL SELECT 'Manpower', count(*) FROM "Manpower"
UNION ALL SELECT 'Absensi', count(*) FROM "AttendanceRecord"
UNION ALL SELECT 'Riwayat Gaji', count(*) FROM "SalaryHistoryEntry"
UNION ALL SELECT 'Riwayat Rate', count(*) FROM "RateHistoryEntry"
UNION ALL SELECT 'Sanksi', count(*) FROM "Sanction"
UNION ALL SELECT 'Akun User', count(*) FROM "User"
UNION ALL SELECT 'Migrasi Prisma', count(*) FROM "_prisma_migrations";
"@
Write-Host "`nJumlah baris di database percobaan:"
& $psql -h $DbHost -p $Port -U $AdminUser -w -d $TestDatabase -X -c $sql
Write-Host "Selesai. Bandingkan angka di atas dengan data di aplikasi. Hapus database percobaan kalau sudah tidak dipakai:"
Write-Host "  & `"$dropdb`" -h $DbHost -p $Port -U $AdminUser $TestDatabase"
