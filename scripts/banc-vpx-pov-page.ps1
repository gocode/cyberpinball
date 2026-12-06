# Banc de la page Point Of View du VPX corrigé (série 21), entièrement sur le bureau caché : VPX y ouvre sa fenêtre,
# que personne ne voit, et rien ne prend le focus.
#   powershell -File scripts\banc-vpx-pov-page.ps1 -Vpx <dossier de VPX 10.8.1-5436> [-Exe <VPX corrigé>] [-Touche F24]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [string]$Exe,
  [string]$Touche
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
Assert-Compile
$env:CYBERPINBALL_BANC_POV_PAGE_HIDDEN = '1'
$argsNode = @("$PSScriptRoot\banc-vpx-pov-page.mjs", '--vpx', $Vpx)
if ($Exe) { $argsNode += @('--exe', $Exe) }
if ($Touche) { $argsNode += @('--touche', $Touche) }
& node @argsNode
exit $LASTEXITCODE
