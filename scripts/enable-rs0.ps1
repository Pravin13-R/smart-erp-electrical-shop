# Enables single-node replica set (rs0) on the local Windows MongoDB service.
# Safe: keeps all existing data in C:\data\db intact.
# Must run as Administrator.

$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)

if (-not $isAdmin) {
  Write-Host "ERROR: Please run this script in PowerShell as Administrator." -ForegroundColor Red
  exit 1
}

$serviceKey = "HKLM:\SYSTEM\CurrentControlSet\Services\MongoDB"
$currentPath = (Get-ItemProperty -Path $serviceKey -Name ImagePath).ImagePath
Write-Host "Current MongoDB ImagePath: $currentPath"

if ($currentPath -notmatch '--replSet\s+rs0') {
  Write-Host "Stopping MongoDB service..."
  Stop-Service -Name MongoDB -Force

  $newPath = $currentPath -replace '--service', '--replSet rs0 --service'
  Set-ItemProperty -Path $serviceKey -Name ImagePath -Value $newPath
  Write-Host "Updated MongoDB ImagePath: $newPath"

  Write-Host "Starting MongoDB service..."
  Start-Service -Name MongoDB
  Start-Sleep -Seconds 3
} else {
  Write-Host "MongoDB service already has --replSet rs0."
  $svc = Get-Service -Name MongoDB
  if ($svc.Status -ne 'Running') {
    Start-Service -Name MongoDB
    Start-Sleep -Seconds 3
  }
}

Write-Host "Initializing replica set rs0..."
mongosh "mongodb://127.0.0.1:27017/admin" --eval "try { rs.status().set } catch (e) { rs.initiate({_id: 'rs0', members: [{_id: 0, host: '127.0.0.1:27017'}]}) }"
Start-Sleep -Seconds 2

$status = mongosh "mongodb://127.0.0.1:27017/smart_erp?replicaSet=rs0" --eval "rs.status().set" --quiet
Write-Host "Active replica set: $status" -ForegroundColor Green
