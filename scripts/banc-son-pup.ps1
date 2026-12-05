# Banc du volume du PuP-Pack réglé en direct (scripts\banc-son-pup.mjs), sur le bureau caché : VPX y ouvre ses
# fenêtres, que personne ne voit, et son audio va dans un fichier, jamais sur les haut-parleurs.
#   powershell -File scripts\banc-son-pup.ps1 -Vpx <dossier de VPX 10.8.1> -Table <fichier.vpx> [-Phase 10000]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [Parameter(Mandatory = $true)][string]$Table,
  [string]$Phase
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
Assert-Compile
$argsNode = @("$PSScriptRoot\banc-son-pup.mjs", '--vpx', $Vpx, '--table', $Table)
if ($Phase) { $argsNode += @('--phase', $Phase) }
& node @argsNode
exit $LASTEXITCODE
