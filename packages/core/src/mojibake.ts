// Accents doublement encodés de vpinball.log (« Cet objet ne gÃ¨re pas cette propriÃ©tÃ© »). VPX 10.8.1
// passe en UTF-8 le message de VBScript (Player::OnScriptError), puis son journal (plog) reprend cet UTF-8
// pour un texte de la page de code de Windows et l'encode une seconde fois. Tout ce que Cyber Pinball lit
// dans ce fichier passe donc ici.
//
// Contrairement à unmangledName (copytree.ts), qui juge un nom entier, la réparation se fait morceau par
// morceau : une même ligne peut mêler accents sains et abîmés. Seules les suites qu'un texte correct ne
// forme pas sont touchées : « Â », « Ã » ou « Å » suivi d'un octet de suite, « â » suivi de deux.

import { CP1252_HIGH } from './copytree';

const char = (code: number): string => String.fromCharCode(code);

/** Les caractères que donne la lecture en cp1252 d'un octet de suite UTF-8 (0x80 à 0xbf). */
const CONTINUATION = `${char(0x80)}-${char(0xbf)}${[...CP1252_HIGH.keys()].map(char).join('')}`;

const RUN = new RegExp(`[${char(0xc2)}${char(0xc3)}${char(0xc5)}][${CONTINUATION}]|${char(0xe2)}[${CONTINUATION}]{2}`, 'g');

const FROM_CP1252 = new Map([...CP1252_HIGH].map(([code, byte]) => [byte, code]));

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** « IRMÃ” » : un « Ã » de capitale portugaise suivi d'un guillemet fermant, pas un « Ô » abîmé (« CÃ”TÃ‰ »). */
const QUOTED = new RegExp(`^${char(0xc3)}[${char(0x2018)}${char(0x2019)}${char(0x201c)}${char(0x201d)}]$`);
const LETTER = new RegExp(`^[A-Za-z${char(0xc0)}-${char(0x17f)}]`);

function repairRun(run: string, offset: number, whole: string): string {
  if (QUOTED.test(run) && !LETTER.test(whole.charAt(offset + run.length))) return run;
  const bytes = [...run].map((c) => {
    const code = c.charCodeAt(0);
    return code < 0x100 ? code : CP1252_HIGH.get(code)!;
  });
  let text: string;
  try {
    text = utf8.decode(Uint8Array.from(bytes));
  } catch {
    return run;
  }
  const code = text.charCodeAt(0);
  // « ’ » de Windows, pris pour un octet ISO 8859-1 par VPX : rendu à son caractère.
  if (code >= 0x80 && code < 0xa0) return char(FROM_CP1252.get(code) ?? code);
  const latin = code >= 0xa0 && code <= 0x17f;
  const punctuation = (code >= 0x2010 && code <= 0x206f) || code === 0x20ac || code === 0x2122;
  return latin || punctuation ? text : run;
}

/** Le texte, ses accents doublement encodés réparés ; un texte déjà correct reste tel quel. */
export function repairMojibake(text: string): string {
  return text.replace(RUN, repairRun);
}
