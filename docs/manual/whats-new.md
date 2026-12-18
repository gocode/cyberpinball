[Français](../manuel/nouveautes.md) · English · [Manual contents](../manual.md)

## What's new

**Menu système (System menu) > Aide et infos (Help and info) > Nouveautés (What’s new)** shows the big new things in Cyber Pinball, picked one by one: what really changes what you do with the cabinet.
It is not the list of fixes: that one stays in each version's notes ("Mise à jour de Cyber Pinball" (Cyber Pinball update) and the CHANGELOG).

- **A timeline**: the most recent at the top, the date and version given only once for the new things of the same day.
  Each line has its title, a sentence saying what it brings and a small preview; "Nouveau" (New) marks those not seen yet, "BÊTA" (BETA) those still being tested.
  The players' reactions in brief always sit on their own line, at the start of the item, under the preview and the text, as under a message: the three most chosen and their total ("👍❤️😮 23"), marked in blue when you have reacted.
- **One new thing full size**: Confirm on a line enlarges it, with its large preview, its full text and where to find it ("Où : Communauté › Parties instantanées" (Where: Community › Instant games)).
  "Essayer" (Try it) leads straight to the feature; its "Retour" (Back) brings you back to the new thing.
  When it cannot be used right now, "Essayer" stays visible, greyed out, with its reason (guest mode, sharing turned off, a cabinet that plays locally for what concerns other players and levels, no table chosen on the wheel).
  "‹ Précédente" (Previous) and "Suivante ›" (Next) go from one new thing to the next without going back to the list.
- **Reacting**: under the text of an enlarged new thing, the seven message reactions (👍 ❤️ 🥰 😆 😮 😢 😡) as tiles, each with the number of players who chose it, all over the world, yours marked.
  Confirm sets a reaction, or changes it; Confirm on yours removes it ("Votre réaction : … · Valider sur elle la retire", Your reaction: … · Confirm on it removes it).
  One reaction per cabinet and per new thing, tied to the player key and counted by the feedback service; deleting your account also erases your reactions.
  Offline, the tiles stay visible, greyed out with their reason ("Réactions hors ligne : elles reviennent dès que le service répond", Reactions offline: they come back as soon as the service answers).
- **The previews**: every item has an image in French and English: a screenshot of the feature with invented data, or an illustration.
- **The red dot**: on the gear wheel and on the entry, as long as a new thing has not been seen, from the very first installation.
  Opening the screen marks them all seen; the "Nouveau" marker stays until you leave it.
  A new cabinet, or one updated from a version that did not have this screen, sees only those of the latest date as new.
  What has been seen is kept from one startup to the next (`<data>\nouveautes.json`); an unreadable file starts again from the initial state.
  A line added afterwards lights the red dot again, even on a cabinet that had seen everything: so **levels**, released with 0.1.14 without their line, got it later, with a badge moment as the preview; their "Try it" opens "My level" (see [Levels and badges](levels-and-badges.md#levels-and-badges)).
- **Its place**: in the Aide et infos (Help and info) section, right after "Commandes de la borne" (Cabinet controls); the red dot of an unseen new thing goes through the Help and info line.
- **What goes in**: one line per real new capability, never a fix, a speed gain or a setting.
  A feature improved over several versions has a single line, dated when it arrived.
  Lines are not added with every version, only when a feature deserves it: never more than eight on the same day, nor more than twenty-four in all (the oldest go).
  The texts are written for the player, in French and English; the screenshots show Cyber Pinball's invented tables, never a real game.
  Each release, pre-releases included, recalls the lines of its version and the latest line, and asks whether a feature deserves one; nothing is added automatically (`packages/core/src/news.ts`).
- **Guest mode**: the screen is closed, like the whole system menu.

The What's new screen keeps all its entries: beyond 24, a next page shows the oldest ones.
