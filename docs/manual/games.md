[Français](../manuel/jeux.md) · English · [Manual contents](../manual.md)

## Games

### The section

The **Games** medallion (beta) in the wheel shows a gamepad surrounded by a brick breaker.
Its place and whether it shows are set in **System menu > Tables > Wheel > Wheel medallions**.
Confirm opens the grid: the tiles on the backglass, the game's page on the playfield.
The flippers choose, Confirm plays, Confirm held for 1 s (or a free MagnaSave) opens the game's settings, Back returns to the wheel.
The last tile is **Add a game**.
[Diapason](#diapason), the built-in rhythm game, comes first in the list.

### Game catalog

Five free games are offered: Pixel Wheels, CaveExpress, Open Surge, Gunroar and Torus Trooper.
Each one is downloaded from its author (Cyber Pinball hosts none), and its size and fingerprint are checked before installation, with no administrator rights.
Back leaves the download running in the background, Confirm held for 1 s cancels it; it appears in the download manager and can resume.
Games are installed in `<root>\Jeux` and their saves are kept.
A game marked "Needs update" is to be updated from the catalog.
Six Feraswheel games (itch.io) are added to the catalog; each one picks its own screens, and the settings are put in place before it launches.
The catalog also offers arcade emulators (MAME): the game launches with the cabinet's controller, Cyber Pinball's buttons (Exit held closes, a button pauses) and the game screen's orientation; a game that requires a joystick says so before starting ("Joystick required").
UnSpike (Stern SPIKE 2 pinball machines) is installed here too: see [UnSpike: Stern SPIKE 2 pinball machines](unspike-stern-spike-2-pinball-machines.md).

### Adding an installed game

**Installed game** offers "Browse the cabinet…" (the .exe file, picked at the cabinet or on the phone) or the shortcuts found on the desktop.
You choose its **Name**, its picture ("Choose a picture…", otherwise the program's icon), its **Controls template** (Racing, Platformer, Shooter or None (gamepad)) and its **Game screen** (Backglass or Portrait playfield).
**Try it now** launches it, **Add to the cabinet** keeps it.
The program is neither copied nor uninstalled; a game that requires administrator rights is refused.

### The buttons

Before a game that has a controls template, the "Before you play" screen says what each button does.
**Change buttons**: choose an action, then press the button you want (hold for 1 s to cancel); **Suggested buttons** goes back to the proposed ones, **Preset and keys** sets the detail button by button.
The cabinet's navigation buttons (Previous, Next, Confirm, Back as you set them) browse the game's menus, confirm and go back.
Other actions take the free buttons, Start only as a last resort.
The game receives keyboard keys, with no driver to install.

### In a game

The game opens on the backglass or on the playfield in portrait, and the Jukebox music goes silent.
**Exit held for 1 s** closes the game (by force after 6 s) and returns to the wheel.
The front-end shows the buttons, and the playfield dims after 30 s without a gesture.
The phone offers "Resume the game" and "Quit".
A phone asking to connect gets its answer with Confirm (accept) or Back or Exit (refuse), even during a game.
Screen protection knows a game is running and does not put the screens back in the middle of it.
Gunroar and Torus Trooper keep their 4:3 picture, centered between two black bars; a short press on Exit pauses them, and no button closes them by accident.

### A game's settings

The settings gather **Game screen**, **Controls**, **Cabinet gamepad** (Hidden from the game or Left to the game), **Place in the list** (Confirm, then the flippers) and **Uninstall** (saves stay) or **Remove from the list**.
An added game also has its name, its picture and "Change the program".
Diapason only has its place in the list and cannot be removed.

### Diapason

Diapason is a built-in rhythm game with nothing to install: Confirm opens it on the playfield, the backglass and the DMD, and the Jukebox music stops.
Its menus are browsed with the front-end navigation buttons; Back on its home screen returns to the wheel.
Each lane's button is chosen as in the other games: in its settings (Games section, "Controls") or on the home screen ("Buttons"), pick a lane then press the button that should play it; a button already taken is swapped, and the track shows the chosen button's name.
A volume or night-mode button can play a lane; during a song, it no longer touches the sound or night mode.
The home screen offers **Play**, **Audio and video offset** and **Quit**.

#### Songs and gameplay

Notes come down the strings drawn on the playfield to the buttons, while the video clip or a visualizer plays on the backglass.
You play one bundled song and the Jukebox songs present on the cabinet; a song available online only is greyed out with "Download it first".
Each song is analyzed once (tempo, beats, charts for the four levels), then kept.
A long note is held to the end of its ribbon and scores as long as you hold it.
The golden solos in the most intense passages give a bonus when played flawlessly.
Spot on and Good hits, as well as successful solos, fill the **Resonance**; once full, a nudge (or Launch, when the level does not use it) triggers the **Soar**, 10 seconds of double points.

#### Levels and ranks

| Level | Buttons |
| --- | --- |
| Warm-up, Normal | 4: flippers and MagnaSaves |
| Hard | 6: with Start and Launch |
| Virtuoso | 6, plus nudges |

Only Warm-up is open at first.
Finishing a song with the Musician rank (80% or more) or better opens the next level, announced on the end screen; a level already played stays open.
The ranks are Virtuoso, Soloist, Musician, Apprentice and Listener.

#### Combos

Crescendo (×2) comes at 10 hits in a row, Fortissimo (×4) at 25, Apotheosis (×8) at 50, each announced big on the track, the backglass and the DMD with its jingle, while the edges of the track catch fire.
Every 100 flawless hits brings the Ovation: the crowd stands up and cheers.
A broken combo shatters ("Combo lost, back to ×1").
Diapason's lane buttons follow the ones you set for the flippers, and the game's volume follows the cabinet's (night mode included).

#### Pause and settings

Exit pauses (Resume, Start over, Leave the song); Exit held abandons the song.
**Audio and video offset** sets the **Audio offset** and the **Video offset** in 5 ms steps, and the **Hit sounds** (On or Off).
