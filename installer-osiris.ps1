# Installe Osiris sur Windows (via WSL 2). Dans PowerShell (administrateur la première fois) :
#   irm https://raw.githubusercontent.com/Aodrenlp/osiris/main/installer-osiris.ps1 | iex
$ErrorActionPreference = "Stop"
$env:HM_BRANCH = if ($env:HM_BRANCH) { $env:HM_BRANCH } else { "main" }
$raw = "https://raw.githubusercontent.com/Aodrenlp/osiris/$($env:HM_BRANCH)"
$script = (Invoke-WebRequest -UseBasicParsing "$raw/install.ps1").Content
$script = $script.Replace("makushingu/harness-maxxing", "Aodrenlp/osiris")
Invoke-Expression $script
