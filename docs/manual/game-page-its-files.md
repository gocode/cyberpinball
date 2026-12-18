[Français](../manuel/fiche-d-une-table-ses-fichiers.md) · English · [Manual contents](../manual.md)

## Game page: its files

**Its actions**: the game page holds a few choices.
At the top, "Jouer" (Play), "Jouer avec un ami" (Play with a friend) and "Prospectus et règles" (Flyer and rules): a single booklet, the flyer (or the generated sheet) then the rules (cards, texts and video found automatically, and always the game controls last); the flippers move from page to page, from one to the other, Start turns the page then goes back to the game page after the last one, and the mouse jumps to the other part.
Everything else is under **"Gérer la table…"** (Manage the table…): "Pour aller plus loin" (Going further), "Médias du jeu" (Game media), "Parties du jeu" (Game parts), "Fichiers de la table" (Table files), "PuP-Pack", "Réglages de cette table" (This table's settings), "Jouée avec …" (Played with …) (only when another VPX is added, see [Other VPX versions](other-vpx-versions.md#other-vpx-versions)), "Régler l'affichage en partie" (Adjust display in game), "Jouer et enregistrer" (Play and record), "Diagnostiquer et réparer" (Diagnose and repair), "Modifier les informations" (Edit info), "Supprimer la table" (Delete the table).
"Jouée avec …" applies to this version only, even when several versions share the folder.
Its detail says, from the game page, what needs a look ("À vérifier : Fichiers de la table, PuP-Pack" (To check: Table files, PuP-Pack)), in orange.
The screens opened from there come back to it (`sheetManage`, `app/src/library.ts`); Exit on "Gérer la table" goes back to the game page.
"Ce qu'il manque pour jouer" (What is missing to play) stays at the top of the game page, before "Jouer".
In guest mode, the `sheet.manage` door is closed: the game page keeps "Jouer", "Prospectus et règles" and the back action.
Demonstrations name an action under "Gérer la table…" by its name, and the autopilot goes through it, as for a system menu entry (`activateByLabel`).

A table's game page (Start on a table in the menu) shows its statistics on one line and a **bounded summary** of its files: one line per kind present (table, backglass, ROM, DMD content, PuP videos, DMD colours, alternative sounds, music, own settings, media), three names at most per line ("t2_l3, t2_l4 and 4 more"), a "Absents" (Missing) line for the missing kinds and a "À vérifier" (To check) line (misnamed backglass, script replaced by a `.vbs`, crash report, low ROM volume).
A table with a PuP-Pack says where it draws ("dessine sur: le DMD" (draws on: the DMD), "rien sur le fronton: il garde sa B2S ou son image" (nothing on the backglass: it keeps its B2S or image)), instead of a plain "actif" (active).
With a real DMD (PIN2DMD, ZeDMD) on, the game page warns when the pack's DMD screen is not sent to the real DMD, which then shows the table's image, or says "shown on the real DMD (beta)" when it is (see [VPX plugins: real DMD](vpx-plugins-backglass-pup-and-dmd.md#vpx-plugins-backglass-pup-and-dmd)).
"Régler l'affichage en partie" reminds the gesture that opens it in game: both MagnaSaves together (Credit and Start without MagnaSave).
After the ROM, a "Volume de la ROM" (ROM volume) line gives, for a machine that keeps its volume in its memory, the one the ROM will play and what Cyber Pinball does with it ("12 sur 31, d'usine, faible : monté à 23 avant la partie" (12 of 31, factory, low: raised to 23 before the game), "18 sur 31 (votre réglage)" (18 of 31 (your setting))…, see [ROM volume](sound.md#rom-volume)).
A table that is sluggish or stutters on the cabinet says so in "Diagnostiquer et réparer" (Diagnose and repair), with the figures of its last game (see [Cabinet health](cabinet-health.md#cabinet-health)).
"Diagnostiquer et réparer" also offers "Envoyer un rapport aux développeurs" (Send a report to the developers): in one press, the table's findings, what was just repaired, the tech sheet and the logs, encrypted and anonymised; a description is required, and without findings the detail says "Un souci que le diagnostic ne voit pas" (A problem the diagnosis does not see).
Upright (cabinet with a turned playfield, or portrait screen), the information keeps its place and the actions go on two columns; the action list scrolls if it overflows.
On a cabinet, the action list used to take the whole height: with many files, only the first statistics line was still visible.

**"Modifier les informations"** (Edit info) changes the title, manufacturer and year.
When several versions share a folder, they are saved for this version only: the others keep theirs (`CyberPinball.identityByTable` in the `.info`, whose `Info` part, read by other front-ends, stays common; test `versions-titres.test.ts`).
A version that gets its own folder keeps its title.

**"Supprimer la table"** (Delete the table) (under "Gérer la table…") shows what goes and its size, then "Mettre à la corbeille" (Move to the trash) moves the table's folder (or, in the common tables folder, only its files) to the Cyber Pinball trash (`<racine>\trash\<date> Table <title>`): nothing is deleted.
When other versions share the folder, only this file and those named like it go, never those of a version with a longer name ("Foo.v2.vpx" beside "Foo.vpx").
This also works for the table shown on the wheel: its videos are read piece by piece, and Cyber Pinball keeps no file open between two pieces (`app/src/media-response.ts`), so Windows lets its folder be moved.
A table brought in from another installation through hard links only loses Cyber Pinball's names: the original installation's files stay intact.
If a table file is open in another program (VPX, a video player, File Explorer…), Windows refuses the move: the "Opération impossible" (Could not do that) screen says which file is held and, when Windows knows, by which program ("« Table.mp4 » est ouvert dans … : fermez-le, puis réessayez.", "Table.mp4" is open in …: close it, then try again.), then "Continuer" (Continue) goes back to the previous screen.
Any front-end action that fails is caught and explained the same way (`runAction` in `app/src/library.ts`, `fileErrorText` in `packages/core/src/fileerror.ts`, the program holding the file read through the Windows Restart Manager, `packages/win-displays/src/file-holders.ts`): full disk, file gone, or another reason given as is.
Tests: `fichiers-refuses.test.ts`, `medias-sans-verrou.test.ts`, `medias-sans-verrou-chromium.test.ts`.

**Deleting several tables**: System menu > "Tables" > "Toutes les tables" (All tables) > "Supprimer plusieurs tables…" (Delete several tables…).
Start ticks tables; "Trier par place prise" (Sort by space used) or "Trier par titre" (Sort by title) changes the order, "Tout décocher" (Untick all) starts over.
The confirmation lists what goes, the sizes and the total, "Annuler" (Cancel) first.
The tables go to the Cyber Pinball trash: the space is freed only once the trash is emptied.
Ticking every version of a folder takes the whole folder; a Zen table only leaves the front-end.
A table held by another program stays ticked without stopping the others, and the final summary names it.
Code: [app/src/table-cleanup.ts](../../app/src/table-cleanup.ts); test `table-cleanup.test.ts`.

**"Fichiers de la table"** (Table files) (game page action, detail "66 files · 940 KB · 3 to check"): the whole table folder, grouped by kind, the table and its backglasses first.
Each file is a line to choose there, with its full name (it wraps), its folder inside the table's, its state and its size: "cette table" (this table) or "autre version du dossier" (other version in the folder), backglass "chargé par VPX avec cette table" (loaded by VPX with this table) or "mal nommé : VPX ne le chargera pas" (misnamed: VPX will not load it), ROM "lien vers la bibliothèque de ROM" (link to the ROM library), "copie à part : la bibliothèque a aussi cette ROM" (separate copy: the library also has this ROM) or "propre à la table" (own to the table), "demandée par le script" (asked for by the script), PinMAME save and settings, override script, crash report.
Folders filed as one block (a PuP-Pack, alternative sounds, DMD colours, FlexDMD content, menu media) are one line, with their number of files; music is listed file by file.
What the script expects and is missing (ROM, DMD folder) appears at the top of its kind, "absente" (missing).
With the buttons, the flippers go through the list, which scrolls to keep the chosen file visible; Start opens the file's **detail**: type, full folder, size, date, state, and for a linked ROM the library file it shares; "Bibliothèque de ROM" (ROM library) and "Diagnostiquer et réparer" (Diagnose and fix) lead there when useful.
A `.vpx` sharing its folder also offers "Lui donner son dossier « … »" (Give it its own folder "…"): the table takes its images, backglass, favourite and statistics there.
In the common tables folder, only the table's companion files (same name) belong to it.
The inventory is read when the game page opens, not on each button press.

Code: [packages/core/src/tablecontents.ts](../../packages/core/src/tablecontents.ts) (inventory, tests `tablecontents.test.ts`), screens in [app/src/table-files.ts](../../app/src/table-files.ts), summary in `buildSheet` (`app/src/library.ts`), layout `.lib-sheet`, `.lib-files` and `.lib-facts` in `app/renderer/library.css`; lines to choose (`Row.pick`) do not repeat their action in the list.
The page is shorter: the other ways to play are under "Other ways to play…" and the lists under "Favorites and collections…".
"Play" says the version, the VPX and the preset that will be used; a table that exists in several versions shows "Version", and "I have this version" marks the version you already have as up to date.
The table's credits are the last page of the booklet, and stay readable in guest mode.
"Manage the table" groups its actions in four families.

### Target and diagnostics

On this table shows the player directly above you, the daily record, friends playing now and friends of the week; a table without an online score says yours will be the first.
An open instant game on your version leads ahead of Play; Play together… groups friend, instant game and challenge actions.
Your record and group are in statistics, files under Manage table….
At launch, the target appears on Cyber Pinball loading and the desktop inset, without sound or covering your chosen loading media.
A diagnostic without problems preselects the next step or return; sending a report requires a description and explicit choice.
A backglass with different proportions is stretched as during play: diagnostics measures the distortion; DMD and topper keep their black bars.
