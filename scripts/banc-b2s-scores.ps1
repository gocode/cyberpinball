# Banc des scores du backglass sans ROM (scripts\banc-b2s-scores.mjs), sur le bureau caché : VPX y ouvre ses fenêtres,
# que personne ne voit, et rien ne prend le focus.
#   powershell -File scripts\banc-b2s-scores.ps1 -Vpx <dossier de VPX 10.8.1-5436> [-Sortie <dossier des images>] [-Garder]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [string]$Sortie,
  [switch]$Garder
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
$argsNode = @("$PSScriptRoot\banc-b2s-scores.mjs", '--vpx', $Vpx)
if ($Sortie) { $argsNode += @('--sortie', $Sortie) }
if ($Garder) { $argsNode += '--garder' }
& node @argsNode
exit $LASTEXITCODE
