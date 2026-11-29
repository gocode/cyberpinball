# Banc de l'écran DMD d'un PuP-Pack sur le DMD réel (scripts\banc-pup-dmd.mjs), sur le bureau caché : VPX y ouvre ses
# fenêtres, que personne ne voit, et rien ne prend le focus.
#   powershell -File scripts\banc-pup-dmd.ps1 -Vpx <dossier de VPX 10.8.1> -Table <fichier.vpx> [-Mode fenetre|sans|tous] [-Duree 20000]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [Parameter(Mandatory = $true)][string]$Table,
  [string]$Mode,
  [string]$Duree,
  [string]$Dmd,
  [string]$Racine,
  [string]$Cadrage
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
Assert-Compile
$argsNode = @("$PSScriptRoot\banc-pup-dmd.mjs", '--vpx', $Vpx, '--table', $Table)
if ($Mode) { $argsNode += @('--mode', $Mode) }
if ($Duree) { $argsNode += @('--duree', $Duree) }
if ($Dmd) { $argsNode += @('--dmd', $Dmd) }
if ($Racine) { $argsNode += @('--racine', $Racine) }
if ($Cadrage) { $argsNode += @('--cadrage', $Cadrage) }
& node @argsNode
exit $LASTEXITCODE
