# PowerShell script to backup PostgreSQL database from Railway
# Usage: .\backup-database.ps1

$env:PGPASSWORD = "uMvrPxUmNOQxrPQXHDLCtavwHyjYWvLP"
$dbHost = "metro.proxy.rlwy.net"
$dbPort = "42650"
$dbUser = "postgres"
$dbName = "railway"

# Create backup directory if it doesn't exist
$backupDir = "backups"
if (-not (Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir
}

# Generate backup filename with timestamp
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = "$backupDir\railway_backup_$timestamp.sql"

Write-Host "Starting database backup..." -ForegroundColor Green
Write-Host "Host: $dbHost" -ForegroundColor Yellow
Write-Host "Database: $dbName" -ForegroundColor Yellow
Write-Host "Backup file: $backupFile" -ForegroundColor Yellow

# Run pg_dump
try {
    pg_dump -h $dbHost -p $dbPort -U $dbUser -d $dbName -F c -f $backupFile
    
    if ($LASTEXITCODE -eq 0) {
        $fileSize = (Get-Item $backupFile).Length / 1MB
        Write-Host "`nBackup completed successfully!" -ForegroundColor Green
        Write-Host "Backup file: $backupFile" -ForegroundColor Cyan
        Write-Host "File size: $([math]::Round($fileSize, 2)) MB" -ForegroundColor Cyan
    } else {
        Write-Host "`nBackup failed with exit code: $LASTEXITCODE" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "`nError during backup: $_" -ForegroundColor Red
    exit 1
} finally {
    $env:PGPASSWORD = $null
}

