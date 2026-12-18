[Français](../manuel/lancement-d-une-partie.md) · English · [Manual contents](../manual.md)

## Launching a game

`app/src/launcher.ts` launches the table the way a frontend does: `VPinballX_BGFX64.exe -Ini <VPinballX.ini> -Play <table.vpx>`, then watches the process's windows every 250 ms until it ends.
The executable is always the one named by VPX's manifest (`findExecutable`, `Component.executable`): another VPX put in the same folder (`VPinballX64.exe`…) is never launched in its place.
A table played with another VPX of the PC is launched without `-Ini`, with that VPX's settings: see [Other VPX versions](other-vpx-versions.md#other-vpx-versions).
The game starts when the "Visual Pinball Player" window appears (it takes the foreground back if needed, `onPlaying`); VPX has taken over when Windows says that window holds the foreground (`onForeground`, read on every pass: the cinematic launch's coil thump).
Closing that window shuts VPX down cleanly (exit code 0).
Ctrl+Shift+K stops a stuck game (polite close, then forced after 5 s).

**No screen ever shows the Windows desktop.**
The menu windows are no longer hidden during a game: they stay behind VPX's windows, without taking focus from it.
The playfield keeps the loading screen (the game's loading video, or a fallback screen; on a desktop, the controls panel) until the game window appears, then each screen switches to its **in-game background**: the game's media, frozen by default, visible only on a screen VPX does not use (topper without a window, backglass without a `.directb2s`, no DMD); see "Loading and play".
For this, each window receives a `game` state (table, media, playback of each role), rendered by `renderGame` (`app/renderer/frontend.js`).
On return, the menu takes the foreground back as before.
During the game, the joystick buttons no longer go to the front-end: it no longer takes the foreground back from VPX.

A single rule covers every moment, the **screen guard** (`app/src/screen-guard.ts`, started by `main.ts` before any other window, except the waiting screen for another running frontend):

- **one black cover per screen**, present from startup to shutdown, which follows screens being added, removed and rotated; it never takes focus (`focusable: false`) and only appears once painted black.
  It covers screens without a Cyber Pinball window: a screen with no role, and screens other than the main one with `--reglages`;
- **screen unplugged and plugged back in by Windows**, even during a game (a graphics card that detects its outputs again can do so every twenty seconds; seen during a game in the headset): Windows moves the windows of the vanishing screen to the main screen, and the screen comes back with another identifier.
  Its new cover goes at once under the Cyber Pinball windows (`tuckVeil`), never in front of the window of the screen's role; screen names in the reports follow their place, not their identifier.
  Outside a launch or a game, once the screens have settled, each menu window moved off its screen takes it back (`recoverScreens`, `recoverCovered` in `app/src/cover-display.ts`); during a launch or a game nothing moves (the foreground goes to VPX), and the recovery happens on return, at once then 1.5 s later.
  A game that changes a screen's resolution during play (Pinball FX3 in 1080p full screen on a 4K playfield, for example) doesn't shift the front-end's windows: each one follows its role's screen, recognised by its identity and not by its old coordinates, during a game as outside one.
  A window found on another role's screen is logged and put back on its own (`followDisplays`, `misplacedWindows` in `packages/core/src/gamescreens.ts`).
  Future Pinball, Pinball FX or Pinball FX3 game: a front-end window in front of a game window goes behind it as soon as it covers half of the screen the game uses (`HIDING_SHARE`, `gameScreens`).
  When the game goes full screen, Windows moves screens: a window shifted by a few pixels (98.98 % of the backglass) was no longer recognised as hiding the game, and the loading picture stayed in front of the game's backglass the whole game; a small window, like a notification, stays in front.
  A cabinet screen left black under its cover (`veiledScreens`, `packages/core/src/screencover.ts`) is reported ("Écran « FullDMD » : resté noir sous son voile (retour d’une partie) ; la fenêtre du menu repasse devant.", FullDMD screen left black under its cover (return from a game); the menu window comes back in front), counted in the endurance report and written to the screens log;
- **gap-free relaunch** (`relaunchCovered`, the only way to relaunch the application: menu → wizard, wizard → menu, settings → wizard): the new process opens its covers and windows on top of the old one's, which only closes 400 ms after the new one has reported its windows painted (marker file `CYBERPINBALL_RELEVE`, created by `paintedOnScreen` in `app/src/offscreen.ts`; 15 s wait at most): being visible to Windows is not enough, since a window is transparent until its first frame;
- **never a light screen**: when a window appears, Windows 11 paints it in a light color before showing its page, even when already painted (`ready-to-show`) and despite `backgroundColor`.
  Two distinct flashes, measured on real screens (a probe reading the screen every 8 ms): the light theme's system backdrop (#F3F3F3, "Mica"), as long as the window has received no frame, always for the process's first window and for one to three seconds when the menu starts, on all four screens; and a pale blue fill (#D3E3FD) of about 25 ms each time a window appears already full screen (shown, or restored from the taskbar).
  `createWindow` therefore creates every window without a system backdrop (`backgroundMaterial: 'none'`): before its first frame, it lets what it covers show through (the black cover).
  And `coverDisplay` only makes a window full screen once it is shown: not yet shown, it takes the size of its screen and goes full screen when it appears; `minimizeCovered` ("Bureau Windows", Windows desktop) leaves full screen before minimizing it.
  Tried without enough effect: DWM transitions disabled, Electron's dark theme (gray #202020), appearing transparent then opaque (`setOpacity`: while transparent, the window does not present its frames to Windows, and the flash comes back when it turns opaque);
- **taskbars hidden during a game**: when VPX takes the foreground, before its game window goes full screen, Windows briefly brings the taskbar back in front of the screens it does not occupy (seen on the DMD screen).
  They come back at the end of the game, when the application closes, and at the next startup if the application stopped in the middle of a game (marker `barres-des-taches-masquees` in the data folder): only the ones Cyber Pinball hid, a taskbar already hidden by another frontend stays hidden;
- **taskbars always behind the menu** (taskbar guard, `packages/core/src/taskbarguard.ts`): Explorer only puts a screen's taskbar behind a full-screen window when that window takes the foreground, and brings it back in front as soon as another window takes it or the taskbar is shown again.
  At startup, each menu window takes the foreground as it appears; after a game, only the playfield takes it back, and the DMD and backglass never have it: their taskbar, shown again, stayed in front (at times on the DMD, sometimes on the playfield).
  Now each taskbar is put under the menu window of its screen before being shown again (`placeWindowBelow`, without activating anything), then the taskbar guard runs again when coming back from a game, from the desktop, at every screen or work area change, every time a menu window takes the foreground back, and at every screen guard check: a taskbar in front of a menu window is put back behind (« Barre des tâches (Shell_SecondaryTrayWnd) devant « Cyber Pinball — DMD » sur l’écran « DMD » (retour d’une partie) : remise derrière. »).
  Never while another program has the foreground (VPX in game, Start menu).
  When Windows keeps showing the taskbar again in the middle of a game (Copilot, Start menu, a notification in the foreground), Cyber Pinball no longer hides it again in bursts: it leaves it alone for a while, and the log says which program had the foreground.
  Those bursts froze VPX for a few seconds and made the backglass leave full screen, as if the screens were being detected again.
  A taskbar that Windows brings back in front five times within ten seconds is hidden as during a game, with the same marker, until desktop mode or until the application closes.
  Nothing is set in Windows: only the window order changes, as Explorer does itself;
- **screens log** (`<data>\logs\ecrans.txt`, 512 KB at most, oldest entries removed): at every switch (menu startup, game start, VPX game window shown, back from a game, Windows desktop and back, screen change, taskbar put back behind), the Windows foreground window, for each cabinet screen the Cyber Pinball window that covers it and everything above it (« BARRE DES TÂCHES DEVANT », taskbar in front; « DÉCOUVERT », uncovered), and the rectangle of each taskbar, shown or hidden, permanently on top or not.
  "Santé de la borne" (Cabinet health), "Écrans" (Screens) group, says how many times the guard put a taskbar back behind since startup, and flags as to check a taskbar it had to hide;
- **console report**: twice a second, the Windows window stack is read again (`screenCover`, `packages/core/src/screencover.ts`); a screen that stays for more than a second without a Cyber Pinball window covering it, or under a taskbar, produces "Écran « Topper » : aucune fenêtre de Cyber Pinball ne le couvre, le bureau Windows se voit." (Screen "Topper": no Cyber Pinball window covers it, the Windows desktop shows through.), then "de nouveau couvert" (covered again).
  The endurance test counts these reports per launch ("écrans découverts" (uncovered screens)).
  "Bureau Windows" (Windows desktop) in the system menu suspends the rule until you return;
- **desktop mode**, the reverse rule (`app/src/desktop-mode.ts`, system menu > "Quitter ou éteindre" (Quit or shut down) > "Bureau Windows" (Windows desktop) or Ctrl+Shift+D): every screen of the PC becomes usable again, however many there are.
  Every application window leaves its screen, whatever it is (`BrowserWindow.getAllWindows`): the menu windows are minimized, the black covers hidden (`hideCovered`, taken out of full screen first so they do not come back pale blue), and taskbars a game may have left hidden come back.
  Every page of the application is muted until the return (`DesktopContents`), juke-box included.
  Without this, often only one screen came back, because only the menu windows were minimized and the covers, which have no taskbar button, stayed full screen on every screen.
  On the desktop, twice a second, a Cyber Pinball window back on a screen (cover of a screen plugged in meanwhile, reopened window) is put away again ("Mode bureau : « … » était revenue sur son écran, de nouveau rangée." (Desktop mode: "…" was back on its screen, put away again.)), and the guard reports a screen still covered, even partly ("Mode bureau : écran « Topper » encore couvert par « … »." (Desktop mode: screen "Topper" still covered by "…".), `desktopBlockers`).
  Ctrl+Shift+D becomes a global shortcut for the duration of desktop mode (released on return; if another program already holds it, the console says so and the taskbar remains the way back).
  **Cabinet "Bureau Windows" (Windows desktop) button** (interface buttons, optional, `navigation.desktop`, no keyboard fallback): in one press, from any menu screen, it does what Ctrl+Shift+D does (`handleKey`, guest-mode door `shortcut.desktop`).
  As a joystick button, it is watched on the desktop (`watchDesktopButton`, `app/src/start-relaunch.ts`): released then pressed again, it brings back the menu, except during a VPX game started from the desktop.
  As a keyboard key, it is not read on the desktop (a global shortcut without Ctrl would take that key from all of Windows): Ctrl+Shift+D, the taskbar or holding Start then bring back the menu.
  The cheat sheet and the "Bureau Windows" entry name this button.
  On return, each screen first gets its cover back (a screen plugged in during desktop mode gets its own), then the windows put away come back in front of it, and the playfield takes the foreground again.
  **You come back where you were** (16/11/2026): desktop mode no longer closes the open screen ("Borne" (Cabinet) section on "Bureau Windows" (Windows desktop), 3D vision, a table's page…), which waits as it is; before, the return always went to the wheel.
  A relaunch on return (quarter turn of the screen) takes it back too (see screen orientation).
  **Ctrl and Shift in a shortcut do nothing on their own** (`packages/core/src/modifier-chords.ts`): on a keyboard, left Ctrl is the left MagnaSave (previous collection on the wheel) and left Shift the left flipper, and Ctrl+Shift+D changed collection or moved up a line before opening the desktop.
  In the menu windows, a modifier key press waits 300 ms (`CHORD_HOLD_MS`): released before, it acts on release; held, it acts at the end of the delay then repeats as before; followed by a Cyber Pinball shortcut (Ctrl+Shift+D, Ctrl+Shift+K, Ctrl+Q, `isAppShortcut`), neither its press nor its release acts; followed by another key, it acts just before it.
  Modifiers held together (guest-mode unlock combination) all arrive, in order, at the end of the delay.
  Joystick buttons, the phone and the headset controllers do not go through it.
  A D key held on return does not send back to the desktop (repeat ignored).
  Tests: `packages/core/src/test/bureau-reprise.test.ts`.
- **complete shutdown, single instance** (`app/src/app-lifetime.ts`, `app/src/single-instance.ts`, rules in `packages/core/src/lifetime.ts`): a menu or wizard window closed from Windows (Cyber Pinball's taskbar button, Alt+F4) closes the whole application, its other windows and covers included, as does the last window with a taskbar button (VPX settings on their own).
  Before, only the playfield closed: the backglass, DMD, topper and covers stayed open, invisible in desktop mode, and "Cyber Pinball" processes stayed in the Task Manager (reported on 08/11/2026).
  Guest mode still refuses Alt+F4.
  A requested shutdown that does not complete is forced after 15 s ("Fermeture : Cyber Pinball tourne encore 15 s après la demande (…) ; sortie forcée." (Shutdown: Cyber Pinball still running 15 s after the request (…); forced exit.), with the windows left open).
  If the main process no longer answers the shutdown (seen after a game of Ghostbusters LE: "Application Hang" in Windows), an independent safeguard kills it after 25 seconds; the taskbars and your screens' orientation are then given back at the next start, as after a crash.
  Windows whose rendering stops during the exit are no longer reloaded in a loop: they die with the application.
  The log (`journal.txt`) notes each step of the exit, start and end with its duration: the last "start" line with no "end" points to what blocks.
  A second launch does not start next to the first: the open instance leaves desktop mode or takes the foreground again (not during a game), and the second launch closes; it waits up to 8 s for an instance that is closing (dedicated cabinet relaunch, double-click right after quitting).
  The lock is Electron's, tied to the profile: each test sandbox has its own; the new process of a handover starts at once and takes the lock once the old one has exited.
  Tests: `packages/core/src/test/fermeture-complete.test.ts`.

Tests pin down the rule: no window is hidden with `hide()` (except the covers, through `hideCovered`, in desktop mode only), the application only relaunches through `relaunchCovered`, and the guard starts before the other windows (`packages/core/src/test/screencover.test.ts`); every window is created without a system backdrop, and full screen and minimizing only go through `cover-display.ts` (`packages/core/src/test/offscreen.test.ts`); in desktop mode, with the simulated screens of `packages\core\ecrans-simules` (1 to 4 screens), no Cyber Pinball window covers anything any more, then every screen is covered again on return, its cover put back before its window (`packages/core/src/test/mode-bureau.test.ts`).

**No editor or audit window.**
With `-Play`, VPX 10.8.1 does not create its editor (`PlayTableCommand`, `src/core/AppCommands.cpp`): no table audit (the "Table audit" box only exists in the editor, when opening a table with errors), no script editor (a script error goes to the log and to an in-game notification), no progress window, debugger or table picker.
Checked on the development PC with three tables, including Terminator 2 1.25, whose audit reports 18 errors: only the "Visual Pinball Player", "Visual Pinball Backglass" and "Visual Pinball Score View" windows (class `SDL_app`) are shown; "Visual Pinball Topper" is created hidden when the topper is not assigned; nothing more on exit.

Two VPinballX.ini settings still make VPX ask a question in the middle of loading; Cyber Pinball manages them (written at every sync, with manual changes detected and never silently overwritten, like the other managed keys):

| Setting | Value written | Otherwise |
| --- | --- | --- |
| `[Player] SecurityLevel` | `0`: all ActiveX objects in the script allowed (VPX default) | from 1 to 3, "This table is attempting to create an object of type …" (Yes / No) for each object, even `Scripting.Dictionary`; at 4, all refused and the script stops |
| `[PlayerVR] AskToTurnOn` | `2`: VR off (VPX default); a game in VR has its own INI ("Virtual reality", below) | at 0, "Connection to VR headset failed / Retry connection ?" (Yes / No) or "VR mode activated but OpenXR initialization failed."; the Windows build of VPX includes OpenXR |

Every other visible VPX window is classified (`classifyVpxWindow`, `packages/core/src/vpxwindows.ts`):

- **dialog box** (`#32770`): the game stops and its text becomes the on-screen message, without the buttons.
  The ActiveX prompt and the VR headset prompt are recognized: the message names the setting to restore.
  The text is read with `WM_GETTEXT` (`windowControls`): it is the only way to read an edit box in another process, where VPX puts the audit report and script errors;
- **table options form**: a box with at least one checkbox or radio button, and an OK button (or a single push button).
  It is the one `core.vbs` builds with `VPinMAME.WSHDlg` (`cvpmDips`) when a table offers its options at startup, for example "TABLE OPTIONS MENU" in the VPW Addams Family.
  It only appears when VPinMAME is registered in Windows, often on a cabinet that comes from another frontend.
  Nobody can answer it on a cabinet without a mouse: Cyber Pinball presses its OK (`pressDialogButton`, posted `WM_COMMAND`), like a click, and the game goes on with the choices the table already saved.
  If the box is still there 3 s later, the game stops as for an error.
  Before 12/11/2026 it stopped the game, and the table asked again at every launch: it could never be played;
- **script message with a single OK button**: a box opened by the table's script (MsgBox, titled "VBScript" or whatever the script gives it) with only one button, named OK, and no checkbox, radio button or input field.
  There is nothing to decide: Cyber Pinball presses OK as for the options form, and the game goes on (*Goldorak*: "UltraDMD userfiles directory … does not exist", which used to stop the game as if it were an error).
  The message stays in the cabinet log: "Message du script de la table validé par OK, la partie continue : « … »" (Message from the table's script accepted with OK, the game goes on).
  If the box is still there 3 s later, the game stops as for an error.
  A question (Yes / No, Cancel) and VPX's own boxes (titled "Visual Pinball") still stop the game;
- **`core.vbs` debug help** ("Click YES to Add a ball to the Trough…"), which VPX's Extra Ball button (the B key, even with no button on the cabinet) opens on a ROM table: during a game launched by Cyber Pinball, it does not open.
  Cyber Pinball patches `core.vbs` for this (a `.cyberpinball-avant` copy is kept, [vpmaddball.ts](../../packages/core/src/vpmaddball.ts)); the log notes the presses, VPX launched outside Cyber Pinball does not change, and a table that uses this key itself still receives it.
  When `core.vbs` cannot be patched, the box is closed with Cancel, with no effect on the table;
  Cyber Pinball never answers Yes or No for you, and the tables' other questions remain fatal;
- **editor window**, if another version of VPX opened one: the editor (class `VPinball`), the script editor (`CVFrame`), "Preparing Table" and the debugger are hidden (closing them would quit VPX or ask a question), the table audit ("Dialog" box whose text starts with "Table audit:" or "This table contains error(s)") is closed; the game goes on, and the game window takes the foreground back;
- **unknown window**: left on screen.

The options form, the script message and the last two cases leave a one-sentence report (`LaunchResult.notices`): written to the console at the end of the game, added to the message of a failed game and to the endurance test summary ("autres fenêtres de VPX" (other VPX windows)).

**VPX stopping while starting.**
A `vpinball.log` that this launch did not write (older than it, `logWrittenSince`) is never read as its own: its tail does not show on the failure screen.
VPX crashing before writing a single line of its log had not opened the table yet: the failure screen says "VPX s'est arrêté en démarrant" (VPX stopped while starting), a VPX fault rather than the table's, with one signature for all tables (`vpxStartupCrash`, [vpxfailure.ts](../../packages/core/src/vpxfailure.ts)).
Cyber Pinball then compares its VPX's files with those of the archive (see "Checked VPX files" in [Installation and file layout](installation-and-file-layout.md#installation-and-file-layout)): replaced outside Cyber Pinball, they are named on the screen and Start puts their originals back; otherwise the screen points to "Santé de la borne" (Cabinet health).
Real case: another VPX copied over Cyber Pinball's (SDL 3.2.18 instead of 3.4.14) stopped VPX 0.2 s after every launch, on every table.
VPX stopped right after the PuP-Pack starts: the failure screen says so and offers to replay the table without its PuP-Pack (Start), set aside; "Re-enable the PuP-Pack", in "Game parts", puts it back as it was (see [PuP-Pack disabled, table by table](pup-pack-disabled-table-by-table.md#pup-pack-disabled-table-by-table)).
If VPX stays stuck on closing (frozen screen, ball sound looping) and does not close within 10 seconds of the end of the game (only 3 seconds when its log stays silent after "PUP Manager stop": a heavy PuP-Pack like *Back to the Future* freezing on stop), Cyber Pinball closes it, picks up the game and takes you back to the tables screen, with a note explaining what happened: there is no need to restart the cabinet.
When VPX froze while stopping the PuP-Pack, this note offers to play the table without its PuP-Pack.
When VPX stops without leaving a crash report, the report attaches the Windows event that names the faulty module (the PuP plugin, for example), and the stop screen quotes it.
A VPX crash whose report had not finished being written is announced as a crash, not as a hang on leaving the table.

**ROM that does not start.**
The game window opens but the machine stays dead when PinMAME cannot start the ROM.
Cyber Pinball reads this in VPX's log during the game and shows it over the game: "The ROM … did not start", with the files missing from its zip.
Back on the tables screen, it says what to do: replace the zip, in the table's `pinmame\roms`, with a complete zip of that exact revision, then launch again ([romstart.ts](../../packages/core/src/romstart.ts)).
For a table that offers several ROMs (*Twilight Zone*, for example), Cyber Pinball prepares the one the table chooses: the first game does not stop on "FACTORY SETTINGS RESTORED".

**Report of a failed game.**
The failure screen offers "Flipper : envoyer un rapport aux développeurs" (Flipper: send a report to the developers) (on the phone, "Envoyer un rapport aux développeurs"): the problem already filled in, the tech sheet, the cabinet health and the logs attached, encrypted and anonymised like the [tech sheet](tech-sheet.md#tech-sheet) report.
"Envoyer le rapport" (Send the report) goes in one press; "Décrire ce qui s'est passé" (Describe what happened) stays optional, and "Voir le contenu du rapport" (See what the report contains) lists what goes.
A VPX crash whose automatic report has been sent (consent given, see [Feedback and ideas](feedback-and-ideas.md#feedback-and-ideas)) has a 👌 box under the error, "L'équipe a été prévenue" (The team has been told): the developers will look into it.
The flipper then becomes "Flipper : ajouter des détails pour les développeurs" (Flipper: add details for the developers) and only sends the description, the technical report having already gone.
The report of a failed launch attaches VPX's `crash.txt` (its call stack, which names the faulty module); a VPX log older than the launch is attached as `vpinball-partie-precedente.log` (earlier game) instead of passing for the crash's log (`launchAttachments`, [app/src/launch-evidence.ts](../../app/src/launch-evidence.ts)).
A successful game clears these pieces.

**Script written for an older core.vbs.**
*Back to the Future (Data East 1990)* stopped at every launch on `Table script bug: cvpmFlips2.Init is called twice. Maybe 'vpmInit Me' is duplicated in the code ?`: its script calls `vpmInit Me` twice in `bttf_Init`.
Older core.vbs versions let it through (a second `vpmInit` does nothing more: events already created, same PinMAME settings); the one in VPX 10.8.1-5436 (`cvpmFlips2.Init`) shows that message and quits the game (`QuitPlayer 2`).
The scripts VPX provides to tables thus refuse slips of older tables: each known case is a rule in [scriptcompat.ts](../../packages/core/src/scriptcompat.ts), which spots it in the script's text (without VPX), fixes it without moving a line, and recognises the message VPX stops on.
For `vpmInit`: from two calls in the code on (comments, strings, `object.vpmInit` and a `vpmInit` defined by the script left out), Cyber Pinball's `.vbs` (`scriptpatch.ts`, as for PuP-Packs) replaces each call with `CyberPinball_VpmInit`, defined after the last line, which calls `vpmInit` only the first time; its last line keeps `"compat": ["vpmInitOnce"]`, which the other `.vbs` repairs (PuP-Pack, updated table) keep.
The table is not modified; a `.vbs` from elsewhere is fixed itself.
Diagnosis finding "Script écrit pour un ancien core.vbs" (Script written for an older core.vbs) (`scriptCoreCompat`), repaired at installation and before each game (`PUP_PLAY_REPAIRS`); tables already installed benefit from it without doing anything (see "Scripts read again when a fix arrives", below).
When the text shows nothing (a single `vpmInit`, in a Sub called twice), the game stopped by that message gets the `.vbs` fixed right away (`repairScriptAfterStop`), and the failure screen says "Cyber Pinball a corrigé le script de la table (…) : relancez-la." (Cyber Pinball fixed the table's script (…): start it again.).
**Procedure redefined at every blink** (`executeGlobalOnce`): some tables stopped for a moment at every blink of a light (*Daredevil*, *Hellboy*, and the many tables that copy the `FlashForMs` or `SetFlash` routine).
Their script redefines the `<light>_Timer` Sub through `ExecuteGlobal` at every call, and Windows has its antivirus (AMSI, Microsoft Defender by default) scan every text VBScript compiles during the game, VPX's frame thread waiting for the scan to end: on one cabinet, *Daredevil* had 155 stops of 100 to 1,000 ms in three minutes.
The rule spots an `ExecuteGlobal` that defines a procedure from inside a Sub (hence during the game), and Cyber Pinball's `.vbs` replaces it with `CyberPinball_ExecuteGlobal`, defined after the last line, which only recompiles a procedure when its text has changed since the last definition of that name; any other text runs as before, every time.
The table is not modified; a `.vbs` from elsewhere is fixed itself.
The diagnosis says so on the table's page ("Script qui arrête la partie à chaque clignotement" (Script that stops the game at every blink), action "Ne redéfinir une procédure que si elle change" (Only redefine a procedure when it changes)) and repairs it before every game; a protected script cannot be fixed.
Tests: `code-dynamique.test.ts` (detection, lines in place, run by `cscript`, diagnosis).
**Timer described as text** (`timerTextOnce`): some tables stopped for a moment every time one of their script's timers fired (*Guardians of the Galaxy*, *Game of Thrones*).
Their script gives `vpmTimer` (`AddTimer`, `PulseSwitch`) a text to run rather than a procedure (`GetRef`): the core.vbs compiles that text with `Execute` each time the timer fires, and Windows' antivirus scans it every time, as with the blinks.
Cyber Pinball's `.vbs` routes the VPX scripts the table loads (`GetTextFile`: the core.vbs and the system scripts) through `CyberPinball_TextFile`, which fixes them as they load: before that `Execute`, `CyberPinball_TimerCall` turns a text already seen into a Sub compiled only once.
A text seen only once, or one that uses the timer's internal variables, still runs as before.
Neither the table nor VPX's scripts on disk are modified.
The diagnosis says so on the table's page ("Script qui arrête la partie à chaque minuterie" (Script that stops the game at every timer), or "… à chaque clignotement et à chaque minuterie" (… at every blink and every timer), action "Ne compiler chaque texte qu'une fois" (Compile each text only once)) and repairs it before every game; the table's files then name the `.vbs` "minuteries sans analyse de l'antivirus" (timers without antivirus scans).
Tests: `minuteries-texte.test.ts` (detection, lines in place, same result with and without the fix when run by `cscript`, installed core.vbs, diagnosis).
Timers described as text (*Guardians of the Galaxy*, *Game of Thrones*…) are compiled only once, and those written as plain code in the table are compiled in one go at load time, instead of being scanned at every due time.
**Command stored in a text before being run** (`Execute qCmd` in *Guardians of the Galaxy*, at every scene): same cause, same stop.
The diagnosis spots them ("Script qui arrête la partie à chaque commande exécutée", Script that stops the game at every command run) and the copy of the script VPX plays compiles each text only once; the table is never modified, and a text that depends on the procedure running it is still run as before.
A script adapted by a previous version of Cyber Pinball is redone before the game with today's fixes, instead of being taken for a script from elsewhere.
When the game stops in jerks, the log says whether the table's script was having text scanned by the antivirus at that moment (`amsi.dll` and `vbscript.dll` seen on the stack), and the log and the report name the antivirus at fault: Microsoft Defender, McAfee (`mc-sec-plugin-x64.dll`, `mfe*`), Avast and AVG, Bitdefender, Kaspersky, ESET, Malwarebytes, Sophos, or any other antivirus that declares itself as an AMSI provider.
Before, only Defender was recognised: a jerk caused by another antivirus stayed unexplained.
**.NET components in scripts**: the old .NET ActiveX components of table scripts use the .NET engine present on Windows, even without .NET 3.5.
This avoids the music initialisation stopping, then the cascade of UltraDMD errors, without modifying the tables.
**Script errors of the last game**: the diagnosis gives the first script error and the number of errors of the table's last game, without mixing tables up, and removes that finding after a new game with no error.
It also lists the additional scripts VPX could not load, before the variable or object errors that follow from it, for that last game only.
**Call refused by VPX's B2S backglass** (`b2sArgs`): VPX 10.8.1's B2S plugin, which stands in for B2S Server, only accepts numbers in some places of its functions (`B2SSetData`, `B2SSetScore`, `B2SSetLED`…).
A number written as text (`"1"`) goes through; any other text is refused ("Failed to convert a parameter in call to B2S_Server.B2SSetData" in `vpinball.log`), and the script procedure that made the call stops, whereas B2S Server accepted it.
*Champions League 2023* stopped that way during its initialisation, before creating its DMD: "Objet requis: 'UltraDMD'" (Object required) all over the playfield, at every tick.
Cyber Pinball's `.vbs` routes these calls through procedures (`CyberPinball_B2S…`) that convert a numeric text into a number, only in the places that accept nothing but a number, and that let the script go on if the backglass still refuses: a backglass element that does not light up rather than a stopped table.
When the script's text shows such a call for sure (plain text that is not a number, or text built with `&` or `CStr`), the fixed copy is played from the first game on.
Text coming from a variable only shows during play: the refusal VPX writes to its log then requests the fix, applied before the next game.
The table is not modified.
The diagnosis says so on the table's page ("Script arrêté par le fronton B2S de VPX" (Script stopped by VPX's B2S backglass), action "Adapter les appels au fronton B2S" (Adapt the calls to the B2S backglass)) and repairs it before every game.
Tests: `b2s-arguments.test.ts`.
**DMD folder looked for in TablesDirectory** (`tablesDirectoryDmd`): UltraDMD and FlexDMD load their images from a folder shipped with the table ("Table.UltraDMD").
Most scripts look for it in the current folder, which VPX 10.8 sets to the table's; others go through `TablesDirectory`, where VPX puts its own "Tables" folder (next to its executable, otherwise a "tables" folder inside the table's), never the table's folder: with one table per folder, that DMD stayed empty.
Cyber Pinball's `.vbs` replaces `TablesDirectory` with the table's folder (`CyberPinball_TableDir`, noted when the script loads), only on the lines that lead to the DMD folder.
The table is not modified.
The diagnosis says so on the table's page ("DMD cherché hors du dossier de la table" (DMD looked for outside the table's folder), action "Chercher le DMD dans le dossier de la table" (Look for the DMD in the table's folder)) and repairs it before every game.
Tests: `dossier-ultradmd.test.ts`.
**Switches pressed at startup**: a table whose script presses ROM switches at startup (*Stargate*: "SWITCH SHORT RETURN 5" looping on the DMD) waits for the ROM to finish booting, without modifying the table.
**Scripts read again when a fix arrives.**
Cyber Pinball keeps what it has read from each table's script (`<données>\cache\scripts.json`), and the diagnosis relies on it without reading the script again.
Each reading notes the script fixes that the version knew how to spot (`COMPAT_FIXES`): a reading made before a fix arrived is redone in the `.vpx` itself, without launching VPX, as soon as the cabinet health, the diagnosis or the preparation of a game asks for it.
Before that, a published fix never applied on a cabinet whose tables had already been read (*Daredevil* and *Hellboy* still stopped at every blink).
Tests: `scripts-cache.test.ts`.
**VR room drawn without the headset** (`vrRoomOnScreens`): a VR version of a table turns on its room (cabinet, room, 3D backglass) through a switch in its script; a hybrid table keeps it for the headset ("If RenderingMode = 2 or VRTest = 1"), but a version made for the headset only turns it on outright ("Const VR_Room = 1"), and a test switch left at 1 (`VRTest`, `LiveViewVRSim`) turns it on even in a hybrid table.
On the screens, VPX then draws the whole room every frame although it is only of use in the headset.
The rule spots these switches turned on outside any Sub (`VR_FLAG`), and Cyber Pinball's `.vbs` multiplies their value by `Abs(RenderingMode = 2)`, which is 1 in VR and 0 on the screens, on the same line (a `Const` becomes a variable).
The diagnosis says so on the table's page ("Pièce VR dessinée hors du casque" (VR room drawn without the headset), action "Réserver la pièce VR au casque" (Keep the VR room for the headset)) and repairs it before every game; a protected script cannot be fixed: the finding advises the non-VR version, or the switch set to 0 in the VPX editor.
Tests: `vr-hors-casque.test.ts`.
Tests: `scriptcompat.test.ts` (detection, lines in place, run by `cscript` on a fake core.vbs: a single call to `vpmInit`, diagnosis, PuP-Pack, updated table, `.vbs` from elsewhere, stop message) and the `scriptCoreCompat` trap table.
Before the game, the DMD images FlexDMD takes from the table are loaded during the loading screen, and DMD videos that are too large are brought down to the DMD size: see [FlexDMD and UltraDMD DMDs without stalls in game](vpx-plugins-backglass-pup-and-dmd.md#flexdmd-and-ultradmd-dmds-without-stalls-in-game).

`node scripts/sonde-fenetres.mjs --exe … --ini … --table …` (after `npm run build`) lists every window of a game, hidden ones included, along with what the launcher would do with them; `--commande Edit` opens the table in the editor to check that the editor and the audit are recognized on real windows.
Always on copies of the table and of VPinballX.ini.

**DMD set for desktop mode.**
A table that picks its DMD with a VPX menu option set by default for desktop mode (*JP's Space Cadet* v7.0: "DMD Type" on "Desktop DMD") left the DMD window black on a cabinet.
On a cabinet with a DMD screen or zone, that option is switched to FlexDMD in the table's `.ini`, at installation and before each game (`PUP_PLAY_REPAIRS`), without overwriting a choice made in the VPX menu: see [DMD set for desktop mode](vpx-plugins-backglass-pup-and-dmd.md#dmd-set-for-desktop-mode).

**ROM volume before and after the game.**
Just before the game, Cyber Pinball sets the wanted volume in the ROM's memory (the player's choice, or the recommended volume instead of a low factory volume); afterwards, a volume changed at the coin door becomes the player's choice.
Never during the game, nor in the double of a game between friends (the table copy used for that game), nor for "Régler l'affichage en partie" (Adjust the display during a game): see [ROM volume](sound.md#rom-volume).

**Frame rate of every game.**
A sluggish table left no trace: neither VPX's log nor the reports said how many frames per second the game held (11/17/2026: tables brought over from another installation were sluggish on one cabinet and not on another).
The "CyberPinballDmd" VPX plugin, enabled in every game (see [DMD position during a game](vpx-plugins-backglass-pup-and-dmd.md#dmd-position-during-a-game)), now counts the rendered frames (`VPXPI_EVT_ON_PREPARE_FRAME`, [cadence.h](../../packages/vpx-vision3d/src/cadence.h)) and puts the gap between two frames in a histogram to the millisecond; the first 5 seconds (table preparation, first videos) do not count.

- **In `vpinball.log`**: each stall (at least 100 ms between two frames) when it happens ("Cadence: stall of … ms at …s", the first 30), then a summary every minute and at the end of the game: `Cadence end: frames=… duration=…s fps=… p50=…ms p95=…ms p99=…ms max=…ms late=…% stalls=… worst10s=…fps mem=…MB`.
  That is the frames per second, the median and the 95th and 99th percentiles of the gap, the longest gap, the share of late frames (more than 1.5 times the median), the stalls, the worst 10 s window and VPX's private memory; a `Cadence running` summary is an interim one.
  While a frame is late, a watch thread of the plugin suspends the frame thread for an instant, copies its stack and counts the samples per module ([arrets.h](../../packages/vpx-vision3d/src/arrets.h)): each "Cadence: stall" line says what VPX was doing during the stop ("… samples: in vbscript.dll …, ntdll.dll …; under …"), script, video decoding, plugin or graphics driver.
- **Read back after the game** (`noteGameCadence`, [app/src/game-cadence.ts](../../app/src/game-cadence.ts); parsing in [vpxcadence.ts](../../packages/core/src/vpxcadence.ts)): only what VPX wrote during this game; the end summary, otherwise the last interim one (VPX stopped before the end, crash).
  The target frame rate is read at launch ("Synchronization mode: … with maximum FPS: …, display FPS: …": the smaller of the two; 60 if the line is missing).
- **In the cabinet log**, one line in French: "Cadence de la partie (…) : tenue — … images/s pour … visées, médiane … ms, …", followed by the 99th percentile, the longest gap, the share of late frames, the stalls, the worst 10 s window, VPX's memory and the measured duration.
  The verdict there is "tenue" (kept up), "RAME" (sluggish), "À-COUPS" (stutters), "RAME, avec des à-coups" (sluggish, with stutters) or "trop courte pour juger" (too short to judge); with no summary (plugin missing, game too short), the line says so.
  After a game that had stutters, a second line says what VPX was waiting on, from those samples (`stallPlaceJournal`): "À-coups de la partie (…) : le fil des images de VPX était surtout dans mpclient.dll (… % de … relevés), l'antivirus de Windows…" (Stutters of the game (…): VPX's frame thread was mostly in mpclient.dll…, Windows antivirus…); a known module is named by what it does: Windows antivirus, the table's script, video decoding, graphics driver.
  Every cabinet report contains this log and VPX's log of the last game (see [Tech sheet](tech-sheet.md#tech-sheet)).
- **Verdict** (`cadenceVerdict`): the game is sluggish if its average is under 90 % of the target, its worst 10 s window under 75 %, or if at least 10 % of the frames are late; it stutters from 3 stalls and at least one per minute; under 20 s of measured play, it is too short to judge.
- **Record per table** (`recordGameCadence`): each judged game goes into `<données>\logs\cadence-parties.json` (the last 3 per table, 400 tables at most, the most recently played; atomic write), a game in the headset marked as such.
  The diagnosis reads it to say that a table is sluggish on this cabinet (see [Cabinet health](cabinet-health.md#cabinet-health)).
- **Bench and tests**: `scripts/banc-cadence.ps1` (the real VPX on the hidden desktop, the same table played with backglass and DMD windows of several sizes), `packages/vpx-vision3d/test/banc-cadence.cpp` (the counter alone), [cadence-partie.test.ts](../../packages/core/src/test/cadence-partie.test.ts) (summary read field by field, same format written by the plugin and read by Cyber Pinball, target frame rate, verdict, log line) and the `slowTable` trap in [doctor-traps.test.ts](../../packages/core/src/test/doctor-traps.test.ts).

**Sound, DMD and script errors in the cabinet log.**
A table without sound, a DMD that does not show its images or a repeated script error leave nothing on screen.
So after every game, Cyber Pinball reads back what VPX wrote to `vpinball.log` during that game (`noteGameCadence`, [vpxgamelog.ts](../../packages/core/src/vpxgamelog.ts), [vpxfailure.ts](../../packages/core/src/vpxfailure.ts)) and draws from it, before the frame rate line, up to three lines of the cabinet log:

- **Script errors** (`scriptErrorsJournal`): each error only once, with the script line, its message and how many times, the most frequent first, five at most: "Erreur du script répétée en boucle pendant la partie (…) : ligne … : « Objet requis: 'UltraDMD' », 540 fois." (Script error repeated in a loop during the game (…): line …: "Object required: 'UltraDMD'", 540 times.).
  With no error repeated at least three times, the line starts with "Erreur du script pendant la partie" (Script error during the game).
  An error in a procedure called at every tick of a timer comes back at every tick: it used to get lost among hundreds of identical lines.
- **Sound of the game** (`vpxAudioJournal`): the sound outputs VPX opened, those it did not find with the output used instead, its sound errors, and the music it did not find: "Son de la partie (…) : sorties « … » ; sortie absente, remplacée : … ; musique introuvable (cherchée dans le dossier « music » de la table, puis celui de VPX) : « … »." (Sound of the game (…): outputs "…"; missing output, replaced: …; music not found (looked for in the table's "music" folder, then VPX's): "…".).
- **DMD images of the game** (`flexAssetsJournal`, UltraDMD and FlexDMD tables): the image folder the DMD used, the number of images loaded, and those not found, not loaded or in an unsupported format, five at most of each: "Images du DMD de la partie (…) : dossier « … » ; 12 images chargées ; introuvables : black.jpg." (DMD images of the game (…): folder "…"; 12 images loaded; not found: black.jpg.).
  An orange UltraDMD DMD is normal as long as it only shows text: VPX's FlexDMD plugin draws that text in this colour.

The table's diagnosis also reads the table's last game in `vpinball.log`: music not found (see [Music and sound of a table](sound.md#music-and-sound-of-a-table)), DMD images missing or unreadable (see "DMD content" in [What's missing to play](what-s-missing-to-play-guided-path.md#whats-missing-to-play-guided-path)).
Tests: `message-du-script.test.ts` (grouped errors), `son-et-dmd.test.ts` (log lines and findings).

**Foreground and buttons at startup.**
At startup, Cyber Pinball insists on taking the foreground (up to 30 s, only while the desktop holds it).
When Windows refuses it (session opening, relaunch by the Start button), the cabinet's button presses are no longer thrown away: if the desktop or the taskbar has the foreground, the press goes to the front-end, which takes it back; if another application has it (VPX, a browser), nothing is taken from it.
The log says how long it took for the keyboard, the buttons and the foreground to arrive, or that they never did, and notes any stop of the main process longer than half a second with the current phase.

**During the game.**
The game window takes the foreground back when a PuP-Pack, the DMD or the backglass takes it from it: credits, Start and flippers always answer.
VPX runs at "above normal" priority: when other programs take the processor in the background (updates, browser, another front-end left open), it holds its frame rate better; high priority is not used and no Windows or VPX setting is changed.
At the end of the game, the PuP-Pack launched by the table is closed: it no longer stays on the FullDMD.

**Stern Spike tables (VPinSPA).**
Their DMD keeps the chosen size (an old "double size" setting of the ROM no longer enlarges it twice) and there is only one on screen, at the chosen place: VPX's DMD and dmdext's virtual DMD, which sometimes doubled it on the backglass, are parked off the screens.
The DMD window is placed before each game from the place saved for the table (otherwise that of your configuration's DMD zone); with the DMD hidden, it is parked off the screens.
Cyber Pinball stops the VPinSPA controller at the end of each game, and before each launch if one is left: it no longer plays the table in the background, and the next game no longer stays on the loading screen until "La fenêtre de jeu n'est pas apparue après 90 s" (The game window did not appear after 90 s).
The PuP-Pack videos triggered by the DMD work on these tables: the diagnosis offers "Reconnaître les images du DMD" (Recognise the DMD images) as for FlexDMD, and says precisely why when it is not possible.
A DMD image stored in the table file in a format VPX's DMD cannot read (webp) is reported as unreadable, with nothing to look for in an old installation.

**Built-in browser.**
A page that does not load (no network, address not found) or a close during a load no longer crashes the application: the failure is only noted in the log.

### In-game menu

Both MagnaSave buttons together open "In-game settings" (in the VR headset, VPX's menu opens instead).
The main list announces a table update when there is one, leads to the submenus, and keeps the game's own actions: "Game rules", the 3D view, "Framing of this table", "All VPX settings" and "Resume the game".

- **"DMD settings"**: screen, position, size, format and saving (see [DMD position during a game](vpx-plugins-backglass-pup-and-dmd.md#dmd-position-during-a-game)).
  When the game shows no DMD, its frame and preview only appear on this page, with their explanation.
- **"Sound settings"**: all the volumes (see [Table, backglass and per-output volume](sound.md#table-backglass-and-per-output-volume-in-game)).
- **"Debug mode"**: shows, hides or changes the measurements screen without leaving the game (off, compact, detailed).

In a submenu, "Back" (or Exit) returns to the main list, on the line that opened it.
When the list does not fit on the screen (landscape playfield), it scrolls: the selected line stays visible and a rule on the edge marks the lines hidden above or below.
Next to a large DMD on the playfield, the menu gets shorter instead of covering it.
"Framing of this table" opens VPX's Point Of View page directly (the VR settings in the headset) with the patched VPX, series 21 at least; with another VPX, its menu opens.

### Game rules during a game

The table's rules can be read without leaving it, with the game paused.

- **Opening them**: the cabinet's "Show rules" button, the "Game rules" line of the in-game menu, or the Credit button held for 1 second (the press adds a credit to the table; Start pressed at the same time cancels it).
- **Choosing the screen**: left flipper for the playfield, right flipper for the backglass; the choice is remembered (the backglass the first time).
- **Turning pages**: left and right MagnaSave.
- **Looking at a guide's shots**: the plunger looks at them one by one, the chosen shot lit on the playfield and its card in place of the text, then moves to the next page and returns to the first after the last.
  On a cabinet without MagnaSave, it turns the pages.
- **Resuming**: Start, Exit or the rules button.

On the keyboard: up and down arrows for the screen, left and right for the pages, Enter for the next shot, Esc to close.
The phone remote has the "Next shot" line.
In the VR headset, the "Show rules" button opens VPX's rules page.

### Virtual reality

System menu > "Ma borne" (My cabinet) > "Réalité virtuelle et vision 3D" (Virtual reality and 3D vision) > "Réalité virtuelle" (Virtual reality) (`app/src/vr.ts`, rules in `packages/core/src/vr.ts`): off by default, Start toggles it.
The entry carries a "BETA" badge in all its states, as the feature is still being tested: a pill after the label (`badge: 'beta'`, `MenuBadge` type in `app/src/library.ts`, reusable by any menu entry; `LigneMenu` component of the design system).
The entry reads the active OpenXR runtime without waking the headset: the `XR_RUNTIME_JSON` variable, otherwise `HKLM\SOFTWARE\Khronos\OpenXR\1`, value `ActiveRuntime` (`packages/win-displays/src/openxr.ts`), written by Meta Quest Link, SteamVR or Virtual Desktop.
Its detail names the runtime; with no runtime, or if its manifest is gone, the entry stays visible, greyed out, with the reason.
The choice is kept in `<données>\vr\reglage.json`.

When it is on, each game (not "Régler l'affichage en partie" (Adjust display in game)) gets its own VPinballX.ini, `<données>\vr\VPinballX.ini`, or the double of a game with friends, rewritten in place.
It is a copy of the cabinet's, which keeps `[PlayerVR] AskToTurnOn = 2`, with:

- `[PlayerVR] AskToTurnOn = 1` ("Autodetect"): VPX 10.8.1 plays in the headset if the runtime answers and the headset is ready, otherwise on the screens, without any question (`Player::Player`).
  The value 0 is never written: without a headset, it would block the cabinet on "Retry connection ?";
- `[PlayerVR] AddBackglass`: at 1, VPX places a panel above the playfield that shows what the backglass window would draw (B2S and PUP plugins).
  At 0 for a table that has its own VR room, and so its own backglass already: it is recognised by its script (`tableHasVrRoom`: `RenderingMode = 2`, a `VRRoom` or `VR_Room` option, or at least three `VR_…` objects, comments left out; 7 tables out of 11 on the development PC);
- `[PlayerVR] PreviewDisplay` and `PreviewFullScreen` (`vrPreviewSettings`): the preview of what the headset sees takes the place of the game window, which does not exist in VR: playfield screen (`[Player] PlayfieldDisplay`) and same mode (`PlayfieldFullScreen`, full screen or windowed).
  The backglass, DMD and topper keep their windows in VR (VPX log of 9 November 2026): putting the preview there would stack them.
  Without this setting, VPX opens a square window in the middle of the main screen.
  Nothing is written when the cabinet's VPinballX.ini already picks the preview screen.
  Worked out again for every game: a screen plugged back in changes its name.
  If VPX mixes up two screens with the same name, the window is brought back onto the playfield screen during the game (`VPX_ANCILLARY_WINDOWS`);
- the VR settings of the previous game: the `[PlayerVR]` section (table orientation and position, which VPX saves when it quits, `LockFeetToGround`…), except the preview screen, and `[Player] VRPreview`.
  After a game with friends, they are taken from the double before it goes (`rememberVrSettings`).

In VR, VPX does not open "Visual Pinball Player", but "Visual Pinball VR Preview" (what one eye sees).
It also creates the backglass, DMD and topper windows, but hidden, and never shows them in VR (their rendering is skipped: "Ancillary windows are not yet supported while in VR mode"): those screens keep the Cyber Pinball background.
The game's INI therefore keeps the cabinet's outputs (`[Backglass] BackglassOutput`, `[ScoreView] ScoreViewOutput`, `[Topper] TopperOutput`, `ANCILLARY_OUTPUTS`): with the headset not ready, the game is played on the screens with that same INI, and the backglass, DMD and topper must be there (on 12 November 2026 they were turned off: the voices of the Aliens PuP-Pack without any video).
A game fallen back to the screens without one of them is reported in the log (`screensFallbackGaps`).
The backglass in the headset does not depend on them: VPX draws it through the plugins, whatever the window mode.
VPX 10.8.1 freezes when quitting a game in the headset (three games out of three on 9 November 2026, nothing in its log after the last frame): when Windows declares the preview hung (5 s without responding) and it stays so 3 s more, after at least 20 s of play, Cyber Pinball closes it (`isHung`); exit code 0xCFFFFFFF ("Close the program" chosen in Windows' "not responding" window, `VPX_HUNG_EXIT_CODE`) is no longer taken as a failed game.
The launcher takes the preview as the game window (`LaunchResult.vr`), and the log says "partie dans le casque" (game in the headset) or "casque pas prêt, partie sur les écrans" (headset not ready, game on the screens).
**One pose, fixed.**
The place of the headset cabinet (`<données>\vr\casque.json`) is the only one: for every game in the headset it is written into the game's INI (`placeVpxSettings`: `[PlayerVR] Orientation`, `TableX`, `TableY`, `TableZ`, and the lockbar if the cabinet is aligned), so the VPX table is exactly where the menu cabinet was.
Nothing moves it by itself: neither the companion (in the Quest room, a space change announced by the Quest is only reported) nor Cyber Pinball.
It only moves on request: "Caler la borne" (Align the cabinet), or keypad 5 (at the menu, the cabinet comes in front of the player; in game, VPX recentres the table for that game only).
Only if nothing gives a place (neither casque.json nor a place saved by VPX, `vrHasSavedPlace`) would the table be put at the origin of the headset space, often around the player; Cyber Pinball then waits for "Startup done" in `vpinball.log`, and presses VPX's recentring key for it, if VPX has the foreground (`VRCenter`, keypad 5: `vrCenterKey`, `centerWhenStarted`): the table comes in front of the player, lockbar at `[Player] LockbarHeight` (85 cm by default).
Keypad 5 recentres it by hand, 8 and 2 raise and lower it; VPX keeps this place when it quits.
During a game in the headset, both MagnaSave buttons open the VPX menu directly (its key, F12 by default), which shows in the headset: its "Virtual Reality Settings" page recentres and moves the table.
The Cyber Pinball menu, on the screens, would not be seen there.
The VPX menu is drawn in the headset only, over the picture of both eyes ("LiveUI" pass after `ApplyStereo`, `Renderer.cpp`): the preview does not show it.
Closing the preview window stops the game like Escape (`SDL_EVENT_WINDOW_CLOSE_REQUESTED`, `CS_STOP_PLAY`): with `-Play`, VPX saves the VR settings and closes, and Cyber Pinball goes back to the menu as after any game.

**Load during the game.**
During a game, in the headset or not, the menu stays at rest: its windows keep a still image behind VPX, the headset companion has stopped after handing over, and its screens rendered off screen are closed.
To check it on the cabinet, every 5 s the menu reads what its processes take (`app.getAppMetrics`: main, Chromium GPU, screen pages, others) and what VPX takes (`GetProcessTimes`, `processCpuMs` in `packages/win-displays/src/processes.ts`), as a percentage of one core, without starting or waking anything; at the end, a log line sums it up ("Charge pendant la partie (dans le casque) : Cyber Pinball 1,2 % d’un cœur en moyenne, 3 % au plus (principal 0,4 %, GPU de Chromium 0,3 %…) ; VPX 95 % d’un cœur en moyenne…", Load during the game (in the headset): Cyber Pinball 1.2% of one core on average, 3% at most (main 0.4%, Chromium GPU 0.3%…); VPX 95% of one core on average…).
It is used to compare before and after a change (Link settings, driver, VPX version).
Code: `app/src/game-load.ts`, `packages/core/src/game-load.ts`, test [game-load.test.ts](../../packages/core/src/test/game-load.test.ts).

Limits: the Cyber Pinball menu stays on the screens (Virtual Desktop shows the desktop in the headset); no DMD in the headset for a table without a VR room (VPX only adds the backglass there, and its plugins cannot place an object in the scene); a setting other than the VR ones, changed during a game in the headset, is kept only if it is saved for the table ("Réglages de VPX" (VPX settings) sets the others for all games).
Tests: `packages/core/src/test/vr.test.ts`.

#### Menu in the headset

With virtual reality on and the headset ready, the Cyber Pinball menu also shows in the headset, laid out as a cabinet: the playfield lying in front of the player, tilted by 6.5°, the flipper edge towards them, the lockbar 85 cm above the floor; at the far end of the playfield, upright, the DMD (or FullDMD), the backglass above it, then the topper.
On a real aligned cabinet, each screen keeps its real size (EDID or size entered in the wizard; otherwise a default width).
At a desk, or without an aligned cabinet, the head takes a cabinet's proportions (`STANDARD_HEAD`): the backglass slightly wider than the playfield (1.05 times), the DMD half as wide as the backglass (a quarter of its area), centred below, the topper very small (0.4 times the backglass), sitting on it; each keeps its picture's proportions.
In every case, the playfield at least that of a 42-inch cabinet (`MIN_PLAYFIELD_M`, 93 cm: a 17-inch desktop playfield would make a toy cabinet).
You navigate with the cabinet buttons as usual: the screens do not change, and Cyber Pinball keeps the foreground.

The menu is drawn separately for the headset (`app/src/casque-vues.ts`): one Cyber Pinball window rendered off screen per cabinet screen, the same page as on the screens, the playfield in the cabinet layout (portrait), whatever the PC screen, which keeps its menu in landscape.
Windows shrinks a window, even a hidden one, to the work area of the main screen (1920 × 1032 on a 1080 screen): the page keeps its screen's proportions and a zoom gives it its layout (`headsetViewSize`).
Their pictures are GPU textures (`webPreferences.offscreen.useSharedTexture`): their NT HANDLE is duplicated into the companion (`openHandleTarget`, `packages/win-displays/src/handles.ts`), a new one for every picture (Electron opens one per picture and Windows recycles their numbers), and Electron takes its texture back when the companion answers "libre".
These windows hear nothing, receive no button, and what they send on their own is ignored (`isHeadsetView`).
The native companion `cyberpinball-casque.exe` (`packages/casque-vr`, C++, Direct3D 11 and OpenXR) shows each picture as an OpenXR panel ("quad" layer); without those windows, it duplicates the PC screens (DXGI desktop duplication).
It opens no window.
Switching between the PC and the headset: with the headset on, the menu is drawn for it alone, and the PC screens rest ("Dans le casque" (In the headset), nothing else to draw); taken off, or the Meta menu open (OpenXR session no longer "FOCUSED", "porte 0"), nothing is rendered for the headset any more, but the PC screens stay on "Dans le casque": no back and forth every time the headset is lifted.
They only take the menu back when the headset is switched off or Link is cut (see below).
The OpenXR loader is `openxr_loader64.dll` from the VPX copy, loaded at run time: nothing is installed in Windows.
Cyber Pinball (`app/src/casque.ts`) starts it when virtual reality is on and the runtime is present, describes the panels to it (`packages/core/src/casque.ts`, `headsetPanels`, one line per screen on its standard input), and starts it again every 15 s while the headset is not ready.
Before a game, Cyber Pinball hands over to it ("releve"): it keeps the headset, loading screen included, until VPX takes the player's gaze (its OpenXR session is no longer "FOCUSED"), then stands by, drawing nothing ("releve … veille"); never the Meta home between the menu and the table.
When the game ends, the companion starts a fresh session (`HeadsetMenu.restart`): a fresh session takes the headset by itself (about 1 s), whereas the session standing by waited for the player to pick it again in the Link home (5 to 11 s, test of 10 November 2026).
A session stopped by the runtime ("session-arretee": Link home, application picked again) starts a fresh session at once; it is not a lost headset.
Two minutes at most if VPX does not take the headset; game on the screens (headset not ready for VPX): stopped at once.
In the headset, the playfield is in portrait, as on a cabinet, even with a landscape PC screen: its page rendered for the headset is turned a quarter (`headsetTurn`) and takes the cabinet layout.
Once per startup, a few seconds after the first pictures, the companion saves each panel's picture as it sends it to the headset (`<données>\logs\casque\<role>.bmp`): a defect seen in the headset can be compared with it.
The cabinet stays where it is in the room, like an object: its floor position and heading are kept in `<données>\vr\casque.json` and given back to the companion at each start ("ancre"), after a game as at the next startup.
Without a kept place, it settles in front of the player at the first gaze the headset really tracks ("TRACKED" position and orientation: lying down or not worn yet, the headset only gives a frozen pose).
Keypad 5 (VPX's recentring key) and the headset's recentring (Meta button held) bring it back in front of the player.
A screen is only copied to the headset when its picture changes (a pointer move alone does not count): a still menu costs nothing to the GPU or to Link.
**Smoothness** (test of 10 November 2026: "it moves a little too much, it is not very smooth"): the companion's frame loop never waits for the GPU any more; each copied Electron texture is given back ("libre") when an event query issued after the copy has completed, read without waiting on every turn (before, `gpuFinish` waited there for all the GPU work, mipmaps included, on every picture received, enough to miss headset frames and let its reprojection make the screens shake).
With the headset on, the companion logs its cadence every 10 s: headset frequency, frames per second, skipped frames (gap between predicted display times), longest copy and render, pictures received ("cadence casque …").
The scene never moves by itself: no animated halo, nothing else.
**Stable screens whatever the frame rate** (test of 10 November 2026: "it makes you feel a bit sick" when turning the head).
Measured: 14 to 56 frames/s from the companion for 72 Hz ("cadence casque"), and, in Oculus's performance log, 147 to 1,359 application frames per minute for 4,320 expected, 291 to 519 PC frames lost per minute, most with a loaded CPU, ASW on ("ASW Enabled") over a Link cable.
The pose chain was right (`xrWaitFrame`, then `xrLocateViews` at `predictedDisplayTime`, the rendering, and `xrEndFrame` at that same time, everything laid in STAGE), but the screens were drawn in the projection layer, without depth: each late frame was shown again with the head rotation only, and screens one metre away slid as soon as it moved sideways.
Outside alignment, the screens are therefore "quad" layers laid in the room: the runtime composes them again at every headset frame, at their exact place, whatever the companion's frame rate.
The projection layer (the rest of the scene, and the screens during alignment, where the tip of the controllers passes in front) is submitted with its depth (XR_KHR_composition_layer_depth, near 5 cm and far 50 m like the projection: `NEAR_Z`, `FAR_Z`); at launch the companion says "profondeur soumise au runtime" (depth submitted to the runtime), or why it is not.

**Graphics profile of games depending on the machine** (`packages/core/src/vr-profil.ts`).
The companion reports the graphics card driving the headset ("carte <MB> batterie|secteur <name>", card MB battery|mains name, kept in `<données>\vr\carte.json`).
The profile is chosen on general criteria, never on a model name (`vrGraphicsProfile`):
- **puissant** (powerful): 10 GB of video memory or more, desktop machine (a cabinet with a 2080 Ti): `AAFactor` supersampling 1.25, standard FXAA, static ambient occlusion, static and ball reflections, bloom kept;
- **standard**: 6 GB or more, or a laptop (the development PC, 8 GB Quadro RTX 4000): `AAFactor` 1, fast FXAA, no ambient occlusion nor bloom, static reflections;
- **prudent** (cautious): less than 6 GB, or unknown card: like standard, ball reflections only.
All of them turn off MSAA (at least 4 samples in VPX, too costly at headset resolution), screen-space reflections (`SSRefl`) and motion blur.
The profile is only written in the VR INI's empty keys: a setting chosen by the player wins.
`[PlayerVR] ResFactor` is never written: VPX 10.8.1 compares the requested resolution with a texture limit read before its renderer starts, and always falls back to the headset's recommended resolution ("Requested resolution exceed the GPU capability" in VPX's log).
Rendering resolution is therefore set in the Oculus application (below).

**Sound in the headset** (test of 10 November 2026: the sound stayed on the PC, never in the headset's earphones).
Cyber Pinball looks for the headset's audio output among Windows' outputs, on general criteria (`headsetAudioOutput`: runtimes and headset brands in the output's name, Link's "Virtual Audio Device" first; never the "Steam Streaming" outputs nor the PC's).
As long as the menu is in the headset, the menu music, interface sounds and the Juke-box play on it (`menuOutput`); in a game in the headset, VPX too, the table's and the backglass's sound (ROM, PuP, music), through the game's INI (`[Player] SoundDevice` and `SoundDeviceBG`, `vrAudioSettings`).
Outside the headset, everything goes back to the configuration's output ("Son" step), the cabinet's INI never being touched.
Without a headset output (Link not plugged yet: it is searched for every 30 s), the sound stays on the configuration's output, and the log says so ("Son dans le casque : …").

**Link readings at every game in the headset** (`noteLinkStats`): at the end of the game, Link's statistics minute by minute, read from Oculus's performance log (`%LOCALAPPDATA%\Oculus\PerfLog_*.json`), are logged: frames presented, lost, shown again more than 5 times (VPX gave no new one), encode resolution; then the per-minute summary, with the worst minute and the profile applied ("Link, bilan de la partie (profil VR standard (8 Go de mémoire vidéo, portable, …))").
On 10 November 2026, before the profile: 541 frames shown again more than 5 times per minute on average, 733 in the worst minute, out of 4,320.
Aim for less than 50.

**Link settings, outside Cyber Pinball.**
Two places:
- **Meta Quest Link application** (on the PC) > Devices > the headset > Graphics preferences: **refresh rate** (72, 80, 90 Hz) and **render resolution** (the slider, which changes the recommended resolution VPX takes).
- **Oculus Debug Tool** (`C:\Program Files\Oculus\Support\oculus-diagnostics\OculusDebugTool.exe`, to reopen after each PC restart): **Encode Resolution Width** (Link's encode width: the sharpness the headset receives), **Encode Bitrate (Mbps)**, **Asynchronous Spacewarp** (ASW).
Recommended values, to check against the Link summary:
- **puissant** (cabinet, 2080 Ti): 80 Hz if the summary stays below 50 frames shown again per minute (otherwise 72 Hz); render resolution 1.2×; encode width 3,664; bitrate 300 Mbit/s over a USB 3 cable (200 over Air Link); ASW "Auto".
- **standard** (laptop, Quadro RTX 4000): 72 Hz; render resolution 1.0×; encode width 2,784 (2,304 by default on this machine, 1,152 dots wide per eye: the sharpness ceiling of the test); bitrate 200 Mbit/s over a cable (150 over Air Link); ASW "Auto".
- **prudent**: 72 Hz; render resolution 0.9×; default encode width and bitrate; ASW "Auto".
  `cyberpinball-casque.exe --diagnostic` lists each graphics card, its screens and what their duplication gives, without showing anything in the headset.

The detail of the "Réalité virtuelle" (Virtual reality) entry says where it stands: "menu de Cyber Pinball dans le casque" (Cyber Pinball menu in the headset), "menu dans le casque dès qu'il est prêt" (menu in the headset as soon as it is ready), or "compagnon absent de cette version" (companion missing from this version).
The companion is built with the application (`npm run deployer`, or alone: `npm run casque-vr`) when CMake and the Visual Studio 2022 C++ tools are installed; it only depends on Windows DLLs.

Around the screens, the decor decided on 12 November 2026: a pinball cabinet dressed in Cyber Pinball colours, inside an egg-shaped observation capsule open to space.

- **The cabinet**: a continuous glass frame that forms the lockbar, side panels reading "C Y B E R  P I N B A L L", arcade buttons with their glow, plunger, coin door, angle-iron legs, and a head with a speaker on each side of the DMD.
- **The sky**: nebulae, twinkling stars, and a distant passing object every 25 to 45 s, high up or to the sides, never in front of the playfield or the backglass.
- **Seamless sky**: the seam of the nebula texture (u = 0, right in front of the player, from the zenith to the horizon) is blurred in one piece by `scripts/decor-textures.cjs`, which rejects any column differing from its neighbours by more than 8%.
  The `casque-rendu.test.ts` test renders the sky alone (`ciel-seul`) from 12 angles, over 360° and up to the zenith, and rejects any abnormal column.
- **Construction**: Cyber Pinball builds the decor from the panels (`packages/core/src/decor.ts`, `buildDecor`), with the mockup's lighting baked into the vertices.
- **File**: it writes it as glTF (`glb.ts`) to `<data>\vr\decor.glb`, rebuilt only when the panels change.
  Its textures are in `packages/casque-vr/decor` (drawn by `scripts/decor-textures.cjs`) and shipped in `natif\decor`.
- **Display**: the companion loads it (`decor <path>`, `packages/casque-vr/src/decor.cpp`) and draws it in the projection layer, with depth.
  The sky is at infinity, its stars computed per pixel.
  The glows take the table's tint (`teinte <#rrggbb>`).
- **Screen images**: nothing of the decor lies on them (`packages/core/src/test/decor.test.ts`).
- **In the menu only**: in game, nothing from Cyber Pinball surrounds VPX's table.
  When VPX takes the headset, the companion goes on standby without drawing anything and frees the decor from graphics memory; it reloads it on return to the menu ("reprise").
- **Without the textures**: the companion keeps the previous matte floor (`headsetScene`).
- **No flicker**: two faces facing the same way, less than a millimetre apart, fight over depth and flicker in the headset (the companion draws both sides of faces).
  `coplanarConflicts` (`packages/core/src/decor-controle.ts`) looks for them across the whole decor; the decor test requires none, for every configuration.
  Glows sit 1.5 mm off their support; the front, back and bottom panels sit between the side panels, never in their plane.
- **Cabinet shape**: lockbar and side rails in brushed steel, drawn from photos of real cabinets.
  The lockbar is a hollow steel sheet capping the front corner of the cabinet, with a rounded nose and a lip down the front; its corners wrap onto the sides, and its top matches the calibrated real lockbar.
  The glass and the side rails are almost flush, 6 mm below its top; the screen sits where calibration puts it, 4 cm below the glass.
  The head rests on the back of the cabinet (the cabinet reaches its back); its side panels flare slightly upward and forward, like a cap peak.
- **One companion at a time**: at the end of a game, the companion restarts on a fresh session; the next one is only launched once the old one has exited, and an old one exiting never closes the next one's screens or texture channel (`CompanionCycle`, `packages/core/src/compagnon-cycle.ts`).
  Fault fixed on 12/11/2026: after each game, the menu responded but no screen reached the headset any more.
  The `casque-rendu.test.ts` test renders the scene offscreen after five standby/resume round trips (`cycles 5`): same image, screens included.
- **Log alerts**: "[avertissement] Casque : aucune image des écrans n'arrive au compagnon…" when, headset worn, no screen image has arrived since the companion started; "Casque : erreur ecrans pas soumis au casque 6 s apres …" when a screen is still not submitted to the headset 6 s after it was put on or resumed.
- **To check in the headset**: the companion's frame rate.
  Whatever is in the projection layer slides away from the screens when it cannot keep up (test of 10 November 2026).

Outside alignment, the screens are "quad" layers, recomposed by the runtime at every headset frame.
During alignment, they move to the projection layer, with depth (`scene::ImageRenderer`, `packages/casque-vr/src/scene.cpp`), so that the markers and the controller tips pass in front of the playfield as in the room.
Each screen image keeps its mipmaps (`scene::makeImage`) and is read with anisotropic filtering: the lying playfield stays sharp at an angle without shimmering.

When a table starts, everything fades to black in 300 ms (`XR_KHR_composition_layer_color_scale_bias` when the runtime has it).

`--rendu-essai <scène> <image.bmp>` renders the scene off screen, the screens carrying an oriented test image (top-left corner red, top-right green, bottom-left blue).
Extra lines in the scene:
- `decor <path.glb>`;
- `teinte <#rrggbb>`;
- `vue <x> <y> <z> <pitch> <yaw>` (eyes in metres, angles in radians);
- `temps <seconds>`.

**Controllers: one rule, in the menu as in game** (`packages/core/src/manettes.ts`, `headsetControls`, pinned by [manettes.test.ts](../../packages/core/src/test/manettes.test.ts)).
A = confirm, always; B = back or cancel, always; the thumbsticks (both) move the selection, repeated while held; the triggers are the flippers in game, previous and next in the menu (like the cabinet flippers, repeated too); the grips are the MagnaSaves, in game only; X goes to the next collection in the menu (like the cabinet's right MagnaSave on the wheel; elsewhere, between the list and its actions), the credit in game; ≡ on the left controller opens the headset menu (in the Cyber Pinball menu) or the VPX menu (in game).
In the menu, the companion reads the OpenXR actions (`oculus/touch_controller` profile) on every frame while the menu has the player's gaze, and sends "bouton <nom> 1|0" on every change: `start`, `exit`, `menu`, `collection` (X), the triggers, and the directions of both thumbsticks (`haut`, `bas`, `gauche`, `droite`: the dominant axis, pressed beyond 0.6, released below 0.4).
Cyber Pinball hands them to the menu through the path of the cabinet buttons (`HEADSET_BUTTONS`, `headsetButton`, `headsetKey` in `app/src/frontend.ts`).
Headset taken off, Meta menu open or game launched, nothing arrives any more, and any held button is released.
**In game**, VPX 10.8.1's OpenXR bindings apply (`XRInputHandler.h`), and its defaults did not follow this rule: B gave a credit, X opened the VPX menu, and the left thumbstick click aligned the table on the controllers, continuously (`VRControllerCalibration`, `m_controllerViewCentering`: the table then follows the middle of the two controllers, at their height).
So the INI of every game in the headset receives the rule's bindings (`vpxHeadsetInput`, `VPX_HEADSET_MAPPINGS`): A = Start, and "increase / confirm" in the VPX menu (`UIRight`); ≡ = the VPX menu, and back in that menu (`InGameUI`); B = pause and resume (`Pause`: the VPX menu, stuck to the eyes in VR, no longer opens by accident, decision of 10 November 2026); thumbsticks = up, down, left, right in that menu (the left one also nudges the table, the right one pulled back cocks the plunger, as by default); triggers = flippers (staged at half travel); grips = MagnaSave; X = credit; Y = launch the ball; both thumbstick clicks, pressed together 3 s = align the cabinet, in the menu as in a game (nothing else).
Each action keeps its keyboard keys and cabinet buttons; VPX's automatic layout is turned off for the controllers (`[Input] Device.OpenXR.NoAutoLayout = 1`), otherwise it would put all its bindings back as soon as one is missing (`InputManager::SetDeviceDefaultMapping`); the plunger and nudging on the thumbsticks are added as sensors if they are not there (`PlungerSensorCount`, `NudgeSensorCount`).
The headset menu shows this legend, for the menu and for the game.
**Controllers wizard** (for every headset and every configuration): the companion reads each button and axis of the catalogue (`CONTROLLER_ELEMENTS`: triggers, grips, A, B, X, Y, left and right ≡, thumbstick and trackpad clicks, thumbsticks, trackpads), bound for each OpenXR interaction profile that has it (Quest Touch, Valve Index, HTC Vive, Windows Mixed Reality), and reports the profile plugged in ("profil touch").
Each profile has its default setting (`defaultControllerSetting`); the Touch one is the rule above.
The first time a headset without a setting for the active configuration is worn, the wizard opens by itself (before alignment): the buttons suggested for these controllers, then confirm to keep them, or back to set them one by one, like the cabinet's "Lanceur" (Plunger) step.
**Pause, and the only way out of a game** (test of 10 November 2026: Y quit too easily, and a setting without an exit trapped the player).
"Retour, Pause" (Back, Pause) is the wizard's required function, for every headset; "Quitter la partie" (Quit the game) is optional, and no default setting gives it.
While a game loads in the headset, the backglass says in large type "B : pause · tenu : quitter" (B: pause · hold: quit; the button of the setting).
**In the game, the VPX plugin "CyberPinball"** (`packages/vpx-vision3d/src/cyberpinball.cpp`, logic in `pause.h`, installed in `<VPX>\plugins\cyberpinball` like Vision 3D, `app/src/pause-vr.ts`): a short press on Pause, VPX pauses itself; the plugin notices (VPX's game time, `GetGameTime`, has not moved for 0.15 s) and shows "PAUSE", "REPRENDRE" / "QUITTER" (RESUME / QUIT), the current choice in green in a frame, and below, in large type, the keys reminder with the setting's real buttons ("JOYSTICK : CHOISIR" then "A : VALIDER", Stick: choose, A: confirm; `[Plugin.CyberPinball] Help`, one line per piece split by "·").
The stick (up "Reprendre", down "Quitter": VPX's `UIUp` / `UIDown` actions), the flippers or the MagnaSave choose; confirm (Start) confirms; Pause again also resumes.
"Reprendre" sends VPX's Pause key (P) to its window (VPX reads the keyboard of all its windows in VR), then, with no effect after 0.5 s, the same key through `SendInput` if VPX has the foreground; still no effect, the menu says so ("B : REPRENDRE", B: resume, `ResumeHint`).
A press held **1.5 s** (`QUIT_HOLD_S`), the game quits: a circle of 48 strokes fills in green around "QUITTER" (it appears after 0.2 s, not to flicker on a short press), releasing earlier cancels.
**Quitting is guaranteed**: the `ExitGame` action (like Escape: the table's script sees it), then, if the game still runs 0.8 s later, closing VPX's windows (`WM_CLOSE`, `SDL_EVENT_WINDOW_CLOSE_REQUESTED`: the game stops whatever menu is open), asked again as long as it runs.
**What the plugin never holds back** (test of 10 November 2026: a stuck game, neither Pause nor Escape answered, the player had to close Cyber Pinball).
Cause: `OnActionChanged` gives the plugin the action's **internal** number (`InputManager`, creation order), not the API's `VPXAction` enumeration; the plugin mixed them up: 15, "Pause" for it, is the credit in VPX, so the credit opened its menu, the real Pause (22) and the real exit (24) were then swallowed, and its attempt to pause VPX failed ("A plugin requested to set state of undefined action #15": VPX does not let a plugin inject Pause).
The watchdog saw nothing: VPX was not frozen, it drew, only its exits were held back.
Fix of the class: a table of VPX 10.8.1's internal numbers (`commandeVpx1081`, `pause.h`), checked during the game on every action VPX binds to the API (its state read by `GetInputState` must be the announced one); on a mismatch, or with another VPX version than 10.8.1, the plugin goes passive and swallows nothing.
And a single rule to swallow an action (`Pause::avaler`): never Pause, the exit (Escape, `ExitGame`), VPX's menu or an unknown action; the rest only during its menu, and nothing once quitting is asked.
VPX's menu open (≡): Cyber Pinball's pause steps aside.
On Cyber Pinball's side, during a game in the headset, **Escape on the keyboard** is taken by the application (global shortcut) and closes VPX, whether it has the keyboard or not; Ctrl+Shift+K stays the forced stop of any game.
Invariants fixed by [sortie-garantie.test.ts](../../packages/core/src/test/sortie-garantie.test.ts) (with any controller setting of every headset, Escape stays bound to VPX's exit and Pause has a button; the plugin never swallows Pause, the exit or VPX's menu) and by the pause bench.
**Framed backglass** (same test: the backglass content distorted).
VPX draws an ancillary renderer over the flasher's whole surface, whatever its shape: its backglass in VR is 4:3 (1.2 × the table's width), and B2S stretched its image there, PuP its root screen (laid over the whole surface, `PUPManager::Render`).
Outside the pause, the plugin, first among the backglass renderers, draws the next renderer itself through an intermediate context (`dessinerCadre`): what the renderer draws in its own surface is laid in the backglass with its proportions kept, centred (`cadrer`, `pause.h`), the bands staying on the flasher's black background.
The renderers' order is given by Cyber Pinball (`[Plugin.CyberPinball] Order`, from the `[Backglass] Priority.*` priorities, at equal priority B2S then PuP as VPX loads them, without those cut by a negative priority); PuP not knowing its shape, its backglass's shape is given to it (`PupRatio`, 16:9 by default).
The pause, drawn in a 4:3 frame of 1000 × 750, texts reduced to 940 wide, fits whole in this backglass.
**Visible part of the backglass** (test 0.1.9-essai.50, *The Matrix*: "backglass still cut at half its height"; the proportions had nothing to do with it).
Proof by the table's geometry: VPX lays its backglass in the plane of the top of the playfield (y = 0), its bottom at the height of the top of the glass (`player.cpp`); the cabinet of *The Matrix*'s VR room (`PinCab_Backbox`, layer `VRCab`, shown in VR by the script, opaque material, image without alpha) encloses it and hides its bottom 46 % from the player's eyes; the top shows through the panel where the table showed its own backglass (`VR_PupBackglass`, WebP image with an alpha channel, transparent).
For every table that gets VPX's backglass, Cyber Pinball computes the part nothing opaque hides (`vrBackglassView`, `packages/core/src/fronton-vr.ts`): every triangle of the primitives between the backglass plane and the eyes (in the middle, 30 cm behind the bottom of the playfield, 45 cm above), projected towards the eyes, rasterised on a 160 × 120 grid; a primitive counts if it is opaque (material without active opacity, not additive blend, image without alpha) and visible in VR (visible in the file, or part of the VR room: "VR…" name, layer or collection).
An object outside the VR room whose visibility the script changes (*Terminator 2*: `Cab_FS` or `Cab_DT` depending on `Table1.ShowDT`) does not count: the log calls it "maybe".
The largest free rectangle is the zone (`[Plugin.CyberPinball] Zone`, left, top, right, bottom fractions): the plugin draws the framed backglass and the pause in it, proportions kept.
Computation kept per table (`data\vr\fronton-zones.json`, the file's path, size and date), done ahead at the backglass review one minute after launch (2.5 s for *The Matrix*, 220 MB).
On this PC on 10 November: *The Matrix*, top 53 % visible; *2001*, *Back to the Future*, *Star Trek*: all of it; *Terminator 2*: all of it, its two cabinets called uncertain.
**Measures and captures of every game in the headset**: every 5 s, the plugin writes into `data\logs\casque-vpx.txt` VPX's frames per second and the largest gap between two, the times VPX draws the backglass, the times PuP draws, the new frames of the most active PuP video (PuP creates a fresh texture for each frame, `PUPMediaPlayer::Render`), the game time's speed, the pumped windows; it captures VPX's VR preview window twice (8 s after the start, and at the first pause menu), as a half-size PNG into `data\logs\captures-casque` (the last 8 kept), without showing anything (`PrintWindow`, or the screen area under the window if the picture is black; `encoderPng` encoder, `pause.h`).
At the end of the game, the log gives the summary ("Casque, mesures de VPX (… relevé(s) de 5 s) : VPX … images/s …", "Casque, capture de l'aperçu VR …").
**Backglass and DMD of every table in the headset** (`packages/core/src/vr-sources.ts`, test on the cabinet of 12 November 2026: *The Matrix* without its PuP-Pack, nothing; *Terminator 2*, nothing; *Back to the Future*, a backglass but no DMD; *City Hunter*, an empty grey DMD).
Common mechanism: VPX 10.8.1 draws no ancillary window in VR; the DMD (PinMAME, FlexDMD, UltraDMD, AlphaDMD) only reaches the headset if the table has a DMD object in its scene.
Rule: every table in VR has a backglass and a DMD.
On the backglass VPX lays (tables without a VR room, or a VR room capturing PuP), the plugin reserves a DMD band under the backglass (`[Plugin.CyberPinball] DmdBand`, 25 % of the visible part) and draws in it the first source that draws (`DmdOrder`: PuP, then ScoreView, the DMD of PinMAME, FlexDMD, UltraDMD and AlphaDMD, then B2S), failing that Cyber Pinball's DMD image (`DmdImage`); the band only shows if a source draws in it (a blank try every 0.5 s as long as none has drawn): never an empty frame.
The backglass: PuP, B2S, then Cyber Pinball's backglass image (`BackglassImage`, the table's media or the defaults, `resolveMedia`, images only), then the background.
View mode of games in VR: desktop (`[Player] BGSet = 0`, `VR_VIEW_MODE`): the cabinet's INI is in cabinet mode, and scripts then showed their cabinet model in front of VPX's backglass (*Terminator 2*: `Cab_FS` instead of `Cab_DT`); the visible part of the backglass accounts for what the script shows in desktop mode (`desktopVisibility`: "If DesktopMode Then … Else … End If" blocks, direct or through a variable from `Table1.ShowDT`; kept zones rule `ZONE_RULE` = r2).
If VPX falls back to the screens with this INI (headset seen by the companion but OpenXR not ready), the cabinet shows the desktop view: the log says so (`screensFallbackViewMode`, next to `screensFallbackGaps`); the cabinet's ancillary outputs stay on.
**A VR room's DMD frame** (*City Hunter*, same day: a grey DMD, while its VR room shows PuP's FullDMD).
It is a flasher in DMD mode (`vpxDmdFrames`, `IDMD` or `RDMD` tags), where VPX 10.8.1 only shows a controller display source, the largest one (`ctrl://default/display`, `ResURIResolver`): PinMAME, FlexDMD, UltraDMD.
The PuP plugin publishes none, and its FullDMD only goes to the ScoreView window, never rendered in VR.
Cyber Pinball's plugin therefore publishes its own, at 512 × 288 (`[Plugin.CyberPinball] RoomDmd`, `roomDmdSetting`): PuP's DMD screen drawn in software (`poserTexture`, `pause.h`, tested on the bench), otherwise the table's DMD image.
Same chain as the band: PuP, then the script's DMD (the plugin then publishes nothing), then the image.
Log: the frame and its source at each game, at the startup survey the tables whose frame Cyber Pinball fills, in the summary what the plugin drew there ("salle dmd=").
**Screens filled, for every table** (same day, *The Matrix*: its PuP-Pack too small in the backglass; it was laid out as an assumed 16:9).
Every source (PuP, B2S, ROM DMD, image) fills the visible part of its frame (backglass, DMD band, VR room DMD frame): proportions kept, cropped by 12 % at most on one axis (`ROGNE_MAX`, beyond that, bars), centred horizontally, resting at the bottom (the backglass sits on the DMD), centred when cropped (`remplir`, `pause.h`, tested on the bench).
Nothing specific to a table: the visible zone comes from the VR room (`vrBackglassView`), the shape of the room's DMD frame from its flasher (`flasherRatio`, `RoomDmdRatio`), PuP's from what it draws: the largest image it lays over its whole surface gives the shape of its screen ("ratio fenetre="), taken at once and reused from the next game (`PupRatio`, `PupDmdRatio`, `vr-ecrans.ts`, file `<données>\vr\ecrans-vr.json`).
The plugin measures how much of each frame is filled (share of the zone covered, `couverture`, `remplir_*` columns of the measures); under 85 % (`VR_FILL_MIN`), the log says so at the end of the game, and Cabinet health (Headset check) lists the tables: "VR : écran mal rempli".
As a last resort, the player adjusts it, on the running table: Pause, "Ajuster les écrans" (Adjust screens), the frame (Backglass, DMD), then the sticks for the position, the grips (MagnaSave) for the size, A keeps, B goes back (the controllers' B is the credit in VPX: outside this menu it stays a credit).
The adjustment is kept for the table ("reglage", `Screens`) and applies from the next frame.
**Backglass, full DMD and scores DMD** (same day: *2001*, PuP's full DMD without any score; *Terminator 2*, *Back to the Future*, a DMD seen over the backglass artwork).
Three distinct places: the backglass (PuP, B2S, image); under it, the full DMD band, the large background area (`DmdOrder` = `PUP,B2S`: screen 5, otherwise 1, of the PuP-Pack, then the .directb2s DMD image, which already carries B2S's DMD, `ScoreViewDMDOverlay` = 1); and the scores DMD (PinMAME ROM, FlexDMD, UltraDMD), which the plugin draws itself (`dessinerScores`, the largest display source of another plugin, whole and never cropped): over the full DMD, in the centre, or alone in the band.
The band takes the height the full DMD's shape asks for (between 25 and 40 % of the visible zone).
Never a DMD overlaid on the backglass in VR (`BackglassDMDOverlay` = 0).
A VR room's DMD frame follows the same rule: PuP's full DMD, the scores over it.
A ROM is recognised by `VPinMAME.Controller` or `LoadVPM`, no longer by `cGameName` alone (which original tables keep for their .directb2s).
To check without a headset, the plugin renders in software what it draws on the backglass, 8 s after the start and at the pause (`fronton-…-debut.png`, `-pause.png` in `captures-casque`, a "composition" line with each frame's place), and the room's DMD (`dmd-piece-…`).
A VR room of its own (*City Hunter*) keeps its backglass and DMD, fed by its script: Cyber Pinball cannot fill them.
In the log, at every game: "sources dans le casque : fronton …, DMD …" ("VR : pas de source DMD ni de fronton pour cette table" when one is missing); at the startup review, "N table(s) sans source de fronton ou de DMD dans le casque"; the cabinet's health, "Casque" (Headset) check: "VR : pas de source DMD ou fronton pour N tables" (VR: no DMD or backglass source for N tables), towards Missing media; after the game, "Casque, sources dessinées : fronton …, DMD …" (what the plugin really drew).
**Headset not detected**: VR option ticked but the headset off or not connected (the companion does not find it, a state other than "shown"), the game starts in normal mode, with no wait and no Link screen, with a short message ("Casque non détecté : partie en mode normal", Headset not detected: game in normal mode); the option stays ticked.
**Mirror on the playfield** (System menu > My cabinet > Virtual reality and 3D vision, `vr-mirror` entry): one eye of the headset on the playfield screen during the game.
Off by default: VPX cannot turn it to portrait (`[Player] VRPreview` only has none, left eye, right eye, both eyes), and copying it in 4K full screen every frame costs graphics card time for a picture spectators see lying down; off, the preview is no longer drawn (`VRPreview = 0`) and its window shrinks to a 320 × 180 stamp in the playfield's corner (`VR_NO_MIRROR`), the screen keeping Cyber Pinball's.
**Headset network** (`packages/core/src/vr-reseau.ts`, diagnosis of 11 November 2026 on the cabinet: VPX held 68 to 72 frames/s for 72 Hz and the PC rendered in 4 ms a frame, but Link lost 7 to 37 % of frames over Air Link, bitrate down to 15-33 Mbit/s, network round trip up to 1.9 s; the PC itself was on Wi-Fi, signal 49 %, Ethernet cable unplugged: two wireless hops).
Link's transport comes from the last minute of Oculus's performance log (`linkTransport`: Air Link records the headset's Wi-Fi, `wifi_rssi`, the cable does not); the PC's network adapter, from the default route (`PC_NETWORK_COMMAND`, windowless PowerShell: `Get-NetRoute` then `Get-NetAdapter`), recognised as wireless by its physical medium ("Native 802.11", `NdisPhysicalMedium` 1 or 9), whatever its brand.
Read when the headset is put on and at every game.
Air Link while the PC is on Wi-Fi (`airLinkOverWifi`): while a game loads in the headset, under the pause reminder ("Air Link avec un PC en Wi-Fi : des images se perdent. Reliez le PC au routeur par un câble Ethernet, ou utilisez le câble USB Link.": Air Link with a PC on Wi-Fi, frames get lost; connect the PC to the router with an Ethernet cable, or use the USB Link cable), once per headset session (again after taking it off at the menu, never during a game); and in the cabinet's health (System menu > My cabinet), "Casque" (Headset) check, to check, towards "Réalité virtuelle" (Virtual reality).
After each game, the log gives Link's network ("Link, réseau de la partie (Air Link) : … % d'images perdues, … coupures par minute, débit d'encodage …, débit utile …, aller-retour réseau au 99e centile jusqu'à … ms", `linkNetworkSummary`) and a one-line verdict with VPX's frames/s (`fluidityVerdict`): "réseau en cause" (network at fault) beyond 3 % lost frames (`LINK_LOSS_NETWORK`) while VPX holds 90 % of the headset's rate (`VPX_CADENCE_SHARE`), "rendu en cause" (rendering at fault) the other way round, "réseau et rendu" (both), or "fluide" (smooth).
**Choppy sound of PuP videos** (same test, *The Matrix*).
VPX 10.8.1 does not render ancillary windows in VR (`player.cpp`: "Ancillary windows are not yet supported while in VR mode"): PuP's screens of the ScoreView (FullDMD, screen 5) and of the topper (screen 0), and the backglass when the VR room has an image one, are never drawn.
Yet PuP's player paces its decoding on the drawn frames (`PUPMediaPlayer::Run`: synchronisation relies on waiting for a free slot in the frame buffer): without drawing, decoding moves in jolts, the sound of these videos has no lead any more and comes choppy; it also syncs its videos on the game time, only updated when it draws.
The plugin has every PuP window VPX has not asked for in 0.3 s drawn blank, every frame (`pomper`: a 320 × 180 surface, drawing functions that do nothing).
A watch renderer (`CyberPinball.Veille`, first on the ScoreView and the topper, PuP lowered to 99) notes when VPX draws these windows itself (a flasher of the VR room): they are then not drawn a second time.
Invariants in [pause-vr.test.ts](../../packages/core/src/test/pause-vr.test.ts) and the bench.
**Controllers set the other way round** (same test: confirm on B, back and pause on A): when the headset is put on, the controller wizard says so plainly ("Vos manettes sont réglées à l'envers de l'habitude…", Your controllers are set the other way round…, `controllerOddity`), offers the default setting (A: take it; B: set one by one; ≡: keep one's own, noted `keptAsIs` in the setting's file, never asked again).
It draws on the backglass of the VR scene: VPX 10.8.1 lays a backglass in VR (a flasher rendering the Backglass window externally, `player.cpp`) which draws the plugins' "ancillary renderers" in 3D, at its place in the room (`flasher.cpp`), the first one that draws winning by priority (`[Backglass] Priority.<id>`).
The pause comes first (`Priority.CyberPinball.Pause = 100`, another renderer at 100, like PuP, goes down to 99) and only draws during the menu or the held press: the rest of the time, B2S or PuP draw the backglass.
Labels in the application's language, in capitals of a built-in font (`[Plugin.CyberPinball] Pause`, `Resume`, `Quit`).
Outside the headset, nothing: the plugin is only enabled in the INI of games in the headset (`[Plugin.CyberPinball] Enable = 1`), and never draws in 2D (a cabinet's backglass window).
A table whose VR room has no backglass in the scene (an image backglass) never asks for this drawing: the pause then goes through VPX's notification, less legible.
Bench: `build\vision3d\Release\banc-pause.exe` (built by `node scripts/vision3d.mjs`).

**Audio output in VR** (System menu > My cabinet > Virtual reality and 3D vision, `vr-audio` entry): where the sound of the menu and of games in the headset comes out.
Each press moves to the next choice: Automatic (the headset audio output when Windows knows one, otherwise the cabinet), The cabinet (sound stays on the configuration output, even in the headset), then each Windows audio output.
Useful when the headset has no recognised audio device, or to keep the cabinet sound.

**Headset not on at launch** (`vrWearHint` in `app/src/frontend.ts`, `vrWearCard` in `app/renderer/frontend.js`, pinned by [chargement.test.ts](../../packages/core/src/test/chargement.test.ts)).
VPX waits for the headset to start the table: while nobody wears it, it stays on its first headset frame, without writing anything to its log (12/11/2026, The Addams Family started from the cabinet: over 3 minutes of loading, taken for a freeze).
When a game goes to the headset while it is not on (the companion says so, or it isn't running), the cabinet's playfield and backglass show in large type "Partie dans le casque · Mettez le casque : la table démarre quand il est sur la tête" (Game in the headset · Put the headset on: the table starts once it's on your head), with, one instruction per line, how to stop ("Exit : arrêter", and on the keyboard Ctrl+Shift+K or Esc) and the path to play on the screens (System menu > My cabinet > Virtual reality and 3D vision).
During this wait VPX has the foreground but reads no button yet: the cabinet's Exit (keyboard key or joystick button) is read by Cyber Pinball whatever window is in front (`watchExitWhileWaiting`: keys by `GetAsyncKeyState`, joystick buttons by SDL, every 50 ms, while the instruction is shown and the headset is not on the head); a press stops the game (VPX included) and goes back to the wheel (essai.30: Exit did nothing, the player stayed stuck).
Esc and Ctrl+Shift+K are global shortcuts of any game in the headset.
On screen, the space before ": ; ! ?" and inside French quotes is non-breaking (`typo`, frontend.js): a line never breaks right before ":".
The instruction stays from Start to the end of the game.
It goes away if VPX, finding no headset, plays on the screens.
The log says so: "casque pas sur la tête au lancement" (headset not on at launch).

**Empty backglass in VR** (The Matrix, same test: you could see through it).
Its VR room shows the backglass by capturing PuP's windows (`VR_PupBackglass`, `VideoCapWidth`): PinUp Popper's PuP player allowed it, the one built into VPX 10.8 does not.
For any table whose VR room captures PuP without a backglass flasher rendering externally (`readVpxBackglassDisplays`, `tableUsesPupCapture`), Cyber Pinball adds VPX's backglass (`[PlayerVR] AddBackglass = 1`, `vrNeedsVpxBackglass`), which PuP or B2S fill; as a last resort, the plugin puts an opaque background there (`CyberPinball.Fond`, priority 0) rather than nothing.
Diagnostic in the log, one minute after launch (`auditVrBackglass`): "Réalité virtuelle : N table(s) au fronton vide dans le casque sans correctif …".
One function after another (flippers, confirm and Start, back, headset menu, credit, quit, MagnaSave, launch the ball, plunger, move the selection), "press the button you want"; a button already taken is refused with the function it holds; the back button, once chosen, skips an optional function or returns to the previous step; at the summary, confirm keeps it.
The setting is kept per headset and per configuration (`<données>\vr\manettes-<configuration>-<profil>.json`, `readControllerSetting`: an inconsistent file gives the default back) and serves the menu (`menuActionOf`) as well as each game's INI (`vpxHeadsetInput`: buttons, plunger and nudging on their axes).
It can be reopened through ≡ > "Manettes" (Controllers) and System menu > My cabinet > Virtual reality and 3D vision > "Manettes du casque" (Headset controllers).
In the VPX menu, a thumbstick tilted to 0.6 moves the selection (VPX asked for 0.9: the thumbstick pushed all the way).
**The VPX menu in VR** is a flat picture attached to the head, drawn straight into each eye's image (`vs_imgui.sc`: position at z = 0, `LiveUI.cpp`), with a fixed crossed offset of 15% of an eye's width to fake depth (`LiveUI.cpp`, line 440) and a fixed scale (line 208): it looks stuck to the eyes, and no INI setting moves it back or places it.

**Headset menu** (≡ on the left controller, in the Cyber Pinball menu): "Caler la borne" (Align the cabinet), "Recentrer la borne" (Recentre the cabinet: in front of the player, facing where they look; its lockbar keeps its width and height, the place is kept), "Retour" (Back), and the controllers legend.
It opens over the current screen, which comes back as it was (`openHeadsetMenu`, `library.interrupt`).

**Headset switched off or Link cut.**
The companion says "casque-perdu" when its session is lost (LOSS_PENDING, instance lost, xrWaitFrame failing with a session error), or stops without anyone asking outside a handover: it stops, and the PC screens take the menu back by themselves; it only restarts 15 s later.
During a game in the headset, it stands by (see the handover): VPX 10.8.1 does nothing about losing its session (`VRDevice::PollEvents` sets `m_applicationRunning` to false and nothing reads it), the game would go on with nobody; so Cyber Pinball closes VPX (`headsetLost`, `vrGameStop`) and the menu comes back on the PC screens.
A headset merely taken off the head switches nothing: once worn, the menu stays in the headset (`HeadsetMenu.inUse`), the PC screens on "Dans le casque" (In the headset); only what is drawn for the headset stops until it is put back on.

**Aligning the cabinet.**
System menu > My cabinet > Virtual reality and 3D vision > "Caler la borne" (Align the cabinet), or in the headset ≡ on the left controller > "Caler la borne".
Aligning guides step by step, in few words ("Étape 1 sur 3 : coin gauche", Step 1 of 3: left corner…): the player touches the real lockbar with the tip of the controller (a small green cube is drawn there), trigger pressed, left corner (a green marker shows it) then right corner; the headset cabinet comes onto it at once, two green markers on the corners of its lockbar and a third in the middle, the point to touch to check: the screen says how many centimetres from the aligned middle it falls.
**A single button** (request of 10 November 2026): the triggers place and place again the cabinet as many times as you like, and it comes onto it at once; A confirms and leaves, keeping this alignment (`applyCalibration`, then `closeCalibration`); B leaves without changing anything.
Instruction: "Gâchette : placer · A : valider" (Trigger: place · A: confirm).
**Both corners at once**: one controller laid on each corner, one trigger takes both points (companion: "pointes hand x y z x y z tete x z") if they make a plausible lockbar; otherwise the point of the trigger pressed, first or second of a pair.
**The cabinet's side comes from the head** (`orderCorners`): the player is always in front of the lockbar, the cabinet goes away from their head at the time of alignment, whatever the order of the corners and the hand (test of 10 November 2026: both triggers 60 ms apart, and the cabinet laid behind depending on which one came first; test [calage-cote.test.ts](../../packages/core/src/test/calage-cote.test.ts), 24 orientations, both orders).
Kept: the place of the headset cabinet, lockbar height included (`<données>\vr\casque.json`), and that of the VPX table in the VR INI (`[PlayerVR] Orientation`, `TableX`, `TableY`, `TableZ`, `[Player] LockbarWidth`, `LockbarHeight`), carried into every game in the headset.
The calculation is VPX 10.8.1's own when it aligns the table on its controllers (`VRDevice`, `m_controllerViewCentering`), in the room space VPX and the companion share: the table falls on the real lockbar.
Corners less than 40 or more than 120 cm apart, or a corner 5 cm higher than the other, are refused, and aligning starts again at the left corner.
No height is refused: the touched points are in the room VPX gets too, even when the Quest floor is wrong (test of 10 November 2026: floor 70 cm off, eyes measured at 2.35 m, every touched lockbar refused "184 cm above the floor").
Without a Quest boundary (no room space) it is refused: it would not last from one session to the next.
The Quest keeps this alignment as long as its boundary and floor do not change; after "Adjust floor" or a new boundary it must be done again, and the entry says so.
**One alignment per configuration** of Cyber Pinball (`<données>\vr\casque-<configuration>.json`, `cabinetPlaceFileName`): a desk setup and a cabinet have neither the same room nor the same Quest boundary, and the alignment of one never serves the other.
**At a desk** (playfield flat, landscape: `calibrationSetting`), there is no lockbar to touch: the alignment screen offers to place the cabinet where the player is looking (A: its lockbar 30 cm in front of them, 55 cm below their measured eyes, `freePlace`, `DESK_EYES_TO_LOCKBAR_M`; never from the Quest floor, which that day put the cabinet on the ground), or on the left then right edge of the desk touched with the tip of the controller; then it never moves, exactly as on a cabinet.
At every VR session (the first time the headset is worn, after the controllers wizard, and again after the headset was switched off or Link cut), the alignment screen opens by itself before navigation (`offerCalibration`), directly on the first step's instruction: the trigger (or A at a desk) aligns, B skips and keeps the previous alignment.
**One press, one step**: no more press "to start".
**In the headset, a single short instruction, very large, in the middle of the gaze**: on the backglass (`message.prompt`, `.headset-prompt` card, 13 % of its height), "Touchez le coin gauche" (Touch the left corner), "Touchez le coin droit" (Touch the right corner), "Touchez le plot vert du milieu" (Touch the green marker in the middle), "Écart : … cm" (Gap: … cm), "Regardez droit devant vous" (Look straight ahead) at a desk, with the buttons as a reminder ("A : valider · B : terminer", A: confirm · B: finish); a problem (point refused, game played with the back to the cabinet, boundary changed, table out of reach) or "Calage appliqué" (Alignment applied) only when relevant.
The corner green markers are larger (3.5 cm).
The Quest boundary (the room rectangle, the companion's "piece w d") is kept with the alignment: if it has changed at the next start (boundary redone, another stationary boundary: the room origin has moved), or if the Quest announces during the session that it moved its room ("piece-changee"), the log says so and alignment is offered again, with the reason.
The companion also reports the eye height each time the headset is put on ("yeux h"): outside 1.0 to 2.1 m, the Quest floor is wrong (the cabinet would be at the player's feet), and the alignment screen gives the path to the setting (Quick settings > Settings > Environment setup > Boundary > "Set floor level"; names vary with the Quest version).
A recentring (keypad 5, or "Recentrer la borne" in the headset menu) keeps the aligned lockbar, its width and height.
**The game table, exactly on the cabinet**: [pose-vpx.test.ts](../../packages/core/src/test/pose-vpx.test.ts) replays VPX 10.8.1's calculation (`VRDevice::UpdateVR`, matrices from `src/math/matrix.h`) on the settings written into the INI, for nine orientations and both configurations (touched corners, desk placement), and on the alignment from the 10 November 2026 test: the bottom of the playfield falls in front of the touched lockbar, at its height, the playfield running away from the player.
VPX clamps `TableX` and `TableY` to ±100 cm (`Settings_properties.inl`): a lockbar more than about one metre from the centre of the Quest boundary cannot receive the table; the alignment screen and the log say so (`vpxPlaceProblem`).
After a game in the headset quit cleanly, Cyber Pinball compares the place VPX writes back on exit (`SaveVRSettings`) with the cabinet's: a table moved during the game (keypad 5, VPX menu) is logged, with the gap (`checkVrPlaceAfterGame`); the next game starts from the cabinet again.
**Playfield height**: VPX lays the playfield at "lockbar − bottom glass × scale", read from the table (`readVpxGlass`: `GLAB`, or `GLAS` before format 1080, when the glass was horizontal), 21.6 cm on most installed tables, 10.8 cm on Back to the Future: up to 20 cm below the lockbar, while the menu lays its own 5 cm below (`GLASS_DROP_M`).
Everywhere, real aligned cabinet included, VPX's playfield falls exactly on the menu's: `TableZ` and `TableY` put its bottom in line with the lockbar, 5 cm below it, and `LockbarWidth` gives it the width of the menu's playfield (`menuPlayfield`), VPX setting the table's scale to "LockbarWidth / (table width + 2 1/4")" (`placeVpxSettings` with the table and that width; checked for four glasses, two widths, five orientations at a desk and an aligned cabinet).
**Two rooms for one Quest** (test of 10 November 2026: table "behind me and below the floor" from the first frame).
When the Quest redoes its room under a session already open ("piece-changee": headset put back on, boundary or floor redone), that session switches to the new one, but an application started afterwards, like VPX, may get the other: that day, the same desk edge touched before and after was 1.25 m lower and turned by 131°, and the place aligned in the new room, laid by VPX in the old one, fell behind the player and below the floor (test "l'ancienne pièce du Quest" in pose-vpx.test.ts).
**The room belongs to the application, not to the headset** (same test, 13:44: the table behind the player again at launch).
Link's "Reset view" recentres the room of the application that has the headset, and Oculus's runtime keeps that recentring for it alone, under a key taken from the path of its executable ("Request App Should Recenter: … (D_CyberPinball_app_resources_app_natif_cyberpinball-casque)" in the Oculus service log), in its fresh sessions and even after Link reconnects.
Proof from the readings: the same desk edge, touched in two fresh sessions of the companion (11:26 and 11:35), was turned by 163° around the two recentrings at 11:28 and 11:31; at 13:44, the player's head was 4 cm behind the aligned lockbar, facing it, in the companion's room, but VPX, never recentred, laid the table with the same numbers in the original room: its lockbar 0.47 m behind the head, the table turned 171° from the gaze ([piece-vpx.test.ts](../../packages/core/src/test/piece-vpx.test.ts)).
The companion therefore starts from a copy of itself whose folder changes at every recentring (`<données>\vr\compagnon-<n>\`, generation in `<données>\vr\compagnon.json`, `COMPANION_KEY_FILE`): a key the runtime never recentred, like VPX's, hence the same room.
At every "piece-changee", the next generation is taken and the companion starts a fresh session, at once in the menu, at the end of the game while standing by (`roomRestart`): the cabinet stays where it is in the real room, without aligning again.
The first time it starts under a key of its own (update), the alignment screen asks to check the cabinet: an alignment made in a recentred room is no longer in place.
A recentring made during a game stays with VPX: `vpinball.log` says so ("Reference Space Change pending", `vpxRoomChanges`), so does the log, and the alignment screen asks to align again.
More generally, the companion standing by reads the head every 5 s during the game; at the end, the summary is logged (average gaze against the cabinet axis, readings with the back to it, distance to the lockbar: `gameHeadSummary`), and a game played with the back to the aligned cabinet (at least 3 readings, 60 % beyond 100°) is reported in the log and on the alignment screen (`roomMismatchProblem`).
A runtime error while standing by (Link home stuck, 14:46 that day) only affects the companion's session ("session-veille-perdue"): the game goes on, the companion starts again at the end.
If the fresh session still measures eyes outside 1.0 to 2.1 m, the Quest gives the old room to applications that start: the alignment screen asks to stop then restart Link.
During a game, the companion standing by logs the player's head and the middle of the aligned lockbar seen from it ("tête du joueur pendant la partie…"); after a game where VPX recentred the table, the head it saw (`vpxRecenteredHead`) is logged next to the companion's: a gap says the two do not share the same room.
On 9 November 2026, they matched to the millimetre (test "VPX et le compagnon voyaient la tête au même endroit").
Code: `packages/core/src/calage.ts` (`lockbarPlace`, `lockbarVpxSettings`, `calibrationProblem`, `roomToCabinet` for the markers), `app/src/frontend.ts` (`openCalibration`, `calibrationMarks`), companion: "calage 1|0", "pointe gauche|droite x y z"; test [calage.test.ts](../../packages/core/src/test/calage.test.ts).

**Aligning the cabinet in one gesture, any time; the alignment when the headset is taken off** (12 November 2026).
Seen on the PinCab: take the headset off to hand it to someone, and the table is no longer on the real cabinet.
The Quest there uses a stationary boundary (Guardian off, "Stationary boundary" in the Link log): every time the headset is put back on, it recentres the room on the head while the application's session is stopped (Link home), so without any event (`XrEventDataReferenceSpaceChangePending` never received, neither by the companion nor by VPX).
Three alignments of the same lockbar, the same evening, were turned by +29°, 0° and -53° in the Quest's room; the height did not move (the floor is kept).
Link gives no spatial anchor to PC applications (`XR_FB_spatial_entity` and `XR_EXT_spatial_anchor` missing from the offered extensions): nothing fixed in the room can measure the shift.
Hence: (1) **the recentred room is seen**: the companion says `piece aucune` when the Quest has no readable roomscale boundary, Cyber Pinball writes it to the log, and when the headset comes back after a removal that stopped the session (`session-arretee` headset off, then `porte 1`), the alignment is offered by itself ("casque remis, pièce recentrée par le Quest"); the alignment screen advises a roomscale boundary, which the Quest keeps better.
A room change told by the runtime during a session (`piece-changee pose …`) is logged with its shift (cm, degrees) and the correction made. (2) **Aligning again in one gesture**: **both thumbsticks pressed together, held 3 s** (`CALIBRATION_COMBO`, `CALIBRATION_HOLD_S`), in the menu as in the middle of a game, with a circular gauge as for Quit (a short press does nothing).
Both thumbstick clicks do nothing else any more: "Launch the ball" moves to Y (free until then), a saved setting from before is moved there, and the controller wizard refuses these two buttons.
In the menu, the alignment opens (the same one: trigger to place, A to confirm, B to leave).
In a game, the plugin pauses VPX and shows "Caler la borne" (Align the cabinet) on the backglass: controllers on the lockbar corners, trigger, and the table comes onto it (as many times as wanted); A or B, the game resumes where it was.
"Caler la borne" is also the third choice of the pause menu, for controllers without the combination (Index, Vive).
The gesture is recalled the first time the headset is worn (once, `<données>\vr\astuce-calage.json`), in the detail of "Caler la borne" and in the headset menu's legend.
**How VPX aligns again without restarting the table**: VPX 10.8.1 does not let a plugin move its table, but it can align it on the controllers (`VRControllerCalibration`, `VRDevice::RenderFrame`); Cyber Pinball binds that action to F13 and `VRUp`, `VRDown` to F14, F15 (`VPX_CALIBRATION_KEYS`), both clicks to the carriers `Custom1`, `Custom2` (actions 52 and 53, which the plugin recognises and never leaves to the table).
On the trigger, the plugin posts F13, leaves four frames, posts F13 again, then sets the height back in one-centimetre steps.
VPX aligns on the controllers' grip (`grip` pose), Cyber Pinball's alignment on their tip (aim pose): during the menu alignment the companion reads both ("prises …"), Cyber Pinball keeps the offset (`gripOffset`, `grip` in `casque.json`) and writes at each game `ControllerLockbarScale`, `ControllerCabYOffset` and `CalibrateHeight` (`inGameCalibration`): for the same tips, VPX lands exactly where Cyber Pinball would put the table.
After the game, the place VPX writes back (`[PlayerVR] Orientation`, `TableX`, `TableY`) gives back the touched lockbar (`placeFromVpxCentering`), and the menu cabinet and the next games follow it (log: "borne recalée pendant la partie", with the shift).
Plugin line: `calage-partie n=… hauteur=… resultat=ok`.
In System menu > My cabinet, the "Réalité virtuelle" row shows the state and BETA badge of its on/off entry (the group's `lead`, `SystemGroup`): you see whether VR is on before entering.
**Telling the cause apart, advising a roomscale boundary** (13 November 2026): each time the headset is worn, the companion also says the head seen from the room's origin (`tete-au-port x z lacet`, `headAtWear`); within 40 cm and 20°, the log says "origine remise sur la tête", stating whether it follows a removal (new companion session): compared with a removal in the middle of a game, where VPX keeps its session, this tells whether the Quest or the new session recentres.
The first time the stationary boundary is seen, a banner says, once (`<données>\vr\astuce-limite.json`), to switch to a roomscale boundary in the Quest (about 3 minutes); Meta remembers it with the room, without guarantee (some Quests go back to stationary after standby).
The test of 13 November 2026 settled it: with the headset taken off and put back on, the origin is reset onto the head (1 cm, 1°) in the menu as in the middle of a game, where VPX keeps its session: it is the Quest, not the companion's new session.
**Alignment offered by itself** (same day): only when the headset was taken off and put back on and the Quest uses a stationary boundary (`shouldOfferCalibration`); never the first time the headset is worn, never with a roomscale boundary (a changed boundary is only logged).
**Following the gesture in a game**: the plugin writes each step to `casque-vpx.txt` (`calage actif=… hauteur=…` at the start, `calage-clic gauche|droit=1|0`, `calage-combinaison tenue`, `calage-combinaison pause demandee`, `calage-etape ouverte`, `calage-gachette`, `calage-touche F13 marche|arret`, `calage-partie … resultat=ok`, and `passif raison=version|actions` if it stops listening to VPX); at the end of the game, Cyber Pinball writes the summary to the log (`inGameCalibrationReport`: "Casque, calage en partie : …" with the step where the gesture stopped).
**Headset test bench** (13 November 2026: every VR fix went out without having run on a runtime).
`packages/casque-vr/test/runtime-factice.cpp` is a fake OpenXR runtime, built with the companion (`npm run casque-vr`): a windowless DLL the companion loads in place of VPX's loader (`--chargeur`), or that a loader loads as a runtime.
It plays a scenario along the clock: headset worn or taken off (the session goes down to STOPPING, as on Link), session given back by itself or to be picked again, stationary or roomscale boundary, room origin moved (with or without an event), head and controller poses, buttons, triggers and thumbsticks.
It writes everything the application does to a trace.
`scripts/banc-casque.mjs` runs the real companion on it, and `scripts/banc-casque.test.mjs` (in `npm test`, skipped when the bench is not built) replays ten removals in a row, the session given back late or never, the boundaries, the thumbstick clicks and the alignment.
No headset fix goes out any more without the bench.
**One life of the companion in the menu**: headset taken off, the companion ends the session (`xrEndSession`) and stays alive (`session-suspendue`); headset put back on, the runtime gives the session back (READY), which resumes (`session-reprise`).
Before, every removal launched a new companion, and Link's home could stay on screen up to 29 s.
If the runtime does not give the session back within 30 s, the companion starts a new session, as before (`session-arretee pas reprise en 30 s`).
**The menu gesture, whatever the screen**: the controller wizard took every headset button before the combination, so both thumbsticks opened nothing while it was on screen.
The combination is now read first, for every button, whatever the screen and the controller setting (only the profile of the connected controllers counts); following the press is a class of its own (`CalibrationComboHold`, `manettes.ts`: `clic`, `debut` when both are held, `lachee` before 3 s, `due` at 3 s), fixed by [calage-partie.test.ts](../../packages/core/src/test/calage-partie.test.ts) with a fake clock.
Each step is written to the log ("Casque : combinaison du calage, … enfoncé, les deux tenus", "lâchée avant 3 s", "tenue 3 s ; calage de la borne ouvert (assistant des manettes fermé)", or "rien à ouvrir" with the reason).
An open wizard is closed without saving anything before the alignment.
**VPX bench** (same day): `scripts/banc-vpx.ps1 -Vpx <VPX 10.8.1 folder> -Table <file.vpx>` runs the real VPX, with the built plugin (`node scripts/vision3d.mjs`), on the fake runtime (declared through `XR_RUNTIME_JSON`), on the hidden desktop: VPX is copied once into the temporary folder (robocopy `/XJ`), one copy per repository (`dossierCopieVpx`: the main checkout and each worktree have their own, and the plugin is copied there again only when it changed, so two benches at the same time do not get in each other's way; they stop processes by PID, never by process name), the table played is a copy, the INI is the one of a game in the headset (bindings from `vpxHeadsetInput`, alignment settings).
The fake runtime gives VPX what it asks on top of the companion (system properties, view configurations, blend modes) and, like Link, refuses bindings outside the Touch profile: VPX keeps 17, as in the PinCab log.
Default scenario: both clicks held 4 s, trigger, A.
Result: the whole chain works (clicks received by the plugin, combination held, step opened, F13 posted, `calage-partie … resultat=ok`).
The bench showed a defect: a trigger pressed fully gives the flipper and its second stage (0.3 then 0.6), counted as two triggers, so two alignments; only actions 0 and 1 are triggers (`estGachette`, `pause.h`).
So that the test on the cabinet settles it, the plugin writes the first action of each kind received in the game (`action-vue id=… pressee=…`), and the end-of-game summary (`inGameCalibrationReport`) repeats them, even without any click: "no VPX action", "triggers arrive, clicks do not", or "neither click nor trigger".
**Stale alignment, said once** (same day): the aligned place keeps the Quest's boundary type (`boundary`: `fixe` or `piece`) with the size of the roomscale boundary.
Each time the companion starts and each time the headset is put back on, `staleCalibration` compares it with the current boundary: type changed (stationary ↔ roomscale) or a roomscale boundary of another size (more than 5 cm on a side), the log says it once ("Casque : calage périmé, calage fait en limite fixe, Quest maintenant en limite de pièce (2.50 × 3.40 m) …"), and the alignment is offered only once in the menu, remembered in `<données>\vr\calage-perime.json` by the signature of the gap; when it cannot be offered at that moment (headset not on the head, game), it is at the next return.
An alignment from before this record, with no roomscale boundary kept, has an unknown type: nothing is said.
**Room kept or moved, measured** (same day): no more guessed threshold on the room's origin.
The aligned place keeps the player's head at the moment of the alignment, hands on the lockbar corners (`head`).
Two measures on these physical references: at the end of a game, the median of the heads read by the companion in standby (every 5 s) against the head at the alignment (`roomFromHeads`, at least 3 readings; kept under 30 cm and 20°); at each new alignment, the new lockbar against the previous one (`roomFromRecalibration`, kept under 5 cm and 3°).
The log says "pièce gardée (… : écart X cm et Y°)" or "pièce déplacée de X cm et Y° (…)".
The head when the headset is put on is only an indicative reading, also measured against the head at the alignment.
The place read back from `casque.json` also keeps `free`: a cabinet placed at the desk was read back as aligned on a real lockbar.
**Automatic alignment, option removed** (same day): the "Recalage automatique" (Automatic alignment) option (System menu > My cabinet > Virtual reality and 3D vision: the controllers laid on the lockbar, still for one second, aligned the cabinet again, after learning their rest position) was removed the same day, at the player's request, in favour of the anchoring on the Quest boundary (below), which has no option: always on when the roomscale boundary allows it.
An `autoRecal` setting already written is ignored, then erased the next time a VR setting is written; a `rest` field in `casque.json` is ignored, then dropped with the next place written; the companion no longer reports the controllers at rest.
**In the menu only**: in a game, VPX has the headset, and OpenXR only gives the controller actions to the application that has the focus (unfocused session: inactive actions); the option's text says so.
Thresholds pinned by [calage-partie.test.ts](../../packages/core/src/test/calage-partie.test.ts), the companion's readings by the bench.
**LibOVR probe** (same day, test on the PinCab: at each new Link connection, the room's origin is set again on the head, even with a roomscale boundary, and its floor changes, by 33 cm that day; no thumbstick click seen, neither by the companion in the menu nor by VPX in a game).
Before any solution, a measure: `cyberpinball-sonde-ovr.exe` (`packages/casque-vr/src/sonde-ovr.cpp`, built with the companion, `natif\` in the application) is an invisible client of Meta's runtime, in a separate process, started as long as virtual reality is on (`app/src/sonde-ovr.ts`).
It loads the `LibOVRRT64_1.dll` DLL Meta installs, in its OpenXR runtime's folder (`ovrRuntimeDll`: Meta's OpenXR manifest names this DLL); nothing of Meta's is shipped, and the few functions and structures called are described by hand, with no SDK header.
It draws nothing, takes neither the focus nor the display, and changes no behaviour: it writes to the log ("Casque, sonde LibOVR : …") the initialisation, the session state (visible, headset, worn, focus), the boundary's outer contour and play area in tracking space (when they change), the head and controllers every 5 s, and each press and release of the raw buttons (A, B, X, Y, thumbstick clicks, menu, triggers), in the menu as during a VPX game.
Alongside, the companion writes its head in the OpenXR room every 5 s in the menu ("Casque, tête (OpenXR, pièce)"), in a game too ("tête en partie"), and each raw button it receives ("Casque, bouton brut : …", without the thumbstick directions).
The fake runtime also exports these LibOVR functions, on the same world as the scenario (verbs `contour`, `aire`, `ovr-entrees`): `scripts/banc-casque.test.mjs` runs the real probe on it.
Depending on what it reads on the real Link: a contour fixed to the room, automatic anchoring on it; inputs given without focus, gesture and alignment read by it, in the menu as in a game.
**What the next test taught** (same day, pressing the sticks down, the gesture works in the menu as in a game; the player first held the triggers, hence the silent log). (1) **One press of both hands, one alignment**: at the in-game alignment step, the player presses both triggers together, one hand on each corner (n=2, 4, 6, 8 in the log); a trigger within 0.5 s of the previous one is the same press (`CALAGE_REGROUPE_S`, `pause.h`), checked on the pause bench and the VPX bench. (2) **The gesture mistaken for the triggers**: in the menu, both triggers held alone for 2 s (`TRIGGERS_HINT_S`) bring up "Pour recaler la borne : enfoncez les deux sticks, pas les gâchettes" (To align the cabinet: press both sticks down, not the triggers); never during the alignment, the controller wizard or a game. (3) **Room slid by 17 cm in the same session**: after a 4 s removal with a roomscale boundary, the new lockbar was 17 cm from the previous one, same heading, and the player's head at the touch had moved as much (5 cm between the two): the Quest's room slid, without an event; the alignment offered when the headset comes back is therefore not only for stationary boundaries (next: LibOVR probe, boundary contour).
**The controller drawing** (mock-up approved by the player on 13 November 2026): wherever the headset asks for a controller command, a drawing first, then one short line.
One component, `app/renderer/schema-manettes.js` (`schemaManettes(green, size)`): both Touch controllers drawn in white, the commands to use in signal green (sticks with a press-down arrow, triggers, grips, A, B, X, Y, menu), three sizes (`schema-grand`, `schema-moyen`, `schema-petit`), styles in `frontend.css` (the page's CSP forbids inline styles, the glow is a `drop-shadow`).
Touch profile only (`CONTROLLER_SCHEMA_PROFILES`): for other controllers, no wrong drawing, the text alone.
The drawing's letters are not measured by the 20 px guard (`data-below-floor`): the command is also written under the drawing.
Deployed: the alignment screen (the triggers to place, A once the cabinet is placed, the command's word in green in the buttons line; at the bottom, a band "À tout moment, enfoncez les deux sticks 3 s — pour recaler la borne, au menu comme en partie"; the stationary-boundary advice no longer repeats the gesture; a long problem makes the drawing give way, never the instruction) and the gesture card in the middle of the gaze, 6 s (`GESTURE_CARD_MS`): "Enfoncez les deux sticks, 3 s — Sous les pouces, jusqu'au clic · pas les gâchettes", the first time the headset is worn and when both triggers are held in the menu.
The gesture's text says where and with which finger ("press both sticks down (under your thumbs) until they click, 3 s").
Off-screen review (internal demo: the real backglass page, French and English, layout, overlap, off-screen and green checks).
The controller wizard, the headset menu's legend and the in-game instructions (drawn by the plugin in VPX) need the form adapted: shown before being done.
**The three adapted screens** (mock-ups approved as they are by the player, same day). (1) **The in-game pause**, "Caler la borne" (Align the cabinet) step, drawn by the plugin in VPX: Cyber Pinball builds off-screen, with the real component, a transparent image (`app/src/schema-image.ts`, page `schema-image.html`): the title, both controllers with the triggers in green, the help line with "Gâchette" (Trigger) in green; a second one with "Borne calée" (Cabinet aligned) in green for after an alignment.
They are kept in `<données>\vr\schemas` under a key taken from their content (made again when the language or the text changes), prepared ahead when the headset starts (the game's INI is written in one go), and named in `[Plugin.CyberPinball] CalibrateImage` and `CalibratedImage`.
The plugin lays the veil over the backglass then the image, centred; without an image (other controllers), the text instruction as before.
The plugin's backglass is 4:3: the image keeps the mock-up's proportions, the help line sets its width.
Proven on the VPX bench: the plugin composes the step in software and saves it (`fronton-…-calage.png`, then `fronton-…-calee.png` after the first alignment, in `CaptureDir`; `-ImageCalage` option of `scripts/banc-vpx.ps1`). (2) **The controller wizard**, each button step: a card, the step in capitals, the function in large type, the drawing with the suggested button (the default setting's) in green, "Proposé : A · appuyez sur le bouton voulu" (Suggested: A · press the button you want), then the way back; a joystick step (push, pull) keeps the text alone. (3) **The headset menu's legend** (≡): two columns, a small drawing per command on the left (`controls` of a library row, `controls` section), an empty slot for a joystick.
The elements the drawing can show: `SCHEMA_ELEMENTS` (buttons, never a direction).
**The probe looked for the wrong DLL** (test of 13 November 2026: "pas lancée, runtime OpenXR actif sans LibOVR de Meta"): Meta Horizon Link's OpenXR manifest names `LibOVRRTImpl64_1.dll`, not `LibOVRRT64_1.dll`, and the probe looked for the manifest's name.
Both DLLs are in the same folder and export the 125 `ovr_*` (read from their export tables); `LibOVRRT64_1.dll`, the entry point of LibOVR applications, forwards to the other.
The probe now takes the active runtime's folder and tries `LibOVRRT64_1.dll` there, then `LibOVRRTImpl64_1.dll` (`ovrRuntimeDlls`).
Proven on Meta's real runtime on a machine with no headset connected: DLL loaded, functions found, `ovr_Initialize` as an invisible client succeeded (version 1.43), `ovr_Create` refused "No HMD attached" (-1007), as expected without a headset; a test does it again on any machine where Meta is installed, and the bench replays the real manifest.
Without a headset, the probe tries again every 10 s and only says the session again when the result changes.
**The room remade when the headset is put back on, detected** (test of 13 November 2026, Air Link, roomscale boundary): when the headset came back, the head fell 0.6 cm and 1° from the room's origin, and the eyes from 1.64 to 1.23 m: the Quest had remade its room on the head (the cabinet moved by 73 cm).
`originResetAtWear` recognises it when the headset is put on (head within 3 cm and 2° of the origin, which chance does not give; by cable, removals left the head in place): the log says so, and the headset put on follows the order described below (the measured jump, then the refreshed outline); if neither puts the cabinet back, the alignment is offered, with "Le Quest a déplacé la pièce en remettant le casque : recalez." (The Quest moved the room when the headset was put back on: align again.).
**Anchoring on the Quest boundary** (Meta, roomscale boundary): the LibOVR probe re-reads the boundary outline every 2 s while the headset is worn ("ovr points", hundreds of points to the millimetre, for the application only).
Alignment keeps the outline of that moment with the place (`casque.json`, `contour` field); every place written afterwards keeps the current outline, or none if it is unknown, so that the place and its outline are always in the same frame.
At the menu, headset on, outside alignment and outside a game, the re-read outline is fitted onto the kept one (`fitContour`, least squares on the points in order): if the boundary moved in tracking space (Link moved the origin), the cabinet is put back by as much (`anchorPlace`), with no gesture and no controllers, the VR INI follows, and beyond 5 cm the banner says "Borne remise en place sur la limite du Quest" (Cabinet put back in place from the Quest boundary).
Guards: a different number of points, or outlines that no longer overlap within 3 cm (boundary redrawn): said once in the log and the alignment offered once; stationary boundary (the Quest recentres it on the head), desk or free placement: nothing.
The outline the PC gives does not follow the Quest's origin reset; anchoring therefore works on the effective outline (below).
After a VR game, anchoring runs again.
Height is not covered: the outline is on the floor.
Always on, with no option.
**The jump measured in the head stream, and the boundary tested by the runtime** (same day; applied at the menu since, see below).
A head does not teleport: the probe re-reads the head about 200 times a second (1 ms timer and above-normal priority, for itself only: it does almost nothing on each pass) while the headset is present, and when two consecutive tracked (15) readings, less than 60 ms apart, show a leap of more than 5 cm or 10° of yaw from the previous head moved forward by its velocity (LibOVR gives it: a head turning fast is not a jump, and readings spread out by a busy machine, 50 ms seen on the bench, stay measurable), with continuous pitch and roll (within 3°: a recentring only touches yaw, position and floor), that leap is the jump's transformation: "ovr saut angle=… deplacement=… sol=…" (`parseOvrJump`, `movePlace`).
Since the real test of 20:07-20:13, only the signature of the origin reset is a jump: the head lands on the origin itself (within 2 cm and 2°; nine resets out of nine that evening, landing "a=0.000,1.679,0.000,-0.000"), gaze within 60° of the horizontal; the bursts of the headset held in the hand (the heading drawn from the quaternion turns by 10 to 160° in a few milliseconds, head still, tilted towards ±90°) are refused (`arrivee-hors-origine`, `tete-inclinee`).
Otherwise "ovr saut-refuse raison=…", at most once a second.
Checked on the readings of the 18:37 test: the head read by the probe just before the jump (17.891 s) and by OpenXR just after (18.019 s) predict the lockbar aligned afterwards within 2.1 cm and 2.2°, for the 155 cm and 97° jump that the outline did not see (it had moved by only 12 cm).
At each head reading and after each jump, "ovr test-limite" compares the head's distance to the boundary according to the runtime (`ovr_TestBoundary`) with the one computed on the outline read, and tests eight points read (`ovr_TestBoundaryPoint`, zero when they lie on the runtime's boundary): an outline read that is stale, or in another space, shows there.
On the bench: the nine real origin resets are measured; an outline frozen by the runtime after the jump (`contour-fige` verb of the fake runtime) leaves the points read tens of centimetres from the real boundary.
**The room frame: J and the effective outline** (real test of 13 November 2026, Air Link, 20:07-20:13; it replaces the jump arbitration and the distance confirmations, which had "confirmed" a cabinet left wrong five times, head at 49 cm for a 50 cm threshold, heading ignored).
Findings from the log: each time the headset is put back on, menu or game, the Quest resets the origin on the head (nine times out of nine, jumps caught by the probe 4.5 ms apart); the outline the PC gives does not follow (same footprint before and after seven resets at the menu, and `ovr_TestBoundary` tests on the same stale geometry); it was refreshed only once, 0.5 s after a new companion session, and then followed the real room (56 cm and 27° against the old one; the in-game alignment had measured 54 cm and 27°).
Hence `RoomFrame` (`calage.ts`): J, the composition of the jumps measured since the last refreshed outline, carries the outline read into the current frame (effective outline); J goes back to identity when the content of the outline read changes (`sameContour`, 2 mm).
The place always keeps the effective outline (`writePlace`), so that it and its outline stay in the same frame, even when written after a jump, in-game alignment included (essai.13 defect: at 20:10:13 the place aligned in game had kept the stale outline, and anchoring had wrongly put it back by 56 cm and 27°).
An accepted jump puts the cabinet back at once (`headsetJump`, `movePlace`, floor included), at the menu as in a game and during alignment, the VR INI follows, and at the menu the banner says "Borne remise en place" (Cabinet put back in place); anchoring, which works on the effective outline, then has nothing to do: never two corrections.
On a refresh, it catches up the accumulated drift or confirms.
When the headset is put on with the origin reset on the head (`headsetOriginReset`): the measured jump puts the cabinet back; with no outline refreshed within 2.5 s, a new companion session to read it again (`headset.restart()`, black during the restart; the log says after how many milliseconds the outline changed); after 8 s, "Casque, au port :" says which one put the cabinet back, and the gap between the two when both happened ("écart entre le saut et le contour": the precision measurement on the real Link); neither: the alignment is offered.
Recreating the OpenXR session within the same process was not chosen: the companion creates its session along its start-up (swapchains, spaces, actions, Direct3D depend on it); the restart does the same without new risk.
Three trials, read on the real Link (real test of 13 November 2026, 23:49), answered and were then removed from the probe and the application: a) the old frame given back by `ovr_SpecifyTrackingOrigin` only holds for the application that calls it (OpenXR head 0 and 5 cm from the frame after the jump, 55 and 197 cm from the old one), and it cost 6 s of undone frame in a game; b) `ShouldRecenter` is never raised; c) a new LibOVR session of the probe does not refresh the outline, only the companion's new OpenXR session does.
On the bench: the nine real resets measured, the bursts of the headset held in the hand refused (`tete-penche` verb), 18:37 replayed with the outline frozen (the cabinet within 2 cm and 1°, anchoring does not undo it), an outline that follows (a single correction), a refused jump then the refreshed outline putting the cabinet back on its own, the frozen outline (`contour-fige` verb).
**Cabinet aligned with no outline kept** (same day): a cabinet aligned before anchoring has no outline, and anchoring could do nothing for it, silently.
When the probe reads an outline, headset on at the menu, and the aligned place keeps none (`noContourCheck`): the log says so, and the alignment is offered once for that place ("Calez la borne une fois : elle se replacera ensuite seule.", Align the cabinet once: it will then put itself back in place, with the controllers drawing; remembered in `<data>\vr\calage-sans-contour.json`).
The current outline is never attached silently to a place that had none (we do not know whether it is still in the same frame): only the menu alignment and the one made in a game, on the real lockbar, give it one (`showPlace(…, calibrated)`).
**Probe that recovers on its own, outline of the current connection** (real test of 13 November 2026, 23:35-23:48): Link cut and back, the probe's old LibOVR session no longer saw the headset ("casque=0", one input error -3003), the probe stayed silent for a whole session, and anchoring moved the cabinet by 121 cm on an outline read in a past connection, which the next alignment even attached to the place.
Now: the probe recreates its session from scratch (`ovr_Shutdown`, `ovr_Initialize`, `ovr_Create`) when the status or the inputs answer a service error (-3000 to -3999), when the display is lost, or when the headset has been absent for it for 10 s ("ovr session refaite raison=…", said when the reason changes); it writes a pulse every second ("ovr pouls casque=0|1 porte=0|1", kept out of the log).
It exits on its own 3 s after the requested end or after its input closes (Cyber Pinball gone): a call stuck in LibOVR never leaves it orphaned.
On the application side, a guard (`OvrProbe.check`): companion ready and the probe silent or without the headset for 5 s (`PROBE_GUARD_MS`), it is restarted, at most once every 30 s, with a line in the log.
The outline is only usable when read during a companion session in which the probe followed the headset without a break (`RoomFrame.companionSession`, `probeLost`, `bloque` state): the probe loses the headset, the outline is forgotten and the log says no jump can be measured; at each companion session ("pret"), the kept outline waits to be read again (the probe says it again, "contour" command); probe not following at that moment, nothing is read before a followed session (the probe finding the headset again at the menu, the companion is restarted once to read it).
Meanwhile, no anchoring and no outline attached to a place: when aligning, the place has no outline, and the "Calez la borne une fois" notice will say so.
On the bench: `link 0|1` verbs (Link cut, earlier sessions in error -3003, then back), `sonde-perimee` (casque=0 with no error), `sonde-gelee` (the probe no longer answers); the probe recreates its session and reads the outline of the new frame (cabinet put back within 2 cm and 1°), the guard restarts a frozen probe (not when the companion does not have the headset), and 23:39 replayed: anchoring refused, nothing attached, then the cabinet put back right.
**VPX's table kept in place during a game: the frame layer** (real test of 13 November 2026, 23:50-23:52: three origin resets during a game, measured, place and INI rewritten, but VPX 10.8.1 reads nothing again and the table stayed wrong in the headset until the next game).
Trial a) showed that the origin given back by the probe only holds for it: the correction is therefore made inside VPX itself, by an OpenXR API layer (`packages/casque-vr/src/couche-repere.cpp`, `XR_APILAYER_CYBERPINBALL_repere`), loaded in VPX's process only: Cyber Pinball sets `XR_API_LAYER_PATH`, `XR_ENABLE_API_LAYERS` (ahead of those already requested) and `CYBERPINBALL_REPERE` at launch (`roomLayerEnv`, `launchVpx`); nothing is installed for the computer.
VPX creates a single room space (STAGE), in which it places its table from its INI and locates its views, its projection and its controllers.
The layer gives it, in its place, a STAGE space corrected by the composition of the jumps measured since its launch (pose of the old frame in the new one: rotation of −angle around the vertical, then translation and floor), substituted in `xrLocateViews`, `xrLocateSpace`, `xrLocateSpaces` and the `xrEndFrame` layers; the correction is taken at the start of each frame (`xrWaitFrame`) and held for the whole frame.
On the application side (`app/src/couche-repere.ts`, `GameRoom`): at each game in the headset, the place read by VPX and a zero correction (`<data>\vr\correction-partie.txt`, written in one go); at each jump measured during the game, the composition rewritten (three jumps in a row compose); the base INI keeps being rewritten for the next game, which starts again from a zero correction (no double correction).
After the game, the layer's log (`couche-repere.txt`) is copied into the log ("Casque, couche du repère : …"); an alignment made during the game is expressed in VPX's corrected frame: it is read against the launch place and carried by the jumps the layer applied (`checkVrPlaceAfterGame`).
Layer missing, refused or without effect: VPX starts as before, said in the log.
Bench proof (`scripts\banc-vpx.ps1 -Repere 1`, real VPX 10.8.1 on the fake runtime, real probe): three origin resets during a game (170.7°, −29.8°, −48.1°), VPX's projection space back within 0.01 cm and 0.00° of its starting place in the world after each (two wrong frames at most), and the resting controllers seen by VPX at the alignment gesture, after the three resets, at their launch place; `-Couche 0` replays the same game without it.
**Nothing concluded from a session in error; a single truth for the Link transport** (real test of 13 November 2026).
At 23:26, "pièce du Quest sans limite" then "calage périmé, Quest maintenant en limite fixe" had been concluded from a dying session (one eye's image refused, unreadable outline, lost 13 s later): the boundary had not changed.
Now "piece aucune" is no longer judged at "pret" but when the headset is put on, in the same session, with no scene or OpenXR error in between (`stationaryVerdict`); session in error or lost before: "rien n'est conclu, type de limite inchangé".
What such a verdict left behind: the "La limite du Quest a changé : recalez." notice stayed armed (seen at the 23:39 alignment); when the boundary is again the alignment's one, the notice and the `<data>\vr\calage-perime.json` marker are removed (`checkStaleCalibration`), and a real future change will be offered again.
The cabinet's aligned place kept nothing of it.
Link transport: "par câble USB" at 23:39 then "Air Link sur un PC en Wi-Fi" at 23:50, in the same session.
The transport came from the last record of Oculus's performance log, whatever its time, and from the mere presence of the headset's Wi-Fi (on with the cable too).
Now: the record's `transmission_type` field first ("USB": cable), the Wi-Fi only when it is missing (`blockTransport`, the same for the whole application), and only the records of the current connection (`linkTransportSince`, since the first "pret" after a lost headset or a probe without the headset); with no record, the transport stays unknown and the "Air Link" warning is not given.
The log says the time of the record used.
The cause, read in the cabinet's real performance log (Air Link, PC on Wi-Fi according to the player): the first record of each connection (23:39:18, 23:48:14) is a 20-field opening, "TCP" but no Wi-Fi yet; read by the Wi-Fi alone, it gave "USB cable"; the next record, with the Wi-Fi, gave Air Link (23:50).
Replayed on that log, the new rule says Air Link at all three times; with neither type nor Wi-Fi, the transport is unknown, never the cable (game summary included).
**The layer set aside if VPX falls with it** ("VPX crash: faulty module" rule): a game in the headset launched with the layer and ended abnormally (VPX crashed, error exit code, or end within the first 10 s of play with no stop asked by Cyber Pinball, `roomLayerFault`) says so in the log naming the layer, and the next games start without it until the next update (`<data>\vr\couche-repere-ecartee.json`, lifted when the version changes), with no option on screen.
On the bench (`scripts\banc-vpx.ps1 -GardeCouche 1`, the fake runtime's `planter` verb): VPX falls with the layer (0xC0000005), it is set aside, the next game plays without it.
**Test of 0.1.13-essai.5 on the PinCab (14 November 2026): sleep, loop, table INI.** (1) Headset sleep during a game (Indiana Jones, 32 s): the Quest redoes the origin on waking without the signature ("saut-refuse raison=arrivee-hors-origine", first tracked reading taken after the reset), but the runtime gives the outline again in the new frame 31 ms later, with no new session.
An outline refreshed with no measured jump is now a measurement of the frame change: the previous effective outline fitted onto the outline read (`contourFrameChange`, anchoring's thresholds and residual), applied like a jump (`applyFrameChange`): cabinet put back, INI rewritten, and during a game VPX's layer correction.
Replayed on the two outlines of the log: fitted within 0.05 cm, −112.3° and 93 cm; the test fixes it on a synthetic outline (the shape of the player's room does not leave the cabinet).
At the menu, anchoring already did it. (2) Loop of new sessions (headset lying down, 8 restarts in 40 s): the first put-on of the new session asked to read the outline again is no longer one more reset, a head that stayed at the origin while the probe follows the headset and saw neither a jump nor a refused leap ("ovr saut-refuse", `onRefused`) is not one either, and at most one new session per minute. (3) SMAA from the table INI ("FXAA = 6" next to Indiana Jones): VPX reads the table's own INI after the game's; a neutralised copy (`<data>\vr\table-partie.ini`, FXAA 6 → 3) is passed through `-TableIni` (`prepareVrTableIni`), for the game in the headset only; the player's file is not touched, and what VPX rewrites in the copy during the game is carried back after it, except the neutralised setting (`restoreVrTableIni`). (4) The heads read during the game are carried at each frame change, like the place: the after-game check ("pièce déplacée", "joué dos à la borne") compares readings of a single frame; it writes nothing into the place.
**The alignment during a game, done and checked** (same test: 46 alignments written "ok" in a row, the table elsewhere than under the controllers).
One alignment per trigger was already complete (F13 on, four frames, F13 off, then the height), but nothing checked what VPX did with it, and in VPX 10.8.1 F13 toggles its continuous alignment (`InputManager.cpp`, VRControllerCalibration): a lost press inverted it.
VPX only locates its controllers during that continuous alignment (`VRDevice.cpp`, `if (m_controllerViewCentering)`): the frame layer notes each frame where it does so and the pair of controllers it sees (`CalageVu`, exported by `CyberPinballRepereCalage`), and the plugin, in the same process, reads it.
It presses F13 only when the state read calls for it (already on: no press; not on when stopping: no press; still on after stopping: one more press), lets it run until a pair of tracked controllers, and writes "resultat=ok" only if VPX saw both controllers and stopped; otherwise "resultat=echec raison=manettes_non_vues | calage_continu_reste_allume", and the step shows "Pas calée : manettes immobiles sur les coins de la barre, gâchette de nouveau" (Not aligned: controllers still on the lockbar corners, trigger again) instead of "Borne calée" (`CalibrateFailedLabel`).
Without the layer: "non_verifie".
After the game, one line per alignment in the log (`inGameCalibrationLines`).
By construction, VPX puts the table's lockbar between the two controllers it saw: "table under the controllers" amounts to "alignment run with both controllers tracked, then stopped".
On the bench (`scripts\banc-vpx.ps1 -Calage 1`): two origin resets during a game (non-zero correction), then five triggers in a row: five alignments done and checked, two F13 presses each, controllers seen by VPX within 0.01 cm of their true place in its space.

Limits: a screen rotated in Windows (portrait) stays black in the headset; so does a screen plugged into another graphics card than the headset; an HDR screen (format other than 8-bit BGRA) is not copied.
Tests: `packages/core/src/test/casque.test.ts`, `packages/core/src/test/casque-scene.test.ts`.

### 3D vision

System menu > "Ma borne" (My cabinet) > "Réalité virtuelle et vision 3D" (Virtual reality and 3D vision) > "Vision 3D" (3D vision) (`app/src/vision3d.ts`, rules in `packages/core/src/vision3d.ts`): the table perspective follows the player's head, like a window opened onto the playfield ("head tracking").
Off by default, Start toggles it; "BETA" badge.
The setting is kept in `<données>\vision3d\reglage.json`, with the head's playing position for each cabinet configuration.

Sensors, recognised among the USB devices present without opening anything (`vision3dHardware`; the "Camera" or "Image" driver class is read by `packages/win-displays/src/usb.ts`):

- a Kinect for Xbox 360 (VID 045E), plugged in with its power adapter, comes first.
  Without its driver (`Kinect10.dll` in System32) or, for a Kinect for Xbox 360 (camera 045E:02AE), without SDK 1.8 registered (`HKLM\SOFTWARE\Microsoft\Kinect` `SDKInstallPath`, or `KINECTSDK10_DIR`), the entry becomes "pilote Kinect à installer" (Kinect driver to install).
  The driver alone (runtime) indeed refuses a Kinect for Xbox 360 (`NuiInitialize`: `E_NUI_NOTSUPPORTED`, 0x83010008); only the Kinect for Windows makes do with it.
  Choosing it downloads from Microsoft the SDK 1.8 installer, which also holds the drivers and runtime (`kinect-sdk-1.8` component in `packages/installer/components.json`, `on-demand` distribution, SHA-256 checked), checks its Authenticode signature (exact Microsoft Corporation subject, `signer` field).
  The installer itself is never run: its interface ("RedistUX", .NET) shows its licence checkbox despite `/quiet`, and a full-screen menu covers it.
  Its packages (`bundlePackages`: Visual C++ x64, x64 drivers, runtime and SDK, with the SDK's external `redist.cab` archive placed next to it) are taken from its attached archive (the largest CAB archive in the file, `attachedCabinet`) by Windows' `expand.exe`, each checked as signed by Microsoft, then installed without any window (`msiexec /qn`) by an elevated script: Windows asks for consent once.
  The entry says that installing means accepting Microsoft's licence.
  Once the driver is in, 3D vision turns on.
  Cyber Pinball never ships it.
  The 2013 driver (`kinectcamera.sys`) is refused by Windows 11 memory integrity (Windows Security > Device security > Core isolation; read from `HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity`, `packages/win-displays/src/device-guard.ts`).
  When it is on, the installation is not offered; a plugged-in webcam takes the Kinect's place (the detail says so), otherwise the "Kinect bloquée par Windows" (Kinect blocked by Windows) entry frees the screens and opens the "Core isolation" page.
  Cyber Pinball never changes this security setting: the player decides.
  A driver failure is stated in plain words from its code (`nuiErrorReason`, codes from `NuiApi.h`): Kinect not supported without the SDK, no power, already in use, not enough USB bandwidth…;
- otherwise, a webcam.
  A window that is never shown (`renderer/vision3d-webcam.html`, `vision3d` partition) opens the camera alone (no microphone) and finds the face in every frame with MediaPipe Tasks Vision (full-range BlazeFace, `app/ressources/vision3d/blaze_face_full_range.tflite`, on the CPU).
  The short-range model does not find a face that fills only a tenth of the picture, which is what it does in front of a cabinet, more than a metre away.
  Frames are read through `MediaStreamTrackProcessor`: a hidden window may stop decoding a video.
  The distance comes from the gap between the eyes (6.3 cm) and the camera's field of view (70° by default, `webcamFovDeg`).
  This window has no network access: pictures never leave the PC;
- a Kinect for Xbox One is recognised, but not supported yet: the entry says so.

Without a sensor, the entry stays visible, greyed out with the reason.
An application built without the C++ tools has no plugin: the entry says so too.

The entry opens the "Vision 3D" (3D vision) screen (`openVision3dScreen`, `app/src/frontend.ts`): where the sensor stands, in plain words, then "Activer" or "Désactiver" (Turn on or off), "Tester le capteur" (Test the sensor), "Installer" or "Réinstaller le pilote de la Kinect" (Install or Reinstall the Kinect driver), "Ouvrir « Isolation du noyau »" (Open "Core isolation").
The Kinect state is read from Windows without opening it: its camera (PID 02AE or 02BF) only shows up when powered by the power adapter ("Kinect sans courant" (Kinect without power)), and its driver state comes from the configuration manager (`deviceStatus`, `packages/win-displays/src/usb.ts`: driver loaded, otherwise the Device Manager code; 28: no driver, to install; any other code: driver present but not loaded, restart needed, for instance right after turning memory integrity off).
A Kinect that is not ready gives way to a plugged-in webcam, and the detail says why.
"Tester le capteur" (Test the sensor) turns it on outside a game for 20 s (`HeadTracker.test`): the screen shows the head's distance and offset live, nothing is sent to VPX nor saved; the test stops by itself, on going back, or when a table starts.
After each game with 3D vision, a report is written to the log and shown on the screen (`vision3dGameReport`): what `vpinball.log` says about the plugin since the launch ("Plugin Vision3D loaded", "was found but is disabled", a load failure, or nothing: `vision3dPluginLog`), the number of positions sent, the delay between the table on screen and the first tracked head ("dès le début" (from the start), or "N s après le début" (N s after the start)) and the sensor failure if there was one.
It tells where to look when the view does not move, or is slow to move.

Three settings, on the "Vision 3D" (3D vision) screen, kept in `reglage.json` and applied at once to the running sensor (`HeadTracker.configure`):

- "Calibrer la position de jeu" (Calibrate the playing position): the sensor on (test), 50 measurements, about two seconds, the player still in playing position; their median becomes the playing position of the cabinet configuration.
  Safer than the measurement taken on the fly at the start of a game;
- "Intensité" (Intensity) (`intensity`, 25 % to 150 %, 75 % by default): the head shift is multiplied by it before being sent to the plugin.
  At 100 %, the table moves as behind a real window; lower, it moves less, against "seasickness".
  Also adjustable in game: the MagnaSave buttons, then "Intensité de la vue 3D" (3D view intensity), each Start moves to the next one;
- "Réactivité" (Responsiveness) (`smoothing`, `SMOOTHING_PRESETS`): the "1 €" filter and an anticipation from the head's speed (4 cm at most), which hides part of the sensor's lag (the Kinect measures 30 times a second and delivers the head 60 to 100 ms late).
  Gentle: 0.7 Hz, 0.05, no anticipation (the previous setting, about 45 ms of lag added by smoothing on a clear movement); normal: 1 Hz, 0.3, 35 ms (about 12 ms); quick: 1.5 Hz, 0.8, 60 ms (almost nothing).

For a game (not "Régler l'affichage en partie" (Adjust display in game), not a game in the headset), the sensor turns on as soon as Start is pressed, while the table loads (`HeadTracker.warm`): nothing is sent to VPX before the table is on screen (`HeadTracker.start`).
In seated mode, the Kinect only picks up a player who moves (SDK 1.8 documentation); turned on once the player stood still in front of the playfield, it took long seconds (PinCab log, 13/11/2026: 13 to 39 s of game without tracking).
At the end of the game, the sensor stays on for two minutes (`HeadTracker.release`, `VISION3D_KEEP_WARM_MS`): the next game takes it over, player already picked up, then it turns off by itself; turning 3D vision off or starting a game in the headset turns it off at once.
`NuiInitialize` (half a second to a second) and the driver shutdown run on a koffi thread, one after the other (`nuiAsync`): the loading screen does not freeze.
The log says when the head was picked up after the sensor turned on, and tracked after the game started.
Kinect: `Kinect10.dll` is read through koffi, skeleton in seated mode (the upper body is enough behind the cabinet body), "head" joint of the first tracked skeleton, levelled from the floor the sensor sees (`kinectHead`).
Once per power-on, the Kinect motor aims at the head if it is more than 6° off centre (`kinectAim`); the frames that follow, while it turns, are ignored.
The position is smoothed ("1 €" filter, `OneEuroFilter`), compared with the playing position, capped at 60 cm, then sent to the VPX plugin over local UDP (127.0.0.1, port 4242, opentrack format: six doubles, x, y, z in centimetres).
The playing position is the median of the first 24 measurements, saved for the cabinet configuration; "Recentrer la vue 3D" (Recenter the 3D view), in the in-game settings (MagnaSave), measures it again.

The "Vision3D" VPX plugin (`packages/vpx-vision3d`, C++) is copied into `plugins\vision3d` of the active VPX version before each game if it changed, and enabled like the other plugins (`enabledPlugins` in the manifest).
It stays inert as long as it receives nothing: a game without 3D vision pays nothing for it.
On the first packet, it turns off VPX's static pre-render (the scenery must follow the head), then, on every frame (`OnPrepareFrame`), moves the point of view (`SetActiveViewSetup`, `viewX`, `viewY`, `viewZ`).
In "Window" mode (cabinet, `ViewCabMode` = 2), the shift gets the same rotation VPX applies to the player position (`ViewSetup::SetViewPosFromPlayerPosition`): the perspective is that of a real window.
In "Camera" mode (desktop), the camera follows the head, an approximate effect.
Adjustable gain (`[Plugin.Vision3D] Gain`, 1 = real movement).
Silent sensor: gradual return to the neutral view within a second.
At the end of the game: original view and pre-render restored.
The opentrack format also lets opentrack itself plug in (its axis directions are set in opentrack).
Build: `node scripts/vision3d.mjs` (with `--banc`: test bench without VPX); `npm run deployer` does it too when CMake and the Visual Studio 2022 C++ tools are there.

Limits: the effect only works for the tracked player, and a camera filming the screen does not show it; the webcam needs some light; the Kinect for Xbox One is not supported.
Tests: `packages/core/src/test/vision3d.test.ts`, `vision3d-webcam.test.ts` (Chromium fake camera and test portrait), `vision3d-kinect.test.ts` (fake `Kinect10.dll`, `packages/vpx-vision3d/test/kinect-factice.cpp`), plugin bench (`packages/vpx-vision3d/test/banc.cpp`).

### 3D glasses (beta)

System menu > My cabinet > Virtual reality and 3D vision > "3D glasses" enables stereo play with red/cyan, green/magenta or amber/blue filters.
Glasses work with 3D vision: perspective then also follows your head.
Calibrate with cabinet buttons in front of the playfield, using six settings and one eye closed at each step; depth and colours are adjusted in the same place.
3D wheel, enabled with the glasses, gives medallions and interface elements depth; the selected medallion sits ahead of its neighbours, while the background and desktop chrome frames stay flat.
VPX receives a settings copy for the game: VPinballX.ini and the table file stay unchanged; SMAA, unavailable in stereo, is replaced by quality FXAA.

3D vision accepts, in beta, the Kinect for Xbox One (and Kinect for Windows v2), with its PC adapter and a USB 3 port; Cyber Pinball offers to install Microsoft's driver from the 3D vision screen.
It has not yet been tried on a real sensor: your feedback is welcome.

### Loading: frozen video, game window

On an old graphics driver, the loading screen's video and music could stop for 3 to 7 seconds when VPX opened its windows.
Cyber Pinball notices the stop (a frozen player whose file is already in memory), notes it on that machine only and then starts with software decoding: only the first loading that freezes stays visible.
The log says so ("Video: software decoding") and notes, for each screen, the loading stops and frozen players; the CYBERPINBALL_DECODAGE_MATERIEL=1 variable restores the card's decoder, and a new Chromium version retries it on its own.
A VPX whose game window exists no longer stays behind the loading screen: if "Visual Pinball Player" belongs to another VPX process born since the launch, Cyber Pinball follows it instead of waiting 90 s.
When the game window does not appear, the failure says what was seen instead (a game window in another process, or a PinUP Player already open before the game, never closed by Cyber Pinball).

### First ROM game and post-game screen

A ROM without memory is initialised offscreen and silently, in the background after installation or during loading if needed; existing memory is never replaced.
Loading announces this preparation, Exit cancels it and the recommended volume is applied from the first game.
A ROM missing its sound files is marked as having no music without crashing the recorder.
After a record or overtaken player, the post-game screen shows score, record, detailed XP, gained place and next target, then Replay, a prepared message between friends, Challenge and Back to tables as appropriate.
Badge and level animations follow.
VPX 10.8.1-5436 patched Cyber Pinball 4 combines independent secondary-screen refresh rates, framing, PuP GIF decoding outside rendering and GPU timing; it is installed at startup after an update.
The following series (5 to 9) fix VPX and PuP plugin stops: see [Patched VPX shipped with Cyber Pinball](vpx-plugins-backglass-pup-and-dmd.md#patched-vpx-shipped-with-cyber-pinball).
