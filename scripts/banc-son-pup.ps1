# Banc du volume du PuP-Pack, de la ROM (-Source rom) ou d'AltSound (-Source altsound) réglé en direct (scripts\banc-son-pup.mjs), sur le bureau caché : VPX y ouvre ses
# fenêtres, que personne ne voit, et son audio va dans un fichier, jamais sur les haut-parleurs.
#   powershell -File scripts\banc-son-pup.ps1 -Vpx <dossier de VPX 10.8.1> -Table <fichier.vpx> [-Source pup|rom|altsound] [-Phase 10000] [-Lancement 200]
param(
  [Parameter(Mandatory = $true)][string]$Vpx,
  [Parameter(Mandatory = $true)][string]$Table,
  [string]$Source,
  [string]$Phase,
  [string]$Lancement
)
. "$PSScriptRoot\bureau-cache.ps1"
if (Enter-BureauCache $PSCommandPath $PSBoundParameters) { exit $LASTEXITCODE }
Assert-Compile
$argsNode = @("$PSScriptRoot\banc-son-pup.mjs", '--vpx', $Vpx, '--table', $Table)
if ($Source) { $argsNode += @('--source', $Source) }
if ($Phase) { $argsNode += @('--phase', $Phase) }
if ($Lancement) { $argsNode += @('--lancement', $Lancement) }
& node @argsNode
exit $LASTEXITCODE
