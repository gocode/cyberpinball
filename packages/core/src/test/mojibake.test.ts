// Accents doublement encodés de vpinball.log : réparés à la lecture, un texte correct jamais touché.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairMojibake } from '../mojibake';
import { scriptRuntimeFinding } from '../scriptdiagnosis';
import { vpxScriptError } from '../vpxfailure';

/** Ce que VPX écrit : l'UTF-8 du texte, relu en cp1252 puis réécrit. */
const broken = (text: string) => new TextDecoder('windows-1252').decode(Buffer.from(text, 'utf8'));

test('accents : les messages de VBScript retrouvent leurs lettres', () => {
  for (const text of ['Cet objet ne gère pas cette propriété', 'Classe non enregistrée', 'Variable non définie', 'Types incompatibles à la ligne', 'L’objet est requis : œuvre', 'Não é possível', 'Überlauf'])
    assert.equal(repairMojibake(broken(text)), text, text);
});

test('accents : un texte déjà correct reste tel quel', () => {
  for (const text of ['Cet objet ne gère pas cette propriété', 'Âge, âme, château « à » côté', 'NÃO É POSSÍVEL', 'SÃO PAULO', 'plain ASCII', 'Åse — 5 €', 'IRMÃ”', ''])
    assert.equal(repairMojibake(text), text, text);
});

test('accents : une capitale abîmée au milieu d’un mot est réparée', () => {
  assert.equal(repairMojibake(broken('CÔTÉ')), 'CÔTÉ');
});

test('accents : une ligne mêlant accents sains et abîmés', () => {
  assert.equal(repairMojibake(`Table « Démo » : ${broken('propriété')}`), 'Table « Démo » : propriété');
});

test('accents : l’erreur de script et son constat sont lisibles', () => {
  const line = `ERROR [Player::OnScriptError@1235] Runtime error on line 12, col 1: ${broken('Classe non enregistrée')}`;
  assert.match(vpxScriptError([line])!.message, /Classe non enregistrée/);
  const log = ['INFO LoadGameFromFilename C:/Tables/Demo/Demo.vpx', 'INFO Starting script', line].join('\n');
  assert.match(scriptRuntimeFinding('C:/Tables/Demo/Demo.vpx', log)!.detail, /Classe non enregistrée/);
});
