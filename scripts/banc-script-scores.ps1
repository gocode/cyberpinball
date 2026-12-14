# Banc du score des tables sans ROM (scripts\banc-script-scores.mjs), sur le bureau caché : VPX y ouvre ses fenêtres,
# que personne ne voit, et rien ne prend le focus.
#   & scripts\banc-script-scores.ps1 -Vpx <dossier de VPX 10.8.1-5436> [-Table <a.vpx>,<b.vpx>] [-Minuterie <nom>] [-Garder]
# (depuis PowerShell : avec powershell -File, une liste de tables n'arrive pas en tableau.)
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [string[]]$Table = @(),
  [string]$Minuterie,
  [switch]$Garder
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
$argsNode = @("$PSScriptRoot\banc-script-scores.mjs", '--vpx', $Vpx)
foreach ($t in $Table) { $argsNode += @('--table', $t) }
if ($Minuterie) { $argsNode += @('--minuterie', $Minuterie) }
if ($Garder) { $argsNode += '--garder' }
& node @argsNode
exit $LASTEXITCODE
