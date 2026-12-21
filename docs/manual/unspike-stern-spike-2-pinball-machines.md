[Français](../manuel/unspike-les-flippers-stern-spike-2.md) · English · [Manual contents](../manual.md)

## UnSpike: Stern SPIKE 2 pinball machines

UnSpike is the program that plays a Stern SPIKE 2 pinball machine (JAWS, Guardians of the Galaxy…) on a PC, with its buttons, DMD, LEDs and scores.
It is a trial: not everything necessarily works in a game.
Cyber Pinball supplies neither Stern's program nor the table's SD card: it takes you to Stern's page and recognises the file you receive.

### Installing and playing

On the page of a compatible Stern table, "Play with UnSpike (SPIKE 2)" (the name of the button, of the news item and of the path) installs UnSpike, takes you to the SD card on Stern's page, then adds a copy of the table to the wheel; your original table does not change.
UnSpike is seen, installed and removed in System menu > My cabinet > Emulators > UnSpike.
Stern's page is explained with its own names ("JAWS Premium" or "JAWS Limited Edition", not "JAWS Pro"), instead of the file name it does not show.
A card of another edition (JAWS Pro for the JAWS 50th Anniversary table) is named clearly, with the one to take instead, and "Search again" always answers on screen.
When the SD card received is not the table's, the path names the file that has just arrived in Downloads, plus an old card of another table left there.
Tables prepared for UnSpike or for spike2-vpx are recognised: no more false missing-PinMAME-ROM alert.
The diagnostic flags what is missing before you play (engine, registration, SD card image, `UnSpike.vbs`, 64-bit VPX), and a message says so at launch instead of an error box hidden behind the screens.
The "(UnSpike)" version and the original table have separate scores.

### Setting up the Stern machine

The first game of a title needs the Stern machine's setup: language, free play (Free Play) and a recommended volume; a machine you had already set is not touched.
It is done at the end of the table's installation, on the UnSpike path screen, with what is happening and the elapsed time; it never runs while you are on the wheel, which therefore does not slow down.
Cancelled, cut, or for a table installed before, it is done out of game when Cyber Pinball is on the menu and no game is running, at the start of your first game behind the loading screen, or on demand from the path.
If you launch a table during this preparation, it stops cleanly before your game, or your game takes it over if it is the same title.
These settings are changed with the flippers in the "Machine" tab of the table's settings, with a return to Stern's settings.
"Table volume" and "Music and voices volume" also act on the Stern game's sound.
The journal gives the duration of each startup step (VPX, attaching the Stern game, reading the contacts, buttons returned): useful to report a slow load.

### During the game

The Stern game's window opens on the DMD screen (failing that the backglass, and on a single-screen cabinet small, far from the flippers), without the English guide; if you move it, it stays where you put it.
"Place the Stern game window" (table page or Emulators) enables this if you had taken over your own UnSpike.
The loading screen stays animated, on the playfield, until the machine accepts the buttons; a Start pressed before is ignored, and no ball launches by itself at startup any more.
On a cabinet with no Lockbar button set, the left MagnaSave does the Lockbar's action, and the game's help says so.
Your LED strips react to the machine's game (coils, contacts, flippers) with Cyber Pinball's effects; your other toys (contactors, motors) keep your DOF configuration, and the journal says how many events had an effect.
The DMD screen no longer flickers: the score reading copies the Stern game's window without sending it a paint message, and skips the frame when another window covers it.

### Scores

A SPIKE 2 table records its records only through the machine's operator menu: each game's score is not there.
Cyber Pinball therefore reads the score on the image of the game's screen (copy of the window in memory, Windows text recognition, nothing displayed) and stores it on the table's page as for other tables.
The reading is done on the score frames alone at the bottom of the screen (one frame per player), cut out, enlarged and cleaned (borders, commas and decor erased); waiting screens give nothing.
At the slightest doubt (several scores on screen, a score going down, unstable reading, several players), no score is kept and a journal line says so.
A score entered in the machine's records board (Grand Champion and 4 best) also arrives in the table page's scoreboard, with its initials; factory records and mode champions do not count.
During a game, the journal notes the machine files that change (name, size, time), writing nothing to them, and keeps a copy of the content of small files of the `dump` folder as soon as they are no longer empty, to find where the machine leaves the score.
A few diagnostic images (those the recognition received, with what it read) are kept in `tmp\unspike-dmd` of the data folder.
