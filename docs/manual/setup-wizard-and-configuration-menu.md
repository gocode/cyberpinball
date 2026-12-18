[Français](../manuel/assistant-et-menu-de-configuration.md) · English · [Manual contents](../manual.md)

## Setup wizard and configuration menu

The setup wizard (`app/src/wizard.ts`, screens `app/renderer/screen.*`) runs at first start, or through "Assistant complet" (Full setup wizard), in an order designed so that you can move around before choosing anything: **interface buttons** (what you need to move and confirm), **screens and roles** (playfield, backglass, DMD, topper), **playfield orientation and size** (flipper edge, flipping the screen in Windows if VPX needs it, diagonal), **sound** (audio outputs, speaker test; it knows the backglass screen), **game buttons** then **advanced buttons** (Coin 2 to 4, Fire, rules, debug, night mode), **analog plunger** (sensor plunger, accelerometer), **nudge and tilt** (cabinet tilt bob or tilt bob simulated by VPX), **screen layout** (zones), then the summary and the writing of `cabinet.json` and `VPinballX.ini`.
Once the orientation is chosen, all the following steps (game buttons, plunger, tilt...) are shown in that orientation on every screen, even on a new cabinet where nothing was saved yet.
The list of steps, what each one decides and its keys are in [packages/core/src/wizardsteps.ts](../../packages/core/src/wizardsteps.ts) (`WIZARD_PHASES`, `WIZARD_STEPS`), tested in [wizardsteps.test.ts](../../packages/core/src/test/wizardsteps.test.ts).

**Back**: the cabinet's Back button drives every step, with no keyboard or mouse, and goes back one step in that order (from the first screen to the interface buttons, from the orientation to the last assigned screen, from the sound to the orientation, from the game buttons to the sound or, with no audio output to set, to the orientation, from the layout to the tilt).
It no longer leaves the wizard without confirmation; holding it for 2 seconds is still the gesture to leave, with confirmation (see below).
"Recommencer" (Start over) and "Aucun écran" (No screen) are chosen in the list (Next, then Confirm) or with a click.
The instructions give the real name of your buttons (Previous, Next, Confirm, Back), never "button 7": the name alone for a joystick button, the name and the key for a keyboard.

**Optional steps**: the analog plunger, nudge and tilt, layout and sound offer "Passer cette étape (je la ferai plus tard)" (Skip this step, I will do it later).
Each says what it is for, what happens if you skip it and where to redo it (System menu > My cabinet > Cabinet setup); the mandatory steps say why they cannot be skipped.

