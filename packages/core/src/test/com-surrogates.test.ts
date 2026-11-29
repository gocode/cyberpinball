// Substituts COM laissés par une partie (borne réelle, 29/11/2026) : le DllHost 32 bits de VPinSPA
// survivait à VPX, continuait le son de Ghostbusters et figeait chaque partie suivante au chargement.
// Invariants : seul un DllHost qui héberge un contrôleur de table est arrêté ; tout autre DllHost, ou
// un processus qui cite la même classe sans être un substitut, est laissé ; la fin de partie et le
// lancement appellent l'arrêt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_COM_PROGIDS, surrogateClsid, surrogatesToStop } from '../com-surrogates';
import { frontendSource } from './frontend-source';

const SPA = '{F389C8B7-144F-4C63-A2E3-246D168F9D3A}';

test('substitut COM : la classe hébergée se lit sur la ligne de commande de DllHost', () => {
  assert.equal(surrogateClsid(`C:\\Windows\\SysWOW64\\DllHost.exe /Processid:${SPA.toLowerCase()}`), SPA);
  assert.equal(surrogateClsid(`"C:\\Windows\\System32\\dllhost.exe" /Processid:${SPA}`), SPA);
  assert.equal(surrogateClsid(`C:\\Tools\\monoutil.exe /Processid:${SPA}`), undefined);
  assert.equal(surrogateClsid('C:\\Windows\\System32\\DllHost.exe'), undefined);
});

test('substitut COM : seuls ceux des contrôleurs de table sont à arrêter', () => {
  const found = surrogatesToStop(
    [
      { pid: 6328, commandLine: `C:\\Windows\\SysWOW64\\DllHost.exe /Processid:${SPA}` },
      { pid: 100, commandLine: 'C:\\Windows\\system32\\DllHost.exe /Processid:{3EB3C877-1F16-487C-9050-104DBCD66683}' },
      { pid: 101, commandLine: undefined },
    ],
    [SPA.toLowerCase()],
  );
  assert.deepEqual(found, [{ pid: 6328, clsid: SPA }]);
  assert.ok(GAME_COM_PROGIDS.includes('VPinSPA.Controller'));
});

test('substitut COM : la fin de partie et le lancement arrêtent les substituts restés', () => {
  const src = frontendSource();
  assert.match(src, /logGameComSurrogates\('before'\)/);
  assert.match(src, /const result = await game\.done;[\s\S]{0,800}logGameComSurrogates\('after'\)/);
});
