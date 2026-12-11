# Installe réellement l'application sur la machine de CI et vérifie le résultat.
# Ne pas lancer sur un poste qui contient de vraies données.
$ErrorActionPreference = "Stop"
if (-not $env:CI) { throw "Réservé à la CI." }

$installateur = (Get-ChildItem installateur\*.exe | Select-Object -First 1).FullName
$raccourci = Join-Path ([Environment]::GetFolderPath("Desktop")) "Appli Patients.lnk"
$donnees = Join-Path $env:APPDATA "Appli Patients\donnees"

function Installer { Start-Process $installateur -ArgumentList "/S" -Wait }

Installer
if (-not (Test-Path $raccourci)) { throw "Pas d'icône sur le bureau." }
$application = (New-Object -ComObject WScript.Shell).CreateShortcut($raccourci).TargetPath

# L'application installée démarre et crée sa base.
$processus = Start-Process $application -PassThru
$limite = (Get-Date).AddSeconds(60)
while (-not (Test-Path "$donnees\cabinet.db")) {
  if ((Get-Date) -gt $limite) { throw "L'application installée n'a pas créé sa base." }
  Start-Sleep -Seconds 1
}
Start-Sleep -Seconds 3
Stop-Process -Id $processus.Id -Force
Start-Sleep -Seconds 3

# Réinstaller par-dessus ne touche pas aux données.
Set-Content "$donnees\temoin.txt" "à conserver"
$avant = (Get-FileHash "$donnees\cabinet.db").Hash
Installer
if (-not (Test-Path "$donnees\temoin.txt")) { throw "La réinstallation a effacé des données." }
if ((Get-FileHash "$donnees\cabinet.db").Hash -ne $avant) { throw "La réinstallation a modifié la base." }

Write-Host "Installation vérifiée : icône, démarrage, données conservées."
