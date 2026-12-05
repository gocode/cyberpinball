// Musique qu'un script prend dans le dossier « music » de VPX sans passer par PlayMusic : il en demande le
// chemin (propriété MusicDirectory) et la joue avec son propre lecteur, le plus souvent Windows Media
// Player. VPX n'écrit alors rien quand elle manque : seule la lecture du script la fait reprendre depuis
// l'ancienne installation, et signaler (05/12/2026, table à bande originale vendue à part, muette et
// sans un mot au Diagnostic).

const AUDIO = /\.(mp3|ogg|wav|flac|wma|m4a)$/i;

/** Le script a sa propre variable ou fonction MusicDirectory : ce n'est pas la propriété de VPX. */
function redefined(code: string): boolean {
  return /^[ \t]*(?:(?:dim|const|private|public)\b[^:=\r\n]*)?\bMusicDirectory\b[ \t]*(?:=|,|\r?$)/im.test(code) || /\b(?:sub|function)[ \t]+MusicDirectory\b/i.test(code);
}

/** Nom relatif au dossier de musique, tel que ScriptFacts.music les écrit (« Akira\ », « Akira\piste.mp3 », « piste.mp3 »). */
function trackName(value: string, partial: boolean): string | undefined {
  let name = value.replace(/\//g, '\\').trim().replace(/^(?:\.?\\)+/, '');
  // Reste calculé à l'exécution : seuls les dossiers écrits en entier sont sûrs.
  if (partial) name = name.slice(0, name.lastIndexOf('\\') + 1);
  if (!name || /^[a-z]:|(?:^|\\)\.\.(?:\\|$)/i.test(name)) return undefined;
  if (name.endsWith('\\') || AUDIO.test(name)) return name;
  // Un autre genre de fichier (réglages, texte) n'est pas de la musique ; sans extension, c'est un dossier.
  return /\.[a-z0-9]{1,4}$/i.test(name) ? undefined : `${name}\\`;
}

/**
 * Les musiques que le script prend sous MusicDirectory (`MusicDirectory & "Akira\"`,
 * `MusicDirectory("Akira")`, ou par une variable qui en garde le chemin). `code` : le script sans ses
 * commentaires ; `valueOf` : la valeur lisible d'une de ses variables, sinon undefined.
 */
export function musicDirectoryTracks(code: string, valueOf: (name: string) => string | undefined): string[] {
  if (redefined(code)) return [];
  const names = ['MusicDirectory'];
  for (const m of code.matchAll(/(?:^|:)[ \t]*(?:(?:const|dim|private|public)[ \t]+)?([A-Za-z_]\w*)[ \t]*=[ \t]*MusicDirectory(?:[ \t]*\([ \t]*\))?[ \t]*(?=:|\r?$)/gim)) {
    names.push(m[1]!);
  }
  const out: string[] = [];
  for (const variable of names) {
    for (const m of code.matchAll(new RegExp(`(?<![.\\w"])${variable}(?!\\w)`, 'gi'))) {
      const from = m.index! + m[0].length;
      const end = code.indexOf('\n', from);
      let rest = code.slice(from, end < 0 ? code.length : end);
      let value = '';
      const call = variable === 'MusicDirectory' ? /^[ \t]*\([ \t]*("[^"]*"|[A-Za-z_]\w*)?[ \t]*\)/.exec(rest) : null;
      if (call) {
        if (call[1]) {
          const sub = call[1].startsWith('"') ? call[1].slice(1, -1) : valueOf(call[1]);
          if (sub === undefined) continue;
          value = `${sub}\\`;
        }
        rest = rest.slice(call[0].length);
      }
      let partial = false;
      for (let amp = /^[ \t]*&[ \t]*/.exec(rest); amp; amp = /^[ \t]*&[ \t]*/.exec(rest)) {
        rest = rest.slice(amp[0].length);
        const part = /^(?:"([^"]*)"|([A-Za-z_]\w*)(?!\w)(?![ \t]*[(.]))/.exec(rest);
        const text = part ? (part[1] ?? valueOf(part[2]!)) : undefined;
        if (text === undefined) {
          partial = true;
          break;
        }
        value += text;
        rest = rest.slice(part![0].length);
      }
      const track = trackName(value, partial);
      if (track && !out.some((o) => o.toLowerCase() === track.toLowerCase())) out.push(track);
    }
  }
  return out;
}
