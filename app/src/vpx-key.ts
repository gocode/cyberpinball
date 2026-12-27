// Appui d'une touche pour VPX (menu, page Point Of View, recentrage VR) : seulement quand sa fenêtre a le
// premier plan (une touche ailleurs irait à Cyber Pinball), comme un vrai clavier (tapKey : code de
// balayage, sans lequel VPX 10.9 ne la voit pas). Rend ce qui est parti, pour un journal qui dit vrai.

import type { VpxKeyOutcome } from '@cyberpinball/core';
import { foregroundWindow, tapKey } from '@cyberpinball/win-displays';

export function sendVpxKey(vk: number, pid: number): VpxKeyOutcome {
  try {
    if (foregroundWindow()?.pid !== pid) return 'not-front';
    return tapKey(vk) ? 'sent' : 'refused';
  } catch {
    return 'refused';
  }
}