**Action in progress**: when you confirm an action that takes time (saving the configuration, opening the front-end, backing up the cabinet's data...), a small ring spins on the confirmed line, or a discreet pill appears at the bottom right.
A second confirmation is ignored until the action is finished, and you can keep navigating.

**Step bar**: at the top of every screen, between the logo and "Quitter sans enregistrer" (Leave without saving), one numbered dot per step of the full wizard (interface buttons, screens, orientation, sound, game buttons, advanced buttons, plunger, nudge and tilt, layout, summary) ([app/src/wizard-progress.ts](../../app/src/wizard-progress.ts)).
Steps done and to come only show their number; the current one, in green, shows its name and progress: "Boutons de l'interface · Bouton 1 sur 4" (Interface buttons · Button 1 of 4), "Boutons de l'interface · Bouton facultatif 2 sur 4" (Interface buttons · Optional button 2 of 4), "Écrans · Rôle 2 sur 4" (Screens · Role 2 of 4), "Son · Sortie 1 sur 3" (Sound · Output 1 of 3), "Son · Haut-parleurs 1 sur 3" (Sound · Speakers 1 of 3).
A step redone on its own has a single dot, with its name; the end screen has none.

**With keyboard and mouse**: every step has its on-screen commands, clickable, each showing below it the keys that do the same thing ([app/src/wizard-controls.ts](../../app/src/wizard-controls.ts)): "Revenir" (Back; Backspace), the two flipper choices (and the arrows), the action that moves on, highlighted (Start or Enter), and Exit's answer (Esc) when the step has one.
For example "◀ Tourner" (◀ Rotate), "Tourner ▶" (Rotate ▶) and "Valider" (Confirm) at the flipper edge; "− Moins" (− Smaller), "Plus +" (Larger +) and "Valider" at the diagonal; "◀ Écran précédent" (◀ Previous screen), "Écran suivant ▶" (Next screen ▶), "Valider" (or "Ouvrir l'éditeur", Open the editor) and "Aucun écran" (No screen) for each role; "Dans le fronton" (In the backbox), "Sur le plateau" (On the playfield), "Les deux" (Both) and "Aucun" (None) for each sound output; "Plateau, près de vous" (Playfield, near you), "Plateau, côté fronton" (Playfield, backbox side), "Dans le fronton" and "Rien entendu" (Nothing heard) at the speaker test; "Enregistrer" (Save) and "Recommencer" (Start over) on the summary; "Continuer vers les tables" (Continue to the tables) at the end.
On the summary and on the confirmation of a screen orientation, Previous and Next choose an action button at the bottom of the screen (Revenir, Enregistrer, Recommencer; Keep this orientation, Return to the original orientation) and Confirm presses the chosen one.
"Recommencer" (Start over) can therefore be chosen with the flippers, no longer only with the mouse; without touching the cursor, Confirm does what it did.
The "Lanceur" (Plunger) and "Nudge et tilt" steps have "Revenir" in addition to their own lines, which are clickable too.
A click goes through the same handling as a press of the cabinet button, under a code no keyboard or joystick can send: it does exactly the same thing.
The whole first setup can thus be done from a PC, remote desktop included; only button mapping needs the real cabinet buttons to be pressed.

**System menu (Exit, Tab or ⚙) > "Ma borne" (My cabinet) > "Configuration de la borne" (Cabinet setup)** gathers everything that sets up the cabinet, in six lines: "Boutons" (Buttons), "Écrans" (Screens), "Son de la borne" (Cabinet sound), "Langue / Language", "Configurations de la borne" (Cabinet configurations) and "Assistant complet" (Full wizard).
"Boutons" and "Écrans" open on their steps, and their "Retour" (Back) returns to the setup; a step that waits for the user puts its red dot on its line.
Each step can be redone there on its own and returns to the tables screen, saved or not:

| Entry | Option | What is redone | `VPinballX.ini` keys written |
| --- | --- | --- | --- |
| Boutons > "Boutons du jeu" (Buttons > Game buttons) | `--boutons` | game button capture, then advanced buttons | `[Input]` |
| Boutons > "Boutons de l'interface" (Buttons > Interface buttons) | `--interface` | capture and test of the buttons that drive Cyber Pinball | none |
| Boutons > "Essai et noms des boutons" (Buttons > Button test and names) | | one box per input of the board (it lights up at each press and counts them); a name for each button (see [Cabinet buttons](cabinet-buttons.md#cabinet-buttons)); not part of the setup wizard | none |
| Boutons > "Lanceur analogique" (Buttons > Analog plunger) | `--lanceur` | sensor plunger detection, direction, dead zone, speed, accelerometer, test | sensor `[Input]` keys |
| Boutons > "Nudge et tilt" (Buttons > Nudge and tilt) | `--tilt` | cabinet tilt bob or tilt bob simulated by VPX, contact angle, accelerometer and nudge strength, nudge test | `[Player] SimulatedPlumb`, `PlumbThresholdAngle`, `[Input] Mapping.Nudge0.X` and `.Y` |
| Boutons > "Rétablir les boutons d'avant" (Buttons > Restore the previous buttons) | | only after a reset to the default keys: the replaced mapping, put back | `[Input]` |
| Boutons > "Touches par défaut des encodeurs" (Buttons > Encoder default keys) | | after confirmation, both button sets back to the encoders' keys, no wizard; greyed out on a cabinet with joystick buttons (see [Cabinet buttons](cabinet-buttons.md#cabinet-buttons)) | `[Input]` |
| Écrans > "Écrans et rôles" (Screens > Screens and roles) | `--ecrans` | the screen of each role; flipper edge and diagonal only if the playfield moves to another screen | VPX windows and framing |
| Écrans > "Orientation et taille du playfield" (Screens > Playfield orientation and size) | `--playfield` | flipper edge, screen flip, diagonal | VPX windows and framing |
| Écrans > "Disposition des écrans" (Screens > Screen layout) | `--disposition` | zone of each role on its screen | VPX windows and framing |
| Écrans > "Écran du DMD" (Screens > DMD screen) | | FullDMD or DMD only, on a cabinet with a DMD screen (also in My cabinet > DMD and LEDs) | |
| "Son de la borne" (Cabinet sound) | `--son` | backglass and playfield outputs, speaker test | `SoundDevice`, `SoundDeviceBG`, `Sound3D` |
| "Langue / Language" | | the interface language (see [Interface language](interface-language.md#interface-language)) | |
| "Configurations de la borne" (Cabinet configurations) | | choose, rename, trash, new configuration | |
| "Assistant complet" (Full wizard) | | all the steps in a row | all managed keys |

A single step starts from the saved model (roles, screens, flipper edge), changes only its own fields in `cabinet.json` (`stepCabinet`) and writes only its own `VPinballX.ini` keys (the `only` option of the sync), even ones changed by hand; the other keys stay as they are until the next sync from the menu.
The summary shows only those keys; Exit there restarts the step, Backspace goes back to the last question.
Windows and framing: `[Player] Playfield*`, `[Backglass]`, `[ScoreView]`, `[Topper]`, `BGSet`, `ScreenWidth`, `ScreenHeight`, `CabinetAutofitMode`.

**Leaving without saving, at any step** (layout editor, flip countdown and summary included): the "Quitter sans enregistrer ?" (Leave without saving?) question opens with

- the **"Quitter sans enregistrer"** (Leave without saving) button, always shown at the top right of every screen (also clickable in the layout editor).
  **Underneath, it states the gesture that works at this step** (`quitGestures`): "Exit (Échap) maintenu 2 s" (Exit (Esc) held 2 s), "Toute touche maintenue 3 s" (Any key held 3 s) during capture; up to 0.1.11-essai.43, this gesture was only written in the "Configuration de la borne" (Cabinet setup) submenu, and nobody knew about it;
- **Ctrl+Q** on a keyboard; Ctrl+Q again answers yes;
- **Esc or Exit held for 2 s** (the button shows "Maintenu : quitter sans enregistrer ? dans 1 s" (Held: leave without saving? in 1 s));
- **during button capture, any key held for 3 s**, which is not captured.
  At that point the wizard does not yet know which key is Exit: this is the only gesture that works with any encoder.
  So that it does not get in the way of the capture, a button is captured **on release**: a press on a cabinet button lasts well under a second, the difference is invisible, and a held key is never captured (nothing to undo).
  Outside button capture, only a held Esc or Exit opens the question: held flippers keep their effect (speeding up a setting in the editor);
- **Exit (or Backspace) on the first question** of a step, when there is nothing before it: the playfield in the full wizard, the flipper edge in orientation alone, the first output in sound alone, the editor in layout alone.

The question says what would be lost ("Boutons : Flipper gauche sur A" (Buttons: Left flipper on A), "DMD : …", "Flippers à gauche de l'image" (Flippers on the left of the image), "Son…" (Sound…), "Écran du playfield : remis dans son orientation d'origine" (Playfield screen: restored to its original orientation), or "Rien n'a été changé" (Nothing was changed)) and where you will end up.
Someone who wants to leave is often stuck: at the bottom of the question, discreet, a small QR code leads to the step-by-step video tutorials ("Bloqué ? Les tutoriels vidéo, pas à pas", Stuck? Step-by-step video tutorials, with their short address), to aim the phone at while answering (see "Follow us" in [Feedback and ideas](feedback-and-ideas.md#feedback-and-ideas)).
**Start (or Enter): yes** · **Exit, Esc or Backspace: no** · the same gesture again (a key held again): yes · with no answer within 20 s, the wizard resumes.
During button capture, the Start and Exit already captured also answer.
Yes: nothing is written, neither `cabinet.json` nor `VPinballX.ini`; an unconfirmed screen orientation is restored; back to the table menu or, on first start without a model (the menu cannot open), Cyber Pinball closes, as announced on screen ("l'assistant reprendra au prochain démarrage" (the wizard will resume at next start)).
A test pins the invariant: the question comes before any step in `handleKey`, the mouse before any other action, every state sent to the screens carries the button, and nothing is written outside the two save functions.

**"Placer librement…"** (Place freely…): at the screens step, after the whole screens and the ready-made spots (bottom of the backglass in 4:1 or 16:9, inset in the playfield), the backglass, DMD and topper offer "Placer librement…".
Start opens the layout editor on that role, placed on its saved screen (otherwise a free screen, otherwise the backglass screen), with the cursor on the "Zone" line; "Revenir à l'assistant" (Back to the wizard) keeps the chosen spot and moves on to the next role, Exit returns to the question as it was.

**DMD type: never guessed from the shape.**
The chosen type (DMD only or FullDMD) is never recalculated from the shape of the area: a DMD placed freely at 1280x481 on a 1280x720 screen stayed a DMD up to 480 lines then switched to FullDMD; it stays a DMD, whatever size its area is given in the wizard or in Screen layout.
A DMD placed freely in part of a screen, with its type unknown, makes the wizard ask "FullDMD ou DMD seul ?" (FullDMD or DMD only?) for that place.
In Cabinet configuration > DMD screen, "C'est un DMD seul" (It is a DMD only) keeps the area placed by hand instead of replacing it with a 4:1 strip; a lone area on a wide screen, with no type chosen, is flagged "À vérifier" (To check) whatever its shape.


A screen you give no role can stay with Windows: the desktop, your windows and the taskbar stay there, even during a game.
The wizard asks when a screen is left without a role, and the choice can be changed at any time, without redoing the wizard or restarting: System menu > My cabinet > Configuration de la borne > Screens > "Screens without a role".
Without a choice from you, these screens stay black.
"Screens and roles" asks for the playfield diagonal when its size is unknown, even without changing screen (some TVs report a wrong size); the "screen size unknown" warning gives the exact menu path where to enter it.
The "Windows desktop rotated by Cyber Pinball" message no longer comes back after a pass through the wizard: the chosen game orientation is kept and the Windows orientation no longer changes.
