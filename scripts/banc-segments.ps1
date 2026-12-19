# Banc du relevé des afficheurs à segments (scripts\banc-segments.mjs), sur le bureau caché : VPX y ouvre ses fenêtres,
# que personne ne voit, et rien ne prend le focus.
#   & scripts\banc-segments.ps1 -Vpx <dossier de VPX 10.8.1-5436> -Table <table.vpx> [-Roms <dossier des ROM>] [-Duree 60000] [-Garder]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [string]$Table,
  [string]$Jeu,
  [string]$Interrupteurs,
  [string]$Roms,
  [int]$Duree = 60000,
  [switch]$Garder,
  [switch]$Brut
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
$argsNode = @("$PSScriptRoot\banc-segments.mjs", '--vpx', $Vpx, '--duree', $Duree)
if ($Table) { $argsNode += @('--table', $Table) }
if ($Jeu) { $argsNode += @('--jeu', $Jeu) }
if ($Interrupteurs) { $argsNode += @('--interrupteurs', $Interrupteurs) }
if ($Roms) { $argsNode += @('--roms', $Roms) }
if ($Garder) { $argsNode += '--garder' }
if ($Brut) { $argsNode += '--brut' }
& node @argsNode
exit $LASTEXITCODE
