# Compile le croquis ESP32 pour le simulateur Wokwi (VS Code).
# Usage : .\wokwi\build.ps1   (depuis la racine du projet)
$ErrorActionPreference = "Stop"
$cli = Get-Command arduino-cli -ErrorAction SilentlyContinue
$cli = if ($cli) { $cli.Source } else { "$env:LOCALAPPDATA\arduino-cli\arduino-cli.exe" }
if (-not (Test-Path $cli)) { throw "arduino-cli introuvable ($cli)" }

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
& $cli compile --fqbn esp32:esp32:esp32 --output-dir "$here\build" "$here\sketch"
if ($LASTEXITCODE -ne 0) { throw "Compilation échouée" }
Write-Host "Firmware pret : $here\build\sketch.ino.merged.bin"
