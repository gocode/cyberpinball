import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { combineDofBlocks, maskDofIni } from '../dof-mask';
import { parseDofIni } from '../dof-repli';

const head = '\uFEFF[Variables DOF]\r\nv=S1\r\n[Config DOF]\n# rom,out1,out2,out3\n';
const part = { width: 3, ports: [1, 3] };
test('DOF mask preserves comments, line endings and unselected columns', () => {
  const text = head + 'a,E3, @v@ ,S8\r\nb,ON,0,S3\n[Other]\nkey=1';
  const out = head + 'a,0, @v@ ,0\r\nb,0,0,0\n[Other]\nkey=1';
  assert.equal(maskDofIni(text, part), out);
  assert.equal(maskDofIni(out, part), out);
  assert.equal(maskDofIni(text, { width: 3, ports: [] }), text);
});
test('DOF mask drops variable-width effects including embedded commas', () => {
  const out = maskDofIni('[Config outs]\na,E1 (1,2),@v@\nb,ON', 'all');
  assert.ok(out);
  assert.deepEqual(parseDofIni(out, 1).lines, [{ key: 'a', columns: ['0'] }, { key: 'b', columns: ['0'] }]);
});
test('DOF mask rejects ambiguous selections and malformed exports atomically', () => {
  for (const n of [0, -1, 1.5, 4, NaN]) assert.equal(maskDofIni(head + 'a,A,B,C', { width: 3, ports: [n] }), undefined);
  for (const row of ['a,B', 'a,(1,2),B', ',A,B,C', 'a,A,B,C\nb', 'a,A,B,C\n[Config outs]', 'a,"A",B,C'])
    assert.equal(maskDofIni(head + row, part), undefined);
  for (const text of ['', 'a,b', head, head + 'rom']) assert.equal(maskDofIni(text, 'all'), undefined);
});

test('DOF restrictions compose without re-enabling a blocked group', () => {
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    assert.equal(combineDofBlocks(15, a, b, 0), a | b);
    assert.equal(combineDofBlocks(15, b, a, b), a | b);
  }
  assert.equal(combineDofBlocks(0, 0), 0);
  assert.equal(combineDofBlocks(0x7fffffff, 0x40000000), 0x40000000);
});

test('DOF rejects unsupported, negative, fractional or truncated groups', () => {
  for (const bits of [-1, 0.5, Infinity, NaN, 0x80000000, 0x100000001]) {
    assert.equal(combineDofBlocks(bits, 0), undefined);
    assert.equal(combineDofBlocks(15, bits), undefined);
  }
  assert.equal(combineDofBlocks(5, 1, 2), undefined);
});

test('DOF launch preserves inherited locks across mechanical, lamp and matrix groups', () => {
  const mechanics = 0b001111, lamps = 0b010000, matrix = 0b100000;
  const lights = lamps | matrix, all = mechanics | lights;
  for (let inherited = 0; inherited <= all; inherited++) {
    for (const motor of [0, 1, 2, 4, 8, mechanics]) {
      for (const lighting of [0, lamps, matrix, lights]) {
        const expected = inherited | motor | lighting;
        const session = combineDofBlocks(all, inherited, motor, lighting);
        assert.equal(session, expected);
        assert.equal(combineDofBlocks(all, session!, 0), expected);
        for (const scope of [mechanics | lamps, mechanics | matrix]) {
          assert.equal(combineDofBlocks(scope, inherited, motor, lighting),
            (expected & ~scope) ? undefined : expected);
        }
      }
    }
  }
});
