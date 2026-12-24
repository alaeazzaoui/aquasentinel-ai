# Compile le croquis ESP32 pour le simulateur Wokwi (VS Code).
# Usage : .\wokwi\build.ps1   (depuis la racine du projet)
$ErrorActionPreference = "Stop"
$cli = Get-Command arduino-cli -ErrorAction SilentlyContinue
$cli = if ($cli) { $cli.Source } else { "$env:LOCALAPPDATA\arduino-cli\arduino-cli.exe" }
if (-not (Test-Path $cli)) { throw "arduino-cli introuvable ($cli)" }

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
& $cli compile --fqbn esp32:esp32:esp32 --output-dir "$here\build" "$here\sketch"
if ($LASTEXITCODE -ne 0) { throw "Compilation échouée" }
# Le core 2.0.x ne produit pas d'image fusionnée : on l'assemble avec esptool (attendu par Wokwi)
$pkg = "$env:LOCALAPPDATA\Arduino15\packages\esp32"
$esptool = Get-ChildItem "$pkg\tools\esptool_py" -Recurse -Filter esptool.exe | Select-Object -First 1
$bootApp0 = Get-ChildItem "$pkg\hardware\esp32" -Recurse -Filter boot_app0.bin | Select-Object -First 1
$b = "$here\build"
& $esptool.FullName --chip esp32 merge_bin -o "$b\sketch.ino.merged.bin" --flash_mode dio `
  --flash_freq 40m --flash_size 4MB 0x1000 "$b\sketch.ino.bootloader.bin" `
  0x8000 "$b\sketch.ino.partitions.bin" 0xe000 $bootApp0.FullName 0x10000 "$b\sketch.ino.bin"
if ($LASTEXITCODE -ne 0) { throw "Fusion du firmware échouée" }
Write-Host "Firmware pret : $here\build\sketch.ino.merged.bin"
