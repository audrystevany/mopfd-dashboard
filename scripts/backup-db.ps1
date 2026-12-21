<#
.SYNOPSIS
  Backup database MOPFD (pg_dump format custom) dan salin ke lokasi DI LUAR server.

.DESCRIPTION
  1. pg_dump -Fc dengan akun mopfd_backup (hanya-baca) ke folder staging lokal.
  2. Cek hasilnya: file tidak kosong & bisa dibaca pg_restore (--list).
  3. Salin ke tujuan (NAS / folder sinkron cloud / disk eksternal):
       <Destination>\daily\   - tiap hari, disimpan $KeepDaily terbaru
       <Destination>\weekly\  - tiap $WeeklyDay, disimpan $KeepWeekly terbaru
     lalu cocokkan hash SHA256 salinan dengan aslinya.
  4. Hapus backup lama HANYA kalau backup baru berhasil.
  5. Catat hasil (OK/GAGAL) ke $LogFile. Exit code 1 kalau gagal (kelihatan di Task Scheduler).

  PASSWORD TIDAK DITULIS DI SCRIPT INI. pg_dump membaca password dari:
    - file pgpass milik akun Windows yang menjalankan script:
        %APPDATA%\postgresql\pgpass.conf
      isi satu baris:  localhost:5432:mopfd_dashboard:mopfd_backup:PASSWORD
      (atur supaya hanya akun itu yang bisa membaca file tersebut), atau
    - variabel lingkungan PGPASSFILE (lokasi pgpass lain), atau PGPASSWORD.

  PENTING soal ransomware: kalau tujuan backup selalu bisa DITULIS oleh server,
  ransomware di server juga bisa mengenkripsinya. Pakai tujuan yang punya
  snapshot/versioning (NAS dengan snapshot, Google Drive/OneDrive dengan riwayat
  versi), atau disk eksternal yang dicabut setelah backup.

.EXAMPLE
  .\scripts\backup-db.ps1 -Destination "\\NAS-KANTOR\backup\mopfd"

.EXAMPLE
  Daftarkan di Task Scheduler (jalan tiap malam jam 01.00) - PowerShell Admin:

  $cred = Get-Credential -Message "Akun Windows yang menjalankan backup (punya akses ke NAS)"
  $action = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument '-NoProfile -ExecutionPolicy Bypass -File "D:\apps\mopfd-dashboard\scripts\backup-db.ps1" -Destination "\\NAS-KANTOR\backup\mopfd"'
  $trigger = New-ScheduledTaskTrigger -Daily -At 1:00am
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
  Register-ScheduledTask -TaskName "MOPFD Backup Database" -Action $action -Trigger $trigger -Settings $settings `
    -User $cred.UserName -Password $cred.GetNetworkCredential().Password -RunLevel Limited
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Destination,                                   # NAS / folder sinkron cloud / disk eksternal
  [string]$PgBin = "C:\Program Files\PostgreSQL\18\bin",
  [string]$DbHost = "localhost",
  [int]$Port = 5432,
  [string]$Database = "mopfd_dashboard",
  [string]$User = "mopfd_backup",
  [string]$StagingDir = "C:\mopfd-backup\staging",       # tempat sementara di server, cuma simpan 2 terbaru
  [int]$KeepDaily = 7,
  [int]$KeepWeekly = 4,
  [ValidateSet("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")]
  [string]$WeeklyDay = "Sunday",
  [string]$LogFile = "C:\mopfd-backup\backup.log"
)

$ErrorActionPreference = "Stop"

function Write-Log([string]$Status, [string]$Message) {
  $line = "{0} [{1}] {2}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Status, $Message
  $dir = Split-Path -Parent $LogFile
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  Add-Content -Path $LogFile -Value $line -Encoding UTF8
  Write-Host $line
}

# Simpan $Keep file backup terbaru di $Folder, hapus sisanya.
function Remove-OldBackups([string]$Folder, [int]$Keep) {
  if (-not (Test-Path $Folder)) { return }
  $old = Get-ChildItem -Path $Folder -Filter "mopfd_*.dump" -File | Sort-Object Name -Descending | Select-Object -Skip $Keep
  foreach ($f in $old) {
    Remove-Item -LiteralPath $f.FullName -Force
    Write-Log "INFO" "Hapus backup lama: $($f.FullName)"
  }
}

function Copy-Verified([string]$Source, [string]$Folder, [string]$Hash) {
  if (-not (Test-Path $Folder)) { New-Item -ItemType Directory -Path $Folder -Force | Out-Null }
  $target = Join-Path $Folder (Split-Path -Leaf $Source)
  Copy-Item -LiteralPath $Source -Destination $target -Force
  $copyHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
  if ($copyHash -ne $Hash) { throw "Hash salinan tidak cocok: $target" }
  return $target
}

try {
  $pgDump = Join-Path $PgBin "pg_dump.exe"
  $pgRestore = Join-Path $PgBin "pg_restore.exe"
  if (-not (Test-Path $pgDump)) { throw "pg_dump tidak ditemukan di $PgBin" }

  # Pastikan ada sumber password (tanpa menampilkan isinya).
  $defaultPgpass = Join-Path $env:APPDATA "postgresql\pgpass.conf"
  if (-not $env:PGPASSWORD -and -not ($env:PGPASSFILE -and (Test-Path $env:PGPASSFILE)) -and -not (Test-Path $defaultPgpass)) {
    throw "Password database tidak ditemukan. Buat $defaultPgpass (lihat keterangan di atas script) atau set PGPASSFILE/PGPASSWORD."
  }

  if (-not (Test-Path $Destination)) { throw "Tujuan backup tidak bisa diakses: $Destination" }
  if (-not (Test-Path $StagingDir)) { New-Item -ItemType Directory -Path $StagingDir -Force | Out-Null }

  $stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
  $file = Join-Path $StagingDir "mopfd_$stamp.dump"

  # 1. Backup. -w = jangan pernah minta password interaktif (gagal kalau tidak ada).
  & $pgDump -h $DbHost -p $Port -U $User -d $Database -Fc -w -f $file
  if ($LASTEXITCODE -ne 0) { throw "pg_dump gagal (exit code $LASTEXITCODE)" }
  $size = (Get-Item -LiteralPath $file).Length
  if ($size -le 0) { throw "File backup kosong: $file" }

  # 2. Cek file bisa dibaca pg_restore.
  & $pgRestore --list $file | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "File backup rusak / tidak bisa dibaca pg_restore: $file" }
  $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash

  # 3. Salin ke luar server.
  $daily = Copy-Verified $file (Join-Path $Destination "daily") $hash
  Write-Log "INFO" "Salin harian: $daily"
  $isWeekly = (Get-Date).DayOfWeek.ToString() -eq $WeeklyDay
  if ($isWeekly) {
    $weekly = Copy-Verified $file (Join-Path $Destination "weekly") $hash
    Write-Log "INFO" "Salin mingguan: $weekly"
  }

  # 4. Retensi - baru dijalankan setelah backup baru terbukti aman.
  Remove-OldBackups (Join-Path $Destination "daily") $KeepDaily
  Remove-OldBackups (Join-Path $Destination "weekly") $KeepWeekly
  Remove-OldBackups $StagingDir 2

  Write-Log "OK" ("Backup {0} berhasil ({1:N1} MB, SHA256 {2}){3}" -f $Database, ($size / 1MB), $hash.Substring(0, 12), $(if ($isWeekly) { ", termasuk mingguan" } else { "" }))
  exit 0
}
catch {
  Write-Log "GAGAL" $_.Exception.Message
  exit 1
}
