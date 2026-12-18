// Notes de version (CHANGELOG.md et CHANGELOG.en.md, livrés avec l'application) : une section
// « ## <version> » par version, et dans celle-ci un titre « ### <version>-essai.<n> · <date> » par
// préversion d'essai, la plus récente d'abord (écrit par la publication, scripts/version-suivante.mjs).
// Les points placés avant le premier de ces titres sont ceux de la version elle-même.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { compareAppVersions, isVersion, type UpdateHistoryEntry } from './update';

/** Versions finales précédentes gardées dans le flux de mise à jour. */
export const FEED_HISTORY = 20;

export interface ChangelogEssai {
  version: string;
  /** Jour de la préversion (AAAA-MM-JJ), quand le titre le porte. */
  date?: string;
  notes: string[];
}

export interface ChangelogVersion {
  version: string;
  /** Points de la version qui ne sont rangés sous aucun essai. */
  notes: string[];
  /** Ses préversions d'essai, la plus récente d'abord. */
  essais: ChangelogEssai[];
}

/** Sections d'un CHANGELOG, dans l'ordre du fichier (la plus récente d'abord). */
export function parseChangelog(text: string): ChangelogVersion[] {
  const versions: ChangelogVersion[] = [];
  let version: ChangelogVersion | undefined;
  let essai: ChangelogEssai | undefined;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const section = /^## (\d+\.\d+\.\d+\S*)/.exec(line);
    if (section) {
      version = { version: section[1]!, notes: [], essais: [] };
      essai = undefined;
      versions.push(version);
      continue;
    }
    if (!version) continue;
    const sub = /^### (\d+\.\d+\.\d+-\S+)(?: · (\d{4}-\d{2}-\d{2}))?/.exec(line);
    if (sub) {
      essai = { version: sub[1]!, notes: [], ...(sub[2] && { date: sub[2] }) };
      version.essais.push(essai);
      continue;
    }
    if (/^\s*[-*] /.test(line)) (essai ?? version).notes.push(line.replace(/^\s*[-*] /, '').trim());
  }
  return versions;
}

/** Nombre de points d'une version, essais compris. */
export function changelogCount(version: ChangelogVersion): number {
  return version.essais.reduce((n, e) => n + e.notes.length, version.notes.length);
}

/** Tous les points d'une version, dans l'ordre du fichier. */
function allNotes(version: ChangelogVersion): string[] {
  return [...version.notes, ...version.essais.flatMap((e) => e.notes)];
}

const finalOf = (version: string) => version.replace(/-.*$/, '');

/**
 * La section qui porte une version : celle de son titre, sinon celle où son essai est rangé (une
 * finale mineure ou majeure, 0.3.0, rassemble les essais numérotés sur le correctif suivant,
 * 0.2.7-essai.N : le type de la finale n'est pas connu pendant les essais), sinon celle de sa
 * version finale.
 */
export function sectionOf(versions: ChangelogVersion[], version: string): ChangelogVersion | undefined {
  return (
    versions.find((v) => v.version === version) ??
    versions.find((v) => v.essais.some((e) => e.version === version)) ??
    (version.includes('-') ? versions.find((v) => v.version === finalOf(version)) : undefined)
  );
}

/**
 * Nouveautés qu'une publication annonce : celles de la section de la version ; pour une préversion
 * d'essai, les siennes seulement (aucune : liste vide). Une préversion dont la version finale n'a
 * aucun titre d'essai reprend toute sa section.
 */
export function publishedNotes(text: string, version: string): string[] {
  const versions = parseChangelog(text);
  const own = versions.find((v) => v.version === version);
  if (own) return allNotes(own);
  const base = version.includes('-') ? sectionOf(versions, version) : undefined;
  if (!base) return [];
  if (!base.essais.length) return base.notes;
  return base.essais.find((e) => e.version === version)?.notes ?? [];
}

/**
 * Historique du flux de mise à jour : les dernières versions finales précédentes et, pour une
 * préversion, chacun des essais de sa version qui la précèdent : une borne qui en a sauté les voit
 * un par un (missedReleases).
 */
export function publishedHistory(fr: string, en: string, version: string): UpdateHistoryEntry[] {
  const english = parseChangelog(en);
  const earlier = (v: string) => isVersion(v) && compareAppVersions(v, version) < 0;
  const entry = (v: string, notes: string[], translated: string[] | undefined): UpdateHistoryEntry => ({ version: v, notes, ...(translated?.length && { notesByLanguage: { en: translated } }) });
  const versions = parseChangelog(fr);
  const finals = versions
    .filter((v) => earlier(v.version) && allNotes(v).length)
    .sort((a, b) => compareAppVersions(b.version, a.version))
    .slice(0, FEED_HISTORY)
    .map((v) => {
      const other = english.find((e) => e.version === v.version);
      return entry(v.version, allNotes(v), other && allNotes(other));
    });
  if (!version.includes('-')) return finals;
  const section = sectionOf(versions, version);
  const essais = (section?.essais ?? [])
    .filter((e) => earlier(e.version) && e.notes.length)
    .sort((a, b) => compareAppVersions(b.version, a.version))
    .map((e) => entry(e.version, e.notes, english.find((v) => v.version === section?.version)?.essais.find((o) => o.version === e.version)?.notes));
  return [...essais, ...finals];
}

/**
 * Notes de version livrées avec l'application, dans la langue demandée (le français quand elle n'a
 * pas les siennes) : à côté du code d'une installation (`appDir`), à la racine du dépôt depuis les
 * sources. Vide si aucun fichier ne se lit.
 */
export function readChangelog(appDir: string, lang: string): ChangelogVersion[] {
  const names = lang === 'fr' ? ['CHANGELOG.md'] : ['CHANGELOG.en.md', 'CHANGELOG.md'];
  for (const name of names) {
    for (const dir of [appDir, path.join(appDir, '..')]) {
      try {
        const versions = parseChangelog(fs.readFileSync(path.join(dir, name), 'utf8')).filter((v) => changelogCount(v) > 0);
        if (versions.length) return versions;
      } catch {
        // Fichier absent ici : l'emplacement suivant.
      }
    }
  }
  return [];
}
