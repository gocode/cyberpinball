// Format de l'heure : automatique (l'usage de la langue), 12 h ou 24 h, appliqué par formatTime et
// formatDateTime, par l'horaire de la borne (hourLabel) et par l'horloge du DMD ; gardé sur le disque.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { hourLabel } from '../arcadehours';
import {
  TIME_FORMAT_FILE,
  formatDateTime,
  formatTime,
  loadTimeFormatSetting,
  saveTimeFormatSetting,
  setLanguage,
  setTimeFormat,
  timeFormat,
  uses12Hour,
  type Language,
  type TimeFormat,
} from '../i18n';
import { clockPage, DMD_WIDTH } from '../livedmd';

/** Espaces fines et insécables ramenées à une espace simple. */
const plain = (s: string) => s.replace(/\s/g, ' ');
const AFTERNOON = new Date(2026, 11, 8, 14, 5);
const AFTER_MIDNIGHT = new Date(2026, 11, 8, 0, 5);

function inMode<T>(lang: Language, format: TimeFormat, run: () => T): T {
  setLanguage(lang);
  setTimeFormat(format);
  try {
    return run();
  } finally {
    setTimeFormat('auto');
    setLanguage('fr');
  }
}

test('format de l’heure : automatique, l’usage de la langue (24 h en français et en anglais britannique)', () => {
  for (const lang of ['fr', 'en'] as const) {
    inMode(lang, 'auto', () => {
      assert.equal(timeFormat(), 'auto');
      assert.equal(uses12Hour(), false);
      assert.equal(formatTime(AFTERNOON), '14:05');
      assert.equal(formatTime(AFTER_MIDNIGHT), '00:05');
    });
  }
  inMode('fr', 'auto', () => assert.equal(formatDateTime(AFTERNOON), '8 décembre 2026 à 14:05'));
});

test('format de l’heure : 12 h, avec am/pm et sans zéro devant l’heure', () => {
  inMode('en', '12', () => {
    assert.equal(uses12Hour(), true);
    assert.equal(plain(formatTime(AFTERNOON)), '2:05 pm');
    assert.equal(plain(formatTime(AFTER_MIDNIGHT)), '12:05 am');
    assert.equal(plain(formatDateTime(AFTERNOON, { day: 'numeric', month: 'short' })), '8 Dec, 2:05 pm');
    assert.equal(plain(formatDateTime(AFTERNOON)), '8 December 2026 at 2:05 pm');
    assert.equal(plain(hourLabel(23 * 60)), '11:00 pm');
  });
  inMode('fr', '12', () => assert.match(plain(formatTime(AFTERNOON)), /^2:05 PM$/i));
});

test('format de l’heure : 24 h, minuit écrit 00 (jamais 24)', () => {
  for (const lang of ['fr', 'en'] as const) {
    inMode(lang, '24', () => {
      assert.equal(uses12Hour(), false);
      assert.equal(formatTime(AFTERNOON), '14:05');
      assert.equal(formatTime(AFTER_MIDNIGHT), '00:05');
    });
  }
  inMode('fr', '24', () => assert.equal(hourLabel(23 * 60), '23 h'));
});

test('format de l’heure : l’horloge du DMD suit le réglage', () => {
  // Largeur allumée de l'horloge : « 2:05 » (12 h) est plus étroit que « 14:05 » (24 h).
  const lit = (format: TimeFormat) =>
    inMode('en', format, () => {
      const dots = clockPage(() => AFTERNOON).dots(0);
      const cols = new Set<number>();
      dots.forEach((v, i) => v && cols.add(i % DMD_WIDTH));
      return cols.size;
    });
  assert.ok(lit('12') < lit('24'), 'horloge plus étroite sur 12 heures');
  assert.equal(lit('auto'), lit('24'));
});

test('format de l’heure : gardé sur le disque, « auto » par défaut ou s’il est illisible', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-format-heure-'));
  try {
    assert.equal(loadTimeFormatSetting(dir), 'auto');
    saveTimeFormatSetting(dir, '12');
    assert.equal(loadTimeFormatSetting(dir), '12');
    fs.writeFileSync(path.join(dir, TIME_FORMAT_FILE), '{ "format": "13" }');
    assert.equal(loadTimeFormatSetting(dir), 'auto');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
