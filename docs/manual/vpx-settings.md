[Français](../manuel/reglages-de-vpx.md) · English · [Manual contents](../manual.md)

## VPX settings

From the tables screen, R key (or System menu > My cabinet > Emulators > VPX > "Réglages de VPX" (VPX settings)); standalone: `npx electron app --reglages [--table=<morceau du nom>]`, launcher action "reglages".

- The list of settings is not hand-coded: `npm run vpx-schema` reads `src/core/Settings_properties.inl` from the VPX source code at the commit of the installed version (`sourceCommit` in the manifest) and writes `packages/installer/vpx-settings/<version>.json`.
  It adds the settings that plugins declare when they load, read from the `plugins/` folder of the same commit (`packages/core/src/vpx-plugin-settings.ts`): each plugin's `[Plugin.<id>] Enable` (`plugin.cfg`), the `MSGPI_*_SETTING` macros actually registered (`RegisterSetting`), and `[Backglass|ScoreView|Topper] Priority.<moteur>` for each rendering engine of the secondary windows.
  For 10.8.1-5436: 1,240 settings, 101 of them from plugins.
  Each plugin setting records the plugin that declares it: it has no effect when that plugin is off.
  With `-- --ini <VPinballX.ini>`, it checks that every setting in the schema appears in a file written by that version (except those of plugins VPX did not load); with `-- --check`, it fails if the committed file differs from the source code.
- "Essentiels" (Essentials) tab: a translated selection (`packages/core/src/vpx-essentials.ts`), including the groups "Backglass, PuP et DMD réel" (Backglass, PuP and real DMD) and "Dossiers communs à toutes les tables" (Folders shared by all tables).
  "Avancé" (Advanced) tab: the whole schema by section, with the original labels and descriptions, plus keys outside the schema (keys, options declared by tables) as read-only; an `[Input] Mapping.*` key is shown with the name of the action and of the key.
  Settings that share a name no longer repeat indistinctly: the seven DMD profiles show as "Profil 1 · Dot Tint" ...
  "Profil 7 · Dot Tint", and likewise the anaglyph setting sets, the Desktop / FSS / Cab views and the full-screen sizes.
- Flipper buttons: move and pick a value; Start: edit, confirm; Exit: cancel, go back; Del: default value; mouse and wheel also work, with "‹ Retour aux sections" (Back to sections) or "‹ Fermer" (Close) under the brand.
- Keys written by Cyber Pinball (windows, plugins on or off, plugin priorities on the assigned windows, `SecurityLevel` and `AskToTurnOn`, which prevent VPX from asking questions during play (see [Launching a game](launching-a-game.md#launching-a-game)), `NudgeStrength`, which keeps the table still on screen (see [Tilt](tilt.md#tilt)), detected real DMD, button keys once the "Boutons" (Buttons) step is done, and audio outputs once the "Son" (Sound) step is done) are shown but cannot be changed, along with where their value comes from and how to change it.
- Writing: only the setting's line changes (`IniDocument`), with a timestamped backup (`writeWithBackup`).
  "Valeur par défaut" (Default value) leaves the key empty, which is the VPX convention.
- Per table (`openSettings({ scope: 'table', table })`): the `<table>.ini` file next to the .vpx, found the way VPX does it (table name, otherwise folder name).
  Only values that differ from the global setting are kept in it, as VPX does; an empty file is deleted.
  For a table that plays a ROM, the "Son" (Sound) group of "Essentiels" adds "Volume de la ROM" (ROM volume) after VPX's volumes: it is not in the `.ini` but in the ROM's memory, which Cyber Pinball writes outside a game (`RomVolumeControl`, see [ROM volume](sound.md#rom-volume)).
  The screen opened on its own (`--reglages --table=…`) has it too.
  In a sandbox (`CYBERPINBALL_HOME`), it is written to `<bac à sable>\sandbox\tables\` and never next to the real .vpx.
- These settings are those of Cyber Pinball's VPX: a table played with another VPX of the PC starts with that other VPX's settings, which Cyber Pinball never touches (see [Other VPX versions](other-vpx-versions.md#other-vpx-versions)).

### Machine settings (ROM)

In "Settings for this table", the "Machine" tab sets up the machine itself, without going through its service menu.

- **What it offers**: balls per game, tilt warnings, extra balls, replay, language, free play, then the settings specific to the game, with their value and factory value.
  Coin, coil, ticket, identification, clock and volume settings and the champion boards are not there.
- **Which tables**: Williams WPC and Stern SAM with a sufficiently documented ROM; otherwise the tab says why.
  For less documented WPC machines, only a few common settings (balls, tilt warnings, extra balls), without factory value; replay and language too for Medieval Madness, Monster Bash, The Addams Family and Twilight Zone (tested ROM versions).
- **When**: a setting takes effect at the next game.
  A table whose ROM has no memory yet is set up after its first game.
- **Going back**: the ROM file is never modified, the settings live in its memory (`<rom>.nv`).
  Before your first change, Cyber Pinball copies it (`<rom>.nv.cyberpinball-origine`, never rewritten); "Back to original" and "Back to factory" put the settings back, your records stay.
- **Balls per game**: a number other than 3 removes your scores from the live ranking of friends' games played with 3 balls.
  On less documented WPC machines, games with a number of balls other than 3 are ranked separately.

### Quality presets (beta)

System menu > My cabinet > Emulators > VPX > "Presets" offers Auto, Light, Performance, Balanced, Quality, Ultra and Custom; the active choice has a checkmark and contrasting badge.
After an update, an existing cabinet stays in Custom and keeps its settings until you choose.
Auto starts conservatively from the graphics card and playfield, then adjusts quality between games using GPU render time measured by patched VPX, never during a game.
VR profiles, per-table overrides and cabinet configurations remain independent.
Custom restores the settings kept before the first preset; manually changing a graphics setting also disables automatic adaptation.
**Light** is smoother than Performance, for a graphics card that saturates (4K playfield, heavy tables): the image is rendered at 75% then scaled up, and textures are capped at 2048 pixels, which greatly reduces video memory, at the cost of a slightly less sharp image.
When you leave Light, your own texture limit comes back.
Auto mode can drop to Light when the graphics card still saturates in Performance, and climb back as soon as headroom returns; it never starts in Light.
Each table can have its own preset (Auto, Light, Performance, Balanced, Quality, Ultra or Custom), otherwise it stays "Like the cabinet"; the choice is made on the table sheet, in the in-game menu (for the next game) or in System menu > My cabinet > Emulators > VPX > Presets > Per table.
The cabinet setting is never modified for a table: the game is played with a copy of the VPX settings, and what you change in VPX during the game is then taken back by the cabinet.
In Auto mode, each table learns its own level: a heavy table drops on its own without making the others less beautiful, and a table set to a fixed mode is never measured.
When a table lags because the graphics card is saturated, the diagnosis says so with its load, and offers a button that moves that table alone to a lighter mode.

### Ball

A "Ball" group in the Essentials tab sets motion blur, an always-round ball, ball lighting, the trail and its intensity, described in your language.
As long as you have chosen nothing, Cyber Pinball turns off the ball's motion blur ("Disable Motion Blur") on every cabinet and in every quality mode: the ball no longer has a cut-off reflection.
The patched VPX also erases the reflection the ball made of itself on a cabinet in automatic framing.
