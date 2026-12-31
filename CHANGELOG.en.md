English · [Français](CHANGELOG.md)

# What's new in Cyber Pinball

One section per release, `## <version>` then one `- ` line per item, translating the same
section of [CHANGELOG.md](CHANGELOG.md) point by point (same versions, same number of items).
`npm run publier` puts both languages in the update feed, where the cabinet shows the notes in
its own language before installing, and in the GitHub release. Short sentences, written for the cabinet's user.

Inside a section, each test version has its own `### <version>-essai.<n> · <day>` heading, newest
first, added when it is published. The cabinet shows them one by one (Cyber Pinball update,
"Version history").

## 0.3.1

### 0.3.1-essai.110 · 2026-12-31

- A table's sound volumes (table, music, effects, ROM, PuP-Pack, outputs) now follow the ear: 0% is true silence, 50% sounds about half as loud, and 200% for the PuP-Pack or the ROM about twice as loud (four times the amplitude, up from two). What you had already set keeps its volume: only the displayed percentage changes (a PuP-Pack at 50% now reads 71%).
- A PuP-Pack or ROM above 141%, VPX's limit, keeps its volume from one game to the next, and a low effects or music volume is no longer rounded at the next launch when the playfield and the backglass each have their own output.
- The VPX log now says which sound sources play during a game (PuP-Pack, ROM, AltSound, others) and at what level: a sound that a setting does not lower shows up in the report.
- The ROM amplification line in the sound settings no longer disappears after the first opening, for a table whose script sits in a .vbs file and cannot be read from the .vpx.

### 0.3.1-essai.107 · 2026-12-31

- Patched VPX, set 36: DCS tables from 1994 on (Medieval Madness, Cirqus Voltaire…) no longer crackle on very loud sounds such as the castle destruction. The sound speedup now keeps the saturation of the original sound board (fix from PinMAME).

### 0.3.1-essai.103 · 2026-12-29

- UnSpike (SPIKE 2): when you move the Stern game window to a screen other than the DMD (the backglass, for example), it now stays there in later games instead of going back to the DMD screen every time.
- UnSpike (SPIKE 2): "DMD position", in the two-MagnaSave menu, now moves the Stern game window during the game. Once saved, that place is used for this table in every game. Full screen on the playfield, it is shrunk to the centre so it does not hide the table.
- UnSpike (SPIKE 2): the game score is now also read when the Stern window sits on the Windows main screen; invisible Windows windows ("Start", "Search") made it look covered.

### 0.3.1-essai.102 · 2026-12-29

- Gottlieb System 3 tables: credits work again. A brand new machine with no memory kept every setting at zero, coin slot included: your coins dropped and "CREDITS 0" never moved. Cyber Pinball now loads the factory settings before the first game, and repairs the tables already affected on its own. You have nothing to do.
- Gottlieb System 3 ROM music: it had been recorded without being able to start a game. It is recorded again once, with the in-game music.

### 0.3.1-essai.101 · 2026-12-29

- Incomplete ROM: when a ROM zip lacks a file PinMAME looks for (for example `acd_170hc.bin`) and VPX then crashes, the failure screen, the log and the diagnosis say "Incomplete ROM: <file> is missing from <rom>.zip, replace it with a complete zip of this revision" instead of blaming the PuP-Pack.
- Stereo 3D: a `VPinballX.ini` or table .ini with `Stereo3D` left on no longer shows the table as two bands. With no 3D glasses chosen, Cyber Pinball sets stereo 3D to 0 for the game without changing any file, and the diagnosis points the setting out.

### 0.3.1-essai.100 · 2026-12-29

- When Windows loses the graphics card during a game, the stop screen says so plainly and suggests what to try, instead of a bare error code.
- The graphics driver update advice takes all your cards into account: with a GeForce GTX 750, 900 or 10 series card, it points to the NVIDIA 580 series, the last one that supports them.
- Cyber Pup: the loading screen stays until the PuP-Pack's screens are open. The playfield no longer shows the half-lit table for a few seconds before the pack's videos (Masters of the Universe).
- Cyber Pup: the playfield output for the pack's mechanical sounds is found at startup, no longer on the first sound, which held the table up for about twenty milliseconds.
- The cabinet log now compares each game with the last game of the same table under the other VPX (10.9 trial or 10.8.1): on par, or behind with the gaps (frames per second, late frames, stutters). The NVIDIA driver is also recognized when VPX 10.9 waits on it during a stutter.

### 0.3.1-essai.99 · 2026-12-29

- Table whose score is drawn only by its PuP-Pack (Die Hard Trilogy): when the pack is missing, the table page now says there will be no score either, not just no videos.
- Two screens with the same name: a DMD window that VPX had opened, shrunk, on the smaller one gets its size back when it returns to the DMD screen.
- DOF: an original table whose script mentions PinMAME without naming a ROM gets its effects (contactors, LEDs) back instead of staying silent.
- Game media: the playfield and loading video half-turn becomes a rotation of 0, 90, 180 or 270° (one more quarter turn per press, with the preview rotated the way the menu will show it). It straightens a loading screen drawn sideways in a portrait file, like those from PinUP Popper. The old "half-turn" setting is read as 180°.

### 0.3.1-essai.98 · 2026-12-28

- Taking over an installation: if you had given a table a different ROM from the one in its script, through a VPinMAME alias, the table arrives with that ROM, even when both are present. Its high scores, settings, colours and sounds are those of the ROM you were playing.
- The takeover plan points out a table whose ROM differs between the installation and its script.
- New in Manage the table: Table ROM. Choose any ROM from your library and the table loads it instead of the one in its script; you can go back to the script's ROM whenever you like.
- The diagnosis no longer offers to remove a ROM alias taken over from your installation or chosen by you.

### 0.3.1-essai.97 · 2026-12-28

- UnSpike table: if Cyber Pinball is stopped while the copy is being prepared, the unfinished copy no longer shows up in the wheel.

### 0.3.1-essai.96 · 2026-12-28

- A PuP-Pack's settings are kept per play mode (VR, screens): only the small settings files are set aside, never the videos, and those of the game's mode are put back by themselves at launch. The first setting of a mode is taken as it is; what you set in one mode only changes that mode.
- In "PuP-Pack options", you see and change the option kept for VR and the one for the screens.
- In a version group, one version can become the VR one: a game in the headset launches it, and without a choice the wheel version is kept.
- On the sheet, "Other ways to play" switches between VR and the screens and back, without going down into the System menu.
- A PupVideos folder that is a link (junction to PupVideos_2D and PupVideos_VR) is now seen by the diagnosis and by the PuP-Pack options; installing an option only writes in the copy the link points to and does not break the link. "Take over my VR and screens copies" keeps the settings of each copy without touching your folders.

### 0.3.1-essai.95 · 2026-12-28

- Surprise table: when the draw lands on a Pinball FX or Pinball M table, the player count choice (1, 2, 3 or 4 players) opens before the launch. Back closes it and returns without launching a table or drawing again. Thanks to lechable472-cloud for the idea, the code and the test on their cabinet.
- Surprise table: Pinball M can now come out of the draw when its game is installed. Exclusions, collection, guest mode and parental control apply to every table, and the table is checked again right before launching.

### 0.3.1-essai.94 · 2026-12-28

- Real DMD: with the VPX 10.9 trial version, the front-end shows its image on the DMD again, and VPX sends it the in-game picture.
- Health: a PIN2DMD that VPX 10.9 can drive by itself is no longer reported as a problem.

### 0.3.1-essai.93 · 2026-12-28

- A game played to the end now always counts, with its score, even if VPX stops badly while closing. It used to be lost. When VPX simply closes with code 1 or -1, the failure screen no longer appears.
- A table that takes very long to load is no longer cut off after 90 seconds: as long as VPX is making progress, Cyber Pinball waits, up to 5 minutes.
- When Windows refuses to start VPX, Cyber Pinball tries once more. If it is still refused, a message explains it and you return to the table screen.
- The report of a Cyber Pinball crash now says which component failed, so its cause can be tracked down.

### 0.3.1-essai.92 · 2026-12-28

- "The table is slow" no longer shows when the table holds the target frame rate on average, and records already stored by mistake are fixed.
- A backglass that cannot be found because of a space in its name is reported and renamed with one press.
- The check-up reports the desktop view (BGSet = 0) that leaves the backglass off, and fixes it when it comes from the table .ini.
- If Xpadder, JoyToKey or AntiMicroX is running, you are warned before the game: each cabinet press can arrive twice.
- The DOF notice for ROM-less tables no longer claims the LEDs stay off when Cyber Pinball drives them.

### 0.3.1-essai.89 · 2026-12-28

- Tables with segment displays: your personal best no longer keeps a false score already removed from your score log (for example 2,000,000 on Canasta 86). At the first start, it goes back to your best score still on record, even if your cabinet had already done the first cleanup.
- On these same tables, a number the table shows on several displays while idle is no longer taken for a game, even when another display stays at zero.
- In-game LED effects: the game-start animation could drop an LED frame and send an error report; it no longer does.
- Screens: a screen turning off or on while Cyber Pinball reads the list of screens no longer causes an error.
- Sound: the table volume and the volume of each output can be adjusted live during a game again; since prerelease 49 they only took effect at the next game.
- VR headset and score reading of UnSpike tables: a helper program that stops on its own no longer causes an error.
- Media from sites and table music: a temporary folder still held by Windows (antivirus) no longer makes the download or the recording fail.
- Settings: a read that Windows refuses for a brief moment is retried instead of causing an error.

### 0.3.1-essai.84 · 2026-12-28

- DOFLinx (Pinball FX, Midnight, FX3): a 32-bit DOF present in Windows no longer triggers the .NET error "Could not load file or assembly DirectOutput.dll". Cyber Pinball starts DOFLinx with its own copy of DOF, without touching yours or VPX.
- When DOFLinx has no usable copy, it isn't started: the DOFLinx screen and the cabinet health page say which file is the problem.
- Real DMD and Pinball FX: when the game or DMD Extensions is not set to drive your PIN2DMD, ZeDMD or Pixelcade, Health and the "Real DMD" screen say so, with the steps to fix it.
- Real DMD and Pinball FX3: the "Real DMD" screen notes, without any warning, that this game needs DMD Extensions running alongside, which Cyber Pinball does not start.

### 0.3.1-essai.83 · 2026-12-28

- DudesCab in MX mode: a large LED frame sent slowly but steadily is no longer cut off after 800 ms, which turned off the front-end animations. When a game starts, the frame being sent finishes and the LEDs turn off before the board is handed back to DOF. If the board really stops responding, the log says where sending stopped. Thanks to lechable472-cloud for this contribution (PR 38).
- A tutorial shows the hidden gestures, with the buttons drawn. On the wheel, both MagnaSave buttons together open the wheel settings; during a game, the same gesture opens the table settings (DMD position, volumes, rules), and the game waits while it is explained. "Later" brings it back next time, "Don't show again" (Back or Exit held for one second) removes it, and making the gesture is enough to complete it. A cabinet without MagnaSave buttons sees Credit and Start.
- "See the tutorials again", in Help and info > Controls and tutorials, shows these gestures again.

### 0.3.1-essai.82 · 2026-12-27

- The collections Cyber Pinball makes by itself (Favourites, Recent, Never played, With my online friends, game types, manufacturers, decades) can be hidden one by one, by family or all at once: System menu > Tables > Collections > "Automatic collections…". All tables and your own collections remain. Requested by DjcydNico.
- A personal collection can hold sub-collections: "New sub-collection…" or "Put in a collection…" in "Manage my collections…". It then shows its own tables and those of its sub-collections, which follow it in the list and on the wheel. Requested by DjcydNico.

### 0.3.1-essai.81 · 2026-12-27

- 10.9.0-7482 trial VPX: Cyber Pinball now installs the classic Windows build of VPX (Legacy_BGFX) instead of the "standalone" build, whose replacement VBScript engine cannot create UnSpike.Controller or WScript.Shell. The older 10.9.0-7328 builds (the standalone one, and the Legacy build wrongly held back by the Windows antivirus) are replaced automatically when Cyber Pinball starts, outside of any game (the download is verified before the old one is touched; if it fails, the old one stays in place and a journal line says so). Your settings and tables are not touched. If that version's archive is withdrawn or held back by the antivirus, the neighbouring version of the series takes its place (the trial choice follows it) and the reason is written to the log.

### 0.3.1-essai.80 · 2026-12-27

- Stern tables (UnSpike, VPMU): when Windows misreads the last digits of the on-screen score ("3 350 eee") or skips them, Cyber Pinball no longer keeps a truncated score. It waits for a reliable reading, and the log says so.

### 0.3.1-essai.78 · 2026-12-27

- With VPX 10.9, "Framing of this table" and "All VPX settings" now open the VPX menu during a game. Before, the Cyber Pinball menu closed and the VPX menu never opened. The keys Cyber Pinball presses for VPX are now sent like those of a real keyboard. The log says whether the key was sent, or why it was not.

### 0.3.1-essai.77 · 2026-12-27

- False scores from tables read on their segment displays (the same number for every player, for example 2,000,000 on Canasta 86) are removed from your score log at the first start, and a copy of the old file is kept next to it.
- The rankings now refuse the known false scores of this kind, even when relayed by a cabinet that is not updated yet.

### 0.3.1-essai.72 · 2026-12-27

- VPMU: Cyber Pinball finds the plugin where Visual Pinball 10.9 loads it, including in `%APPDATA%\VPinballX\10.9` where the VPMU installer puts it, whatever its folder is called. A VPMU table is no longer refused when the plugin is installed.
- VPMU: if the plugin or its scripts are misplaced (folder unpacked one level too deep, DLL copied without its plugin.cfg, script outside the folders VPX reads), the message says where they were found and where to put them.

### 0.3.1-essai.65 · 2026-12-26

- Tables whose score is read from the segment displays (Canasta 86 and similar): the same number shown on every player display (2000000 on all four) is no longer taken for a score. It no longer reaches the scoreboard, XP or rankings, and the log keeps the raw segments to tune the reading. The scoreboard log now names "afficheurs" (displays) as the source of those games instead of "rom".

### 0.3.1-essai.64 · 2026-12-26

- Real DMD: with "ZeDMD: yes", an LED board (Wemos D1 with a CH340 chip…) whose port is in DOF's Cabinet.xml no longer shows up as a second ZeDMD and is no longer handed to VPX. The screen says this port belongs to a DOF controller and that your ZeDMD is on another port.
- LEDs: the cabinet's animations never open a ZeDMD's port any more (a native-USB ZeDMD, or a port where it answered in the last game): the LED handshake made it go silent ("handshake response error" the next day). The default port suggested for the strips also avoids that port, and the serial port list flags your ZeDMD.

### 0.3.1-essai.63 · 2026-12-26

- Pinball FX on a FullDMD cabinet: "Manage the table..." > "Game DMD during play" picks, table by table, the centred 4:1 band (default) or the whole DMD zone, for the full-size colour displays of Zen's recent tables (Knight Rider...). The choice is written before every launch; it only applies to the game's own DMD window (not the classic dot-matrix DMD from dmdext), and the log says when a settings file is unreadable.
- Trial VPX 10.9: before the game, Cyber Pinball also rewrites in the 10.9 format the screen names of the table's own INI (the one created for 10.9 from the table's 10.8.1 INI). A table already set up under 10.8.1 no longer opens its DMD or backglass behind the table, on the playfield screen.
- If a VPX window (backglass, DMD, topper) still opens on another screen than its own, the log says so during the game, with the window, the screen it is on and the likely reason.

### 0.3.1-essai.62 · 2026-12-25

- With the latest trial VPX (10.9, revision 7468), the game starts again: Cyber Pinball recognizes its game window, removes the loading screen and no longer closes VPX after 90 s. If a game window is not recognized, the failure message says which VPX windows were visible.
- The VPMU page (System menu > My cabinet > Emulators) now tells what is really on your cabinet: ready, or what is missing from the trial VPX (the plugin, spike2.vbs, cgc.vbs). The "Emulators" entry shows a badge when VPMU is incomplete.

### 0.3.1-essai.60 · 2026-12-25

- The real DMD (PIN2DMD, ZeDMD, Pixelcade) stayed blank during Pinball FX, FX3, Midnight and Future Pinball games: the DMD server kept the display while the game tried to open it itself. It now lets go of it before these games start, as it does for VPX, and takes it back when the game ends, even after a failure or a stop during loading.
- Muting Windows sound while Cyber Pinball is running is no longer undone when you quit it.
- LEDs: a matrix spread over outputs of different lengths (for example a 1792-LED Back Panel on outputs of 512, 512, 512 and 256) is now recognised the way DOF reads it. Your idle LED animations start even when your Cabinet.xml does not split the LEDs evenly, and the split is kept as is when saved.
- Fix: a table's Diagnostic no longer says "No problem detected" when the log shows an outdated table script rebuilt before a recent game or script errors (including "in a loop"); these lines are shown and sent in the report to the developers. A repair done before the game that leaves its finding in place is now flagged in the log.

### 0.3.1-essai.59 · 2026-12-25

- Cabinets whose secondary screens share a name but not a resolution (1920 × 1080 backglass and 1360 × 768 DMD): when VPX opens the backglass on the wrong screen, its window is now moved to the right screen and resized to that screen. The backglass no longer shows small, surrounded by offset fragments.

### 0.3.1-essai.58 · 2026-12-25

- Trial VPX 10.9: the backglass, DMD and topper windows open on their own screen, even when a table's game uses the trial VPX while Cyber Pinball started on 10.8.1 (the 10.9 VPinballX.ini was getting the 10.8.1 screen names, without their position).
- The trial VPinballX.ini no longer inherits 10.8.1's screens or plugin activation; those already damaged are repaired once, and Cyber Pinball rewrites the screens in the 10.9 format before the game.
- VPX 10.9: on a table whose .directb2s has a framed FullDMD image (Attack from Mars, SpongeBob...), the DMD shows in the frame cutout again instead of staying black. The 10.9 B2S plugin no longer overlays the dots on that image; Cyber Pinball hides it and places the DMD in the frame of the table's FullDMD media, as for a table without a .directb2s.
- The game log says "découpe du DMD vide" (empty DMD cutout) when the .directb2s FullDMD image is shown without a DMD (a saved choice in the displayed elements).
- PuP-Pack under VPX: when the game is paused, a PuP-Pack's rolling ball sound now stops with the game and starts again on resume, instead of rolling forever. The patched VPX now tells its plugins when the game is paused or resumed (patch set 35). Future Pinball tables whose PuP-Pack is played by Cyber Pup (Masters of the Universe) do not benefit yet: coming later.
- Future Pinball game log with Cyber Pup: the "Cyber Pup … ready" line (screens, sound) is finally written, and calls that Cyber Pup cannot handle yet show up there as intended. A malformed Cyber Pup event can no longer cause an error in the application: the log says so and the game goes on.

### 0.3.1-essai.53 · 2026-12-23

- After you send a report (technical report, message to the team, table or crash report), the confirmation screen shows your cabinet number, the same one as in the tech sheet, with a hint to give it if you write to us on Facebook, YouTube or the forum: the team can then find you right away.
- VPX tables: when you pause, the table sounds freeze with the game and resume where they were. A ball that was rolling when you paused no longer keeps rolling forever in your ears (patched VPX, patch set 34).
- Tables darker than with your previous front-end or standalone VPX: Cyber Pinball now carries over, once, the light settings of your usual VPX (light level forced on every table and Day/Night, automatic day/night, shared exposure and tonemapper, HDR display exposure), only where you have not set anything in Cyber Pinball. Your VPX settings elsewhere are never changed, and what you change afterwards in VPX settings > Essentials stays yours.

### 0.3.1-essai.51 · 2026-12-23

- Cyber Pup: Future Pinball tables' PuP-Packs play without PinUP Player, or when the one on your cabinet is too old for the table (no more "Pinup Player version is incorrect" box in Masters of the Universe). Cyber Pinball starts it with the table: the pack's videos and music on your screens (backglass, DMD, topper), the pack's mechanical sounds (flippers, ball) on the playfield when your sound is split, without slowing the ball down. If PinUP Player is installed and suitable, it still plays the pack.
- PuP-Packs: the rolling ball sound follows the ball again. It no longer plays on its own for several seconds when the ball slows down or stops.
- Future Pinball sound: when Windows recreates the playfield output under another name (HDMI screen turned back on, driver update), mechanical sounds find it again instead of going to the backglass.
- Backbox speaker grille: the LEDs take the table's colours and, on the table screen, play the effect of the table's world (rain for Circuit, twinkles for Space, lightning for Storm…). On a Stern table played with UnSpike, the game's image stays in the centre with the panel all around it, without a black rectangle.
- Overflowing lists: with the flippers, you can now scroll all the way up, and all the way down. When there is nothing left to pick above (the activity cards above the first message of a conversation, for example), the flipper scrolls the list by one page and the selection stays where it is; once at the top, it moves on as before. The same goes between two items separated by long content: the list scrolls first, so nothing is skipped. Holding a flipper scrolls to the end.
- Child profiles: the main profile can now let a Child shut the cabinet down (Community > Cabinet profiles > the Child profile > Restrictions > "Shut down the cabinet"). Off by default, set Child by Child. The Child only gets shutdown, after a confirmation: never quitting Cyber Pinball, the desktop, or restarting. It is reached with Back from the wheel, then Back in "Who's playing?". Thanks to lechable472-cloud for the suggestion.
- Real DMD: a [Plugin.DMDUtil] value in VPinballX.ini that stops VPX from reaching the DMD server (DMDServer set to 0, address or port changed, PIN2DMD set to 1) is now reported with its consequence (black DMD, or VPX will crash) in the log, in the cabinet health check, on the Real DMD screen and on the hand-edited settings screen, with a "Put back VPX's DMD settings" button. An impossible DMD server address is never kept: it makes VPX crash.
- Real DMD: when a DMD table is played without any VPX client connecting to the DMD server, the log says so after the game, and the health check shows a "Real DMD" point until the next game that gets through.
- When VPX stops on "A buggy plugin has put VPX in an invalid state" after connecting to the DMD server at an impossible address, the failure message gives the cause.

### 0.3.1-essai.50 · 2026-12-23

- Dude's Cab: commands sent through the DOF PWM and MX path now fit in the 64 bytes of an HID report, instead of 65 which could truncate the command (patched VPX, series 32; fix ported from libdof #116). Thanks to lechable472-cloud, who found it on their board.
- Dude's Cab LED matrix: each table can have its own MX animation. In a game's media, "MX animation" imports an animated GIF or a PNG, previews it, replaces it or removes it from the table. The LED animations menu sets speed, loop, fade-in and the return to the ambient lighting. A table's variants reuse a media from the local library, and media and links follow the settings backup. Without a media, nothing changes. Thanks to lechable472-cloud for this contribution.

### 0.3.1-essai.49 · 2026-12-23

- New Output mixer (Settings > Media, sound and standby): one vertical bar per cabinet audio output (backglass, playfield, and each speaker pair of a multichannel card whose driver handles channels), like the faders of a mixing desk. Each bar sets the output's Windows volume live; set them with the flippers (adjust mode, hold to go faster) or with the mouse (drag, click, wheel).
- Cyber Pinball applies these volumes when it opens and gives back the Windows ones when it closes ("Quit", closing, switching to the desktop); after a crash, the original volumes stay noted and are given back the next time it closes normally. The Volume buttons and night mode act on all outputs together while keeping the differences, and a volume changed in Windows while Cyber Pinball runs is not fought.
- Each bar has a "Listen" button (three beeps on that output only, the screen shows it is playing), and a "Live test" plays a mixed demo, mechanical sounds on the playfield, music, voice and PuP overlay on the backglass (synthetic sounds), while you move the bars.

### 0.3.1-essai.47 · 2026-12-22

- Feedback and ideas: ideas that are done or not planned are no longer shown by default, so you vote on what is left to do. A line at the bottom of the list ("Show the 3 ideas done or not planned") shows them, and hides them again; the tab counts follow.
- Anonymous statistics now include the playfield screen, with the "Hardware" option (on by default, can be turned off in the statistics): its current refresh rate, the maximum rate Windows offers and the one the screen announces (each as a band: 60 Hz or less, 75 to 118, 120 to 143, 144 to 239, 240 or more), its resolution as a class (1080, 1440, 2160 or other), its connection (HDMI, DisplayPort or other) and the three-letter code of the screen maker (like GSM or DEL). Never the model name, the serial number or an exact value: only values from a closed list. With the option turned off, none of this is sent.
- This addition is only sent once the statistics service is ready to receive it: until it has announced so, your cabinet sends exactly what it sent before, and no upload is refused. The first-launch notice and the details of the "Hardware" option now say that the playfield screen is part of what is sent.
- A game played with the 10.9 trial VPX now counts everywhere, just like with the Cyber Pinball VPX: national and world rankings, league, challenges and tables of the day. VPMU tables, which only run on 10.9, count too.
- In the League tab, a table is no longer shown as "Ready" when your game would not count (guest mode, for instance): the card tells you why.
- When the league leaves a score out (other table version, wrong number of balls, closed week, not registered), the log says why.

### 0.3.1-essai.46 · 2026-12-22

- Future Pinball: on a cabinet with one output for the playfield and one for the backglass (different sound cards, or a screen's speakers), the game's music and voices now play on the backglass output and the mechanical sounds (flippers, bumpers, ball, solenoids) on the playfield output, as in Visual Pinball X. For this, Cyber Pinball puts a small go-between in front of the game's sound engine at each game and removes it at the end; if anything goes wrong, the game goes back to its previous single output, and the game log says what happened ("Son : ..."). If you picked the games' output yourself, or your playfield is set up as SSF, nothing changes. PuP-Pack music and PinMAME still follow the Windows default output. By default the mechanical sounds are set to 70% of the volume the game asks for (table authors mix them much louder than the music) while music and voices keep their volume; if you have set the table's relative noises / music volumes, those apply instead. The Windows output volume is never touched, and Future Pinball's own sound settings still rule. As the two outputs do not always have the same volume in Windows, Cyber Pinball reads their setting (without changing it) and, by default, restores the table author's noise-to-music balance: if the playfield output is louder than the backglass one, the mechanical sounds go down by the same amount. Each sound also starts straight at its level, without a burst at full volume. On the test cabinet: playfield output at 35% Windows volume, backglass at 20%: the mechanical sounds go from 70% to 29% and the sound is balanced.

### 0.3.1-essai.45 · 2026-12-22

- What's new: VPMU, Stern SPIKE 2 machines inside Visual Pinball X 10.9, is presented there (beta), with its illustration; "Try" leads to My cabinet > Emulators > VPMU.

### 0.3.1-essai.42 · 2026-12-21

- Stern SPIKE 2 tables converted for VPMU (Visual Pinball X 10.9): they launch from the wheel, the machine is set up in advance (language, Free Play, factory volume), and DOF, the LCD screen in full FullDMD and scores work.
- A VPMU table's sound is adjusted along with the table's other sources.
- An UnSpike or VPMU table no longer starts on a Visual Pinball X without its engine: a message says which one to choose, instead of a load that never ends.
- Guardians of the Galaxy (VPMU): the ball no longer stays stuck in Groot's mouth. Switches misnumbered by the conversion are fixed from the ROM before each game, for every VPMU table.

### 0.3.1-essai.41 · 2026-12-21

- Stern table (UnSpike): the loading video now stays in front from Start until the buttons are live, no longer letting the table show through for a moment, whether you play on VPX 10.8 or 10.9.

### 0.3.1-essai.40 · 2026-12-21

- System menu > My cabinet: the "VPX" entry becomes "Emulators", with one page per emulator: VPX (settings, presets, framing, other versions, trial VPX), UnSpike (version, source, install, update, removal) and VPMU (VPX 10.9's plugin for Stern SPIKE 2 machines). The path to VPX's settings is now System menu > My cabinet > Emulators > VPX.
- UnSpike is no longer filed under Games > "Add an emulator" next to MAME, nor under "Add a table": its page, with the "Update UnSpike" button and its red dot, is in System menu > My cabinet > Emulators > UnSpike. A table's journey stays the same (table sheet, "Play with UnSpike").
- At startup, UnSpike's update dot no longer blocks the front-end: it is worked out after the screen is shown and kept in memory.

### 0.3.1-essai.39 · 2026-12-21

- Internal (server service tooling): every file in the vps-* and catalogue-vps folders stays LF on checkout, including for any future service, and a test checks it (an installer script in CRLF failed on the server).

### 0.3.1-essai.37 · 2026-12-21

- UnSpike: an SD card newer than what UnSpike knows (Stern's Godzilla 1.17.0, for instance) is no longer refused as the "wrong card" nor offered for deletion: it is kept, and Cyber Pinball offers to update UnSpike. Known cards now come from the installed UnSpike, several versions per game.
- UnSpike: a single DOF per game. Before each game, Cyber Pinball turns UnSpike 1.2+'s "Cabinet toys (DOF)" option off (Cyber Pinball's DOF stays the game's DOF), so the two never open the same controller.
- UnSpike: a red dot flags a useful UnSpike update along the ways to it: the "Add an emulator" tile of the Games grid, or the gear, Tables, Add a table, the "UnSpike: update available" line, then the "Update UnSpike" button. While the offered version is a beta, it only shows when you have an SD card newer than your UnSpike; with a final version it shows for any older UnSpike installed by Cyber Pinball, and goes off once updated. Your own UnSpike never gets this dot.

### 0.3.1-essai.34 · 2026-12-21

- League: the version check now goes by recognised VPS file, not by exact fingerprint alone. A table installed from the VPS file the league picked (the most installed on cabinets) is the right version even if its .vpx or script differs by a byte; its scores count under the league's version. The card names the version to install, and Confirm installs that exact file instead of opening the game page.

### 0.3.1-essai.33 · 2026-12-21

- Backbox speaker grille (a player's idea): on a two-screen cabinet, the black space on either side of the DMD at the bottom of the backbox becomes the speaker panel of a real pinball machine, in the front-end and during play. Shape (round two-way, oval, rectangles, slots or panel only), grille (perforated metal, cloth, honeycomb), panel material (vertical or horizontal brushed, carbon, smooth lacquer, plain) and its colour (natural, table colours or a dark shade), LEDs behind the grille (ring, matrix or none) and backglass placement (above in its original proportions, above and stretched, full screen behind the panel, or full screen with the speakers on top of it) are set in System menu › My cabinet › DMD and LED › Backbox speaker grille. Unless full screen is chosen, it never covers a media, and it only appears when there is room. During play, a B2S backglass keeps the position set in B2S.
- Server presence service: the nightly backup now creates its own folder; on a fresh install, the first backup failed.
- Table wheel: holding a flipper now speeds up without skipping a single table. For the first second the wheel moves at 10 tables per second so you can aim; then it climbs to 30 tables per second on keyboard and joystick (14 on the phone and headset controllers), every table passing through the centre. A large collection goes by twice as fast as before. A small collection (under 40 tables) keeps 10 tables per second. Logos pass at a steady interval and the wheel's click sounds on every table, shorter and softer as it speeds up, so you can hear it accelerate.

### 0.3.1-essai.31 · 2026-12-21

- Phone service: the phones' stable address and the image cleanup now live in the service's D1 database, which no longer writes to KV: the Cloudflare account's daily quota (1,000 writes) can no longer block the remote, even with hundreds of cabinets.
- Table wheel: holding a flipper now speeds up without skipping a single table. For the first second the wheel moves at 10 tables per second so you can aim; then it climbs to 25 tables per second on keyboard and joystick (14 on the phone and headset controllers), every table passing through the centre. A large collection goes by twice as fast as before. A small collection (under 40 tables) keeps 10 tables per second.

### 0.3.1-essai.30 · 2026-12-21

- Future Pinball: a table that showed shrunk in the middle of the playfield (black on the side) fills the screen again. Cause: BAM had reset the camera in the table's setting to zero; Cyber Pinball now restores it at launch from BAM's own default (a backup is kept next to it, a view tuned by the player is never touched) and says so in the log.
- Presence statistics ("online now") are now sent to Cyber Pinball's own server first, then to the usual service if the first does not answer: an outage on one side no longer cuts anything, and the service's free quota is no longer a wall for new cabinets. What is sent is unchanged.
- Cause of the complete freeze seen on the cabinet while an UnSpike table loads: Cyber Pinball waited indefinitely for a VPX window to read its messages (taking the foreground back, showing it again). It now probes the window first (100 ms) and gives up if it does not answer; hiding or showing a window no longer waits for it.

### 0.3.1-essai.29 · 2026-12-21

- VPX 10.9: when leaving a game drags on (frozen window, PuP-Pack music still playing), Cyber Pinball mutes VPX and brings the wheel back to the front after 1 s, then closes VPX after 4 s of silence in its log, instead of waiting 15 to 20 s.

### 0.3.1-essai.28 · 2026-12-20

- With VPX 10.9, you see Cyber Pinball's own loading screen on the playfield until the table is drawn, instead of VPX's (starry blue logo, "PREPARING" bar), from the very first moment of the game.
- The loading screen no longer stutters while VPX gets ready: its animation and music keep going without a break (VPX only speeds up once the table is on screen).
- Phone remote: the QR code's "same network?" check no longer makes the t.cyberpinball.com service write anything. The machine asks at most every fifteen minutes for a token of its network, which the phone's page compares. On 20/12/2026 the previous check, renewed every 30 seconds, had used up the service's daily quota and cut the stable address of saved phones for the day.

### 0.3.1-essai.27 · 2026-12-20

- Future Pinball and the Pinball FX games (FX, FX3, Midnight), which have no audio output setting, now pick the output of their sound by themselves from your setup (stereo, SSF, exciters, HDMI amplifier): the playfield when mechanical sounds are expected there, the backbox when the playfield gets nothing from a stereo game or is only a screen's speaker. The log of each launch says which output was chosen and why.
- New question at the end of the wizard's "Sound" step when the backbox and the playfield are two outputs: "Sound of games with no output setting: automatic, playfield or backbox". All of the game's sound comes out of the chosen output (a game has only one for music and effects); the summary reminds it.
- Future Pinball: your game score is now read like a VPX table's. It enters the table's score board, the rankings, the challenges, XP and badges. Cyber Pinball reads it from the memory the table writes when the game closes: tables of the PinEvent V2 / FizX family (Masters of the Universe, Attack From Mars, Retroflair, Sonic 2…) provide it, with the initials when you entered them on the table's honour board.
- A multiplayer game on a Future Pinball table keeps each player's score in the table's board, without publishing anything online.
- A Future Pinball table that gives no score (no memory written, or no known score in it) says so in the log with the reason, and the table's sheet shows it.
- Scores on a Future Pinball table are ranked apart from the same table under VPX: "By game" shows two entries (the second carries "Future Pinball"), and the ranking shown on a Future Pinball table's sheet counts Future Pinball players only.
- After a Future Pinball game, the end-of-game card appears as after a VPX game (your score, the ranking, the challenge), and the table sheet's score board opens. The "scores not read by Cyber Pinball" note is gone, and a Future Pinball game is no longer refused by the rankings as a game played with the trial VPX.

### 0.3.1-essai.25 · 2026-12-20

- Future Pinball (PinEvent V2 table, cabinet with a backglass and a DMD screen): while the game loads the table, Cyber Pinball no longer cuts its backbox. You see Cyber Pinball's own screens on the backglass and DMD screens instead (neither the Future Pinball logo nor its whole backbox shown together before the cut), instead of a cropped piece of the logo and a black screen. The cut starts once the table is really in play: Cyber Pinball knows because the game window, which stops responding for the whole load, responds again (and, for a table that loads in a few seconds without ever freezing, 12 seconds after the game opens). The log says so.
- Future Pinball: while the table loads, the playfield is no longer black: you see Cyber Pinball's loading screen (the table's loading image, otherwise the fallback) until the table is in play, then the game takes over the screens.
- Future Pinball: the translite now fills the whole backglass screen, stretched, instead of being fitted with black bars.
- Game loading (Future Pinball like VPX): the loading screen always talks about the table being launched, even when the wheel was elsewhere or the player choice was still pending. The playfield shows its loading card (the table's loading image, otherwise the fallback) and the backglass screen shows that table's backglass, instead of the empty wheel and the default visual.
- Future Pinball: Cyber Pinball no longer quits by itself when you launch a game after a Future Pinball game with a cut backbox. The backglass and DMD windows give back their always-on-top state when the game ends, and the launch cleanup never closes a main window anymore.

### 0.3.1-essai.24 · 2026-12-20

- The B2S Pro plugin (backglasses in the .B2SPro format, dropped in VPX 10.9's plugins\b2spro folder) is now supported: enabled in VPX's default VPinballX.ini, it replaces B2S in games (never both together), with the same backglass display priority.
- A plugin enabled in VPX's default VPinballX.ini but not in Cyber Pinball's, the only one VPX reads in games, is now reported with the steps to follow.
- Parental control: tables of a protected collection stay closed after switching players. Before, a personal collection protected by the main profile did not exist in another profile: its tables came back in "All tables" for a Child profile (broad permission, such as a whole engine) or a secondary Adult. The cabinet now keeps the protected tables with its own setting, whichever profile is playing; removing a table from the protected collection frees it everywhere. A protected table takes precedence over any Child permission, in the wheel, search, surprise table and from the phone.

### 0.3.1-essai.22 · 2026-12-20

- VPX 10.9: the VPX startup wizard no longer covers the table at the first game, and the touch areas message no longer appears on a touch playfield. Cyber Pinball already sets up the displays the wizard asked for.

### 0.3.1-essai.21 · 2026-12-20

- VPX 10.9: LEDs on original tables work again. Cyber Pinball read the effects listen file from an environment variable that VPX 10.9 cannot read, so no LED lit up (seen on The Matrix). It now goes through a marker file that works with VPX 10.8 and VPX 10.9 alike, and does nothing outside a game started by Cyber Pinball. Your older script patches are redone at your next game.
- VPX 10.9: the "add a ball" debug box (Extra Ball key) no longer opens during a game on ROM tables, as with VPX 10.8, and the ROM coils light the LED effects again.
- VPX 10.9: LED effects follow the game live. VPX 10.9 keeps any file a script holds open locked, so Cyber Pinball only received the effects when the table closed. The listener now opens its file, writes and closes it again for each effect.

### 0.3.1-essai.20 · 2026-12-20

- UnSpike tables: the loading screen can no longer stay up with no way out. If the Stern machine has not started after 60 s (it takes 31 to 40 s on VPX 10.8.1), the screen lifts, the log says "Stern machine never started" and a message asks you to press Exit to leave the table. The cabinet's Exit button closes the game from the loading stage, even when VPX is not reading buttons.
- When two windows fight over the foreground (VPX 10.9 and its ScoreView), Cyber Pinball stops pushing them back and forth for 10 s instead of feeding the fight, and logs it. A complete freeze of the program during a game is now written to the log by a separate thread, with its duration.
- Choosing the trial VPX for an UnSpike table now goes through a warning (the Stern machine does not start on the 10.9 beta, the cabinet can stay stuck); Cyber Pinball's VPX is offered first, and the choice remains possible.
- The detail under "Play" and the "Played with" line now announce the VPX actually launched for the table (its choice, the UnSpike rule, otherwise the cabinet's mode), not the global mode's version.

### 0.3.1-essai.19 · 2026-12-19

- Phone remote: when the QR code has been shown for more than a minute and a half and no phone arrives, the cabinet says so: the QR block (System menu > My cabinet > Phone remote, and the "Récupérer" window) switches to "Still nothing?" and recalls the essentials: same Wi-Fi as the cabinet, no mobile data or guest Wi-Fi, the router option that isolates devices turned off.
- Phone remote: the cabinet's log finally says why a phone does not get through: one line per address and per cause (other network, other host name, wrong port, page served but phone never linked, request refused), with no repetition, instead of silence. The network cards seen at startup are listed there too.
- Phone remote: the QR code no longer uses the address of a virtual network card (VirtualBox, VMware, Hyper-V, WSL, Docker, VPN) or a link-local address, and recognizes IPv4 addresses written as IPv6: on a PC with a Wi-Fi dongle and a virtual card, the QR pointed to an address the phone could not reach.
- Phone remote: the QR code now leads first to a page on cyberpinball.com that compares your phone's public Internet address to the cabinet's. Same address: you land on the cabinet straight away, as before. Different address: the page tells you "You are not on the same network as the cabinet: switch to its Wi-Fi", with "Try again" and "Try anyway". The QR's key, the cabinet's local address and its port stay in the part of the address after the "#", which your browser never sends: the service does not see them.
- Privacy: for this page, the cabinet declares its public Internet address to the service only while a QR code is shown (signed, at most every 30 seconds); the service reads it from the connection, keeps only the network (the IPv4 address, or the /64 prefix of an IPv6) and a date for 90 seconds, with no log, then forgets it. It keeps neither your phone's address, nor the QR's key, nor the cabinet's local address.
- Phone remote: with no Internet at the cabinet, a slow service (over 2 seconds) or a service that is down, or if "Couper l'adresse stable par Internet" (turn off the stable address over the Internet) is ticked, the QR stays the direct address as before; if the service is slow, the page sends your phone on to the cabinet after a moment. Limit: a router's guest Wi-Fi often leaves through the same public address, so the page cannot tell it apart (the cabinet's "Still nothing?" help mentions it); a phone with no Internet access cannot load the QR's page.
- VPX is now chosen table by table: on the table sheet (Manage table, "Played with") and in the install plan, "VPX 10.8.1 from Cyber Pinball", "Trial VPX 10.9 (beta)" or "Like the cabinet", as soon as the trial VPX is installed. Each game launches with the chosen version (settings, ROM memory lent, scores not published for the trial), and tables with no choice keep the cabinet's trial mode.
- UnSpike tables (Stern SPIKE 2 machine) with no choice stay on VPX 10.8.1 while the cabinet's trial mode is on: the 10.9 beta cannot start their machine yet (Guardians). A table's own choice wins, and the log says so.

### 0.3.1-essai.18 · 2026-12-19

- Reports sent to the developers now keep what you wrote yourself apart from the text the game adds.
- The service now lists player reports by difference (only what arrived since the last read), so the team sees new feedback faster.

### 0.3.1-essai.17 · 2026-12-19

- Future Pinball: during a game, the game's backbox window is placed on the whole backglass screen of the cabinet, instead of staying small in the middle of the DMD screen. The game's windows are described in the log so the cause can be established if the game moves it back.
- Future Pinball: the game's DMD is mirrored on the DMD screen with the installation managed by Cyber Pinball too. DMD Extensions (dmdext, GPL-2.0 license) is downloaded from its author before the first game on a cabinet that has a DMD screen; Cyber Pinball puts its DmdDevice.ini and the game's OpenGL32.dll in place without overwriting anything, and says in the log when the DMD cannot be mirrored.
- Future Pinball with BAM: on a cabinet with a backglass or DMD screen, the "Future Pinball" logo and the table's DMD frame (duplicated on the playfield) are hidden (BAM's "Hide FP logo" and "Hide overlays" settings, written once in its Reality.dat file, with a backup, never created nor touched if it does not have the expected shape).
- Future Pinball with a PuP-Pack: the PinUP Player windows (PinUpPlayer.exe) are placed on their screen and brought in front of the game's backbox; the game's DMD is no longer mirrored (black copy) when the table's PuP-Pack draws the DMD; a startup error ("game" read before its launch) is fixed.
- Future Pinball with BAM: on a cabinet with a backglass and no PuP-Pack on it, the game's backbox fills its screen (BAM's "Full width" mode written once in the table's cfg, with a backup, never over a mode the player chose).
- Future Pinball with a PuP-Pack that needs PinUP Player 2.0 (PinUPDisplayX2.exe driver) on a cabinet that only has 1.5: the pack cannot run, so it is no longer counted as drawing the backbox or the DMD; the game plays as if it had no PuP-Pack (full-width backbox, mirrored DMD) and the table sheet says so. A DMD screen the game does not fill stays black during the game, without the wheel title.
- Future Pinball (PinEvent V2 table, cabinet with a backglass and a DMD screen, no PuP-Pack drawing): the game shows its whole backbox (BAM "Backglass" mode, set once with a backup, never over a mode the player chose) and Cyber Pinball spreads its zones over the two screens, live: the translite on the backglass, the panel (video and DMD) on the DMD screen, with no dmdext copy and without moving or minimizing the game window. The wheel screens no longer show over them.

### 0.3.1-essai.15 · 2026-12-19

- Trial VPX: the trial VPX 10.9 moves to version 10.9.0-7328. VPX's authors had removed the files of 7267, so its address no longer answered. If you already have 7267, it stays installed and still works; 7328 downloads from the trial VPX menu.
- Downloads: a component taken from GitHub can now find a replacement by itself. If its address no longer answers and the backup copy is missing too, Cyber Pinball looks for the newest version of the same series from the authors, and installs it only if its checksum is published and verified. If GitHub limits lookups, the message tells you what time to try again.
- Trial VPX: when a neighbouring version is installed instead of the one you asked for, a screen tells you so, with both version numbers.

### 0.3.1-essai.14 · 2026-12-19

- Quick wheel settings: on the table screen, a short press of both MagnaSave buttons together (Credit and Start on a cabinet without MagnaSave) opens a panel over the wheel. Layout, scores, table order, animated logos, each table's color, Confirm on the wheel, start-up table and medallions are set with the flippers and Confirm, and the wheel changes at once. Back or the same gesture closes it. A single MagnaSave press keeps its usual effect.
- Under "Sound", the panel also sets the front-end video sound, the music volume and the launch volume, in 10% steps, without touching the Windows sound. Videos and music are heard at once on the wheel; the launch volume plays a short clip of the selected table's launch sound. On a cabinet whose MagnaSave buttons are Confirm and Back, Confirm on a volume starts adjusting it, and the flippers lower or raise it.

### 0.3.1-essai.13 · 2026-12-19

- Scores: ROM tables whose memory does not give the score (Old Coney Island, Fox Lady, Paragon, Flash Gordon, Buck Rogers, Sinbad...) are now read from PinMAME's segment displays, as you see them on the backglass. This is a last resort only: a table whose memory map or script already gives the score is unchanged. Patched VPX moves to series 31 (read-only /api/segs page on its inspector); with the old VPX, nothing changes.
- Table page: when no reader can get a table's score, its page and score board now say "This table's score cannot be recorded yet" instead of staying empty without explanation.

### 0.3.1-essai.12 · 2026-12-19

- Get tables: "I'm not a robot" boxes (reCAPTCHA, hCaptcha) are no longer touched by the ad blocker or by our injections, just like the Cloudflare check. You tick the box yourself, nothing ticks it for you.
- Get tables: if an "I'm not a robot" box stays for more than 30 seconds, or comes back on three pages, a banner offers "Open in my browser" and "Watch Downloads"; it goes away once the box passes.
- Get tables: a site that asks for a CAPTCHA is noted in the error log, so a report shows right away where it gets stuck.

### 0.3.1-essai.11 · 2026-12-19

- Trial VPX (10.9): your scores are recorded again at the end of a game. On ROM tables, Cyber Pinball was reading the wrong VPX's memory. On tables without a ROM, it looked for high scores where VPX 10.9 no longer stores them.

### 0.3.1-essai.10 · 2026-12-19

- Future Pinball: at the end of each game, the log gives a load summary (the game and its busiest thread, the graphics card, Cyber Pinball, the playfield screen and its VerticalSync) and only flags what the measurement proves: a menu working during the game, a full game thread or a saturated card. Useful when the ball feels less smooth, to know where the load comes from before touching any setting.
- Future Pinball, Pinball FX and Pinball FX3: flippers respond faster on a cabinet. Joystick buttons are now replayed as key presses by a separate thread that reads the buttons about every 1 ms instead of the 10 ms asked of the main process (Windows let that slip to 15 ms during a game, with the front-end windows hidden): a press reaches the game in about 1 ms, against 7 ms on average and up to 15 ms before.
- Each game's log now gives the measured delay of the button relay: the gap between two reads and the time the key took to be sent after the read, as a median and a 99th percentile.
- If the relay thread does not start or stops mid-game, the main process relay takes over as before, with no stuck button; the log says so.

### 0.3.1-essai.9 · 2026-12-19

- Future Pinball: on a table's page, "Game parts" is no longer greyed out. You add (archive or folder), replace, turn off or remove the PuP-Pack of a PinEvent V2 table (Masters of the Universe, Retroflair...), just like for a VPX table. The pack name is read from the table's script, and the screen shows what the table asks for (name, version) and what is stored.
- Future Pinball: at launch, the table's PuP-Pack is made available to PinUP Player without deleting anything. A folder of the same name with another version is set aside (".avant-cyberpinball"), and your own junction is never touched. PinUP Player remains optional: without it, the table plays, without the pack's videos.
- Future Pinball: a PinEvent V2 table's PuP-Pack is found from "Game parts" just like for VPX: your table is recognised in the VPS database even when a VPX namesake exists, and the table's page (where the PuP-Pack is one of the files) is offered.

### 0.3.1-essai.8 · 2026-12-19

- Future Pinball: your cabinet's toys and LEDs now work during a game. On the first table launch, if your cabinet has its "LEDs and feedback (DOF)" settings, Cyber Pinball installs the official DOF (once, about 11 MB, verified) and hooks it to your settings; a working DOF you installed yourself is left alone.
- Future Pinball: during a game the menu LEDs now hand the port over to DOF, then take it back afterwards; before, Cyber Pinball kept it and DOF could not open it ("COM3 is already in use").
- Future Pinball: when a table lights nothing, the log now says why (silent DOF object, table that never calls DOF, configuration name unknown to your DOF settings...).

### 0.3.1-essai.7 · 2026-12-19

- Cabinet sound: on a sound card set to 7.1, VPX's surround muted the sounds many tables play without a position (bumpers, targets, slingshots). The speaker test now recognizes an SSF cabinet even when the backbox pair was heard on the backbox side, and the cabinet health page flags a mix that mutes these sounds, with what to do.

### 0.3.1-essai.6 · 2026-12-19

- Table scores on the wheel: by default they now show as a strip, a single compact line above the wheel. The tile window and the full table are still available in the wheel settings.

### 0.3.1-essai.5 · 2026-12-18

- FullDMD: DMD frames already remembered by an older version of Cyber Pinball are found again the next time they are shown. Without this, a table whose media had been analysed before the fix (Masters of the Universe) kept the wrong frame: the dots still spilled over the artwork. From now on, every improvement to the frame search invalidates the remembered frames by itself.

### 0.3.1-essai.4 · 2026-12-18

- A game that requires administrator rights (Pinball FX3, FX, Midnight, Future Pinball, VPX) is no longer mistaken for a Steam problem: the message says the game asks for those rights, that Cyber Pinball never asks for them, and what to untick (Properties > Compatibility) or where to install the game. The setting is even flagged as soon as you pick the game's folder.
- For a Pinball FX3 folder picked by hand, Cyber Pinball no longer writes backglasses into the game's folder during games, and a write refusal from Windows (Program Files) is no longer retried at every start.
- The "First time Pinball FX3 opens on this PC" screen no longer appears for a folder picked by hand: its settings may be stored elsewhere, and "never opened" was wrongly claimed there.
- Pinball FX3 in cabinet mode: if the game opens no DMD window, the log now lists its windows (title, size, position, role) 15 s after the playfield opens, to find out why the DMD is missing.

### 0.3.1-essai.3 · 2026-12-18

- Future Pinball and Pinball FX tables: "DMD on the wheel" (table sheet > Manage the table…) is no longer greyed out with "VPX tables only". The DMD the wheel shows is Cyber Pinball's own, drawn for every table: you can show it, hide it or place it for these tables as you do for a VPX table.
- Table FullDMD: the DMD frame drawn on the media is found more reliably. A barely sharp illustration edge (a logo's base, a character's arms) no longer takes precedence over the real frame: on the wheel the dots now fall inside the frame instead of spilling over the artwork (Masters of the Universe).

### 0.3.1-essai.1 · 2026-12-18

- Safe light update: Cyber Pinball no longer stays impossible to start after a failed update. The application files are never rewritten in place: they are replaced by renames, the old version is kept aside until the new one has proved it starts, and an intermediate state is repaired at the next startup.
- After the update, Cyber Pinball checks that the new version really starts: if not, it puts the old version back by itself and restarts it.
- A failed automatic update is remembered: it no longer starts again at every launch, but after 6 h, then 24 h, then 72 h if it fails again. Updating by hand is always possible.
- During an automatic update, a screen says that Cyber Pinball restarts by itself; if you start Cyber Pinball meanwhile, it waits for the swap to end instead of getting in its way.
- The report of the last light update is attached to the technical report and copied into the journal, to understand a failure.

## 0.3.0

- Development: a minor or major final release published from a pre-release now moves the pre-releases' news under its new number (CHANGELOG section, news.ts lines, manuals review record).

### 0.2.7-essai.158 · 2026-12-18

- Taking over an installation (PinUP Popper): with many tables at once, some arrived without their ROM when several shared the same ROM and their script did not name it. Each table now gets the ROM its original installation gives it; the plan warns when a ROM does not arrive, and the diagnosis checks it afterwards. Tables already taken over without a ROM are repaired by running "Add" again on the installation.

### 0.2.7-essai.156 · 2026-12-18

- Creator catalogue: when you publish a creation, each file has two modes to choose from, "Direct download link (recommended)" or "Through my page only (degraded user experience)". In page mode you give your page's address; the cabinet still takes the file's size and fingerprint on your PC.

### 0.2.7-essai.155 · 2026-12-18

- The system menu search now finds cabinet settings kept in sub-screens: Night mode, Attract mode, volumes, startup intro, Jukebox outputs (volume, delay, profile), DOF, backups, configurations, DMD screen, Cabinet setup.
- Type a setting's name and the search takes you straight to it.
- Development: test suites started at the same time share a machine-wide process cap (10 on 16 cores), run at low priority, and say when they wait or reduce their concurrency. `npm test` goes through the same cap.
- SPIKE 2 tables (UnSpike): the DMD screen no longer flickers during play. Score reading now copies the Stern game window from the screen only, without sending it paint messages, and skips a frame when another window covers it.

### 0.2.7-essai.154 · 2026-12-18

- The System menu search now finds the community and profile settings tucked inside sub-screens: privacy, account protection, messaging, rooms, friends, rankings, level and badges.
- Creator catalogue: when you publish a creation, each file has two modes to choose from, "Direct download link" (the player installs in one tap) or "Through my page only" (the player goes through your page: visits, donations, an account with you). In page mode you give your page's address; the cabinet still takes the file's size and fingerprint on your PC.
- On the player's side, a file "through the creator's page" offers "Open the creator's page" (never during a game) and says which file to download; as soon as it lands in Downloads, it is checked (size and fingerprint) then installed. A wrong file is refused in plain words.
- The add plan, "Goes with" and update extras flag files "Through the creator's page" without installing them straight away. The service refuses a part without size, fingerprint or https address.

### 0.2.7-essai.152 · 2026-12-18

- System menu search: the Tech sheet and the cabinet's Health page are now explored, so you can find their rows by searching. The table, catalogue, download and creator screens declare that they have nothing to index (one screen per table, file or creator).

### 0.2.7-essai.151 · 2026-12-18

- System Menu search: settings are now read straight from the screens instead of a hand-kept list. "score" finds "Table scores" (Wheel), and every choice in its sub-screens can be found too, with its current value.

### 0.2.7-essai.149 · 2026-12-18

- Creators' Catalogue: a creation's gallery accepts animated images (GIF or animated WebP, 1 MB, 1280 px on a side, 150 frames and 15 seconds at most, three at most) hosted by Cyber Pinball like the other presentation images; the card keeps a still image marked with a play badge.
- Creators' Catalogue: a creation can show up to three short preview videos (MP4 or WebM, 12 MB and 20 seconds at most) that stay with the creator: they give the direct https link, the cabinet notes its size, fingerprint and duration at deposit, then plays it in a loop, without sound, only while it is on screen and never during a game.
- Creators' Catalogue: a video is kept on the PC only once its fingerprint is verified; until it is read, or if it fails, the gallery's still image stays on screen. Earlier cabinets ignore these additions and keep the still-image gallery.

### 0.2.7-essai.148 · 2026-12-17

- Creators' Catalogue: you can edit an already submitted creation from My creator space ("My creations", "Edit this creation"), even while it is under review; a published creation stays online as it is until the team has reviewed your edit.
- Creators' Catalogue: the team can fix a creation (title, description, category, languages, target tables, links, gallery, files); you only see in My creator space that the team edited it, nothing is public.
- Rule sheets: factory tables no longer wait on a site that refuses robots. The workshop reads only a few allowed sites (whitelist, robots.txt respected, no forbidden request) and keeps only facts confirmed by at least two independent sources.
- Rule sheets: for a table with no other source at all, the sheet is written from the knowledge of two models, keeping only the facts they agree on; it then carries a "To be confirmed" note.
- Rule sheets: a discreet line under the sheet tells where the facts come from (the table itself, cross-checked public sources, or to be confirmed).
- Rule sheets: two new actions in the booklet, "Report an error in the sheet" and "Complete the sheet"; your message is sent with no personal data and is used to rewrite the sheet, which is then updated on every cabinet.

### 0.2.7-essai.147 · 2026-12-17

- Creator Catalog: when a table has an update, its update screen offers "Compléments pour cette version" (add-ons for this version): creations made for the new version first (PuP-Packs, media, sounds, colors, pack files), three up front then "See all". Add-ons you already have that no longer fit the new version are flagged, with their replacement from the same creator if there is one. Nothing installs by itself, and nothing is read during a game.

### 0.2.7-essai.146 · 2026-12-17

- Guest mode: the main profile chooses whether the guest can shut down the cabinet, restart it or quit Cyber Pinball ("Guest mode" screen, "What the guest can do" section). By default, shutting down and restarting are allowed, since they come back to the same guest mode and avoid cutting the power; quitting is not, since it leads to the Windows desktop, where everything is open.
- In guest mode, Back from "Who's playing?" (or from the table screen when profiles are off) opens "Shut down or quit", with only what the main profile allowed. Each exit is checked again at the moment it runs.

### 0.2.7-essai.145 · 2026-12-17

- Friends' scores during the game: new "Hidden" choice. Nothing is shown during the game, neither the strip nor the scores on the DMD; everyone's scores arrive at the end, with the results.

### 0.2.7-essai.144 · 2026-12-17

- Creators' Catalog (early preview, invited PCs): a creator can now publish a pack, a single creation that gathers many files of the same kind (300 wheels, one file per table, for example). "Publish a pack…" reads the folder or archive on your PC (name, size, checksum, nothing is sent) and finds on its own, from each file name, the tables it goes with; a file can go with several tables. Safe matches go through without a tap; you only look at the doubtful cases or the ones with no table, to choose their tables or set them aside. Up to 1000 files per pack.
- One link for the whole pack: you give the online address of your folder, each file link is derived from it (spaces, accents and parentheses included), and the cabinet checks a few of them (presence and size) before sending to review. If the links cannot be derived (Google Drive…), import a "name ; link" list as CSV or text. Only the pack summary and the games it covers are in the signed sheet; the file list is read on demand and checked against the sheet.
- Installing a pack only downloads the files of the tables you have: each file is checked (size, checksum) then put away for every table it goes with, under the name that table expects. When you add a table later, "Goes with this table" and the add plan offer you the pack if it has a file for it.
- Catalog search: "Search…" looks through the titles, descriptions, creators, tables and file names of the creations, and through the file names of every pack. Searching for "Medieval Madness" finds the pack that contains "Medieval Madness (Williams 1997).png", showing the files found. Offline, the local search answers on its own.

### 0.2.7-essai.143 · 2026-12-17

- Publish a creation: as soon as an image is in the gallery, your files no longer ask for their own preview (not on their line, not in the actions, not on send); the sheet is read without a per-file preview. The service is untouched: it only read the shape of the sheet

### 0.2.7-essai.142 · 2026-12-17

- Creators' Catalog (early preview, invited PCs): the table add plan now suggests the Catalog creations that go with it (backglass, PuP-Pack, colors, sounds, point of view…), the same table version first, then newer versions. Three suggestions up front, then "See all".
- Game parts: each part (backglass, PuP-Pack, colors…) now starts with the Catalog creations made for your table, before what the sites find. A creation made for another game only shows in "See all", last, with a warning that the screen may not follow the game.
- Table sheet: "Goes with this table" lists every Catalog creation that fits it, sorted into "Goes with your version", "Other versions of the table" and "Other games".
- A creation's sheet: "Add to one of my tables…" lets you pick the table that receives it (the ones that fit first, your tables from other games after), then "Install" puts it there, with the download from the creator, the checksum check and the recognition of files already received or installed.

### 0.2.7-essai.141 · 2026-12-17

- Creators' Catalog: opening it to everyone is ready. Once the team triggers it (at least five published creations), any PC reads the Catalog and installs creations without an invitation key; submitting a creation stays reserved for invited creators.
- Creators' Catalog: a creator can give a support link (https, optional) from the account home; it shows in the credits next to their name when the team publishes the index.
- Creators' Catalog: the team can remove a published creation with no reason and no message; it disappears from the Catalog, and its creator simply sees it as removed.

### 0.2.7-essai.140 · 2026-12-17

- Publish a creation: an image file (png, jpg, webp...) is its own preview, nothing more to ask for it; other files ask for the link of an image that shows them, on their line ("+ Preview image link") and in the actions. Every warning names the file at fault and the real gesture with its exact label, "Remove the last link" says which page link it removes, and the gallery images (hosted by Cyber Pinball) are told apart from the files' previews (which stay with you).

### 0.2.7-essai.139 · 2026-12-16

- The league (Arena › League) now has its entry in What's new.
- League: on Williams WPC tables whose map does not detail the setting, the ball count read (3) is used for the league only.

### 0.2.7-essai.138 · 2026-12-16

- Creators Catalog: the early access now shows the categories first, by group (Tables, Backglasses, Front-end media, Add-ons) with the number of creations in each. Pressing a group lists its categories (Logo, Playfield, DMD, PuP-Pack, AltSound...), pressing a category shows only its creations, and pressing the chosen category removes it.
- Creators Catalog: the language (French, English, German, Spanish, Italian, Portuguese, Dutch) is ticked in a creation's properties, several if needed, and can be filtered in "Filter...".
- Publish a creation: the gesture is now called "Direct download link" everywhere. As soon as a file is added, the next step asks for it (the file must already be online: your VPUniverse page, a GitHub release, Google Drive or Dropbox); you can skip it, and the file's line then shows "+ Direct download link". The warning when sending names that gesture, and a link that leads to a page rather than to the file is flagged. The file link sits right before the "Presentation page link", the two are told apart by their label and help text, and the screen reminds you that Cyber Pinball only hosts the gallery's presentation images: your files stay with you.
- Rankings: when a table's ball count cannot be read, the log now says why (WPC read at 3 balls from a bare map, map without adjustments, no .nv, no map...) instead of just "unknown balls".
- On a cabinet, a list shown above a long list of actions (Publish a creation, media, downloads…) keeps its share of the height: the selected item no longer disappears under the list's header.
- A selected item taller than its list now shows from its top, right under the frame's edge.
- A front-end screen left black or frozen after Cyber Pinball's graphics engine crashes (often right after a game) now recovers on its own: it is reloaded, no PC restart needed. Only the broken screen is touched, never during the intro or a game.
- The DMD no longer stays black after such a crash on the welcome screen: PRESS START is redrawn right away.
- Creator Catalog: now that the registry runs on Cyber Pinball's server, that server's service can serve the creations' image gallery, which stays in its own separate storage space. Nothing changes for you.
- The service keeps the image storage closed until it has its own dedicated access: without it, the gallery stays unavailable and the rest of the Catalog works as before. An hourly cleanup deletes images that are no longer needed.
- Internal statistics improvements.

### 0.2.7-essai.136 · 2026-12-16

- Rule sheets: your cab now surveys, by itself, at rest and silently, the tables that have no sheet yet (the rules text stored in the table, element names, bounded excerpts of its script) and sends them so the sheet can be written. Never during a game, never any path, name or image. On by default, can be turned off in the statistics.
- Sheet workshop: script excerpts are used as material (rewritten in our own words, nothing invented), so some tables leave "Impossible for now".
- Request service: anonymous counters for automatic submissions (to deploy with its migration, migration first).
- Creators' Catalog (early access): the "The community" page of the credits lists the creators who have at least one creation published in the Catalog, with their support link when they turned it on: Confirm on their row shows its QR code, and the donation goes straight to the creator. On a cabinet that isn't invited, nothing changes.
- Creators' Catalog: a test now guards the wording of the Catalog texts in French and English. They say "take part", "relay", "published by", never "share" (sharing stays the one between your friends).
- Creator Catalog: each creation can have a gallery of up to ten images, hosted by Cyber Pinball (never on your side, never with your files). Optional but strongly recommended: the Catalog says so clearly when you submit, without ever blocking you.
- When submitting, the "Gallery" section lets you pick one or more JPEG or PNG images, put them in order, choose the main image or remove one. Each image is reduced on your PC before it is sent (1600 px at most, plus a thumbnail, orientation applied, EXIF and GPS position removed, weight capped).
- In the preview, the main thumbnail illustrates the creation in the list, and the page can be browsed with the flippers, image by image. The previews already linked to files are still shown after the gallery.
- A creation gathers one or more files (twelve at most): "Add a file…" is now a visible action when submitting, with that explanation.
- On the service side, each image is read again before it is kept (real type, dimensions, weight, no metadata) and limited per account. Until the creation is validated, only its creator sees it; refused or withdrawn, its images are erased, and an hourly cleanup removes orphaned images.
- Internal improvements.
- Creators' Catalog: when you take a file from its author's page, Cyber Pinball recognizes it by itself as soon as it lands in your Downloads folder (size, then fingerprint) and resumes the installation without you having to pick it. The folder is only watched while an installation is waiting, never during a game; "Choose the downloaded file" is still there as a fallback.
- Creators' Catalog: a creation's page recognizes what you already have installed, identical to the published file (table, backglass, POV, media) and shows "Already installed" (or "Different version installed" when the name matches but not the file). An installation does not download an identical file again, and large files are only re-read if they changed.
- File picker and the Recent list: a small thumbnail next to the name of each file, like the Details view of Windows Explorer. The small picture of an image or an animated GIF, the first frame of a video, otherwise the icon of the file type (table, video, archive…). Videos that Windows cannot play as they are (f4v, flv, avi, mkv…) get their thumbnail in the background, by ffmpeg when it is installed, kept in Cyber Pinball's cache and never written next to your files. An unknown format, a file that is too big, empty or gone keeps its icon, never an empty frame.

### 0.2.7-essai.133 · 2026-12-16

- The ball no longer has a cut-off reflection: Cyber Pinball turns off VPX's ball motion blur ("Disable Motion Blur"), on every cabinet and in every quality mode, as long as you haven't chosen yourself.
- VPX settings: a "Ball" group in the Essentials tab (motion blur, unstretch ball, ball lighting, trail and its strength), described in your language.

### 0.2.7-essai.132 · 2026-12-16

- LED-matrix backboard: when your cabinet has one (a described strip with several columns and several rows), the wheel shows the logo of the selected table on it, reduced to the matrix size (32 × 8, 32 × 16, 96 × 16…), contrast raised and black background left off, with a fade from one table to the next. When no logo reads well at that size, the table title scrolls in small letters. When nobody touches the cabinet any more, the ambience comes back. Setting: "Table logo on the backboard" in "LED animations" (only shown with a matrix). During a game nothing changes: the port belongs to DOF.
- LED ambiences are in real 2D on a matrix: breathing from the centre, diagonal colour drift, ring waves, rising embers, per-pixel sparkles. A simple strip keeps exactly its current look.

### 0.2.7-essai.131 · 2026-12-16

- Importing many tables no longer stops on every question (VPS game, PuP-Pack option, version of an installed table): past 3 questions or 3 tables, the plan offers no per-table action (change the game, the VPX, the PuP-Pack option), "Install" takes the suggested choice, and "Tables to confirm" (in "Add a table") goes through them later, one by one or all at once, importing nothing again.
- File picker and the sheet of a file in Recent: the preview of the file under the cursor shows next to the list, with the flippers, the mouse or the keyboard. An image, an animated GIF or a muted looping video; videos that Windows cannot play as they are (f4v, flv, avi, mkv…) are read again by ffmpeg when it is installed, as a short clip kept in Cyber Pinball's cache, never written next to your files. A format without preview, a file that is too big, empty or gone shows an icon and a sentence, never an empty frame or an error.
- File picker: the content of a folder is read without blocking the menu. Opening a folder on a USB drive, a network drive or a sleeping disk no longer freezes the flippers: the screen shows "Reading the folder…" then fills in, and changing folder drops the read in progress.

### 0.2.7-essai.130 · 2026-12-16

- Creators Catalog: each file of a creation is filed in a precise category, picked by group then by category: Tables (VPX, Future Pinball), Backglasses (directB2S, backglass image), Front-end media (one per type: wheel, playfield, backglass, DMD, topper, audio...) and Add-ons (PuP-Pack, AltSound, DMD colors, POV, DOF configuration, music). Cyber Pinball suggests the category from the file; your earlier drafts stay valid.
- Creators Catalog: you tick your creation's properties (simulator, VPX version, use on a cabinet, desktop, VR or single screen, 2 or 3 screens, DMD, original, recreation or mod with its original author). What Cyber Pinball reads in your files (VPX version, media format and definition) is already filled in.
- Creators Catalog: "Filter..." in the preview shows only the creations that match your criteria: category, simulator, use, screens, media format, nature, VPS game.
- Creators Catalog: compatible tables are searched in the whole VPS database, with the flippers or the keyboard, even those you do not have on this PC, with the exact table version if needed (author and version). When installing, Cyber Pinball finds your table by its VPS game, files the media under the name it expects, or tells you which table to install first.
- Creators Catalog: a file's download address is given on its line ("Give the address of this file..."), the alert names the files that have none, "Add a page link..." says a link is not a file address, and a link carrying the name of a listed file is offered as its address.

### 0.2.7-essai.128 · 2026-12-16

- Wheel: the Catalog medallion now sits right after the Jukebox by default; a cabinet that kept the old default order sees it move, an order arranged by the player is never touched.

### 0.2.7-essai.127 · 2026-12-15

- The Creators' Catalogue registry can run on its own server: cabs are redirected there with no change for you, and if the server does not answer, the cab keeps the last signed catalogue it read.

### 0.2.7-essai.126 · 2026-12-15

- Live statistics: the per-minute and per-hour detail and the network readings can now be archived on Cyber Pinball's server with no time limit; the service only deletes them once archived, with a 7-day cap if archiving is down (no effect for players).

### 0.2.7-essai.125 · 2026-12-15

- Resuming an existing installation: on a drive without hard links (exFAT, FAT32, network folder), Cyber Pinball no longer promises NTFS links. The announcement before analysis and the add plan say this drive does not allow links, the space to write is counted in full, and the advice to install Cyber Pinball on the other drive is no longer given when it would not help.
- Wheel: the creators' Catalog medallion (the market stall, with three shelves of tables, records and pictures scrolling past) shows on the PCs invited to the early access; Confirm opens it, with "My creator space" to deposit and follow. It can be set, moved and hidden in "Wheel medallions".

### 0.2.7-essai.124 · 2026-12-15


### 0.2.7-essai.123 · 2026-12-15

- A table's page is shorter: the other ways to play (multiplayer, another version, with a friend, live game, challenge) are together in "Other ways to play…", and the favourite joins your collections in "Favourites and collections…".
- On the table's page, "Play" says what is about to start: the table's version, the VPX version and the preset.
- The credits are now the last page of the "Flyer, rules and credits" booklet.
- "Manage the table" is sorted into four families: table content, at launch, on the wheel, upkeep.
- In guest mode, a table's credits now open: the entry was shown but answered "Locked".

### 0.2.7-essai.121 · 2026-12-15

- Stern SPIKE 2 tables (UnSpike): setting up the Stern machine (language, Free Play, volume) now happens at the end of the table installation, on the UnSpike journey screen, showing what is going on and the elapsed time. It never runs while you are on the wheel anymore, so the wheel does not slow down. If cancelled, interrupted, or for a table installed before this version, it happens at the start of your first game, behind the loading screen, or on demand from the journey.

### 0.2.7-essai.120 · 2026-12-15

- Community: the "My profile" tab offers "My creator space" to Catalog creator accounts, to publish and follow their creations.

### 0.2.7-essai.119 · 2026-12-15

- Creator Catalog: a creator whose account was created on this PC gets back the right to publish even if the cabinet had lost track of it; the service says which PC may publish, and the cabinet rereads it when the Catalog opens.

### 0.2.7-essai.118 · 2026-12-15

- Stern SPIKE 2 tables (UnSpike): the first game of a title starts much faster. Setting up the Stern machine (language, Free Play, volume), which added 30 to 50 s to that first game, now happens outside games, while Cyber Pinball sits on the menu with no game running. If you start a table during this setup, it stops cleanly before your game, or your game picks it up if it is the same title.
- The log gives the duration of each startup step of an UnSpike table (VPX, Stern game attached, switches read, buttons handed back): useful to report a slow loading.

### 0.2.7-essai.117 · 2026-12-15

- New "Recent" view, at the top of the Downloads screen: everything you downloaded, newest first, wherever it was put (Cyber Pinball downloads, files put in their place in a table, Windows Downloads from the last 30 days). A file moved or deleted simply drops out of the list.
- Each file in Recent says where it stands: installed, waiting, or installation to resume, with the action to resume it or add it to a game.
- The file picker opens on "Recent", filtered for what you are looking for.

### 0.2.7-essai.116 · 2026-12-15

- UnSpike: when the SD card you received isn't the one for this table, the setup now names the file that just arrived in Downloads instead of an old card for another table left there. Until now it repeated the same file on every search.
- The 0.2.7-essai.114 note mentioned test versions 109 to 112: 113 also shipped without the patched VPX. On these versions, an analog plunger could again launch the ball weakly on some tables; 114 and later put everything back.

### 0.2.7-essai.115 · 2026-12-15

- Creator Catalog: an invited creator publishes a first creation from their PC (What’s new › The Creator Catalog, “Publish a creation…”). The files stay with them: only their address, size and fingerprint are sent, and “My creations” says whether it is waiting for review, published, or declined with a reason. They can withdraw it.
- Creator Catalog: an invited PC sees published creations in “See the Catalog early” and installs them, each file checked before being filed. When the creator’s site asks you to go through its page, it opens in the browser.
- Creators' Catalog: preview images are shown in the list of creations, on their page and full size.
- Creators' Catalog: a creation carries up to four links (video, forum, the author’s page) and its compatible tables, eight at most; its page says which ones are on this PC.
- Creators' Catalog: invited PCs react to a creation and comment on it, the author replies and can hide comments on their creation, and anyone can report one to the team.

### 0.2.7-essai.114 · 2026-12-15

- A damaged PuP-Pack video file no longer shows any message when the game ends: the player skips it on its own, the table plays as usual and the trace stays in the cabinet log.
- "Get" no longer gets stuck on the Cloudflare check ("Just a moment…", "Verify you are human" box) on VPForums and VPUniverse: the built-in browser now shows itself as it is, and the box passes after your click, often on its own.
- If the check still keeps coming back (3 times, or over 30 seconds), the bar says so and offers "Open in my browser": download the file there, and "Watch Downloads" finds it. The finding is written to the log for reports.
- The league comes to the Arena: a 4-week trial season, with 3 tables a week and the same version for everyone. The tab stays greyed out until the first season opens.
- Each week: 1 point per player beaten plus 1 point for playing, and your best 2 tables count.
- A weekly table you do not have installs from its page, and members vote for one of the next tables.
- Test versions 0.2.7-essai.109 to 112 shipped without Cyber Pinball's patched VPX: games ran on the official VPX, and bugs that had already been fixed came back (script errors on some tables, stuttering PuP-Pack videos). It is back, put in place by itself at startup, and a version can no longer ship without it.
- On tables that copy a video of their PuP-Pack onto the playfield or the backbox (Back to the Future), that video no longer jerks or shows double: the copy was only redrawn at the pace of the table script (25 times per second) while the game runs at 120 frames per second. It is now redrawn at every frame, from the image the backbox shows: the backbox videos no longer stutter at times behind the frame.
- Live scores for nearly 480 more ROMs: older Bally, Stern and Gottlieb tables (4-bit memory) and later Data East games (Star Wars, Lethal Weapon 3…), whose scores were rejected, are now recorded for every game you play solo.
- Table wheel: the centred table shows its scores a moment after the wheel stops. A window of tiles above the wheel (the default) gives your record with your worldwide rank, the cabinet record (every profile, with its player) and the world record (with the name and flag), then your rank worldwide, in your country and among your friends, and the player to beat with the gap. On the desktop, the tiles stack inside the playfield frame.
- Setting System menu › Tables › Wheel › "Table scores": Window (default), Full (the three records, then the score to beat to gain a place worldwide, in your country and on the cabinet, with what you are missing), Strip (one compact line above the wheel) or Hidden.
- Nothing appears during a fast scroll, while a table loads or on a loading screen; the scores take no flipper button. A table you never played shows "Not played yet" and what it takes to enter the ranking; offline, the world record stays visible, greyed, with "Offline".

### 0.2.7-essai.113 · 2026-12-14

- Importing many tables no longer stops on every question (VPS game, PuP-Pack option, version of an installed table): past 3 questions, "Install" takes the suggested choice, and "Tables to confirm" (in "Add a table") goes through them later, one by one or all at once, importing nothing again.
- The plan of a large import no longer details every table: it shows 12 and says how many more follow.
- After importing more than 3 tables, you choose: check each table before its first game (repairs that need no answer are made, and the game only stops if a question blocks it), or check now, table by table.

### 0.2.7-essai.112 · 2026-12-14

- Multiplayer on the cabinet: each player's score now goes to the online rankings under their own profile. No need to switch profiles. The scores are sent when you leave the results ("Back to the wheel" or "Rematch"), so you have time to fix the players.
- What is not sent: a guest's score, a Child profile's score, and the score of a profile that was never put online.
- Multiplayer: a Child profile that is not allowed to play the table stays listed when you pick the players, with the reason, instead of disappearing.
- "Who played?" no longer asks whether to save the scores: they are always kept. Pick the players, then "See the results". To give a score to nobody, set that player to "Guest".

### 0.2.7-essai.111 · 2026-12-14

- "Resume the import" and the long operations now say why they stopped, in your language and with what to do, instead of Windows' English text: "The D: drive is full: free some space, then try again." (disk full, access denied, file in use by another program, missing file, drive failing, move between drives impossible).
- An error code Cyber Pinball does not know keeps its original text, preceded by "System error (code)". The import journal always keeps the raw text for the diagnostic.

### 0.2.7-essai.110 · 2026-12-14

- Taking over tables from another installation: the disk space announcement now keeps its promise, measured on 1,500 tables with PuP-Packs of several thousand files (9 to 12 s unbounded, up to 33 s on a cold disk). It appears after 3 seconds, marked "Estimating", from tables taken across the whole list; the measurement goes on in the background without blocking the screen, then the full figure replaces it. Ticking one more table no longer re-reads any folder.
- A table import that was cut short and then resumed no longer loses anything: after the copy, the original framing, PuP-Pack repairs, the original menu's version, VPinMediaDB media and the Popper list collections are redone for the resumed tables, exactly as in an uninterrupted import.
- These steps are recorded on disk one by one: an interruption midway, then "Resume the import", redoes only what is missing. If the copy had finished but not its steps, "Resume the import" is still offered, with the number of tables concerned.
- "Abandon the import" also erases the record of these steps; what is installed stays.

### 0.2.7-essai.108 · 2026-12-14

- New "Light" VPX preset, smoother than Performance, for a graphics card that is maxed out (4K playfield, heavy tables): the image is computed at 75% then scaled up and textures are capped at 2048 pixels, which greatly reduces video memory use. A little less sharp. System menu > My cabinet > VPX > Presets. When you leave Light, your own texture limit comes back.
- Auto mode can now go down to Light when the graphics card is still maxed out in Performance, and go back up once there is headroom again. It never starts in Light.
- When a table is sluggish because the graphics card is maxed out, the diagnosis says so, with its load, and suggests a lighter preset.
- Each table can now have its own VPX preset: Auto, Light, Performance, Balanced, Quality, Ultra or Custom; otherwise it stays "Same as the cabinet". Choose it on the table's sheet, from the in-game menu (for the next game) or in System menu > My cabinet > VPX > Presets > Per table. Other tables keep the cabinet's preset.
- The cabinet's settings are never changed for a table: the game runs with a copy of the VPX settings, and whatever you change in VPX during the game is then carried back to the cabinet.
- In Auto mode, each table learns its own level: a heavy table goes down on its own without making the others look worse, and the cabinet follows the level of most tables. A table set to a fixed mode is never measured.
- When a table is sluggish because the graphics card is maxed out, the diagnosis offers a button that switches only that table to a lighter mode.

### 0.2.7-essai.107 · 2026-12-14

- Loading a table no longer freezes after a few seconds on the machines affected: the loading video and music stopped for 3 to 7 seconds when VPX opened its windows, because the graphics card's video decoder (old driver: seen on a cabinet with a 2020 NVIDIA driver) slowed to about ten frames per second at that moment. Cyber Pinball detects the stall (a player frozen while its file is already in memory), records it for that machine only and then starts with software decoding, which does not have this flaw: only the first loading that freezes stays visible. The journal says so ("Vidéo : décodage logiciel"), the CYBERPINBALL_DECODAGE_MATERIEL=1 variable restores the card's decoder, and a new Chromium version retries it by itself. Machines that never froze are unchanged. The journal also reports, for each screen, the loading stalls and the frozen players.
- A damaged video or sound file in a PuP-Pack no longer freezes the table's screen for the whole game (Back to the Future: 704 KB of zeros in BackToGlass01.mp4, which left the background picture fixed in one game out of four). VPX abandons the unreadable file with a single journal line ("Damaged media file") instead of one line per packet, never replays it and lets the other files play. After the game, Cyber Pinball names the damaged file to the player (in Back to the Future the file is damaged in the distributed pack itself: downloading it again does not necessarily repair it).

### 0.2.7-essai.106 · 2026-12-14

- The interface Night mode button can no longer be a game button (Exit, Start…): night mode also works during a game, and one button did both (for example, every game exit switched night mode on or off). The wizard refuses this duplicate; a game button mapped to that key takes it over, and the wizard says so. A cabinet already set up this way ignores it: map night mode to another button.

### 0.2.7-essai.105 · 2026-12-14

- Importing the whole Tables folder of another installation no longer files dozens of games under the name of one: the backglass of one table no longer makes the others recognized as that game.
- A folder where an earlier import mixed several games is reported by the diagnosis, which gives each game its own folder in a single repair; meanwhile, the wheel keeps one medallion per game.
- Adding tables now installs them one at a time, with a journal written to disk after each step: an interruption (full disk, closing the app, a crash, sleep) no longer leaves a half-installed table.
- At the next launch, and in "Add a table", "Resume the import" restarts exactly where the copy stopped: finished work is not redone, and the interrupted table is completed without duplicates. "Abandon the import" keeps what is installed.
- Progress shows the current table ("table 12 of 480") and the size already processed.
- Files are copied under a temporary name and then renamed: no truncated file ever appears under its real name. Your original installation is never modified.
- The table diagnosis finds and removes the temporary files left by an interrupted copy.
- UnSpike: Stern's page is explained with its own names ("JAWS Premium" or "JAWS Limited Edition", not "JAWS Pro") instead of the file name, which it does not show.
- UnSpike: a card from another edition (JAWS Pro for the JAWS 50th Anniversary table) is clearly reported, along with the one to get instead; "Search again" always answers on screen.

### 0.2.7-essai.104 · 2026-12-14

- Tables without a ROM (original tables and script-based remakes): each game's score is now read during play from the table script's variables, as for a ROM table. Every game counts, even without entering the table's high score list, and a game quit midway keeps its last score. This needs the patched VPX series 27; a table whose script cannot be read tries the most common names, and VPinSPA tables are not affected.
- Patched VPX, series 27: during the game, VPX reads the script's global variables that Cyber Pinball asks for, without running any of the table's functions, and writes their values to a file that Cyber Pinball reads back.

### 0.2.7-essai.103 · 2026-12-14

- In-game media: a single set of rules now decides what each screen shows (backglass, DMD, topper), based on what the table provides (PuP-Pack, .directb2s, score, media). The score is no longer shown twice, a screen is no longer left black when the table has something to fill it, and your choices (PuP-Pack only, score only, hidden DMD) are always kept.
- Versions of the same game stored in one folder now make a single medallion on the wheel, with the look of the default version (the highest version number, or the one you choose); two namesake games in one folder stay separate, and scores, favorites, statistics, collections and challenges stay per version.
- Details screen > "Version": plays another version of the game, or makes it the wheel's version; the choice is kept in the folder's .info.
- Game media: when the folder holds several versions, each media item is stored for all versions or for this version only, without touching the others' media; the card says whether it is shared or this version's own.

### 0.2.7-essai.102 · 2026-12-14

- Bringing tables in from another installation: as soon as you tick tables, before any analysis, Cyber Pinball says what the import will do to your drive. Same drive: NTFS hard links, almost no extra space. Another drive: the files will be duplicated, with the estimated size, the free space before and after (for example "C: will go from about 820 GB free to 340 GB") and how to avoid the copy. The estimate takes a few seconds, even for 1,500 tables; the add plan keeps the exact calculation and also shows the free space after the import.

### 0.2.7-essai.101 · 2026-12-14

- UnSpike: the game score is now read from the score frames alone at the bottom of the screen (one frame per player), cropped, enlarged and cleaned (borders, commas and background erased), instead of the whole image: on a real Guardians of the Galaxy game, scores 1,220 and 9,803,710 are read, attract screens give nothing, and with several players no score is taken.

### 0.2.7-essai.100 · 2026-12-13

- UnSpike tables (SPIKE 2 pinball machines): each game's score is read from the picture of the game's screen (in-memory copy of its window, Windows text recognition, nothing shown) and filed on the table's card like other tables. When in doubt (several scores on screen, a score that goes down, an unstable reading), no score is kept and a log line says so.
- Screen score reading: a few diagnostic pictures (what the text recognition received, with what it read) are kept in the data folder's tmp\unspike-dmd, so the reading can be tuned on the real font of SPIKE 2 games.

### 0.2.7-essai.99 · 2026-12-13

- Adding tables: analysing a large import (hundreds of tables taken from another installation) is much faster. Each table's script is read straight from the .vpx, without starting VPX or copying the table when it comes from another drive; VPX is only used for the rare protected scripts. The screen shows progress ("12/480").
- System menu: a "Search settings…" field at the top, above "Tables", with its magnifier and a line underneath; it lights up green when selected. "Search" also stays in Help and info.
- The System menu always opens on "Tables", never on the search field or on the last entry chosen.
- Parental controls: the main profile's PIN can now be removed (Parental control settings > Remove the PIN). Without a PIN, "Who's playing?" opens the main profile without asking. If a Child profile exists, the confirmation screen warns you that it will be able to switch to the main profile.

### 0.2.7-essai.98 · 2026-12-13

- A UnSpike table (Stern SPIKE 2 pinball) saves its records only when you go through the machine's operator menu: the score of each game is not stored there. During a game, Cyber Pinball now logs which machine files change (name, size, time) without writing anything to them, and keeps a copy of the content of small files in the "dump" folder as soon as they are no longer empty. This is meant to find where the machine leaves the score; no score is read from these files yet.
- The small dot DMD no longer comes back twice on the FullDMD of a .directb2s that already shows the score (Back to the Future): when the table's .ini was replaced (on import for instance), the line that turns the overlay off is put back before each game.
- "Yes" chosen for "DMD in the FullDMD frame" in a table's settings stays written in its .ini, even when equal to the general setting: your choice is no longer mistaken for a lost line.

### 0.2.7-essai.97 · 2026-12-13

- Smoothness: the wheel no longer re-reads the VPX installation files for every card. On a big library, fast scrolling no longer freezes the app for as long (worst freeze measured off-screen: 12 s before, about 5 s).

### 0.2.7-essai.96 · 2026-12-13

- Multiplayer: at the end of the game, the end board offers a rematch without leaving the table. Once initials are confirmed, Confirm (the interface button the player has set) starts the rematch and Back leaves, and the board names each button. The rematch registers the same players by itself, without relaunching VPX, the loser goes first, and Start stays blocked. Each game keeps its own order: scores, XP and head-to-head go to the right profile, with no game counted twice. Without automatic registration followed by the table readout, nothing is offered and the summary stays as before.

### 0.2.7-essai.95 · 2026-12-13

- Smoothness: startup and the wheel on a big library (1,400 tables) no longer freeze for several seconds. The table inventory no longer checks each `.info` file one by one, the list of media folders is no longer recomputed for every image shown, and the profiles file is no longer queried hundreds of times a second.
- Smoothness: the check of the media you share with your friends is kept from one launch to the next: the app no longer reopens every image and video of your library at each start, only those that changed.

### 0.2.7-essai.94 · 2026-12-13

- PuP-Pack video animations shown both on the backglass and on the playfield (Back to the Future) no longer jump backwards: VPX only refreshed one of the two copies of the image, and the other one kept replaying old frames in a loop.

### 0.2.7-essai.93 · 2026-12-13

- Smoothness: opening the rankings (world, country, friends) no longer freezes the app. On a big library (1,369 tables, 3,470 scores taken from a real cabinet), the computation went from over 20 seconds in total to a fraction of a second, and the multi-second freezes of the wheel and the menu are gone.
- Smoothness: profiles, image dimensions and a friend's tables are no longer re-read from disk for every wheel card or every table sheet opening; they are re-read only when the file changes.

### 0.2.7-essai.92 · 2026-12-13

- Multiplayer: during the game, the player's Start button no longer reaches the table, so no unplanned player can join. It comes back after the last ball, to confirm initials, and when automatic registration does not complete. If Cyber Pinball cannot relay the button (a controller the cabinet does not know) or read the table, Start stays active and the log says so.
- Multiplayer: the registration message states the number of players actually read from the table, not only the number chosen.
- Stern tables: the loading screen stays animated until the game is ready, instead of a frozen picture.
- SPIKE 2 tables played with UnSpike: a score entered on the machine's high score table (Grand Champion and top 4) now shows up in the table's scoreboard, with its initials. Factory records and mode champions are not counted.
- The "(UnSpike)" version and the original table keep separate scores.
- The backglass (.directb2s) FullDMD is back when it has its own score displays, such as the "Destination Time" panel of Back to the Future: since the latest prereleases, the PuP-Pack covered it. Tables already affected are repaired by themselves at launch.
- You can choose between that FullDMD, the PuP-Pack, or the PuP-Pack with the score during the game, in the DMD settings, also on tables whose ROM starts the PuP-Pack.

### 0.2.7-essai.91 · 2026-12-13

- UnSpike / SPIKE 2: your LED strips now react to the Stern machine's gameplay (coils, switches, flippers) with Cyber Pinball's effects. Your other toys (contactors, motors) keep your DOF configuration, and the log tells how many events had an effect.

### 0.2.7-essai.90 · 2026-12-13

- The score is back on the DMD of tables whose PuP-Pack is started by the ROM (Back to the Future): since the latest prereleases, the pack covered the score. The pack and the score are drawn together, and the setting is back in the in-game menu.
- During a game, if a front-end window ends up in front of the VPX backglass, DMD or topper, it moves back behind by itself, and the log reports it.

### 0.2.7-essai.89 · 2026-12-13

- Arena scores: "Player ranking" and "All tables" now sit above your tables, one step away.
- "All tables" only shows the tables that have a score, with your place in a column, the leader of each and the number of players.

### 0.2.7-essai.88 · 2026-12-13

- Play together: Cyber Pinball now adds the chosen players itself when the table starts (credit then Start); they then take turns ball after ball. On a table whose player count cannot be read, press Start once: the others are added.

### 0.2.7-essai.87 · 2026-12-13

- Multiplayer: during the ball, the backglass shows who is playing, their ball, their score and what is left to catch up, and says so when they take the lead.
- Multiplayer: between two balls, a large board announces whose turn it is; before the start, "Press Start" until every chosen player has joined.
- Multiplayer: on the last ball, the score needed to win; at the end, the head to head on the table and the rematch, with the loser going first.
- Multiplayer: the DMD repeats the essentials for a few seconds when it shows the score screen.

### 0.2.7-essai.86 · 2026-12-13

- What's new keeps every entry: beyond 24, a next page shows the older ones, and "VPX presets" is back in the list.
- Play together: the interface Confirm button now confirms the chosen player, and Back closes, even when these buttons are not Start or Exit.

### 0.2.7-essai.85 · 2026-12-13

- Arena, Scores tab: your tables are shown right away, as columns, with the easiest place to take first. The aimed table shows the two players ahead of you, the two behind and the exact gap to close.
- Select on a table opens its ranking around you: the flippers move up and down one rank at a time, your row stays visible, and Select offers to play, challenge a player or change the view.
- The displayed ranking brings together the versions of a game ("other version" marks them) and a filter goes back to yours. XP, badges and challenges are still counted on the exact version.

### 0.2.7-essai.84 · 2026-12-13

- VPX installation repaired: the VPX authors removed 10.8.1-5436 and the 10.9.0-7267 beta from their page, and the installation stopped with "Download failed (HTTP 404)". Cyber Pinball now keeps an unmodified copy of every VPX it installs and uses it when the official address no longer answers; the file's checksum is still verified. Thanks to the player who reported it (issue 26).

### 0.2.7-essai.83 · 2026-12-13

- Stern SPIKE 2 tables (UnSpike, trial): on the first game, Cyber Pinball completes the Stern machine's first-run setup itself, out of your sight. It sets your language, Free Play and a recommended volume. A machine you had already set up is left alone.
- These settings are changed with the flippers in the "Machine" tab of the table settings, with a return to Stern's settings.
- "Table volume" and "Music and voice volume" now also act on the Stern game's sound.
- When a Stern table starts, the loading screen stays on the playfield until the machine takes the buttons. A Start pressed before that is ignored.
- A ball no longer launches on its own while the Stern machine boots.
- Action button on Stern tables: no Lockbar button set on your cabinet? The left MagnaSave does it, and the in-game help says so. With a Lockbar button, nothing changes.

### 0.2.7-essai.82 · 2026-12-13

- Multiplayer on the same cabinet: on a VPX table's sheet, "Multiplayer" brings together two to four profiles or guests; each score and its XP go to the right profile.
- After a multiplayer game, "Who played?" asks whose each score is if they were not picked beforehand, and the results let you fix the players or play a rematch.
- Toys and LEDs work again on tables without a ROM when the score is shown on the DMD screen: since trial 63, Cyber Pinball no longer received the DOF effects of these tables, and nothing moved or lit up apart from the buttons.
- DOFLinx with **Pinball FX3**: the game is now also followed under its new name, "Pinball FX Classic"; without this, no LED lit up. Nothing to redo: the configuration is corrected at the next game.
- DOFLinx with **Pinball FX**: when DOFLinx is switched off in the game's settings, the "DOFLinx" screen says so, and "Turn on for Pinball FX" switches it back on. No need to go through the game's settings anymore.
- DOFLinx is no longer started for a game you haven't turned on in its screen.

### 0.2.7-essai.81 · 2026-12-13

- The backglass shows the scores of tables without a ROM again (Aztec and most electromechanical tables): its reels stayed at zero. The segment displays of these tables light up too.

### 0.2.7-essai.80 · 2026-12-12

- Beta: 3D Vision now accepts the Kinect for Xbox One (and Kinect for Windows v2), with its PC adapter and a USB 3 port. Cyber Pinball offers to install Microsoft's driver from the 3D Vision screen. Not yet tried on a real sensor: your feedback is welcome.

### 0.2.7-essai.79 · 2026-12-12

- Dedicated cabinet: on a Windows in any language other than English, your second administrator account is now recognized. "Replace the desktop for this account" stayed blocked, as if there were no other administrator account, even when there was one.
- If you decline a Windows permission request, Cyber Pinball now understands it whatever the Windows language, instead of sometimes showing an error.

### 0.2.7-essai.78 · 2026-12-12

- UnSpike (trial): the What's new entry, the table sheet button and the steps now name UnSpike and SPIKE 2 ("Play with UnSpike (SPIKE 2)").
- UnSpike (trial): the Stern game window opens on the DMD screen (failing that the backglass, and on a single-screen machine as a small window away from the flippers), without the English guide. If you move it, it stays where you put it. If you had reused your own UnSpike, the "Place the Stern game window" button turns this on (table sheet or Emulators).
- While a table loads, the DMD dots no longer cover a FullDMD media that has no DMD slot: they show exactly when the wheel shows them.
- The wheel no longer goes blank and freezes when you hold the button to speed towards a table: the logos of the next tables load ahead of time, in the direction you are going.
- Animated logos, often very large, scroll as their first frame and start moving when the wheel stops. That frame is prepared only once per logo, in the background.
- Reading table scripts for friends and leaderboards no longer blocks the screen, and the result is kept from one launch to the next.
- If the front end freezes several times in a row outside a game, the log now says what was keeping it busy.

### 0.2.7-essai.77 · 2026-12-12

- Built-in browser turning black one second after opening: Cyber Pinball no longer puts anything over the page unless a phone is controlling it. If the screen is black while you're using your phone, it now detects it, swaps the full-screen overlay for a small pointer and writes it in the report.

### 0.2.7-essai.76 · 2026-12-12

- Applications: on a desktop and on a landscape playfield, the grid no longer covers the controls; the phone QR code, of no use with a mouse and keyboard, is no longer shown there. Beyond eight tiles it is split into pages: the flippers move from one to the next, and so does a click on the dots.
- Applications: a "Virtual pinball" theme under "Add" offers VP Spreadsheet (the table directory), DOF Config Tool and World of Virtual Pinball (WoVP).
- Applications, in English: an open application is no longer announced as "Downloading".

### 0.2.7-essai.75 · 2026-12-12

- DOFLinx can be installed from Cyber Pinball, so the cabinet's LEDs, solenoids and motors also work with Pinball FX, Pinball FX Midnight and Pinball FX3: System menu > My cabinet > DMD and LEDs > "LED and feedback (DOF)" > "DOFLinx: LEDs and feedback for Pinball FX…", or from these games' tables screen. It's taken from its authors (about 51 MB, checked by hash) and set up on its own with the configuration from "LED and feedback (DOF)", read again before each game. The entry shows up if the cabinet has a recognized controller or a DOF configuration.
- On the same screen, "Turn on for Pinball FX" or "for Pinball FX Midnight" copies the only file DOFLinx asks for into the game folder, and "Turn off" removes it. One setting is left to do once inside the game: Settings > Cabinet, DOFLinx on. "Update DOFLinx" helps when a game update turns the LEDs off. A DOFLinx you installed yourself is never changed.
- DOFLinx and LED strips: Cyber Pinball hands it the LED port before starting it, and only takes it back once DOFLinx is closed. The menu used to keep that port, and DOFLinx couldn't light the strips.

### 0.2.7-essai.74 · 2026-12-12

- Extra screens: a screen you give no role to can now be left to Windows. The desktop, your windows and the taskbar stay there, even during a game. The wizard asks you whenever a screen is left without a role.
- You can change the choice at any time, without redoing the wizard or restarting: System menu, My cabinet, Cabinet setup, Screens, "Screens without a role". If you choose nothing, these screens stay black, as before.

### 0.2.7-essai.73 · 2026-12-12

- Diapason: choose the button for each lane, as in the other games. In its settings (Games section, “Controls”) or on the game's home screen (“Buttons”), choose a lane, then press the button that should play it. A button already in use is swapped, and the track shows the name of the button you chose.
- Diapason: a volume or night mode button can play a lane; during a song it no longer changes the sound or night mode.
- "DMD score with the PuP-Pack" (in-game settings, "DMD settings") now applies right away: PuP-Pack and score, PuP-Pack alone, score alone or automatic, the FullDMD changes before your eyes, with no need to relaunch the table. The position and size of the score inside the PuP-Pack, hiding it, and "Back to the PuP-Pack frame" also show during the game.
- Trial: on a compatible Stern table's page, "Play with the real Stern program" installs UnSpike, takes you to the SD card on Stern's page, then adds a copy of the table to the wheel. Your original table does not change. Not everything may work in game.
- UnSpike can be seen, installed and removed with the emulators (Games › Add an emulator).

### 0.2.7-essai.72 · 2026-12-12

- "Screens and roles" now asks for the playfield screen size when it is unknown, even if the screen has not changed: some TVs report a fake size, and the warning came back at every synchronisation.
- The "screen size unknown" warning now gives the exact menu path where the size can be entered.
- Pinball FX3: cabinet buttons work when the game opens a second window the same size as its own. Cyber Pinball picked the wrong one and held back every press.

### 0.2.7-essai.71 · 2026-12-12

- UnSpike (trial): the engine that will install the Stern program support, store the card and prepare a copy of the table is in place. Nothing new on screen yet.

### 0.2.7-essai.70 · 2026-12-12

- The score finally shows on top of the PuP-Pack for tables shipped with their pack turned off and turned back on by Cyber Pinball (The Big Lebowski, for instance). Those tables were taken for tables without a pack: no score during the game, and the "PuP-Pack and score" setting was missing from the DMD page of the in-game menu. It is there now: automatic, both together, the pack alone or the score alone.
- The score laid over a PuP-Pack now lands at the right height: inside the frame the pack keeps for it. It was drawn mirrored, at the top when the frame is at the bottom.

### 0.2.7-essai.69 · 2026-12-12

- What's new: the Creators' Catalog picture shows a real table page, with its playfield, its backglass and its creator.
- Arcade games: MAME now receives the cabinet buttons sent by Cyber Pinball. Coin, start, joystick and fire all respond, and the coin door button adds a credit.
- Arcade games: you can play with a gamepad, with nothing to set up. Back adds a credit, Start starts the game, the stick and the D-pad move. A second gamepad is player 2, and a gamepad switched on mid-game is recognized.
- Arcade games: "Change buttons" also sets the gamepad buttons. Choose the action, then press the button you want. You can then give the same buttons to all your arcade games.
- Arcade games: the pause button really pauses MAME, and a cabinet button no longer triggers another MAME command.
- What's new: the picture for "A profile for everyone on the cabinet" shows players with real portraits (a photo, a manga character, a 3D character, all invented) instead of initials.

### 0.2.7-essai.68 · 2026-12-12

- Tables prepared for UnSpike (the program of a Stern SPIKE 2 machine) or for spike2-vpx are now recognised: no more false warning about a missing PinMAME ROM.
- For UnSpike, the diagnosis reports what is missing before you play (engine, registration, SD card image, UnSpike.vbs, 64-bit VPX), and a message says it at launch instead of an error box hidden behind the screens.

### 0.2.7-essai.67 · 2026-12-12

- Creators' Catalog: a lost passkey can be replaced with a recovery code, from the cabinet or the phone.
- When both the phone and the codes are lost, the team can give the account back: a single-use recovery key is typed on the cabinet.
- "Delete my account" now also erases the Catalog creator account and frees its name.

### 0.2.7-essai.66 · 2026-12-12

- The anonymous statistics are more complete.

### 0.2.7-essai.65 · 2026-12-12

- A profile for everyone on the cabinet: each player keeps their own scores, favourites and level. Add an adult or a child in System menu > Community > Cabinet profiles, and "Who's playing?" shows at startup.
- Nothing to redo after the update: your settings, scores, level, favourites, online account, friends and parental control are already in the main profile. As long as you add no one, there is no "Who's playing?", and your player card and scores stay as they were.
- To switch player: the card at the top of the screen, "Switch profile" at the top of Community, or "Switch player" in "Quit or shut down". The scoreboard then shows "The family", the cabinet's players among themselves.
- An adult profile can have its own PIN. For a Child profile, you choose the tables, the network and the rest; it has no PIN and does not open the cabinet's settings.
- An added profile can have its own online identity: its friends, messages, level and rankings, apart from yours. It takes the profile's name and portrait. Until you put it online, it connects to nothing. Only one of the cabinet's profiles is online at a time.
- The main profile stays in charge: only it can create a profile, delete one or change its type. It decides whether a profile can go online, change its name and portrait, or choose its PIN. If it allows it, the others can add a profile, always a Child one.
- "Guest mode" has moved: System menu > Community > Cabinet profiles. You can now also leave it through "Who's playing?", by picking a profile; if a PIN protects the cabinet, it is asked for before going back to the main profile.
- A refused PIN always says why: wrong PIN, too many attempts (with the seconds left) or a check already under way.

### 0.2.7-essai.64 · 2026-12-12


### 0.2.7-essai.63 · 2026-12-12

- A PuP-Pack that draws the whole FullDMD (full video, black rectangle at the bottom for the score) no longer hides the table's score: the pack fills the whole DMD area and the score is drawn on top, in its rectangle (the score position you set for the table, otherwise the frame found in the pack's image, otherwise a centered 4:1 band). This needs this version's CyberPinballDmd plugin; with an older plugin nothing changes.
- New per-table setting in the in-game "DMD settings", shown only when the table's PuP-Pack draws in the DMD window: "DMD score with the PuP-Pack" (Automatic, PuP-Pack and score, PuP-Pack only, Score only). Automatic picks "PuP-Pack and score" on a FullDMD when the table draws a DMD and the pack does not write the score itself, otherwise everything stays as before. A Priority.PUP line you wrote in the .ini is always respected in Automatic. The setting applies to the next game.
- A DMD position saved before a PuP-Pack was installed no longer shrinks the pack into the score rectangle: in "PuP-Pack and score" the window keeps the whole area, and "DMD position" in the in-game menu sets the score position, saved separately.

### 0.2.7-essai.62 · 2026-12-12

- Creators' Catalog, early access: the creator account is created with your phone, with no keyboard or mouse on the cabinet. The cabinet shows a QR code, the phone creates the passkey and keeps the recovery codes, the same number appears on both sides and the cabinet confirms. Windows Hello is still offered as a second choice.
- Anonymous statistics put much less load on the online service to save it: the cabin reports its presence less often.
- The anonymous hardware sent with the statistics is completed; it can still be switched off with the "Hardware" option, whose detail always says what is sent.

### 0.2.7-essai.61 · 2026-12-12

- Windows Firewall: if you have two copies of Cyber Pinball on the same PC (an installed one and a test one, for example), the automatic repair authorized from one no longer removes the other's network access. Windows kept asking for that access at every start, even after you clicked "Allow".
- "My friends" and "From a friend": when the firewall blocks the cabinet network, "Allow in Windows Firewall" is right there on the screen. An offline friend now shows as "Unreachable" (cabinet off, or blocked) instead of always blaming the firewall.
- Cabinet health: Windows Firewall has its own line, right after the Defender exclusion. It says whether Cyber Pinball is allowed and whether automatic repair is in place, and leads to the authorization.

### 0.2.7-essai.60 · 2026-12-12


### 0.2.7-essai.59 · 2026-12-12

- The built-in browser ("Get") that stays completely black now repairs itself: when the paint probe finds the window black (compositor stopped, black bar or black desktop, never a merely dark page), the window tries other presentations one after another (window set on the screen without full screen, then without always-on-top, then a recreated window), measures again after each one and keeps the one that renders the image for the next openings.
- New "Compatible display" setting (Add a table > Site accounts): the "Get" window sits on the screen without full screen or always-on-top. It is the way to go when the screen stays black while the probe sees nothing wrong.
- The log gives, on the same line as the paint reading, the presentation used and the graphics driver; it also says which presentation rendered the image, or that none did.
- The text of the "ok" reading no longer claims the fault would be after Windows: the probe cannot see the graphics card's direct output, and it points to the "Compatible display" setting.

### 0.2.7-essai.58 · 2026-12-12

- Creators' Catalog, early access: an invited creator enters their invitation key from "The Creators' Catalog" (What's new › Try it), with the on-screen keyboard, by pasting it or from their phone.
- Invited creators see the Catalog before it opens and create their creator account with Windows Hello (face, fingerprint or PIN), with no password; ten recovery codes are given to them once.

### 0.2.7-essai.56 · 2026-12-11

- Built-in browser ("Get"): when it opens, the log now records what Chromium actually painted (banner and page, separately), whether the compositor is running, and what Windows shows at that spot on the screen, with a verdict. A screen that stays black can now be diagnosed without asking the player anything.
- The log also records once the display engine (Electron and Chromium versions, active switches, screens) and the graphics acceleration status.
- Tech sheet and report: recognized overlay and capture software (RivaTuner, NVIDIA, Discord, Steam, OBS…), antivirus or overlay libraries hooked into Cyber Pinball, HDR per screen, windowed-game optimizations, graphics card chosen for Cyber Pinball, compatibility settings, exploit protection, display engine. Windows is still not queried for the antivirus list.

### 0.2.7-essai.55 · 2026-12-11

- Black B2S backglass on tables that create the server again (Wizard of Oz, Original 2018): when VPX writes "multiple B2S server are created" in its log, the diagnosis has VPX play a copy of the script where each `Set Controller = CreateObject("B2S.Server")` returns the server controller.vbs already created, instead of opening a second one. The table itself is not modified.
- B2S backglass calls by lamp name (`Controller.B2SSetData "L1_0", 0`): Cyber Pinball's conversion procedure passed the name by reference, and VPX's B2S plugin, which only recognises a text received by value, took it for an integer and refused the call ("Type mismatch" on every lamp). The name is now passed by value.
- Pinball FX and Pinball FX Midnight: you can pick the game folder yourself (System menu > Tables > Add a table > Pinball FX or Pinball FX Midnight tables > Choose the game folder…), as with Pinball FX3. The folder is checked and, if it doesn't fit, you're told why; it takes priority over Steam, and games then start through the game's executable, without Steam. No copy is refused: only the folder Steam installed itself is still started through Steam. "Forget this folder" goes back to the Steam or Epic game.
- DOFLinx with Pinball FX, Pinball FX Midnight and Pinball FX3: if it's installed (C:\DOFLinx) and not already running, Cyber Pinball starts it before the game and closes it afterwards. The game's tables screen tells you what its setup is missing for Pinball FX and Midnight (the game's line in DOFLinx.INI, DOFLinxTrigger.dll next to the game), without changing anything. For Pinball FX3, DOFLinx doesn't document its settings: they aren't checked.
- Account: "Delete my account" also erases the backup copies of that account, and the new account starts at level 0, with no starting level worked out from the games already played on the cabinet.
- Guest mode: in the top corner, the "Locked" pill now sits under the padlock and no longer covers the title; the word "Guest" is no longer written twice.
- PuP-Pack never loaded when the table script starts its pack with an empty name (`cPuPPack = ""`, then `B2SInit "", cPuPPack`, as in The Big Lebowski Pinball): the diagnosis now recognises this name left to fill in. With a single usable pack next to the table, Cyber Pinball names it in the table's .vbs before the game, without touching the script's other `x = ""` or the repairs already in place (the `usePUP` switch); with several, a finding lists them without choosing; with none, no alert.

### 0.2.7-essai.54 · 2026-12-11

- More reliable unattended tests: the hidden-desktop relay no longer loads the whole application before relaunching, and exit no longer waits for Chromium's graceful shutdown (no change for players).
- DMD videos: the diagnosis now says a video will be shrunk only when Cyber Pinball can really read it (H.264 inside an mp4, m4v or mov, judged from the file contents, not its extension). wmv, avi, webm, mkv and mp4 files with another codec are reported as staying as they are, with the way forward: re-encode them at 128 × 32, keeping the same name, extension and duration.

### 0.2.7-essai.53 · 2026-12-11

- Deferred announcements: every announcement or screen that opens by itself after a delay (usage statistics, the Windows firewall screen after an update) now goes through a single gate that waits for the wheel to be at rest (8 s without input), never in the middle of typing; in unattended test runs (autopilot) it is off unless requested. A test guard refuses any bypass. The real game is unchanged.
- Test reliability: the Root Access test has more time to spare on a heavily loaded machine.
- DMD videos in wmv, avi, mkv, flv or mpg: the "DMD videos too large" check now offers a "Repair these videos (downloads ffmpeg, about 79 MB)" button. After you confirm, Cyber Pinball downloads ffmpeg once (LGPL build, checked by SHA-256 sum, kept in its data folder), shrinks these videos to 128 × 32 under the same name, and sends the originals to its trash. Nothing is ever downloaded when a game starts; once ffmpeg is there, these formats are shrunk before the game just like mp4 files.
- PuP-Packs: the diagnosis spots a full-screen background (underlay, backglass) listed after the videos screen in `screens.pup`, which the PUP plugin then draws in front of them (The Addams Family, Stargate), and moves its line above, also in the copy of each option. An overlay with transparent windows stays in front, and when in doubt the case is only reported.

### 0.2.7-essai.52 · 2026-12-11

- ROM import: a clone ROM (xsandosa, tz_94h, jd_l1, hook_501...) now comes with its parent, and the parent's own parent, taken from VPinMAME or the library and linked into every table that needs them. Without them PinMAME refused to start the table. When the parent cannot be found, the import and the takeover say so.
- Diagnosis: new finding "clone ROM without its parent", fixed by linking the parent from the library (it used to say "ROM OK").
- Installation takeover: a VPMAlias.txt alias (Predator, WaynesWorld...) is no longer lost when another table already shared the ROM, and every alias or ROM archive set aside is explained in the import plan.
- Windows Firewall: the allow rule is now judged on the network actually in use. When Windows itself creates its "Allow access" rule on a single profile (Public most of the time), Cyber Pinball no longer calls it "partial" if that is the profile of your active network; the domain profile is no longer required on a PC outside a domain, and a block rule only counts on the profiles it covers. The phone remote then starts without any further setup.
- The phone remote re-reads the firewall on every listen attempt (a rule added by hand in Windows is seen without restarting Cyber Pinball), states the real state and profile ("only allowed on the public network, your network is private") and offers "Allow in Windows Firewall" from its own screen, then retries at once. When allowing fails, the message names the real cause: the application or VPX, judged separately.

### 0.2.7-essai.51 · 2026-12-11

- Framing previews now stop when you leave the screen or start a game, and no longer leave PinUP Player open (background music, "Open during the game" notice).
- PuP-Pack made for the FullDMD (screen 5 of `screens.pup`: Aerosmith option "FullDMD and Original B2S", Elvira): it shows in the cabinet's DMD zone again. The diagnosis repair "keep the table's DMD in front of the PuP-Pack" wrote `Priority.PUP = 0` in the table's `.ini` and switched the pack off; it no longer applies when the cabinet has a FullDMD and the pack draws on screen 5, nor when the table's in-game DMD is hidden (alphanumeric, score on the .directb2s). A line this repair already wrote is removed on its own before the game; a line the player wrote is never touched. A hidden DMD is no longer parked off-screen when a pack draws in it.
- FullDMD PuP-Pack (issue 22, follow-up): checked in the patched PUP plugin, an `Off` screen 5 with children positioned on `"5,x,y,w,h"` is still drawn in the DMD zone (the parent's mode does not count), and the diagnosis does not need `Priority.B2S = 0` or `Priority.ScoreView = 0`: without the `Priority.PUP = 0` line, the pack (100) comes before the .directb2s (50) and the small score view (10). Tests added to pin both invariants; no behaviour change.
- Windows Firewall: if Windows asks for network access at every startup (no rule for this copy of Cyber Pinball), the "Windows Firewall" screen now opens on its own and offers to allow it, once; after that, Cyber Pinball keeps its rule.
- Two copies of Cyber Pinball on the same PC (moved folder, trial copy) now each keep their own firewall rule: allowing one no longer removes the other's, and the automatic repair sets them all again.

### 0.2.7-essai.50 · 2026-12-11

- Usage statistics: the one-time announcement now waits for the wheel to be at rest ("menu" phase and no input for 8 s) instead of appearing 20 s after start-up over a navigation or a flip combination. Test profiles start with the announcement already seen, which fixes `root-access-menu` and `parental-electron` (phase "message" instead of "menu" since the anonymous statistics).
- Import: the PuP-Pack name read from the script is now the one in force at the B2SInit call (the variable's last assignment before the call), no longer the script's first. Iron Maiden (VPW) loads IM_LOTB and Blood Machines "bloodmach", not "pup-pack_name" or "BloodMachines".
- Import: a script-template example name ("pup-pack_name") is never used as a destination folder again, and a PuP-Pack folder with no file is neither copied nor created: the import warns and picks the folder that has files among those the script names.
- Diagnostics: empty pupvideos folders left by an earlier import are reported, with a fix that moves them to the recycle bin (full packs are left alone).

### 0.2.7-essai.49 · 2026-12-11

- Test reliability: in unattended test runs (autopilot), the timed usage-statistics announcement no longer appears; on a slow machine it landed in the middle of a key sequence and failed the Root Access test. The real game is unchanged.
- Release reliability: a test already known as flaky is no longer blamed on a branch; the report says "known flaky, probably unrelated".

### 0.2.7-essai.48 · 2026-12-11


### 0.2.7-essai.47 · 2026-12-11

- Settings > DMD: new "Unlit dot colour" line, written for all seven DMD styles at once. VPX uses a grey (404040) that draws a light grid on colour DMDs; 141414 makes it disappear.
- Tables whose .directb2s already draws the score on its backglass (alphanumeric or electromechanical games): the DMD is now hidden by default for that table, once, instead of showing the score twice. A place you already set is never replaced, and the DMD can be shown again from the in-game menu.

### 0.2.7-essai.46 · 2026-12-11

- Table updates: after an import from PinUP Popper or VPin Studio, the version your menu had recorded (GAMEVER) is now taken over and wins over the one written inside the .vpx, which authors forget to change: no more floods of false updates. The VPS game recorded by the menu (WEBGameID or CUSTOM3) also links the table to the VPS database.
- New "I have this version" entry (table sheet and update screen) and "Mark all as up to date" (in the "Table updates" list, with a confirmation): the table leaves the list until a newer VPS version comes out.

### 0.2.7-essai.45 · 2026-12-11

- PinUP Popper playlists become collections: when taking tables from Popper, "Créer aussi les collections de ses listes" (on by default) creates, after the install, one collection per playlist that has a table taken, under the same name, with the playlist's tables already in the cabinet in Popper's order; a collection with the same name is completed, never overwritten.
- For tables already in the cabinet: System menu > Tables > Collections > "Reprendre les listes de Popper…" reads the playlists of the Popper installation found on the PC (or of a chosen folder), creates the collections all at once or playlist by playlist, and names the tables of each playlist that are not in the cabinet.

### 0.2.7-essai.44 · 2026-12-11

- Usage statistics: screens, menus and functions used are now sent with the live signal too. The current day therefore no longer waits for the next day batch. Still no identifier, and the "Tables played" and "Functions used" options can still be turned off.
- Usage statistics: a restart the OS performs on itself (language change, wizard, return from the desktop) is no longer counted as one more launch.

### 0.2.7-essai.43 · 2026-12-10

- Nudge and tilt: if your board's accelerometer is on the RX/RY axes instead of X/Y (some Pinscape setups), the taps test now finds it by itself: tap left, right, then front, and the wizard sets the right axes, their direction and the strength. No more editing `Mapping.Nudge0` by hand in VPinballX.ini. The plunger axis is never picked, and the screen tells you which axes the accelerometer was found on.

### 0.2.7-essai.42 · 2026-12-10

- Usage statistics: a game shorter than 30 seconds is no longer counted as played (no game, player or table), so failed launches stop inflating the figures.

### 0.2.7-essai.41 · 2026-12-10

- Usage statistics: only the installed app (or one started with an explicit relay) sends signals; a cabinet started from the sources or in a test no longer sends anything.

### 0.2.7-essai.40 · 2026-12-10

- Creator archives: each item is recognised from its content, wherever it is stored. A folder that isn't an item itself is opened, never taken as a block: in a "VR Pack", "Options" gives the PuP-Pack's two-screen variant and the decorative backglass stored inside it, and the real PuP-Pack, in "Tables/pupvideos", is installed.
- Two PuP-Packs for the same table: the more complete one is kept, the other is set aside with the reason.
- "Archive content": the destination you choose always applies. Otherwise the line says why and what to choose instead, rather than silently going back to "Skip".
- What has no known place and choices that differ from the proposal are written to the log, to learn each creator's layouts.

### 0.2.7-essai.39 · 2026-12-10

- Usage statistics: the basic figures are now sent shortly after launch, then every 3 minutes while Cyber Pinball runs, instead of one batch a day. They show live how many cabinets are connected, from which countries, and what has happened since midnight. Still no identifier: a plain "a cabinet is online" signal that the service adds up per minute and per country, keeping nothing that links two signals to the same cabinet. The "Tables played and durations" option can still be turned off: when off, no table is sent.

### 0.2.7-essai.38 · 2026-12-10

- Feraswheel games: the game activates the cabinet screens itself (playfield, backglass, DMD). Cyber Pinball no longer forces a screen or a rotation and no longer moves its window; it gets the playfield size. Their page says "The game picks its screens" and the "Game screen" setting is gone.

### 0.2.7-essai.37 · 2026-12-10

- What's new: a line presents the six Feraswheel games added to the wheel, with its preview and a "Try it" button that opens Games. "A conversation with the team" leaves the list to keep it at 24.

### 0.2.7-essai.35 · 2026-12-10

- Anonymous usage statistics: Cyber Pinball now counts, without naming you and without any identifier (no installation number, profile name, PC name or path), how cabinets are used, to know what to improve. Always sent and cannot be turned off: at most one upload a day, with the date, the number of launches, the number of games, the number of profiles active that day, the sections and menus opened (counted), the Cyber Pinball version and, for a new installation, its installation week. The country is worked out by the service; your IP address is not kept.
- Four options, on by default, that you can turn off one by one: tables played and how long, updates and VPX crashes, the hardware (number of screens, cabinet or desktop, headset, graphics card, Windows version) and the features used. An option that is turned off is no longer counted or sent, and what it had already counted is erased.
- Where to turn them off: System Menu, My cabinet, Health and backups, Usage statistics. Cabinets that already existed see a notice once on screen; a new installation reads it in the wizard summary.
- Without a connection, or if the service refuses the upload, nothing is shown: the days wait in a small local file (45 days at most) and are sent later.

### 0.2.7-essai.34 · 2026-12-10

- Creators' "all-in-one" archives (table, PuP-Pack, several backglasses, music, UltraDMD folder, screen options shipped together): the PuP-Pack is now installed in the right place. Before, the whole archive could end up in the pack's folder, and the table fell back to UltraDMD without PuP.
- New "Archive content" screen: as soon as an archive holds several elements (from Downloads, "Game parts" or the catalog), you see each element with its preview and the place chosen for it. Start changes the place (PuP-Pack, backglass, wheel, DMD, FullDMD, topper, playfield, music, alternative sounds, colors, ROM, POV, UltraDMD or FlexDMD folder, or Skip), then "Confirm" installs everything at once.
- Several backglasses in one archive: the decorative one is taken when the PuP-Pack shows the scores on a FullDMD your cabinet has, otherwise the main one; you can change that choice.
- Loose images without a telling name: their shape says where they go (square or cut out: wheel, about 4:1: DMD, 4:3 or 16:9: backglass). A table identical to the one already installed is proposed as "Skip".
- Screen options shipped apart (a folder with only a screens.pup) become options of the PuP-Pack, chosen for your cabinet.
- The diagnosis repairs PuP-Packs already installed the wrong way: it moves the pack up to its place after taking back what was missing next to the table (backglass, music, UltraDMD folder), without overwriting anything.

### 0.2.7-essai.33 · 2026-12-10

- Games: six Feraswheel games join the catalogue, playable with the cabinet buttons: VP Precision Driving, VP Fallin Ballin, VP Stack Tower, VP Bakers Drop, VP Flappy Bird and Shifting Lanes. They are free; Cyber Pinball does not host them: it downloads them from the author's itch.io page (no account needed), checks their checksum, and shows the author's name and page link on each card.

### 0.2.7-essai.32 · 2026-12-10

- In-game rules: the first page of the game guide no longer stays blank on tables that have a playfield video (Back to the Future, for example).

### 0.2.7-essai.31 · 2026-12-10

- Profiles: the main profile's PIN can only be created, changed or removed from the main profile itself. An Adult profile still opens the ordinary settings (with the "not protected" reminder while no PIN exists), but the PIN section tells them to switch to the main profile to choose it.
- Profiles: "Master" becomes "Main" everywhere on screen ("Main profile PIN", "Main" role).
- Profiles: until you have picked your profile ("Who's playing?" or "Switch player"), no screen shows a table (playfield, backglass, DMD, topper): you only see the Cyber Pinball logo. Nothing from your library is read before you choose.

### 0.2.7-essai.30 · 2026-12-10

- PinUP Player left open with nothing using it (after a game started outside Cyber Pinball, for example) is closed before each game: the "Open during the game: PinUP Player" notice no longer comes back on every table until a restart. It stays open, and the notice says so, when PinUP Popper, a VPX or Future Pinball is using it.
- On a FullDMD table whose PuP-Pack has a real in-game FullDMD (like Stranger Things 4 LPE: full-frame video and adventure progress), that FullDMD now takes the whole screen: Cyber Pinball's dressing no longer squeezes it into a small band over the table's FullDMD media. The case is detected even when the pack keeps its screen 5 off, as long as the table's script declares it, and the diagnosis says why the table is not dressed. The DMD place the dressing had already written is given back; the one you set yourself is kept.
- A VPX whose game window exists no longer stays behind the loading screen: if "Visual Pinball Player" belongs to another VPX process started since the launch (a VPX that relaunches itself), Cyber Pinball follows it instead of waiting 90 s.
- When the game window does not appear, the failure says what was seen instead: a game window in another process, or a PinUP Player already open before the game (never closed by Cyber Pinball).
- Profiles: as long as the master has not chosen a PIN, the cabinet is no longer locked: an Adult profile enters the cabinet settings and the profile management without being asked for anything, with a reminder "No master PIN: the cabinet is not protected". Before, the PIN prompt rejected any entry and sent the player back to the master: a dead end. As soon as a PIN exists, the Adult has to give it as before. Children and Guests are still refused.
- Games: a second "Add an emulator" button opens an emulator catalogue. MAME is installed there from its official source (mamedev on GitHub), checked against its fingerprint, in the data folder and without administrator rights; if your PC already has a MAME (Popper, LaunchBox…), you can reuse it.
- Arcade games come from a folder of yours (recognised by MAME: name, year, maker, orientation, controls) or from the built-in browser, like tables; the mamedev.org free games page is suggested, and you can open any address. Cyber Pinball provides no game.
- The game's orientation picks the screen (vertical: playfield; horizontal: backglass), adjustable per game. The cabinet buttons (flippers, MagnaSave, Start, Launch, Credit, Exit) become the game's keys; a game that requires a joystick says so ("Joystick required") and can still be launched. Holding Exit quits MAME and brings the wheel back.
- Each game's picture is a snapshot taken by MAME itself, otherwise a drawing of the model. A news item "Arcade games on the cabinet" announces it in What's new.
- Games: five Feraswheel games join the catalogue, playable with the cabinet buttons: VP Precision Driving, VP Fallin Ballin, VP Stack Tower, VP Bakers Drop and Shifting Lanes. They are free; Cyber Pinball does not host them: it downloads them from the author's itch.io page (no account needed), checks their checksum, and shows the author's name and page link on each card.
- Games: these games' settings are written before every launch (flipper, MagnaSave and Start keys, the screen chosen by Cyber Pinball, credits), so there is no setup screen on first launch. Holding Exit for one second closes them. "Before you play" warns you that Windows may show its protection screen on first launch and what to choose there.
- Games: if itch.io changes its download page, you get a clear message instead of a crash, and nothing is installed.
- "Report a problem" explains how to attach screen captures: from the in-game menu, or from the phone ("Connect a phone" when none is connected).
- A report or an idea left without being sent is kept for two hours: "Resume your report" or "Resume your idea" in Feedback and ideas, with "Clear this draft".
- The in-game menu offers "Capture the screens for a report": playfield, backglass, DMD and topper, attached to the next report, no phone needed.
- When leaving a table where screens were captured, a reminder offers to resume the report or do it later; the report tells which table the captures were taken on.
- On the phone, captures say they will join the report in progress, and the button becomes "Resume your report".

### 0.2.7-essai.29 · 2026-12-10

- Apron animations and other flashers that copy a PuP screen (like in Big Trouble or Back to the Future) now show during your game: before, they stayed white with the VPX PuP plugin. It also works for screens the pack keeps off, and without PinUP Player.

### 0.2.7-essai.28 · 2026-12-10

- Profiles: an Adult profile can open the System menu (Tab, Escape) and the wheel medallions that are not tables (Community, Jukebox, Games, Applications, Arena, Collections) again. They were refused to every profile except the master, with no message. A Child and the Guest keep their closed doors.

### 0.2.7-essai.27 · 2026-12-10

- Phone: new "Captures for a report" entry in the ⋮ menu. With one tap, the cabinet captures all its screens (playfield, backglass, DMD, topper), in the menu or during a game; you can also add a photo taken with the phone. Thumbnails show on the phone, each one can be removed with ✕, and the captures are attached on their own to your next "Report a problem" (kept in memory for 2 hours).

### 0.2.7-essai.26 · 2026-12-09

- Animated FullDMD background in game: a table that sends no DMD (no ROM nor FlexDMD, like Dark Princess) left the DMD band empty, a grid of unlit dots. After a few seconds without a VPX image, the band shows the Cyber Pinball DMD (title, high scores); it returns to the VPX DMD as soon as the table draws one.
- Loading a table: the DMD sits where you placed it on the wheel for that table, instead of going back to the automatic spot.

### 0.2.7-essai.25 · 2026-12-09

- FullDMD: a FullDMD image or video filed under the "DMD" label (Agentic, for example) is now recognised by its shape. It is no longer replaced by Cyber Pinball's animated background, on the wheel or in game, and its DMD spot is found again: the dots sit in it in the menu, and the table's DMD is placed in it during play.

### 0.2.7-essai.24 · 2026-12-09

- The dmdext DMD ("Virtual DMD" window) now opens on the cabinet's DMD screen with any VPX, including managed copies of VPX 10.6 and 10.7: the position inherited from DmdDevice.ini (the old PinUP Popper screen layout) sent it to the backglass. Only the window moves, during the game: no file or registry entry is changed, a DMD already on the DMD screen stays put, and the table's FullDMD frame is respected.
- With a classic VPX (10.6, 10.7), both MagnaSave buttons now open the in-game settings: the dmdext DMD position is adjusted live and saved for the table (it then overrides the automatic placement). Sound, rules, 3D vision and VPX's own menu are not available there, and the menu says so.
- DMD on the wheel: when a table's FullDMD media has no spot meant for a DMD (a full-page artwork, for example), the DMD dots are no longer drawn over it: the media shows on its own. Tables whose media has a DMD frame keep the dots inside it. To show them anyway, or place them yourself: table sheet > "Manage the table..." > "DMD on the wheel".
- The "Windows desktop turned by Cyber Pinball" message no longer comes back after going through the wizard: the game orientation you chose when answering is kept, and the Windows orientation (so the one Pinball FX3 starts in) no longer changes.
- A PuP-Pack patch (translation, remade videos) dropped onto a table now installs into its pack: the folder named after the pack, or holding its subfolders, is merged into `pupvideos\<pack>` with its tree, and the replaced videos go to the recycle bin. Before, its videos were dumped flat at the root of the table and the pack stayed in its original language.
- A file stored in a subfolder, with no table or known place for it, is never dumped flat into a table folder anymore: it isn't imported, and the plan says so in one line per folder.
- PuP-Pack requested under a name that nothing bears (the example name of a script template, "pup-pack_name", left by the author): when a pack in the folder has every playlist the script plays, Cyber Pinball loads it instead, through the .vbs it writes next to the table (Stranger Things - SE 2.0). No pack folder is moved or renamed: the folder's other table keeps its pack. Several complete packs or a single partial one: a finding with the list, without choosing for the player. A pack switched off (usePUP = False) or disabled is not switched back on.
- Zen games play report: when your buttons do not reach the game, the log now says which window took them.

### 0.2.7-essai.23 · 2026-12-09

- FullDMD: the background generated by Cyber Pinball now stays during the game. VPX's DMD sits in its band of dots, in the middle of the screen, instead of on a black background.
- FullDMD: during the game, the background reacts to the table: flippers, slingshots, bumpers, targets, spinners, ramps, kickers, ball launch, extra ball, flashers, jackpot, multiball, drain, general illumination and tilt, each on its own side of the table.
- FullDMD: your own FullDMD media is never replaced during the game unless you choose so; the "FullDMD background" setting (System menu > My cabinet > DMD and LEDs) decides, as in the menu.
- The ball no longer reflects itself: on a cabinet with automatic fit, the lower half of the ball sometimes showed a strong reflection cut sharply along a horizontal line, all over the table (X-Files for example). That reflection was the ball itself, read from the previous frame where it hides the playfield. The patched VPX (patch set 23) fades this reflection out over the ball's silhouette; the rest of the playfield reflection in the ball, and the ball's reflection on the playfield, do not change. Nothing to set.

### 0.2.7-essai.22 · 2026-12-09

- Child profile (trial, multi-profile): closed sections and medallions stay visible, greyed out, with a padlock; opening one explains why and what stays open, with "Open with the master PIN".
- Child profile: the "Network" setting is respected (friends only, or full); "none" cuts everything. The Jukebox, YouTube and Edge open the same explanation screen.
- Child profile: parental control can hide tables per profile, and the player card shows the profile's name and avatar instead of "Guest".
- Guest mode: the corner padlock no longer overlaps the player card.

### 0.2.7-essai.21 · 2026-12-09

- FullDMD background: on a FullDMD screen, a table without a FullDMD video or image gets an animated background in its colours, around the dots of the menu DMD, instead of black. The scenery follows the table's theme: space, storm, abyss, speed, stage, lights, western, sorcery, or circuit for the others. The table's logo and name appear in the largest margin, the scenery grows out of the dots on each new table and the ball shoots off at launch. The DMD dots stay still and readable. System menu > My cabinet > DMD and LEDs > "FullDMD background": tables without FullDMD media (default), all tables (the background also replaces your FullDMD media), or none. Your FullDMD media is never replaced unless you choose so.

### 0.2.7-essai.19 · 2026-12-09

- PuP-Packs played by your own VPX (which starts PinUP Player): when PinUP's screen settings, inherited from PinUP Popper, no longer match your screen layout (the PuP-Pack backglass shown on the DMD and vice versa), Cyber Pinball moves its windows to the right screen during the game, keeping their relative position. If those settings are already consistent, nothing moves, and no PinUP file is changed.

### 0.2.7-essai.18 · 2026-12-09

- Site sign-in (VPUniverse, VPForums…): the sign-in window no longer stays black on some cabinets. It is now always drawn, even when Windows thinks another window hides it.
- The front-end tells which screen the sign-in window opened on (for example the backglass when the playfield is rotated).
- The rhythm game also keeps being drawn in that case.

### 0.2.7-essai.17 · 2026-12-09

- Profiles (trial, behind the hidden switch): a Child profile has its own restrictions, set by the master in "Profiles and parental controls" > "Restrictions": allowed tables (one by one or by collection), network (none, friends only or full), the Jukebox, YouTube in the Jukebox, applications and the PIN timeout.
- A table outside the allowed list appears nowhere for the Child: not in the wheel, not in search, not in pictures and videos.
- When the Child opens a closed section, the screen says why, what stays open, and offers "Open with the master's PIN" for this time only; everything closes again when the player changes or after inactivity. The System menu always stays closed, a Child never has a PIN and publishes no score online.
- Guest mode keeps exactly its previous limits; profile rights now all go through the same checking door.

### 0.2.7-essai.16 · 2026-12-09

- Front-end DMD: the table's FullDMD media now always shows around the dots, even when it has no drawn DMD frame (a full-page artwork, for example). It used to be entirely hidden behind a black panel on the wheel and while loading; the black now stays under the dots only.

### 0.2.7-essai.15 · 2026-12-09

- Profiles (hidden switch, for testing): every profile now has a role. The Master, who is unique, holds the PIN; Adults play and set up their own experience; Children play with the guest mode limits. Your existing profiles carry over untouched: the main one becomes Master, the others Adults.
- The cabinet settings (screens, controls, VPX, startup, adding tables) and profile management only open to the Master, or to an Adult who enters the master PIN. The PIN you give only lasts until the player changes.
- The master PIN is the parental control PIN: one PIN to remember, with the same limited attempts.
- Guest mode becomes a Guest profile: its limits are exactly today's.
- The parental control PIN is now shown at the right size on a 4K playfield, instead of a narrow column.
- The scoreboard shows "The family" faster (the profile list is no longer re-read for each table).

### 0.2.7-essai.14 · 2026-12-09

- The cabinet report now also includes the settings of the last table played and the volumes Cyber Pinball keeps for it: a sound issue (a table too loud, a setting with no effect) can be understood without asking you for more files.

### 0.2.7-essai.13 · 2026-12-09

- Plunger: the plunger speed is no longer mapped by default to the board's RZ axis. With an old firmware it gave a weak launch. It is only offered when a measured shot gives a speed consistent with the plunger travel; otherwise the step explains why, and the plunger position is enough.
- Plunger: the last-shot gauge shows the force VPX really uses (the board's speed when it is mapped, otherwise the one derived from the position).
- Nudge: the "Nudge and tilt" step has you hit the cabinet three times (left side, right side, from the front) and works out the axis directions from them, including inversion and swapped axes when the board is rotated. VPX 10.8.1 only keeps a forward hit from the front.
- Nudge: the strength is tuned on your own hits, clearly above VPX's floor, instead of a fixed gain calibrated for a single board.
- Nudge: a ball simulated with the same calculation as VPX rolls next to the pendulum, so you see the effect of your setting right away.
- Nudge: the texts tell the nudge strength (what the cabinet does) apart from the tilt threshold (when the game stops).
- Boards: the DudesCab and any six-axis board are recognised as accelerometer and plunger boards, without a list of models to keep up to date.

### 0.2.7-essai.12 · 2026-12-08

- Internal groundwork for the player profile screens ("Who's playing?", PIN, management, family scores): nothing changes for now.

### 0.2.7-essai.11 · 2026-12-08

- Trial VPX (beta): copying your settings is now offered when you pick the beta, instead of a separate button. The first time, it starts from a copy without asking.

### 0.2.7-essai.10 · 2026-12-08

- Trial VPX (beta): in System menu > My cabinet > VPX, you can now try the official VPX 10.9.0 beta, if you want to. Cyber Pinball's VPX remains the default and you can go back to it at any time.
- The beta downloads straight from Cyber Pinball (about 120 MB), with its own VPX settings; scores made with it are not published. Tell us what you notice.
- The beta keeps its own table settings and local scores: going back to Cyber Pinball's VPX finds them as before. A button copies your settings to the beta.
- With the beta, the menu picture is not yet available on a real DMD; VPX still drives it during games.

### 0.2.7-essai.9 · 2026-12-08

- Internal groundwork for player profiles: nothing changes for now.

### 0.2.7-essai.8 · 2026-12-08

- New "Time format" setting (System menu > My cabinet > Cabinet setup, right after the language): pick 12-hour time (2:05 pm), 24-hour time (14:05), or automatic, following the interface language. It applies right away to every time shown: messages, games, rooms, groups, leaderboards, backups, downloads, cabinet schedule and the DMD clock.
- Coming back from a Cabinet setup screen (Night mode, Language, Cabinet configurations), the selection lands on the right line again.

### 0.2.7-essai.7 · 2026-12-08

- My account: "Delete my account" now also erases your level and XP, which the new account used to inherit.

### 0.2.7-essai.5 · 2026-12-08

- Internal groundwork for player profiles: nothing visible, nothing changes.

### 0.2.7-essai.4 · 2026-12-08

- My account: your level and XP are now really part of the rescue copy and the vault, and come back when you restore your account. A level left aside by an earlier restore is recovered at startup.
- Backups: avatar pictures, listed but never actually copied, are now included.

### 0.2.7-essai.2 · 2026-12-08

- Rule sheets in your language: the sheet shows in the interface language when it exists, otherwise in another language, which is then shown under the title (for example "in French"). A sheet not reviewed yet also says so under the title.
- When a table has no sheet in your language yet, the button now reads "Request the sheet in your language".

## 0.2.6

### 0.2.6-essai.76 · 2026-12-07

- Feedback and ideas: each idea now has a reply thread. The team and players write one after the other; "Reply" on the idea's page publishes your message right away, visible to everyone.
- Feedback and ideas: the list shows how many replies each idea has.

### 0.2.6-essai.75 · 2026-12-07

- Smoother games on tables whose PuP-Pack plays videos on the backglass or the DMD, even when those displays run slower than the playfield (for example 60 Hz beside 120 Hz): the patched VPX (patch set 22) sends each video frame to the GPU after the playfield is shown, instead of ahead of it. On Terrifier, with its PuP-Pack and a 4K 120 Hz playfield, the game goes from about 100 to nearly 119 frames per second, and late frames from about 20 % to usually 1 %. Videos lag by one frame (8 ms), with no jump or step back; Back to the Future and Twilight Zone stay at 119 frames per second. Nothing to set: all your displays stay on.

### 0.2.6-essai.74 · 2026-12-07

- Game guide: on Back to the Future, ramps 1 and 6 are finally on the playfield, including with table versions that lack their triggers (same for the Database hole on Terminator 2 Chrome Edition).
- A guide or French rule sheet never again shows a playfield missing a number it mentions: when a shot cannot be placed on your table, the guide is read as text, each number replaced by the shot's name.

### 0.2.6-essai.73 · 2026-12-07

- Night mode: LEDs now stay dimmed or off during games. The in-game effects level could bring them back to their daytime brightness.

### 0.2.6-essai.72 · 2026-12-07

- The ball no longer turns oval on screen, whatever the table framing: Cyber Pinball turns on the VPX "Unstretch Ball" setting, unless you have set it yourself, and turns it off in the VR headset.

### 0.2.6-essai.70 · 2026-12-07

- When several versions of a table share a folder, "Edit information" now changes only the chosen version: each can have its own title.
- On the wheel, two tables with the same name show their version next to the manufacturer and year.

### 0.2.6-essai.69 · 2026-12-07

- In-game settings: when the game shows no DMD, its frame and preview now only appear on the "DMD" page, along with their explanation.

### 0.2.6-essai.68 · 2026-12-07

- Game guide: the numbers quoted in a page's text (for example "the ramps 1 and 6") are now named in a line under the text, wherever their marker sits on the playfield.

### 0.2.6-essai.67 · 2026-12-07


### 0.2.6-essai.66 · 2026-12-07

- Tables played with VPX 10.7 or 10.6 no longer disturb another Visual Pinball installation on your PC: Cyber Pinball only borrows the shared VPX 10 sound and display settings for the length of the game, then gives them back as it found them, even after a crash (caught up at the next start).
- If the mechanical sounds of your tables in another front-end disappeared since the November 29 version, pick your sound outputs once again in that VPX's audio preferences: what was already changed cannot be guessed.

### 0.2.6-essai.65 · 2026-12-06

- Cabinet launched at Windows startup: a screen that shows up after Cyber Pinball no longer leaves "Screens to review" on display. At startup the screens get up to 30 s to appear (log: "Écran attendu", "Écran apparu après N s"); if the screen arrives later, the block clears by itself and the menu comes back, with nothing written to VPinballX.ini and no configuration changed while the screen is missing.
- The request for a French rules sheet is now offered for every table without a published sheet, even with no rules text, and also for a table that already has its built-in guide (Back to the Future): the English sheet found, Pinball Primer included, goes with the request to be translated.

### 0.2.6-essai.64 · 2026-12-06

- In-game rules, shot by shot: on a guide page, the plunger button looks at the shots one by one (in the order you play them). The chosen shot lights up on the playfield, the others fade, and its card (role, tips, mentions elsewhere in the guide) replaces the page text. After the last shot, the plunger moves on to the next page; a MagnaSave button returns to the whole page.
- On the phone, a "Next shot" line is added to the rules menu.

### 0.2.6-essai.63 · 2026-12-06


### 0.2.6-essai.62 · 2026-12-06

- On a cabinet whose two MagnaSave buttons are Confirm and Back, help texts no longer mention MagnaSave or F6 (useless on a pincab): screen banners (tabs, list, settings) keep only the flippers, Confirm and Back, and the "Back to the list" and "Scroll the text" markers speak of the flippers.

### 0.2.6-essai.61 · 2026-12-06

- Table rules during a game: the "Show rules" button (advanced buttons), a new "Game rules" line in the in-game menu, or the Coin button held for one second (the table gets a credit on the way). The game pauses while you read.
- The "Show rules" button now opens these rules instead of the VPX page, which it keeps in the VR headset. Press it again to close.
- While reading, the flippers put the rules on the playfield or on the backglass (your choice is remembered), the MagnaSave buttons turn the pages (the plunger button on a cabinet without MagnaSave), Start or Exit resume the game. Not in the VR headset yet.

### 0.2.6-essai.60 · 2026-12-06

- In-game settings: "Framing of this table" now opens VPX's "Point Of View" page directly (its VR settings in a headset), instead of VPX's menu where you still had to pick it. "All VPX settings" keeps opening the menu. This needs Cyber Pinball's corrected VPX (series 21); with an official VPX, the line opens VPX's menu as before.
- Corrected VPX (series 21): new "ShowPOV" action (F24 by default, changeable in [Input] Mapping.ShowPOV) that opens VPX's "Point Of View" page, the way "ShowRules" opens its rules.

### 0.2.6-essai.59 · 2026-12-06

- Tables whose script presses ROM switches right at startup (Stargate: a "SWITCH SHORT RETURN 5" message looping on the DMD) now wait for the ROM to finish starting, without touching the table.
- A table that showed tiny in the middle of the screen (Stargate, imported from PinUP Popper) is back to the right size: the cabinet view saved in the table file had a 90° field of view (a cabinet view has 15 to 50), which VPX 10.8.1 applies in manual framing. It switches to the cabinet framing before the game, and a table imported from another installation no longer takes that framing over.
- When PinMAME can't start a table's ROM (zip missing or incomplete: VPX stays open on a silent table, with no DMD), Cyber Pinball now reads VPX's log during the game and tells you right away, over the table, with the file that's missing; when you leave, the table's screen gives the fix. Before, the problem only showed up when you left or at the next Diagnostic.
- Game guide: the playfield under the numbers now shows the table with its ramps, bumpers and toys, taken from its "Playfield" media video and aligned on the playfield artwork. It takes a few seconds the first time; without a video, or if it cannot be aligned, the flat artwork stays.

### 0.2.6-essai.58 · 2026-12-06

- Front-end LEDs: strips described by a hand-written Cabinet.xml (all on the same DOF output because nothing matches the toys) light up again in the animations; the DOF output is only used to write Cabinet.xml.
- LED animations menu: when strips are described but refused, it says why instead of "no strip described".
- In-game menu: the list is now organised in sub-menus. "DMD settings" (position, size, format, saving) and "Sound settings" (all the volumes) each have their own page; "Back" (or Exit) returns to the main list, on the line that opened it.
- In-game menu: new "Debug mode" sub-menu to show, hide or change the screen of the measurements without leaving the game (off, compact or detailed).
- Phone mirror: the page now always stays locked in portrait; a 16:9 backglass is turned a quarter turn and enlarged to the maximum of the area: turn the phone to read it, the page does not move (it no longer switches to landscape). The lock is released when going back to the pad.
- Table updates: once the "Table updates" list or a table's update screen has been opened, the red dots of those updates go out everywhere (gear, "Tables", list, "All tables", table sheet, in-game menu), even if nothing is installed. The updates stay listed, and only a newer version on VPS brings the dot back. The "Ignore this version" button, no longer needed, is gone.
- Sound: when Windows renames an audio output (for example "Speakers (Realtek)" becomes "Speakers (2- Realtek)"), the front-end sound and the speaker test now still find it instead of falling back to the default output.
- Log: a speaker test that stays silent now writes its cause (output not found, channels opened, outputs seen by Chromium).
- The diagnosis no longer accepts a different ROM than the one the table's script plays: when the script picks its ROM (Twilight Zone offers three: tz_94ch, tz_94h, tz_92), that one must be present, otherwise the ROM is reported missing before you play.

### 0.2.6-essai.57 · 2026-12-06

- Help texts no longer promise a MagnaSave button that does nothing: on a cabinet whose two MagnaSave buttons are Confirm and Back ("Interface buttons" step), screen banners and markers (players, leaderboards and daily tables tabs, list and actions, scrolling text, settings) now say F6 instead of MagnaSave, and a table's sheet no longer says "MagnaSave on the wheel" for favourites. Flippers, Confirm and Back are still enough to switch tabs.

### 0.2.6-essai.56 · 2026-12-06

- French sheet request: it now starts from Confirm, available on every cabinet. Where the MagnaSaves act as Confirm and Back, the page announced a MagnaSave that requested nothing. The "What is sent" screen says how to send it.
- Before each game, a screen shows what every cabinet button does in it. "Change buttons": pick an action, then press the button that should do it.
- Torus Trooper and Gunroar keep their 4:3 shape, centred between two black bars: the top of the scenery and your ship are no longer cut off.
- In those two games, no button closes them by accident any more: a short press on Exit pauses, holding Exit for 1 s quits.
- Both games show "Needs update": Cyber Pinball downloads a recent version of the SDL library with them, which should stop a driverless button board (Pinscape) from being read twice.
- During a game, screen protection now knows a game is running and no longer rearranges the screens in the middle of it.
- "Cyber Pinball update" now has a "Version history": what's new in each version, readable offline.
- Test version notes are listed number by number, with their date, both in the history and in the versions your cabinet skipped.
- Copying files while installing tables no longer freezes the front-end: it is done aside, even for gigabytes.
- New per-table setting "ROM sound boost" (0 to 200%): the sound played by the machine ROM, or by its AltSound, goes up or down live in the two-MagnaSave menu, and stays saved for the table. It does not touch the "ROM volume" stored in the machine memory. Above 100%, the sound may clip.

### 0.2.6-essai.55 · 2026-12-06

- Machine settings, table by table: in "Settings for this table", the new "Machine" tab shows the ROM settings a player cares about (balls per game, tilt warnings, extra balls, replay, language, free play, then the game's own settings), with their value and factory value, without the service menu. Available for Williams WPC and Stern SAM tables whose ROM is documented well enough; otherwise the tab says why.
- The ROM file is never changed: the settings live in its memory. Before your first change, Cyber Pinball keeps a copy of it; you can go back to that original or to the factory values, and your high scores stay.
- "Balls per game" warns you: any number other than 3 takes your scores off the live ranking of 3-ball games with friends.
- For less documented Williams WPC tables, the tab offers a few common settings (balls, tilt warnings, extra balls), without factory values; replay and language too for Medieval Madness, Monster Bash, The Addams Family and Twilight Zone (tested ROM versions). Their games played with a number of balls other than 3 are ranked separately.

### 0.2.6-essai.54 · 2026-12-05

- Rules of a table with no French sheet: "Request the French sheet" (MagnaSave, F6 or the mouse, in "Flyer and rules"). A screen lists what is sent first: the game, the table version, its rule text and the position of the playfield elements; no personal data, no image, no table file.
- French sheets published by the team download on their own and come first in the rules, with the shots numbered on the playfield when the table allows it, as text otherwise; a sheet not yet reviewed says so.
- Adding many tables at once (taken from another installation) no longer freezes the front-end for several minutes: the installation plan is computed aside, and the flippers keep responding.
- This computation is also much faster on a large import: folders are no longer read again once per ROM.
- The "Installation plan" screen no longer reads the disk at every key press.
- "PuP-Pack volume" is now live: with both MagnaSave buttons pressed together, the PuP-Pack sound changes during the game, from 0 to 200%, and stays saved for the table.

### 0.2.6-essai.53 · 2026-12-05

- Backglasses made by Cyber Pinball (logo over playfield, Pinball FX tables without a real one) show up again.
- Tabbed lists on the cabinet playfield ("Players", setup health…): the list scrolls with the selection again, which no longer vanishes below the bottom of the frame.
- Rotated playfield, with mouse or touch: avatar cropping and clicking a track's progress bar now follow the right direction.
- Table updates (beta): a dot flags the tables with a new version out on VPS, from the gear to "Tables" then to the new "Table updates" entry, which lists them all. Each table is recognised once (source noted at install, or author and version written in the table), then compared with the VPS database already kept, with no request per table: the database is read again at most twice a day, and downloaded only if it has changed.
- Table updates: the dot also shows on each table in "All tables" and on its sheet, and an "Update available" line appears at the top of the in-game menu; chosen, it opens the table's update screen at the end of the game. Nothing is downloaded without you: "Get the new version", "Ignore this version" (the next one will be flagged) or "That's not my version" to correct the recognised version.
- System menu: "Find missing media" and "ROM library" move to the "Tables > Media and ROMs" sub-section, to keep "Tables" at eight lines.
- With parental controls on, the objectives map in the game guide shows the playfield picture again.
- Same fix for the table’s own pictures offered in "Game media" (playfield, backglass, DMD) and for the video thumbnail in the rules.

### 0.2.6-essai.52 · 2026-12-05

- Diagnostics: an original table without a ROM no longer reports a "missing ROM" just because its script copies the generic controller library without ever loading PinMAME.

### 0.2.6-essai.51 · 2026-12-05

- Addressable LEDs staying dark in game: a leftover "ZeDMD = 1" in the VPX settings made it look for a DMD display on the LED board's port. Cyber Pinball now turns it off by itself when that port is the one your LEDs use.
- Front-end LEDs staying dark: the log now says why (strips that cannot be driven, animations turned off) or what is sent to the board.
- Cabinet report: the DOF Cabinet.xml is now attached.

### 0.2.6-essai.50 · 2026-12-05

- Background music that a table plays with its own player (a soundtrack you add yourself, for instance) is now recognised: it is copied from your old Visual Pinball installation on import or before the game, and the Diagnostic reports it when it is missing.
- A table that has its own music folder no longer looks complete when its music stayed in VPX's one: it is taken from there.

### 0.2.6-essai.49 · 2026-12-05

- In lists (online players, menus, settings, in-game menu), the selected line now stays in the middle of the visible area as you browse: you can see what comes before and after.

### 0.2.6-essai.48 · 2026-12-05

- Each table has a "Table volume" (both MagnaSave menu and table settings): it multiplies all the table's sounds without touching the other settings, live.
- "Sound effects volume" and "Music and voices volume" go up to 200%: raising one lowers the other, the loudest stays at maximum.
- Tables with a PuP-Pack have a "PuP-Pack volume" from 0 to 200%, applied to the next game (above 100% the sound may clip).

### 0.2.6-essai.47 · 2026-12-05

- Two games sharing a title but from another manufacturer or era (Data East's and Zaccaria's "Time Machine") are no longer merged into one folder on import: each has its own images, backglass and settings.
- When you add another version of a game already installed, you choose "Keep both" (it gets its own folder and its place on the wheel) or "Update" (it replaces an installed version).
- Two games already mixed in one folder are reported by the diagnostic, which gives the other game its own folder in one click.
- In "Table files", a .vpx that shares its folder can be given its own: "Give it its own folder".
- "Already installed" and media import no longer confuse two games of the same name.

### 0.2.6-essai.46 · 2026-12-05

- You choose the order of the wheel medallions (Juke-box, Applications, Games, Community, Arena, Collections): System menu > Tables > Wheel > "Wheel medallions". Confirm picks up a medallion, the flippers move it, Confirm puts it down.
- The same screen replaces the six "shown / hidden" lines: move a medallion below the last one to hide it, move it back up to restore it.

### 0.2.6-essai.45 · 2026-12-05

- FullDMD screen: when a table backglass already shows the game score and messages itself (Back to the Future, for instance), the VPX DMD no longer draws them a second time on top. Cyber Pinball sets this before the game, for that table only; if you turn "ScoreView DMD overlay" back on for it, your choice is kept.

### 0.2.6-essai.44 · 2026-12-05

- Absurd score (billions of billions of points) published after merely launching a table: ROM memory that was never written is no longer taken for a score. Nothing is read, published or counted towards your levels from it, and the value already kept disappears from your rankings.

### 0.2.6-essai.43 · 2026-12-05

- Patched VPX, set 20: on WPC95 tables whose script reads ROM outputs 37 to 40, these outputs reach the table again. On Medieval Madness, the drawbridge goes down on the playfield, not only on the DMD, and the castle can be destroyed.

### 0.2.6-essai.41 · 2026-12-05

- In-game settings: when your flippers are on the gamepad but a MagnaSave is still on a keyboard key (cabinet without those buttons), Credit + Start opens them too. On-screen help names your cabinet's combination.
- Framing: some TVs, LG ones in particular, report a size of 160 × 90 cm whatever the model. Cyber Pinball no longer takes it as the real one, and removes from VPX the size it had written from it.
- Framing: a table whose framing from your previous install had been rejected is checked again when the cabinet view changes (rotated screen, switch to cabinet mode).
- Cabinet health: a drive with no card or disc no longer raises the nearly-full-disk warning.
- VPX: a crash whose report did not finish writing is now reported as a crash, no longer as a hang while leaving the table.
- Analog plunger: a clean release now launches the ball with the strength of your pull, without having to ease the rod back, on boards that only report its position (Cyber Pinball's VPX, patch set 19).

### 0.2.6-essai.40 · 2026-12-05

- A table with several versions in the same folder keeps one VPX per version: choosing another VPX in "Manage the table…", "Played with", no longer changes it for the other versions. A version that had taken another one's choice can be set back to the VPX you want from its own sheet.
- You can delete several tables at once (System menu › Tables › All tables › Delete several tables…): tick them, sort them by space used, check the list, then confirm. They go to the Cyber Pinball trash, and a table held by another program stays ticked without stopping the others.
- Deleting one version of a table no longer takes the files of another version whose name starts the same way ("Foo.vpx" and "Foo.v2.vpx").

### 0.2.6-essai.39 · 2026-12-05

- Playfield rotated to portrait in Windows (90° or 270°): its size is now read after rotation. The Pinball FX table is no longer moved back to a landscape rectangle spilling onto the other screens, the playfield window covers its whole screen and VPX framing is computed for the right image. A cabinet already set up with the wrong size is fixed automatically.
- Pinball FX3: the orientation to enter in the game now accounts for Windows having been rotated after the cabinet was set up (it could lay the table sideways).

### 0.2.6-essai.38 · 2026-12-05

- DMD position during a game: the FullDMD background stays on screen instead of turning black, so you can place the DMD against it.
- DMD on the wheel: while adjusting, the FullDMD media shows around the dots as soon as the screen opens.
- Games: in every game, the cabinet navigation buttons (Previous, Next, Confirm, Back), as you set them, move through its menus, confirm and go back; its other actions take the free buttons, Start only as a last resort. A waiting phone is answered with Confirm or Back, even during a game.
- Games: every catalogue game, and Diapason, has its own picture in the grid, the catalogue and the game sheet.
- Games: X-Moto, unplayable with cabinet buttons, leaves the catalogue; the copy installed by Cyber Pinball is removed, along with its download.
- Games: new medallion artwork, a gamepad in the centre ring with a brick breaker around it.

### 0.2.6-essai.37 · 2026-12-05

- Games: Diapason now comes first in the list, ahead of the other games. You can still move it.
- On-screen help: menus, cards and messages now say "Confirm" and "Back" where they said "Start" and "Exit". The buttons set for your cabinet's interface are the ones that act, your MagnaSave buttons for example. "Start" and "Exit" now only name the game buttons, during play or in a game launched from the Games section.
- Phone remote: its "Confirm" and "Back" buttons are translated.
- Wheel footer: its hints now stay on one line. On a 5:4 desktop screen, the MagnaSave hint steps aside so that everything stays on screen.

### 0.2.6-essai.36 · 2026-12-05

- Diapason: combos can now be seen and heard. The edges of the track catch fire as the combo builds. Each tier is announced in large letters on the playfield, backglass and DMD: Crescendo (×2 at 10 hits), Fortissimo (×4 at 25), Apotheosis (×8 at 50). At 100 flawless hits comes the Ovation, and the crowd rises and cheers.
- Diapason: a broken combo shatters ("Combo lost, back to ×1"), and each tier has its own jingle. Every sound is synthesized by the game. Hit sounds can be turned off in the settings.
- Diapason: two new ways to play. Hold notes are kept pressed to the end of their ribbon and score for as long as you hold. Golden solos, in the most intense passages, pay a bonus when played without a miss.
- Diapason: levels now unlock one by one. Only Warm-up is open at first; finishing a song at Musician rank or better unlocks the next level, which the end screen announces.
- Diapason: on a cabinet with long button names ("Joystick button 5"), the level tabs no longer run into each other and the help bar at the bottom wraps instead of running off the screen.

### 0.2.6-essai.35 · 2026-12-05

- DudesCab in MX mode: its addressable LEDs now follow the front-end, read from the board with nothing to describe; USB is handed back to DOF before a game. Thanks to lechable472-cloud for this contribution.
- Games: Diapason, the Cyber Pinball rhythm game, is in the grid with nothing to install. Confirm opens it on the playfield, backglass and DMD; the Jukebox music stops; quitting from its home screen returns to the wheel. It can be moved in the list, but not removed.
- Games: the screens now say "Confirm" where they said "Start", and the catalog mentions "MagnaSave" only when a cabinet MagnaSave is free.

### 0.2.6-essai.34 · 2026-12-05

- "Game parts": the "DMD colors (altcolor)" line is now "DMD colorization", and its screen names the accepted formats (Serum, PIN2DMD .pal and .vni, or .pac).
- Searching for a colorization: .pac results are recognized, the web search no longer asks for Serum only, and each offer from the table database shows its format (Serum or Pin2DMD).

### 0.2.6-essai.32 · 2026-12-05

- New: a "Games" entry on the wheel (beta) to launch more than pinball from the cabinet. Games open on the backglass, or on the playfield in portrait if you prefer, and Exit held 1 s closes them and returns to the wheel.
- Games: a catalog of six free games (Pixel Wheels, CaveExpress, Open Surge, X-Moto, Gunroar, Torus Trooper), downloaded from their authors, checked before installation and installed without administrator rights. Cyber Pinball hosts none of them.
- Games: "Add a game" also takes a game already installed on the cabinet (its .exe program, from the cabinet or your phone), with its name, image and screen.
- Games: each game has its own controls, which turn the cabinet buttons into the game's keys, with no driver to install.

### 0.2.6-essai.31 · 2026-12-04

- Jukebox: Exit back to the wheel no longer cuts the current song. The previous version announced it, but the music still stopped when you got back to the wheel: it now keeps playing, paused if you had paused it, until you launch a game. The command bar says "Wheel · music keeps playing", or "Wheel" when nothing is playing.

### 0.2.6-essai.30 · 2026-12-04

- Color DMD with .pac files (PIN2DMD): put the .pac in the table's vni folder, under its ROM name, and the DMD turns to color. A single file stored under another name is renamed before the game, and table health tells you if Microsoft's Visual C++ 2013 runtime is missing from your PC.

### 0.2.6-essai.29 · 2026-12-04

- Diapason, a prototype rhythm game on the Juke-box songs stored on the cabinet: light notes travel down the playfield strings to the buttons (flippers and MagnaSaves, then Start, Launch and nudge on harder levels), with the music video or a visualizer on the backglass and a DMD skin. Each song is analyzed once on the cabinet (tempo, beats, charts for four levels), then its chart is kept. Adjustable audio and video offset. Not in the menu yet: it opens at launch with --rythme.

### 0.2.6-essai.28 · 2026-12-04

- Jukebox: on the playlist management screen, the "JUKEBOX" mark in the top right corner is gone; your player card and the pills stay where they are on other screens, and nothing is covered anymore.
- Jukebox: the music keeps playing when you leave the player. Go back to the wheel, pick a table, open the System menu or a table sheet: the current song keeps playing and the next ones follow. Only launching a game stops it. Opening the Jukebox again from the wheel picks the player up where it is, without cutting the song.
- Meanwhile the table screen gets its media, DMD and buttons back; the menu music and video sound stay quiet so they don't mix with the Jukebox.
- On a cabinet, managing the Jukebox no longer pauses the music: it keeps playing, like on a desktop.
- On the phone, pause, next, previous and seek control the song without changing screens; Quit stops the music.
- With no table installed, the front-end now opens on the wheel: its medallions (Jukebox, Community, What's new…) are reachable, and an "Add a table" entry takes the place of the tables. Start opens table adding.
- On the wheel, a table without a wheel image (name or initial) and the add entry now use a real medallion, with the same chrome ring as the Jukebox and Community ones.

### 0.2.6-essai.27 · 2026-12-04

- Remote: a password typed on the phone now stays hidden in Edge windows too (Juke-box Google sign-in, Applications), with the eye to reveal it.

### 0.2.6-essai.26 · 2026-12-04

- Juke-box: "Search YouTube" now searches inside the Juke-box itself. Type a few words (on-screen keyboard, real keyboard or phone): the tracks and playlists found are listed with their thumbnails, you can listen to a track before taking it, and Start opens the import. With your YouTube account signed in, the search uses it; without an account, it works too.
- YouTube account: once signed in, you are no longer asked to sign in again. In "Get", the banner reminds you that your sign-in is used for Juke-box searches and that you browse there without an account.
- YouTube account: when Microsoft Edge cannot be read back, the sign-in is shown as "not checked" instead of "not signed in", and Cyber Pinball tries again.

### 0.2.6-essai.25 · 2026-12-04

- On a cabinet without a mouse, the pointer you move with your phone (YouTube sign-in in Edge, applications, the "Get" window) stays visible: Cyber Pinball draws its own when Windows doesn't show the cursor.
- Juke-box: adding a single song or video is now direct. It goes into "My songs", created the first time (you can rename it), or into the open playlist if you add it from there. No more picking or naming a playlist.
- Juke-box: a link showing a video inside a playlist now asks "This song only" or "The whole playlist", instead of importing the playlist right away. A YouTube Mix link takes the song directly.
- Juke-box: the import screen talks about songs, videos and playlists, and the on-screen keyboard starts with a video address.

### 0.2.6-essai.24 · 2026-12-04

- Remote: a password typed on the phone (Cyber Pinball account, web page) is hidden behind dots; an eye next to the field shows it in clear text so you can check it.

### 0.2.6-essai.23 · 2026-12-04

- Phone: set the cabinet volume by sliding your finger along the bar, or by tapping where you want it; the Volume − and Volume + buttons are gone, Mute stays.

### 0.2.6-essai.22 · 2026-12-03

- The wheel counter now counts tables only: the Jukebox, Applications, Community, Arena and Collections medallions are no longer added to it. On a medallion, the position shows "–".

### 0.2.6-essai.21 · 2026-12-03

- Credit: the "Coin" button again inserts the coin every table accepts (VPX key 5). Since 0.2.5-essai.44, the main button sent VPX's second coin slot: some tables refused the coin, others gave 4, 2 or 1 1/4 credits. Cabinets already set up are carried over automatically, nothing to redo. The other coin slots are now called "Coin slot 2, 3, 4" (advanced buttons).

### 0.2.6-essai.20 · 2026-12-03

- If buttons still lag now and then at launch, the log now says which code was keeping Cyber Pinball busy during each freeze of the first minute.

### 0.2.6-essai.19 · 2026-12-03

- DMD colors: Health now says .pac files are colorizations encrypted by PIN2DMD, and what to drop for a colorization no longer suggests .pac files, which VPX does not read.

### 0.2.6-essai.18 · 2026-12-03

- Closing: with debug mode on, its window could come back while Cyber Pinball was closing and hold the exit for about fifteen seconds, light updates included. It no longer comes back.
- Log: debug mode no longer causes a false "test variables" warning at every start.
- Table diagnosis: faster, old Visual Pinball installations are only searched for on your drives when a music or DMD folder is really missing.

### 0.2.6-essai.17 · 2026-12-02

- Buttons respond smoothly during the first tens of seconds after launch: the Cabinet health table check now runs in the background, apart from the part that receives key presses. The difference shows mostly on the first launch after powering on.
- Log: a stall that delays the buttons now says which task was running at that moment.

### 0.2.6-essai.16 · 2026-12-02

- The video you put on the backglass is now heard on the wheel when the game has no music file or game music is off. It comes before ROM music and the playfield video's sound. It needs an MP4 video with an audio track; its volume is "Menu video sound".

### 0.2.6-essai.15 · 2026-12-02

- PuP-Packs: videos meant for your FullDMD (Pulp Fiction, Back to the Future, The Twilight Zone) no longer show up shifted on the backglass. A screen position now names the real display of the cabinet, as with PinUP Player.
- A video meant for a display your cabinet does not have is not shown anywhere: it no longer covers another screen.
- SSF sound: a speaker pair that your sound card reports on the PC's front panel is no longer ignored. Exciters plugged into it are now offered and tested.
- SSF sound: the quick check now plays every speaker pair of the card, even those where no cable is detected, and asks you where you hear them.

### 0.2.6-essai.13 · 2026-12-02

- Cabinet health: moving up through the report with the flippers now reaches the tabs (Overview, Performance) instead of wrapping to the bottom; moving down goes to the actions.
- Tabs now stay pinned at the top while the list scrolls (Cabinet health, Online players…): a selected tab is always visible.
- A tabbed screen with an empty list still shows its tabs.
- Front-rear playfield sound: when playfield sounds go through the two speakers of the playfield screen laid flat, one on your side and the other at the backbox, they follow the ball from bottom to top. The "Cabinet sound" wizard plays a sound on one speaker only and asks where it comes from; the setting is also in VPX's in-game menu and in Settings › Essentials › Playfield speakers (VPX tables only, stereo in the VR headset).

### 0.2.6-essai.12 · 2026-12-02

- Choosing a file: a "Documents" place takes you straight to your Documents folder, even when Windows keeps it in OneDrive.
- Choosing a file: Windows' old hidden shortcuts ("Documents and Settings", "My Documents"...), which always answered "Windows denies access to this folder", no longer show up.

### 0.2.6-essai.11 · 2026-12-02

- On ROM tables, the VPX "add a ball" debug box ("Click YES to Add a ball to the Trough") no longer opens during a game, even if you press Extra Ball (the B key, which VPX assigns to it even with no button, or a button next to the flippers): it no longer interrupts your game.
- The log now says, for ROM tables, when Extra Ball was pressed during a game and on which binding, to find the button involved.

### 0.2.6-essai.10 · 2026-12-02

- Cabinet set up before the coin buttons changed: each key goes back to the VPX coin it used to send. Your former "Coin" key now sits under "1/2 credit" (advanced buttons), and tables that stopped taking your coin accept it again. Nothing to set up.
- Coin buttons are now named after what they pay: "1 credit" and "1/2 credit" (depending on the table pricing), then "Coin slot 3" and "Coin slot 4".
- VR headset: on a carried-over cabinet, the controllers' "Coin" button sends the same coin as before again.
- Future Pinball and Zen games with joystick buttons: every one of your coin buttons inserts a coin, whichever button it is recorded under.

### 0.2.6-essai.9 · 2026-12-02

- A ROM that fails to start is now reported, when you come back from the game and in the table diagnosis: you see which ROM, which files are missing from its zip and what to do.
- VPX script error messages no longer show broken accents ("propriÃ©tÃ©" reads "propriété" again), on screen and in the log.
- Screen layout: when a configured screen is not connected, the arrow keys no longer cause an error. The editor names the missing screen and says what to do (plug it back in or pick another one), and its saved area is kept.
- Playfield orientation and size: if its screen is not connected, the setting says so and offers to quit without changing anything.

### 0.2.6-essai.8 · 2026-12-02

- Tables that offer several ROMs (Twilight Zone, for instance): Cyber Pinball now prepares the ROM the table actually picks, so the first game no longer stops on "FACTORY SETTINGS RESTORED".

### 0.2.6-essai.7 · 2026-12-02

- Patched VPX, set 16: your toy fades no longer last twice as long as the table asks. The DOF library advanced each fade's timer twice.
- Patched VPX, set 16: DOF library warnings and errors now reach the VPX log, and therefore your reports. Before, they were all lost.

### 0.2.6-essai.6 · 2026-12-02

- In-game settings: when the DMD touches a screen edge (the DMD strip of a backglass, for instance), the corners you drag with the mouse stay fully on screen, and so does the size label of a small DMD placed in a corner.
- In-game settings: with a large DMD on the playfield screen, the menu shortens next to it instead of hiding it; its lines scroll.
- Screen layout: the corners of zones touching an edge stay fully on screen.

### 0.2.6-essai.5 · 2026-12-02

- In-game settings (both MagnaSave buttons) on a landscape playfield screen: when the full menu is taller than the screen (volumes, SSF outputs, 3D view, framing), the list of lines now scrolls instead of being clipped. The selected line always stays visible, from the first one to "Resume the game", and a thin line on the edge of the list marks the lines hidden above or below.

### 0.2.6-essai.4 · 2026-12-02

- Relaunching a table with Start right after a game now shows that table's loading screen and backglass, instead of the first table on the wheel's.

### 0.2.6-essai.3 · 2026-12-01

- In-game settings menu: VPX's two volume lines now say what they actually control. The playfield volume becomes "Sound effects volume" (flippers, ball, bumpers) and the backglass volume becomes "Music and voices volume", so they are no longer mistaken for the "Output" lines (one per speaker pair). The table settings use the same names.

### 0.2.6-essai.2 · 2026-12-01

- Excluding VPX from Defender scans is now always reachable, without waiting for a game to be slowed down. As soon as VPX is installed, Cabinet health (overview and the "Performance" tab) shows the line "VPX is not excluded from Defender scans", which opens the screen to set or remove the exclusion. While nothing has been measured the line is neutral: no badge.

### 0.2.6-essai.1 · 2026-12-01

- Real DMD: the PinDMD v3 is now the fourth supported display, after the ZeDMD, the PIN2DMD and the Pixelcade. Cyber Pinball drives it itself, in the DMD server, in game and in the menus, because VPX's DMD module does not know it. This feature ships untested on a real PinDMD v3: only the frame format, taken from libdmdutil, is checked. If you own one, try it and tell us whether it works.
- The PinDMD v3 has no known USB identifier, so it is never recognized on its own. In "Settings, Real DMD", set "PinDMD3" to "Yes"; the DMD server then looks for the board on the serial ports (one try every 10 seconds) and the log says why no port answers. Close Popper and dmdext first, only one program at a time can open the board.

## 0.2.5

### 0.2.5-essai.60 · 2026-12-01

- Wizard, "Nudge and tilt" step: the dot following your shakes now moves whatever the tilt mode is (before, it only moved with "Balancier simulé par VPX", with no hint why). Only the contact depends on the mode: the cabinet's real tilt bob lights the ring, or the simulated bob. Each mode's explanation is rewritten in plain words, without jargon.

### 0.2.5-essai.59 · 2026-12-01

- Wizard, game buttons, advanced buttons and interface buttons: after redoing a button's key, the cursor stays on that button instead of jumping back to the actions at the bottom. You can fix several buttons in a row without walking back to the next one each time.
- Wizard, game buttons: "Valider" (Confirm) is enough. It is no longer greyed out until the changed keys have been pressed on the cabinet ("Faire : … ○") and no longer asks for a test; only two identical keys block it, with their reason below. Buttons you press stay ticked ✓ in the list, for information only.

### 0.2.5-essai.58 · 2026-12-01

- Wizard: once the playfield orientation is chosen, every following step (game buttons, plunger, tilt…) shows in that orientation on each screen, even on a new cabinet where nothing was saved yet. Before, the screen stayed in landscape at the "Game buttons" step.
- Wizard: the game buttons are now captured on two screens, "Game buttons" then "Advanced buttons" (Coin 2 to 4, Fire, rules, debug, night mode), each with its own pill in the step bar. The twenty-one buttons of the first one fit whole on the screen as tiles (name above, key below), with no scrolling frame or cropped row, in landscape and portrait, at 1080p and 4K. The two screens share their keys, and "Previous" goes back from one to the other.
- Wizard, mapping the game and interface buttons: in landscape, the button name and the prompt share a single line ("Plunger: press the button"), the name large and colored, the prompt beside it, smaller; in portrait, the name sits above and the prompt below, nothing cropped. Nothing moves from one state to the next, and a long name shrinks the line instead of breaking it.
- Buttons: the "small coin" becomes "Coin 2" (as VPX numbers its coin slots), alongside Coin, Coin 3 and Coin 4. Saved keys and settings do not change, only the displayed names, the help text and the manuals.

### 0.2.5-essai.57 · 2026-12-01

- Assistant, "Sound" step: the list of audio outputs is re-read when the step opens, then every 2 seconds while you pick a setup or listen to the tests. A screen that wakes up after the assistant started (HDMI, the DMD's USB-C) brings its output, which gets its own test in turn: you no longer end up with 2 tests when the cabinet has 4.
- Assistant, "Sound" step: two screens of the same model have two outputs with the same name; each test now plays its own output in Windows, instead of both tests sounding in the same place.

### 0.2.5-essai.56 · 2026-12-01

- Wizard, "Interface buttons" step: the list no longer scrolls or cuts off lines. The eight buttons sit in two readable blocks (the four essential ones, then the others), each tile with the name above and the key below, neatly aligned even with "Joystick button 8"; the controls have the same width, three per row; the help fits on a single line.

### 0.2.5-essai.55 · 2026-12-01

- On the wizard summary and on the screen-orientation confirmation, Previous and Next pick one of the action buttons at the bottom of the screen (Back, Save, Start over; Keep this orientation, Back to the original orientation) and Confirm presses the chosen one. "Start over", which could only be clicked, is now picked with the flippers. If you don't move the cursor, Confirm does what it always did.

### 0.2.5-essai.54 · 2026-12-01

- "Interface buttons" step in two stages: you record the four essential buttons first (Previous, Next, Confirm, Back), which drive everything after them; they stay lit alone during that time, and the rest of the list is greyed out and set apart by a heading. Then it is the other way round: the four essential buttons are greyed out, and the other buttons (help, settings, Windows desktop, night mode) are recorded from the summary, at your own pace.
- On the interface buttons summary, Previous and Next move the cursor from one button to the next and on to the action buttons at the bottom (Confirm, Previous, Default keys, Change all, Undo the last key), then back to the start; Confirm accepts them without trying each button. Moving around never changes what the four buttons do. The mouse still works everywhere.
- The optional "Quit without saving" interface button is gone: holding Back for 2 seconds, Ctrl+Q or the button at the top right of the screen already do the same. A setup that contained it is still read without error, it is simply ignored.

### 0.2.5-essai.53 · 2026-12-01

- Surprise table is no longer in beta.

### 0.2.5-essai.52 · 2026-12-01

- First-run wizard: the cabinet's Back button now drives every step, with no keyboard or mouse. It goes back one step (it no longer quits the wizard without confirmation); holding it for 2 seconds is still the way out, with confirmation. "Start over" and "No screen" are picked in the list (Next, then Confirm) or with a click.
- The wizard's instructions now give your buttons' real names, Previous, Next, Confirm and Back, instead of "button 7" or "Flippers / Start / Exit": the name alone for a joystick button, the name and the key for a keyboard. The plunger, tilt and button-test steps do the same.
- "Interface buttons" step in two stages: you record the four essential buttons first (Previous, Next, Confirm, Back), which drive everything after them; the other buttons (help, settings, Windows desktop, night mode, quit) are recorded afterwards from the summary, at your own pace, with the four buttons alone.

### 0.2.5-essai.50 · 2026-12-01

- First-run wizard: new order, so players can navigate before choosing anything. The interface buttons come first (to move around and confirm), then the screen assignment (playfield, backglass, DMD, topper), then the playfield orientation, then the sound setup, then the game buttons, and only afterwards the plunger, nudge and tilt, the layout and the summary. The sound setup now knows the backglass screen.
- Going back: every back goes to the previous step of this order (from the first screen to the interface buttons, from the orientation to the last assigned screen, from the sound to the orientation, from the game buttons to the sound or, when there is no audio output to set up, to the orientation, from the layout to the tilt); the step bar follows the new order.

### 0.2.5-essai.49 · 2026-11-30

- First-run wizard: new order, so players can navigate before choosing anything. The interface buttons come first (to move around and confirm), then the screen orientation, then the sound setup, then the game buttons, and only afterwards the plunger, nudge and tilt, the other screens, the layout and the summary.
- The "Do your buttons respond?" entry screen is removed: the first screen is again "Are your buttons already right?", now the starting point of the whole wizard.
- Going back: from the game buttons back to the sound (or, when there is no audio output to set up, to the orientation), and from the sound back to the orientation; the step bar follows the new order.

### 0.2.5-essai.48 · 2026-11-30

- Analog plunger: the wizard's test now reads the plunger position on every controller poll (every 10 ms) instead of every 30 ms. A plunger let go right after being pulled only stayed at full pull for a few milliseconds and the gauge missed it (pulled all the way, it read 34 to 60 %).
- The log keeps the readings before each shot (time and position), to see what the plunger really sends when the strength looks low.

### 0.2.5-essai.47 · 2026-11-30

- First-start wizard, new cabinet: the first screen (orientation) now asks "Do your buttons respond?" first. A flipper, Start or Exit that answers lets the orientation continue.
- With no answer after 20 s, or on "My buttons do not respond: set them up first", the wizard maps the buttons first, then comes back to the orientation: nobody is stuck without a keyboard or mouse.
- A cabinet that is already set up skips this question: its buttons are known.

### 0.2.5-essai.46 · 2026-11-30

- Volume of each audio output, per table: in the two-MagnaSave menu, one "Output" line per output set up in the "Sound" step of the setup assistant (backglass, playfield, and each speaker pair of the playfield card in SSF: front, rear, side), adjusted with the flippers in 5% steps, applied live and found again at the next game of that table. The Windows volume (night mode) and the overall VPX volume are left alone, and the previous levels are restored at the end of the game.
- The setup assistant remembers where each speaker pair was heard during the channel test: the pair's line carries that name ("Rear · playfield, backbox side"). A cabinet set up before this version keeps generic names ("Front", "Rear") with a hint to run the channel test again to name them.

### 0.2.5-essai.45 · 2026-11-30

- Guest mode: when you turn it on, a ten-second reminder next to the padlock says how to leave it ("To exit: hold flippers + MagnaSave for 3 seconds"). Before, the combination was only written on the system menu entry screen, which a guest can no longer open.

### 0.2.5-essai.43 · 2026-11-30

- First-start wizard: orientation now comes first (playfield screen, flipper edge, diagonal), before the buttons; the other screens follow after the tilt.
- Every optional step (analog plunger, nudge and tilt, layout, sound) offers "Skip this step (I'll do it later)", says what it is for, what happens if you skip it, and where to redo it (System menu > My cabinet > Cabinet setup); required steps show why they can't be skipped.
- Sound step: the rear and side pairs (exciters) play three low thumps on the left then three higher ones on the right, which you can count even on a small transducer; beeps remain for the backbox.
- Sound choice: the SSF option now says what it does (exciters make the cabinet vibrate with the game's sounds), and the stereo option says it is without exciters.

### 0.2.5-essai.42 · 2026-11-30

- Cabinet buttons: the "Credit" button shown by default now sends the full credit (VPX Credit 2); the "Small coin" (VPX Credit 1, which often pays only half a credit) moves to the advanced buttons. A "Credit" you already captured keeps its key and now pays a game wherever one coin is enough.
- The help texts say it: depending on the table pricing, one coin may not be enough to start a game. Insert a second one then.
- Menu sound after a game: a wheel sound that briefly refuses its output is retried instead of staying on the Windows default output, and interface sounds open directly on the menu output. The log records these refusals, what plays in each window and the sound path inside Chromium, to find the cause of the 5 seconds of sound on the wrong screen.

### 0.2.5-essai.41 · 2026-11-30

- Setup wizard: the instructions at the bottom no longer slide under the action buttons. On "Game buttons" and on the summary, the button list takes the remaining room and scrolls (the current line stays in view); the summary switches to two columns if it is still too tall. Nothing overlaps any more, whatever the screen resolution and aspect ratio.

### 0.2.5-essai.40 · 2026-11-30

- Back on the wheel after a game, the menu sound no longer goes through another output and the screens no longer reload: Cyber Pinball waits until Windows accepts the menu output again before putting the sound back on it, then restores the default output from before the game.

### 0.2.5-essai.39 · 2026-11-30

- Pinball FX, Pinball FX3, Pinball FX Midnight and Future Pinball: when you press Exit during a game, a line over the game tells you how to get back to Cyber Pinball ("hold Exit 2 s"). It used to appear only on the loading screen, so nothing told you how to leave once the game was running.

### 0.2.5-essai.38 · 2026-11-30

- Setup assistant: the "CYBER PINBALL" logo at the top of the assistant screens looks right again. The button test tiles had taken over its style (background, border, padding); the header grew and, during screen layout, PINBALL slipped under the panel.
- Behind the scenes: a test failing inside a module shared by several test files is now attributed to the right file. Before, delivery took it for unreadable output and reran the whole suite three times for nothing; and when it failed alongside another test, it went unnoticed.

### 0.2.5-essai.37 · 2026-11-30

- Back on the wheel after a game, when the sound is not on the configured output, Cyber Pinball restarts its sound as soon as it notices, in about 5 seconds instead of over a minute: the repairs that came first did not manage it.

### 0.2.5-essai.36 · 2026-11-30

- Back on the wheel after some games (Ghostbusters, for example), the sound sometimes stayed on another output than the configured one, even after the repair. The repair now keeps trying longer when the output is slow to free up after the game closes, all of Cyber Pinball's sound (Juke-box included) leaves the output in the meantime, and if nothing works, Cyber Pinball restarts its own sound: the wheel screens reload for a moment and all sound goes back to the configured output.

### 0.2.5-essai.35 · 2026-11-30

- Patched VPX, patch set 15: VPX no longer crashes when you pause PinMAME with F1 or when a DMD display appears during the game (DMDUtil plugin), nor in the sound of DCS tables such as Attack from Mars, Revenge from Mars, Tales of the Arabian Nights or Monster Bash (PinMAME).
- The diagnostic recognises both crashes: the screen tells you their cause, that your table is not to blame, and which patched VPX set fixes them; VPX's crash report now names the module of every address, and the module noted by Windows is attached to the report even next to that crash.txt.

### 0.2.5-essai.34 · 2026-11-30

- During your first games, a line over the table reminds you that pressing both MagnaSave buttons together opens the in-game settings (DMD position, display). It follows your actual buttons (Credit and Start if your cabinet has no MagnaSave), shows for three games at most, and stops for good once you have opened those settings once.
- On the table page, "Adjust display in game" now mentions the gesture too.

### 0.2.5-essai.33 · 2026-11-30

- After some games (for example a table force-closed because VPX hung while stopping its PuP-Pack), the wheel sound no longer came out of the right speakers until Cyber Pinball was restarted. Cyber Pinball now checks where the wheel sound plays after each game and, if it ended up on another output, puts it back on the right one by itself within a few seconds.

### 0.2.5-essai.32 · 2026-11-30

- A table whose remastered sounds (AltSound) crash VPX at launch no longer closes the game without a word: before each game, Cyber Pinball spots the pack that VPX's AltSound plugin cannot read (unknown type in g-sound.csv, a file sitting in music or sfx, a sound folder without its number) and sets it aside under the name "<rom> (off)". The table plays with the ROM's sounds, and the diagnosis says which line or file to fix.
- When a game fails, the report also attaches the AltSound plugin's log written during that launch.
- Setup assistant: on the Sound step, a long device name ("Speakers (Realtek High Definition Audio), 7.1") no longer runs over the text below it, and the cabinet diagram no longer has labels touching each other. The buttons screen keeps its instruction readable below the list of keys.

### 0.2.5-essai.31 · 2026-11-30

- Beta: the DMD screen of a PuP-Pack (the DMD videos, for example those of the uefa_cl23 pack) plays on the real DMD again, PIN2DMD or ZeDMD. The CyberPinballDmd plugin redraws the pack's screen at the size of the real DMD (128 x 32, 192 x 64 or 256 x 64) and sends it to the DMD server, which gives it the display while it sends, then returns it to the table's image about one second later. Proven without hardware (rendering, arbitration, the real server with a simulated PIN2DMD card); colors, delay and frame rate still have to be confirmed on an equipped cabinet.
- "Menu système > Ma borne > DMD et LED > DMD réel" (System menu > My cabinet > DMD and LEDs > Real DMD): new "PuP-Pack DMD screen" setting (Automatic, Always, Never). Automatic: active as soon as a real DMD is on and the DMD server holds the display ("Menu image: yes" starts it, a PIN2DMD starts it by default).
- A table's sheet says that its pack's DMD screen is "shown on the real DMD (beta)" when the feature is active.
- Addressable LEDs: a matrix made of several panels, one per Teensy or Wemos D1 output (for example a 96 × 16 backboard built from three 32 × 16 panels), can now be described as a single strip. The strip's new "Outputs covered" setting spreads it evenly over neighbouring outputs, and DOF drives it as a single toy. Before, all its LEDs went to the first output and only the first panel lit up.
- A Cabinet.xml taken over from an older DOF keeps its matrices spread over several outputs, and the front-end effects light them up entirely.
- The in-game VPX menu ("All VPX settings") is driven with the same buttons as the front-end: the flippers move from line to line (held down, they scroll), Start confirms (opens a page, flips an option, or opens a value, which turns amber: the flippers change it and Start keeps it), Exit cancels the opened value, otherwise goes back to the previous page, then closes the menu. The MagnaSave buttons still adjust directly, Credit cancels the changes and Launch restores the default value. The help shown while adjusting the display follows these buttons.

### 0.2.5-essai.29 · 2026-11-29

- Diagnosis: a DMD image stored in the table file, in a format VPX's DMD can't read (webp), is no longer reported as a missing file to look for in an old installation. The diagnosis says it can't be read and that there is nothing to look for.
- Diagnosis: an empty pupvideos folder is no longer taken for a PuP-Pack. If the table expects a pack, the diagnosis says its folder is empty and the pack needs adding, instead of "pack without screens.pup, screens stayed off". If it expects none, nothing is said.

### 0.2.5-essai.28 · 2026-11-29

- When you confirm an action that takes a while (saving the setup, opening the front-end, backing up the cabinet's data…), the screen now shows it: a small ring spins on the confirmed row, or a discreet badge appears at the bottom right. You no longer need to press again thinking the screen is frozen; a second confirmation is ignored until the action is done, and you can keep navigating.
- The diagnosis no longer reports "VPX log: pack without screens.pup" for a ROM table that has no PuP-Pack: VPX's PUP plugin writes that message even when the pack folder does not exist.
- The built-in browser no longer makes the app crash when a page fails to load (no network, address not found) or when you close it during a load: the failure is only noted in the log.
- A table's sheet now says where its PuP-Pack draws ("draws on: the DMD", "nothing on the backglass: it keeps its B2S or its image"), instead of a plain "active".
- With a real DMD (PIN2DMD, ZeDMD) switched on, the sheet warns that a pack drawing on the DMD screen is not sent to the real DMD: it shows the table's own image.

### 0.2.5-essai.27 · 2026-11-29

- Your buttons now respond right at launch: when Windows refuses the foreground to Cyber Pinball (sign-in, relaunch by the Start button), the cabinet's button presses were dropped for several seconds. If the desktop or the taskbar holds the foreground, the press goes to the front-end, which takes the foreground back; if another application has it (VPX, a browser), nothing is taken from it.
- At startup, Cyber Pinball insists on taking the foreground (for up to 30 s, only while the desktop holds it), and the log says how long the keyboard, the buttons and the foreground took to arrive, or that they never did.
- The log records any stall of the main process longer than half a second, with the current phase, to find what freezes the keys.

### 0.2.5-essai.26 · 2026-11-29

- Button test and names: a press tries the button, holding it 2 s opens its menu (ready-made name, landmark and place, typed name). Start held 4 s saves and leaves, Exit held 4 s leaves without saving; a gauge on the tile shows the hold.
- Sound: every question is a plain list of answers. The flippers move from one answer to the next, Start confirms the circled one, Exit goes back; no more buttons on screen that looked selectable and were not. Each list ends with "← Back", and clicking an answer picks it.

### 0.2.5-essai.25 · 2026-11-29

- VPX table sound: music and ROM sounds (VPinMAME, VPinSPA for Stern Spike tables, B2S), which have no output setting, no longer come out of the DMD screen or another screen when that is the Windows default output: during the game, Cyber Pinball sets the backglass speakers from the "Sound" step as the default output, then restores the previous one afterwards (never in the VR headset).
- Table background music: when a table's music was left in the Music folder of your old Visual Pinball, Cyber Pinball now copies it into the table's "music" folder by itself, before the game (or right after if the script builds its name), without replacing anything. No need to go through the Diagnostic anymore.
- Sound with the VPX 10.7 or 10.6 copy installed by Cyber Pinball: these versions pick their sound outputs by a number that Windows shifts when a screen is plugged in, unplugged or renamed, so the music could come out of the DMD screen. Before each game, Cyber Pinball now realigns these numbers with the outputs of the "Sound" step. A VPX you installed yourself keeps its settings.

### 0.2.5-essai.24 · 2026-11-29

- Relaunch with Start: Cyber Pinball reopened by a long press on Start always starts normally, on the home screen; a watcher started during a test could reopen it straight on a table and then close it.
- Relaunch with Start: it no longer stops when Windows gives the watcher's number to another Cyber Pinball process; the watcher and the application are recognized by their command line.

### 0.2.5-essai.23 · 2026-11-29

- Stern Spike tables (VPinSPA): the DMD keeps the chosen size, even when an old "double size" setting of the ROM made it twice as large and spill off its screen.
- Stern Spike tables (VPinSPA): a single DMD on screen, at the chosen place; the VPX DMD and the dmdext virtual DMD, which duplicated it (sometimes on the backglass), are moved off the screens.
- The music of the old installation (Music folder) follows the copy: tables that play it have their background music again.
- During the game, the game window takes the focus back when a PuP-Pack, the DMD or the backglass takes it: credits, Start and flippers always respond.
- At the end of the game, the PuP-Pack started by the table is closed: it no longer stays on the FullDMD after the game.

### 0.2.5-essai.22 · 2026-11-29

- Pinball FX: in cabinet mode, the game's backglass now fills the whole backglass screen. Windows used to shrink its window to the screen's work area, leaving a margin at the bottom, where the Cyber Pinball backglass showed through, and black bars on the sides.
- After a game of Pinball FX, Pinball FX3, Pinball FX Midnight or Future Pinball, the wheel plays on its own audio output again (the backglass speakers) instead of the Windows default output. The menu sound follows the default output during the game when it is the same one, then goes back to its own output; the log says which output the menu plays on, and checks after each game where Cyber Pinball really plays.

### 0.2.5-essai.21 · 2026-11-29

- A table already adapted by an earlier version under the old pack name is redone on its own before the game, with the right pack; the log records it.

### 0.2.5-essai.20 · 2026-11-29

- Pinball FX: new "Table backglasses: get the pack" entry on the Pinball FX tables screen. The LaunchBox media pack page opens in Edge, on the backglass screen: you sign in and download it yourself. When Edge closes, Cyber Pinball picks the zip up from Downloads (or "Import the downloaded pack...") and stores the backglass of every table that has none, without replacing anything.
- Pinball FX: a table with no backglass at all gets a made one, its logo over its blurred, darkened playfield, so the game's backglass window no longer stays empty in cabinet mode. A real backglass found later takes its place, down to the game's cabinet mode folder.
- When a table's script gives B2S a different name from the game's (Ghostbusters LE, for instance), Cyber Pinball now picks the PuP-Pack with that name, the full pack, both on import and at launch. The diagnosis also warns you when another pack folder is bigger than the one being played.
- Tables written for VPX 10.8.0 that change a ball's number work again with Cyber Pinball's VPX (patch set 13). AC/DC LUCI Premium VR stopped at startup: its bell stayed frozen and every ball filled the screen with "ColBall" errors.

### 0.2.5-essai.18 · 2026-11-29

- A table played with a VPX 10.7 or 10.6 from another installation is now played with a copy of that series, installed and managed by Cyber Pinball (in the emulators folder), with the same architecture (32 or 64-bit) as the old VPX. Never the VPX of another installation again.
- The copy is installed along with the table ("Played with VPX 10.7.4" in the install plan). Its scripts are completed with those of the old installation, and its VPX registry is only completed where a value is missing: your settings are never overwritten.
- The 10.7 and 10.6 entries you had already added, and the tables that had chosen them, move once to the managed copy, with the records and options from their VPReg.stg.
- The table diagnosis tells you when VPinMAME or B2S Server is not registered in Windows for the copy's architecture.
- **Stern Spike tables: no more game stuck on loading or sound left playing.** After a game of Ghostbusters (and the other Stern Spike tables), the VPinSPA controller could stay active in the background: it kept playing the table, sound included, once you were back in the menu, and the next game stayed stuck on the loading screen until the message "The game window did not appear after 90 s". Cyber Pinball now stops this controller at the end of every game, and before every launch if one is left. Nothing for you to set.

### 0.2.5-essai.17 · 2026-11-29

- Nudge: the "Tilt" step of the wizard is now called "Nudge and tilt", and the word "nudge" replaces "tremblement" and "secousse" everywhere in French (buttons, accelerometer, test). The system menu search finds it too.
- Nudge and tilt: an instruction says what to do ("Tap the cabinet: the dot should move") and what to adjust when it is not right ("Increase the nudge strength"). The nudge strength is now the first line, the tilt comes after.
- After VPX is force-closed (stuck stopping the PuP-Pack, frozen in the headset, or unresponsive on exit), Cyber Pinball now checks in Windows whether a sound has been left stuck (an active audio stream whose program is gone, or an audible output with no program playing on it) and writes it to the journal, with how to stop it: restart the "Windows Audio" service. Returning to the front-end waits a few seconds longer, only in that case.
- You can adjust, during a game and table by table, the playfield volume (flippers, ball, bumpers) and the backglass volume (music and voices): press both MagnaSave buttons together, pick "Playfield volume" or "Backglass volume" in the in-game settings menu, then the flippers change it in 5% steps; Start or Exit closes the line and the game carries on as usual.
- Each level is remembered in the .ini of the table being played, never in VPX's general setting: adjusting one table changes no other table. It is the same value as "Playfield volume" and "Backglass volume" in the table settings: you find it again in the next game and on the settings screen.
- The change is heard immediately when the output concerned (playfield or backglass) is on its own in your audio configuration and you lower it below the launch volume (it sets VPX's slider in the Windows mixer, like PinVol, without touching the Windows volume). Otherwise the line tells you it applies to the next game: VPX does not re-read these settings during a game.

### 0.2.5-essai.15 · 2026-11-29

- Leaving a game with a heavy PuP-Pack (Back to the Future) is faster when VPX freezes while stopping the PuP-Pack: if VPX's log stays silent for 3 seconds after "PUP Manager stop", Cyber Pinball closes VPX right away instead of waiting 10 seconds. A normal exit is never cut short, and the wait time is shown in the end-of-game message.
- Cabinet health: new "Performance" tab. It shows the tables that lagged in their last game and the cause measured during the game: Windows antivirus or another antivirus (named), the table script, decoding a video, the graphics driver or a slower display. It also covers the Defender exclusion, the power mode, display refresh rates, the graphics card and memory.
- Each line in the tab leads to its fix. For Defender, Cyber Pinball sets the exclusion itself. For another antivirus, it shows the steps and the VPX path to copy, only for the one the measurement points to. For the power mode or a display's refresh rate, it opens the right Windows page with the steps. For the table, it opens its diagnosis.
- First launch: a sentence warns that some tables may lag because of the antivirus and that Cyber Pinball will measure it. No exclusion is set during installation.
- You can adjust the playfield volume (flippers, ball, bumpers) during a game, table by table: press both MagnaSave buttons together, pick "Playfield volume" in the in-game settings menu, then the flippers change it in 5% steps; Start or Exit closes the line and the game carries on as usual.
- The level is remembered in the table's .ini, the same value as "Playfield volume" in the table settings: you find it again in the next game and on the settings screen.
- The change is heard immediately when the playfield has its own audio output in your configuration and you lower it below the launch volume (it sets VPX's slider in the Windows mixer, like PinVol, without touching the Windows volume). Otherwise the line tells you it applies to the next game: VPX does not re-read this setting during a game.

### 0.2.5-essai.14 · 2026-11-29

- Tables taken over from PinUP Popper (or another installation) and played for a while with its VPX: on first start, Cyber Pinball brings back, once, the high scores and options left over there (ROM memory, values saved by the table) when they are newer than its own. Your previous save is kept next to it, as ".avant-reprise".

### 0.2.5-essai.13 · 2026-11-29

- When Windows antivirus (Defender) slows a table down, Cyber Pinball detects it from the game's measurements (at least 3 stutters, more than half of them inside Defender's scan): "Windows antivirus is slowing this table down", on the table sheet and in Health. Cyber Pinball never asks Windows which antiviruses are installed.
- When you come back to the wheel after an affected game (never during the game), Cyber Pinball offers to exclude VPX from Defender scans: Yes, Later (the offer returns after 3 affected games) or Do not offer again. The exclusion is set with a single Windows authorization, on VPX's full path, after saying what it changes: Defender no longer scans table scripts.
- The next game confirms the exclusion works, or says it does not and offers to remove it. A new VPX version replaces the old exclusion with one authorization. "Remove the exclusion" is in Health, and the uninstaller removes it. With another antivirus, the sheet explains without changing anything.

### 0.2.5-essai.12 · 2026-11-29

- A table taken over from another installation (PinUP Popper…) where it was played with VPX 10.8.0 is now played with Cyber Pinball's VPX 10.8.1, with all its features: it reads the same tables. With the other installation's VPX 10.8.0, some tables quit as soon as Start was pressed.
- Your tables already installed with another VPX 10.8.x switch back to Cyber Pinball's on startup, and that VPX leaves "Other VPX versions". A VPX from another series (10.7, 10.6…) is still offered.
- A game played with another VPX now logs what ended it (Exit, stop, failure, VPX exit code): useful if you send a report.

### 0.2.5-essai.11 · 2026-11-29

- Tables that stutter under Windows Defender (Hellboy, Daredevil): more of the text a script compiles during play is now compiled only once (ExecuteGlobal of a variable, including inside a Class, Execute of a text or a simple expression, Eval of a built element name). The table's own script is never modified, only its copy.
- A game whose stutters come from the antivirus now logs the text compilations still left in the played script, with their form and line: one precise test case per report.
- Stern Spike tables (Ghostbusters LE...) now follow the DMD position: their DMD window is placed before each game, from the place you saved for the table (or, failing that, the DMD zone of your configuration); with the DMD hidden, it is parked off the screens.

### 0.2.5-essai.10 · 2026-11-29

- Quitting Cyber Pinball can no longer hang forever: if the main process stops answering while closing (seen on the cabinet after a Ghostbusters LE game, Windows reported "Application Hang"), an independent safeguard kills it after 25 seconds. Taskbars and screen orientation are given back at the next start, as after a crash.
- Windows whose renderer stops during shutdown are no longer reloaded in a loop: they die with the application.
- The journal (`journal.txt`) now logs each shutdown step, start and end with its duration (menu services, screen orientation, taskbars): if it happens again, the last "début" line without an "end" shows what blocks.

### 0.2.5-essai.9 · 2026-11-28

- PuP-Pack videos triggered by the DMD now work on Stern Spike tables that run on VPinSPA (Ghostbusters LE, for instance): the diagnosis offers "Match the DMD frames" as it does for FlexDMD tables, and when it can't, it tells you exactly why.

### 0.2.5-essai.8 · 2026-11-28

- Pinball FX, Pinball FX3, Pinball FX Midnight and Future Pinball now play through the speakers chosen in the cabinet's "Sound" step (the playfield one, otherwise the backglass one; a screen's own speaker only comes after real speakers). These games have no output setting: they play on the Windows default output, which could be a headset or a monitor, so the sound came out of the wrong speakers. Cyber Pinball sets the "Sound" step output as the default output for the length of the game, then gives the previous one back.

### 0.2.5-essai.6 · 2026-11-28

- Darkest Dungeon (Original 2023) starts again: its script reads the PuP-Pack root while the table loads, and the patched VPX (patch set 12) answered nothing until a game was set, so the script stopped and the game drowned in "Object required" errors. The PuP plugin now answers, like PinUP Player, with the table's pupvideos folder.
- The table diagnosis warns when a table's script looks, as soon as it loads, for a PuP-Pack file that is missing from the table's pupvideos folder.
- You can give each button a name, with the mouse or with the cabinet buttons: a ready-made name ("Left flipper", "Right MagnaSave", "Fire (lockbar)"…), a color or number and a place ("red button, front", "no. 2 button, underneath"), or a name you type yourself (computer keyboard, or the on-screen keyboard driven with the flippers and Start).

### 0.2.5-essai.5 · 2026-11-28

- Optional parental controls (System menu > My cabinet > Parental controls): choose a four-digit PIN, then protect whole collections or individual tables. Protection is off by default.
- A protected collection covers all of its tables, including in All, Favorites, Recent or any other collection; a table's protection follows its folder when you replace its game file.
- The code is entered on the cabinet: the flippers scroll the digit from 0 to 9, Start confirms a digit, Exit cancels. After five wrong codes you must wait a minute between attempts, even after a restart. The code is never stored in clear (scrypt hash with a random salt).
- A correct code opens the requested table or collection until you change collection, lock manually, switch to Guest mode, restart, or reach the chosen idle delay (2, 5, 15 or 30 minutes). A game in progress is never interrupted by relocking.
- Protected tables are left out of Surprise table and of the idle attract mode; while locked, their media and loading screens give way to the cabinet's own visuals. You can also hide them from the wheel entirely.
- Guest mode keeps its restrictions and cannot open protected items. The phone can still drive ordinary items, but not protected ones or the parental controls menu, which is set up on the cabinet only.
- Lost code or unreadable file: close Cyber Pinball, keep a copy of `controle-parental.json` (data folder), remove it, relaunch, choose a new code and set your protections again. Protection only covers access from Cyber Pinball: also limit access to Windows, Steam and other front-ends.
- Thanks to lechable472-cloud for this feature.
- DOF: a Pinscape (KL25Z) is no longer wrongly reported as missing "directoutputconfig58.ini". Its Pinscape number is set on the board (51 to 66), unrelated to its USB ID: the configtool's directoutputconfig8.ini (LedWiz 8) or any 51 to 66 file works for it.
- Pinball FX, Pinball FX3, Pinball FX Midnight and Future Pinball now play through the speakers chosen in the cabinet's "Sound" step (the playfield one, otherwise the backglass one). These games have no output setting: they play on the Windows default output, which could be a headset or a monitor, so the sound came out of the wrong speakers. Cyber Pinball sets the "Sound" step output as the default output for the length of the game, then gives the previous one back.
- Safeguards: nothing is changed if the wanted output is missing (monitor off, card unplugged) or already the right one; the previous output is not restored if you changed it during the game; if Cyber Pinball stops in the middle of a game, it is restored at the next start. The log states each case ("Son : ...").
- Smoother games when the backglass, ScoreView or topper sit on a display slower than the playfield (for example 60 Hz next to 120 Hz): the patched VPX (patch set 11) gives these windows three image buffers instead of two, and the graphics card no longer waits for the slow display to show the previous frame. On Back to the Future with its PuP-Pack, on the Quality preset, late frames drop from 9% to 1% and the game holds the display refresh rate instead of falling toward 100 frames per second. Image quality and videos are unchanged.

### 0.2.5-essai.4 · 2026-11-28

- New "Button test and names" option (System menu, Cabinet setup): every input of your board (buttons, hats, an encoder's keyboard keys) gets a tile that lights up on each press and counts the presses. A button that stays dark points to a wiring or board problem.
- You can give each button a name, with the mouse or with the cabinet buttons: a ready-made name ("Left flipper", "Right MagnaSave", "Fire (lockbar)"…) or a color or number and a place ("red button, front", "no. 2 button, underneath").
- These names replace "Button 7" everywhere Cyber Pinball mentions a button: settings, explanations, hints and cheat sheets. This option stands apart: it is not in the install wizard, and it does not touch VPinballX.ini.
- Log: a press on a cabinet volume button that changes nothing (no readable audio output, Windows sound unreadable) now leaves a line saying why, instead of staying silent.
- Log: when a Pinball FX, Pinball FX3, Pinball FX Midnight or Future Pinball game ends, one line gives the number of button presses read during the game, per button, including the volume ones, to tell whether the cabinet buttons reach the app during those games.
- VPX settings, Advanced tab: settings that share the same name no longer look like repeated lines. The seven DMD profiles now read "Profile 1 · Dot Tint" … "Profile 7 · Dot Tint", and likewise the anaglyph settings sets, the Desktop / FSS / Cab views and the full-screen sizes.

### 0.2.5-essai.3 · 2026-11-28

- Detailed debug mode: the System section shows the VPX quality preset in use (Auto with the current mode, Performance, Balanced, Quality, Ultra or Custom), as in System menu > My cabinet > VPX > Presets. The compact mode and the strip are unchanged.

### 0.2.5-essai.2 · 2026-11-28

- In-game smoothness on a busy machine, CPU scheduling: Cyber Pinball runs VPX at "above normal" priority (ABOVE_NORMAL_PRIORITY_CLASS) during the game. When other programs use the processor in the background (updates, a browser, another front-end left open), VPX's render thread no longer loses its time slices and stays within the frame budget (8.3 ms at 120 Hz) while the ball is rolling. Measured at 120 Hz with a PuP-Pack and 12 busy background threads: drops to 90 fps go from 75% of play time to 0%. High priority is not used, so it never gets ahead of Windows drivers and services; no Windows or VPX setting is changed.
- Patched VPX, patch set 10 (smoothness readings): every second of play, the VPX log tells what the PuP-Pack videos cost, the logic thread (script, physics, plugins, waiting) and the render thread (GPU time, waiting for the screen), with late frames counted apart. On Back to the Future at 120 Hz, these readings show that the drops come from frames the GPU takes more than 8.3 ms to draw, not from the processor nor the PuP-Pack (video upload: 2% of the render thread's time). Diagnostics only: neither rendering nor videos change.

### 0.2.5-essai.1 · 2026-11-28

- Applications: Netflix, Prime Video, Disney+, YouTube, Twitch and Spotify now show their real icon, sharp at any size and shipped with the software: nothing is fetched online for them, so they also show offline.

## 0.2.4

- Pinball FX Midnight and Surprise table were developed by Emeric (lechable472-cloud): thanks to him. What's new says so.
- Pinball FX Midnight: you can now move through its pause menu with the flippers. In play, the flippers stay Shift only, with no extra arrow (arrows changed the table view and, in menus, switched tabs on every hit). Once you open the menu with Exit or Pause, the left flipper goes up and the right flipper goes down; Start or the plunger confirm, and Exit or Pause close it again.

### 0.2.4-essai.103 · 2026-11-28

- What's new: Pinball FX Midnight is flagged as beta.

### 0.2.4-essai.102 · 2026-11-28

- Quitting a table where VPX hangs while closing (frozen screen, ball sound looping) no longer forces you to restart the cabinet: if VPX does not close within 10 seconds after the game ends, Cyber Pinball closes it, records the game and takes you back to the tables screen, with a note explaining what happened.
- When VPX froze while stopping the PuP-Pack, the note suggests playing the table without its PuP-Pack.

### 0.2.4-essai.101 · 2026-11-28

- Update: the cabinet always finds the most recent published version, whatever the order of GitHub's list. On 27/11/2026, GitHub ranked 0.2.4-essai.100 after essai.74 and no cabinet saw it. The cabinet now reads the lighter list of version tags (about 28 KB instead of 437 KB) and keeps the list of releases only as a fallback. The Cyber Pinball relay forwards the tags too; the private test channel follows the same rule.
- Publishing: when the cabinets do not see the new version, publishing fails instead of only warning. The check also covers the cabinets installed before this fix, which only read the first ten releases of the list.

### 0.2.4-essai.100 · 2026-11-28

- PuP-Packs: VPX no longer stops when a PuP-Pack starts if one of its DMD capture images has a number that is too large. The Avengers (Pro) closed this way on the first DMD frame. The PuP plugin of the patched VPX ("patched Cyber Pinball 9") skips these images and reads the others. If it can read none, the pack plays without its DMD triggers.
- VPX stopping: when VPX stops right after the PuP-Pack starts, Cyber Pinball says so and offers to play the table again without its PuP-Pack (Start), which it then puts aside. "Re-enable the PuP-Pack", in "Game parts", puts it back as it was.
- Reports: when VPX stops without leaving a crash report, the report attaches the Windows event that names the faulting module (for example the PuP plugin), and the stop screen mentions it.

### 0.2.4-essai.99 · 2026-11-27

- Applications: a thin strip in the application's colour runs along the top of the screen while a page is loading, so you can tell whether your click started a page or did nothing.
- The strip goes out as soon as the page has loaded, ignores ads and embedded players, and does not light up for a very short load.
- To know this, Edge opens a debugging pipe reserved for Cyber Pinball (no port, nothing listens on your machine), for applications only; signing in to Google stays free of debugging.
- Pinball FX Midnight: before each game, Cyber Pinball now places the DMD and backglass windows as it does for Pinball FX (Mods\Cabinet\Settings.ini, once "Cabinet Mode" is turned on in the game), puts the game window on the playfield screen and applies the cabinet's rotation.

### 0.2.4-essai.98 · 2026-11-27

- Media proposals: the screen now opens straight away. The VPinMediaDB previews ("Preview on its way…"), the VPForums and VPUniverse results and the file sizes arrive afterwards and fill the screen as they come, instead of everything being awaited before it opens. A slow connection, or the wait VPUniverse imposes, no longer blocks choosing a backglass or a playfield.
- Previews are received six at a time instead of one by one (on a slow connection the wait of each request added up), and a preview already requested is not downloaded twice.
- Pinball FX3: when the playfield opens in windowed mode (title bar, minimise and maximise buttons, frame), Cyber Pinball removes the border and fits the window to the playfield screen. A playfield that is already borderless is left alone.
- Pinball FX3: the DMD is no longer centred in the middle of the FullDMD screen: when the table has a FullDMD media with a frame (the same detection as for VPX), Cyber Pinball places the DMD in that frame.
- Pinball FX, Future Pinball and Applications: the loading screen now tells you how to get back to Cyber Pinball ("To get back to Cyber Pinball: hold Exit for 2 s"), in a pill at the bottom of the screen. An opened application shows the same hint for 10 seconds on its window (1 s hold).

### 0.2.4-essai.97 · 2026-11-27

- Applications: Edge no longer ever offers to translate the page (no more "Translate this page?" bubble getting in the way at the cabinet); translation is turned off on every launch, including the Juke-box sign-in.

### 0.2.4-essai.96 · 2026-11-27

- Framing: Cyber Pinball no longer offers on its own to change a table's framing. The one it already has (taken over from PinUP Popper or another installation, a view set for it, a POV) is no longer questioned by "What's missing to play", and no other framing or community POV is put forward there. To change it, "Point of view" in the table sheet shows each framing on the table and keeps the previous one.
- Table diagnosis: "Fix all" never touches the framing anymore, and a framing finding leads to "Point of view" instead of a one-press fix. Only a table that is really sideways on your cabinet (direction checked) is still offered to be turned the right way.

### 0.2.4-essai.95 · 2026-11-27

- Tables taken over from PinUP Popper: the VPX that played each table is now found correctly (its emulator's folder and launch script, 10.7 or 10.8). Without it, Popper's framing was kept for no table Popper knew, neither when added nor in the catch-up.
- Tables taken over from Popper that the previous catch-up left aside get back, once, their Popper framing, unless you chose one in Cyber Pinball. The previous framing stays in the history: "Point of view" > "Restore the previous framing" puts it back.

### 0.2.4-essai.94 · 2026-11-27

- What's new: a line introduces Pinball FX Midnight (a different Zen Studios game from Pinball FX); "Try it" opens the "Pinball FX Midnight tables" screen.

### 0.2.4-essai.93 · 2026-11-27

- Diagnostic: when a table plays without its music or without its UltraDMD folder, Cyber Pinball now looks for them by itself in your old Visual Pinball (its "Music" and "Tables" folders) and offers to copy them to the table in one tap, replacing nothing. If it cannot find them, "Choose the folder…" copies them from the place you point to, and the text says exactly which name is expected and where it came from.
- Adding a table: a folder that gathers different games (the Tables folder of an old installation, for example) now gives one table per game. Before, all its .vpx files ended up in a single table folder, under the title of one of them.

### 0.2.4-essai.92 · 2026-11-27

- LEDs: with Cyber Pinball's effects, a ROM table now drives your strips on everything that happens in play (ejects, knocker, flashers, ramps, ball served, autoplunger), read from the ROM's solenoids. Before, only the flippers lit up.
- LEDs: the table's sounds (slingshots, bumpers, targets…) always count, even when its script only calls DOF for the flippers; the same event coming from two sources plays only once.
- Window mirror on the phone (Applications, YouTube sign-in): finger scrolling is more responsive. The picture of the result arrives right after a tap or a swipe and stays fast while the page coasts, instead of waiting for the resting pace: you see what your gesture did without having to repeat it.
- Mirror: the finger placed on the window is lifted shortly after its last move, not in the same millisecond, so the page keeps the swipe's momentum.

### 0.2.4-essai.91 · 2026-11-27

- Pinball FX on a cabinet: during the game, the backglass screen shows the table's backglass, displayed by the game itself, like other games. Cyber Pinball gives it the table's backglass image (Table_<number>.png) and turns on its backglass window on your backglass screen. A table without a backglass image keeps Cyber Pinball's, never a file path.
- Pinball FX and Pinball FX Midnight: on the player count choice, your Confirm button now confirms too, and your Back button returns to the table page, like Start and Exit. On a cabinet where Confirm and Back are other buttons (the MagnaSave, for example), only Start confirmed.

### 0.2.4-essai.90 · 2026-11-27

- Tables taken over from PinUP Popper, PinballY or a VPX folder: their original framing is now kept whatever the way they were added (folder, archive, drag and drop), not only from the installation takeover screen.
- Tables taken over before this version get back, once, the framing they had in their original installation, unless you chose one in Cyber Pinball. The previous framing stays in the history: "Point of view" > "Restore the previous framing" puts it back.
- A setting made in game in the VPX menu is now kept in the framing history, and is never replaced.

### 0.2.4-essai.88 · 2026-11-27

- Pinball FX: on a multi-screen cabinet, the game window is now placed on the playfield screen, at its size, during the game. The game ignores the screen and size written in its settings and always opened on the main screen.

### 0.2.4-essai.87 · 2026-11-27

- Remote, application mirror: fixed the swipe that did nothing (neither Facebook nor TikTok): the phone flagged the end of the gesture on every message, so the finger injected on the cabinet was lifted at once and Edge only saw a tap. The gesture is now continuous from the first to the last move. The fallback wheel also closes after the phone goes silent.
- Cabinet journal: every swipe received from the remote leaves a line (finger or wheel, start point, window size, message count, pixels travelled, Windows refusals). No line means the phone sent nothing.

### 0.2.4-essai.86 · 2026-11-27

- Pinball FX3 in cabinet mode: Cyber Pinball now places the DMD and backglass windows on the screens of those roles itself, once the game is launched. Before, they opened wherever the game's settings put them (off-centre DMD, backglass shifted 101 px down and cut off at the bottom, seen on a PinCab). Nothing to do: if the game puts a window back elsewhere despite four tries, the log says so and Cyber Pinball leaves it. Turning cabinet mode on and the orientation still have to be set in the game (its settings are encrypted).
- Pinball FX3, first opening on this PC: the message now says which orientation to enter in the game, from the flipper side of your cabinet, and that Cyber Pinball will move the DMD and the backglass back into place.
- The DMD and LED colors that follow the table on screen are punchier: blue, red, purple and pink no longer come out pastel (lightness adapts to the hue to keep a vivid color). Colors already measured are recomputed once, in the background.
- The DMD and LED colors now follow a game change on the wheel faster: the colors of the whole collection are measured ahead of time, in the background and only when idle (never during a game), starting from the game on screen; they are kept on disk, so they are already known at the next start.
- When scrolling quickly, a table whose color is known shows it after a very short pause instead of the full wait.

### 0.2.4-essai.85 · 2026-11-27

- LEDs: an original table whose script never calls DOF (Agentic) now lights the strips for its slingshots, bumpers, targets, saucers and awards too, based on the sounds it plays, not only for the flippers and the plunger.

### 0.2.4-essai.84 · 2026-11-27

- Pinball FX Midnight (formerly Pinball M) is supported on Steam: Cyber Pinball finds the installation, including in a secondary Steam library, and launches its tables from the wheel. System menu > Tables > Add a table > "Pinball FX Midnight tables" lists a few known tables and "Add by table number" accepts the others; Steam manages access to the tables. Displays and the DMD are set in the game's "Cabinet Support" menu.
- Pinball FX and Pinball FX Midnight: after Play on a table's page, pick 1 to 4 players with the flippers and Start (Exit goes back to the page). Pinball FX also keeps Practice, Pro mode on Williams and Bally tables and its four challenges under "Other modes". The phone, Table surprise and direct launches stay at one player.
- Guest mode: a locked collection alone decides which tables are visible and playable, even when empty; a missing collection shows no table.
- Remote, application mirror: swiping a finger up or down now scrolls a TikTok video (and other sites shown in mobile layout). The cabinet sends Edge a real touch gesture (Windows touch injection) instead of a plain mouse wheel; if Windows refuses it, the wheel stays as a fallback, and ordinary pages scroll as before.
- Remote, application mirror: pinching with two fingers enlarges the image on the phone screen (a magnifier, Edge's own zoom on the cabinet is untouched), centered between the fingers. One finger pans the enlarged frame, a double tap or the round button returns to the normal view, and taps stay exact under the magnifier.
- Remote, application mirror: the zoom of Edge's page on the cabinet is no longer on the pinch (which is now the magnifier) but on two buttons, A+ and A−, at the top left of the image, one step per tap.

### 0.2.4-essai.83 · 2026-11-27

- LEDs: an original table whose script never calls DOF (Agentic) stayed dark during play, even when the cabinet's DOF config had a line for its name: it now uses Cyber Pinball's own effects, with the cabinet buttons.
- LEDs: Cyber Pinball's effects without DOF now play a start animation when the game opens, without waiting for a button or a table event.

### 0.2.4-essai.82 · 2026-11-27


### 0.2.4-essai.81 · 2026-11-27

- Fewer game stops while the antivirus scans a table script: timers described by a text (Guardians of the Galaxy, Game of Thrones…) are compiled only once, and those written as is in the table are compiled all at once while it loads, instead of one scan at every deadline.
- Same for commands a table keeps in a text before running them (Guardians of the Galaxy's `Execute qCmd`, at every scene): the diagnosis spots them ("Script that stops the game at every command it runs") and the copy of the script VPX plays compiles them once. The table is never modified, and a text that depends on the procedure running it is still run as before.
- A script adapted by a previous version of Cyber Pinball is rewritten automatically before the game with the current fixes, instead of being taken for a script from elsewhere.
- When the game stutters, the log also tells whether the table script was having the antivirus scan text at that moment (amsi.dll and vbscript.dll found on the stack).
- Applications: the 200% default zoom now applies to the playfield only, where the text was too small; the backglass stays at 100%. Each application's "Page zoom" setting (100 to 300%) still takes precedence on both screens.
- Remote, mirror: pinching with two fingers on the browser image zooms the page, on the playfield as well as on the backglass (spread to enlarge, pinch to shrink). The zoom is remembered per site in Cyber Pinball's Edge profile.

### 0.2.4-essai.80 · 2026-11-27

- Remote: the volume now also controls the sound of Edge and of the apps opened at the cabinet. It only set the outputs chosen in the "Sound" step (backglass, playfield), while Edge plays on the Windows default output, which can be another one, so the volume bar and Mute did nothing. The volume now follows, by the same amount, the default output and any output where a program is playing.
- Remote: the volume slider now says why the sound does not change (Windows not answering, no audio output, or an output that did not take the setting) instead of staying silent.

### 0.2.4-essai.79 · 2026-11-27

- What's new: searching the System menu and the LED animations each get a schematic illustration that reads well in the timeline thumbnail (the search one was cropped to an empty strip).
- Remote, cabinet browser: the touchpad now reminds you, under its hints, that you can switch to the mirror (the screen icon in the bottom bar); the reminder only shows when the mirror is available.

### 0.2.4-essai.78 · 2026-11-27

- Applications: the cabinet's browser (Edge) now opens every site at 200% zoom, so text is readable on the large playfield screen. New "Page zoom" setting in each application's settings (hold Start for 1 s on its tile): Start steps from 100% to 300% (100, 125, 150, 175, 200, 250, 300), and the choice is remembered per application. The phone mirror is unaffected.

### 0.2.4-essai.77 · 2026-11-27

- Remote, cabinet browser: the Pad / Mirror choice is obvious again, with two icon buttons side by side in the bottom bar (a touchpad, a screen); the one for the mode shown is green, and tapping the pad always goes back to it.

### 0.2.4-essai.76 · 2026-11-27

- A controller button bound to Extra Ball (or the F12 key) no longer stops the game: it opened the `core.vbs` debug helper of ROM tables ("Click YES to Add a ball to the Trough…"), which Cyber Pinball treated as a fatal error. It is now closed with Cancel, with no effect on the table, and a log line tells you what happened. Other table questions stay fatal, and Cyber Pinball never answers Yes or No for you.

### 0.2.4-essai.75 · 2026-11-27

- Remote, cabinet browser: the bottom bar is now icons only (Back, Forward, Keyboard, More, Close), lower, with their name as a tooltip and for screen readers.
- Remote: the Pad / Mirror switch becomes an icon button in the bottom bar, green while the mirror is shown; the row it used to take is gone.
- Remote: single-line header, smaller margins and gaps, and the screen's safe areas are now respected on the left and right too; the pad gains about 50 pixels of height and the mirror about 115.
- Remote: a button in the header hides the bars to give the whole screen to the pad or the mirror, and a handle at the bottom of the screen brings them back.

### 0.2.4-essai.74 · 2026-11-27

- When a game stutters because the antivirus scans the code compiled by the table's script, the log and the report now say so for McAfee (mc-sec-plugin-x64.dll, mfe*), Avast and AVG, Bitdefender, Kaspersky, ESET, Malwarebytes and Sophos, and for any other antivirus registered as an AMSI provider, by name. Before, only Defender was recognised: a stall caused by another antivirus stayed unexplained.
- New "Audio output in VR" setting (System menu > My cabinet > Virtual reality and 3D vision): you choose where the sound comes out when you play in the headset. Automatic (as before: the headset audio output if Windows knows one, otherwise the cabinet), The cabinet (sound always stays on your configuration output), or any Windows audio output. This also covers a headset, such as a Pimax, whose audio device is not recognised: pick it from the list.
- When no headset output is recognised, the log now lists the Windows audio outputs it saw.
- Adding a table with a PuP-Pack that has options: the install now always stops on "Which PuP-Pack option?". The option that matches your screens is preselected, but you have to confirm it instead of letting it slip by unseen.
- Missing media in a PuP-Pack no longer show as problems when the pack otherwise plays: a few missing media stay a "Good to know" note, outside the problems to fix. A warning only appears when at least half of the pack's triggers have no media, or when the music is empty. An empty playlist and the files it should hold are no longer reported twice, and the separator lines some authors put among their triggers ("***MULTIBALL***") are no longer taken for missing media.
- The GitHub release page is no longer rejected when a version's accumulated notes exceed GitHub's limit: it keeps the most recent ones and links to the full changelog for the older ones.
- Android: the "Add to Home screen" tip now says the remote goes full screen on the first tap (Chrome does not open an HTTP page from the local network as a real app, but full screen removes the address bar).
- The mirror's orientation lock is applied again as soon as full screen is granted, including when you bring it back from the ⋮ menu: the page no longer flips when you rotate the phone.
- iPhone: the "Add to Home Screen" tip now mentions iOS 26's "Open as Web App" option, without which the shortcut reopens Safari with its bars. The shortcut that follows the cabinet also opens without bars.
- Notched screens: in landscape, the page and the action sheet keep clear of the notch and the rounded corners.
- Applications: mobile display now follows the screen when you have not chosen: on for the playfield (portrait screen), off for the backglass (wide screen). Netflix, on the backglass, no longer offers to install its app. Your choice in the application's settings still wins, either way.
- Applications: when you open an application's settings by holding Start for one second, the Screen line no longer flips by itself; the settings wait until you let go of Start.
- Applications: the icon of an application whose site only has a small logo (Netflix) no longer changes size on every tile you move over, and the cabinet only looks for it on the Internet once a week (once a day for a site with no icon), instead of at every start.
- The PuP-Pack diagnosis now reports media that a pack names but that are missing: files cited in the triggers or spelled out in the table script, and playlist folders declared by the script (playlistadd) that are missing or empty. One piece of information per pack, with no automatic fix: in play, the plugin simply skips the media (a blank, no crash). Nothing is reported when in doubt (name built by the script, commented-out line, random play, accented name, inactive options).
- Feedback and ideas: a new "In pre-release" status tells that an idea is done and that you can already try it in the pre-release, before the final version; it has its own badge (a flask, outlined in green).
- Hardware DMD: when "ZeDMD: yes" is chosen but the ZeDMD still does not answer VPX, the cabinet now says so (hardware DMD screen, Health, report) and names the usual cause, an old firmware (4.x) that VPX no longer understands, instead of staying silent.
- Hardware DMD: when a serial port does not answer like a ZeDMD, the message now adds that the firmware may be too old and what to do (update the firmware, then choose "ZeDMD: yes").

### 0.2.4-essai.73 · 2026-11-27

- Phone mirror: no text at all in mirror mode (no gesture help, no waiting message: just a pulsing dot before the first image). The page locks to the orientation of the window shown: landscape for the backglass (turn the phone to read it), portrait for a portrait window; the lock is released when going back to the pad. Where the browser refuses the lock (Android outside full screen, iPhone), the image is turned a quarter turn in the portrait page, and upright in the landscape page.
- Applications: new "Mobile display" option (Yes by default) in each application's settings and on its sheet. When Yes, Edge opens with the browser header of an Android phone and the site renders its mobile version; when No, the site shows as on a computer (useful if a site refuses the mobile version).

### 0.2.4-essai.72 · 2026-11-27

- Root Access: the background music and the sound effects follow the volumes set in the wheel (music, interface sounds) and are much louder than before.

### 0.2.4-essai.71 · 2026-11-27

- PuP-Packs: the PuP plugin of the patched VPX ("patched Cyber Pinball 8") now follows the one of the VPX development version. Videos on a PuP screen that is not displayed (DMD, topper) now end on time, the queue moves on, the background music starts, and the pack's sounds no longer overlap. The plugin of released VPX versions kept these videos frozen, so the rest of the pack never came.
- PuP-Packs: like in PinUP Player, a table that declares a playlist again from its script now changes its order and rest time. On Stranger Things 4, callouts and sounds of the same playlist were skipped for 30 seconds.

### 0.2.4-essai.70 · 2026-11-26

- Root Access: a lost ball keeps falling into the floor below at the same speed instead of going back to the plunger; the backglass and DMD now show the game display even when the Jukebox was selected in the wheel; the background music is a little louder.

### 0.2.4-essai.69 · 2026-11-26

- Phone mirror: the help text disappears as soon as the first image arrives (or on the first touch). A landscape window (the backglass) is shown turned a quarter turn to fill the pad area: tilt the phone to read it, the page stays in portrait (orientation lock requested where the browser allows it).
- Touch pad on an Edge application: the cabinet now always follows the largest Edge window (not an Edge bubble that trapped the pointer in a small rectangle at the top of the screen), and the log records the rectangle the pad acts on.

### 0.2.4-essai.68 · 2026-11-26

- PuP-Packs: a name with a leading or trailing space in a .pup file (playlist, video, screen mode, trigger) is now fixed before the game. PinUP Popper ignored those spaces, VPX's PUP plugin does not: the video or trigger never played.
- The sound preview of a card on the tables screen now stops when a game starts, instead of playing on top of the table's music.

### 0.2.4-essai.67 · 2026-11-26

- The secret hidden in the wheel now has its own display: the backglass and DMD no longer show the table's media, its LEDs follow the game like on a pinball table, a quiet background music plays along, and a lost ball drops back one floor instead of ending everything.

### 0.2.4-essai.66 · 2026-11-26

- Applications on the playfield (TikTok in portrait): the phone touch pad now covers the whole screen instead of a strip at the top. Windows still reports the old dimensions right after turning the screen, so Edge was placed in landscape on a screen that had become portrait. The rectangle is now recomputed, and the log reports a badly placed window.

### 0.2.4-essai.65 · 2026-11-26

- Behind the scenes: a fix set aside from a release because it broke a test is picked up again automatically once the rest has changed and its tests pass; after a few tries it stays flagged until someone fixes it.

### 0.2.4-essai.64 · 2026-11-26

- Phone remote: a "Pad" / "Mirror" button for Edge windows (Applications section, Jukebox YouTube sign-in). In "Mirror", you see on your phone the site shown on the cabinet screen: tap an image to click, swipe to scroll, long press to right-click. The touch pad is still the default. Protected videos (Netflix, Prime Video, Disney+) stay black in the mirror.

### 0.2.4-essai.63 · 2026-11-26

- Behind the scenes: prereleases ship more steadily. Each batch of fixes is first tried on its own, and the working version only moves forward when every test passes. If a fix breaks a test, it is set aside with its cause and the others ship without it.
- Behind the scenes: a test run with unreadable output is redone instead of blocking the release, and the tests that re-read the whole code base run on every check.

### 0.2.4-essai.62 · 2026-11-26

- Applications: an application opened on the playfield now shows the right way up for you, even when the playfield image is on its side: Windows turns the screen for as long as the application is open, then puts it back to its orientation when it closes (button, Edge closed or Cyber Pinball quit).

### 0.2.4-essai.61 · 2026-11-26

- VR: Pimax headsets (Pimax OpenXR runtime) now start. If the runtime refuses something, the error is written to the headset log instead of a silent restart loop every 2 seconds.
- If the headset companion stops right after launch before you have put the headset on, Cyber Pinball now waits longer and longer before trying again (up to 5 minutes).

### 0.2.4-essai.60 · 2026-11-26

- Applications: when a site only has a small favicon, its sharing image (og:image) becomes its icon; applications already showing a small favicon look for it the next time the grid opens.
- Flipper LED effect (tables with a poor DOF configuration): the bar no longer stops abruptly. Solid at the base, in the table's colors, it fades into the dark LEDs through dots spaced further and further apart, before the middle of the strip. This fade shows even when the LEDs are set very low during a game, which a brightness gradient cannot do.
- On each flipper hit, a small shot breaks away from the bar and travels slowly toward the back of the playfield. Several hits in a row send several shots one after another.
- A secret now hides in the table wheel. It plays with your cabinet's real buttons, flippers and plunger included, even an analog one. It's up to you to find it.

### 0.2.4-essai.59 · 2026-11-26

- Applications: every site now has its icon in the grid, even when it only offers a small favicon (Netflix, Twitch, a Facebook group) or its home page is heavy (YouTube). A favicon too small to fill its tile sits sharp in the middle of the tile, on the site's color; applications still showing initials get their icon the next time the grid opens.
- Applications: the flippers work like in the Jukebox. A press moves to the previous or next clickable item, which Edge outlines and scrolls into view; held, a flipper rewinds or fast-forwards the video, faster and faster. The MagnaSaves move left and right.
- End of game: you go straight back to the wheel, on the table you just played. The summary (score, record, XP, ranking position) shows in an extra window, instead of a full screen that held you up. The wheel stays whole and visible: on the cabinet, the window sits above the wheel; on desktop, in the playfield frame next to the wheel.
- The window goes away at your first move: a flipper to move to the next table, Exit to close it, or Start to play the same table again right away. Once closed, it never comes back, even if you return to that table right after.
- You can still challenge a player from the game's end card, and send messages from the inbox.

### 0.2.4-essai.58 · 2026-11-26

- "Cyber Pinball LED effects" (Manage the table) now really works: during the game, your LED strips play Cyber Pinball's effects (gradients, comet on launch, the table's colors), just like a table without DOF, instead of staying on DOF. This also applies to ROM tables. Other toys (solenoids, contactors, motors) stay on DOF, and everything goes back exactly as it was at the end of the game or when you turn the option off.

### 0.2.4-essai.57 · 2026-11-26

- New Applications medallion on the wheel, right after the Juke-box: Netflix, YouTube, Twitch, Spotify, your channels, your radio or software in your home (Plex, Home Assistant…) open full screen on the backglass or the playfield, in Microsoft Edge. You sign in to your account the first time and it stays on the cabinet.
- Start on the medallion opens the grid, on the backglass; the playfield shows the chosen application's card, the controls and the phone QR code. Without a backglass, the grid takes the card's place. The flippers pick, Start opens, Start held 1 s or a MagnaSave opens the application's settings, Exit goes back to the wheel.
- While an application is open, the cabinet buttons control it (flippers, MagnaSave, Start, plunger) and Exit held 1 s closes it; the phone acts as a D-pad, touchpad and keyboard to sign in or search for a title. The front-end screen dims after 30 seconds without input.
- Adding an application: a catalog sorted by theme, or an address typed on the phone or a keyboard; the name, color and icon are read from the site. Each application has its settings: screen, name, address, icon fetched again from the site, removal.
- The medallion can be hidden in the wheel settings; your applications stay saved.
- Jukebox: the Edge window used to sign in to YouTube now opens full screen, without a title bar.
- Flipper LED effect (tables with a poor DOF configuration): the bar no longer stops abruptly in the middle of the strip. Bright at the base, in the table's colors, its head fades out smoothly before reaching the middle. The flash rises quickly, then the light softly fades back down.
- Jukebox LEDs: the bar now really rises and falls with the beat, even on a loud, saturated track: the level adjusts itself over a few seconds, frequency band by frequency band, instead of a fixed gain; it falls back softly, the peak stands out, and the treble keeps the top of the strip alive.
- Jukebox LEDs: a colour gradient like the DMD's along the strip (cover colours, otherwise rainbow) instead of a single hue.
- Phone: a speaker button in the top bar adjusts the cabinet sound, in the menu, during a game, in the Jukebox and in apps open on the cabinet. It opens a slider showing the current level: Volume -, Volume + (keep your finger down to go faster) and Mute, just like the cabinet's volume buttons, whose badge shows on the playfield with each press. Your Android's Back button folds the slider away.
- Your phone's volume keys still set its own sound: a web page can't catch them, hence these on-screen buttons.

### 0.2.4-essai.56 · 2026-11-26

- LED effects added by Cyber Pinball (tables with a poor DOF configuration): each kind of event now has its own effect. When a ball is launched, a comet rises along the whole strip, with a white flash at the start and sparkles at the top; it fires right when the ball leaves the plunger lane, manual plunges included. Ball drained: the comet comes back down. Jackpot, multiball and extra ball: white flash, color waves and a shower of sparkles. Bumpers, slingshots and kickers: a flash with a white core. Targets, lanes and spinners: small sparkling waves.
- Gradient colors: each effect blends the table's color with a neighboring hue (yellow and orange, green and yellow-green, blue and cyan), for more depth.
- Flipper effect now visible: the small bar at the bottom of the strip is now in full color, with a gradient. It used to be too dark to show on a strip with low brightness. It stays small and never goes beyond half of the strip.
- LEDs: during the Jukebox, addressable LED strips follow the music: bass rises from the bottom of the strip (in the strip's real direction, whatever the wiring), mids light the middle and treble the top, in the colours of the track's cover (Cyber Pinball green when there is none). Without sound they go back to the mood lighting; the set maximum brightness is never exceeded, and as soon as a game is being prepared the port is handed back to DOF.
- LEDs: a "Jukebox: the LEDs follow the music" setting (on by default) in "LED animations" turns it on or off; the strips then keep the usual mood lighting.
- Night mode: its settings are in System menu > My cabinet > "Cabinet setup" > "Night mode" (the line after sound).
- Night mode: the dark veil on the screens now also applies in the wheel and menus (it only appeared in attract mode), never during a game.
- Night mode: an optional interface button turns it on or off with one press, in the front-end as well as during a game; it is recorded in the "Interface buttons" step, in addition to the advanced button of the game buttons.
- Buttons: the icons are swapped, the gamepad for "Game buttons" and the arcade button for "Interface buttons".
- New per-table option, in "Manage the table": "Cyber Pinball LED effects". When on, your LED strips follow Cyber Pinball's effects instead of the table's DOF config (handy when a community config lights everything in a single color). Other toys (solenoids, contactors, lamps) keep their config. The choice applies from the next game and can be turned off at any time, going back exactly to how things were.
- Surprise table: in Manage the table, the setting is now called "Surprise table" and says what it does: "Can be drawn" or "Never drawn", instead of "In the draw: yes / no".

### 0.2.4-essai.55 · 2026-11-26

- LED effects added by Cyber Pinball (tables with a poor DOF configuration): no more endless blinking. Each effect stops by itself in less than a second, even when the event stays on. Before, The Matrix blinked all the time while idle, and Space Cadet or City Hunter as long as a flipper was held up. General illumination and motors no longer light the strips: at rest, they stay calm.
- Flipper effect on the LED strips: very light. A small bar in the table's colors starts at the bottom of the strip and rises a little, never beyond half of the strip.
- LEDs: the in-game effects intensity now also applies to ROM tables and to original tables whose strips are driven by DOF. At 10 %, the strips stay barely visible, whatever the table's DOF config.

### 0.2.4-essai.54 · 2026-11-26

- Credit 1 is now optional: a cabinet only needs one coin slot, Credit 1 or Credit 2 to 4 (advanced buttons). Without a key, Credit 1 is no longer active in VPX, and VPX's in-game menu, the help and "Cancel changes" follow the first coin button set.
- Buttons: "Undo the last key" on the summary and during the capture, with the flippers or the mouse. Each key set, skipped or reset to default is undone one at a time, the key taken from another button goes back to it, and the screen says what was undone, without leaving the step.
- Opening the wizard from the menu: the screen now says "Opening the wizard…" right away instead of staying unchanged while the wizard starts; the opening time is written in the log, with a warning above 4 s.
- Surprise table: any collection, personal or automatic (Favourites, Pinball FX, a manufacturer, a decade…), can be left out of the "All tables" draw: System menu > Tables > Collections > Exclude from the draw…, then Start on the collection. In the list of collections, a collection left out shows "not in the draw". Drawing from that collection itself remains possible.

### 0.2.4-essai.53 · 2026-11-26

- Surprise table: every playable table in the displayed collection now takes part in the draw, with nothing to confirm table by table; updating the table or VPX no longer removes it.
- To leave a table out: its sheet, Manage the table > In the draw: no. To leave a whole personal collection out of the "All tables" draw: System menu > Tables > Collections > Manage my collections > the collection > Exclude from the All tables draw. Drawing from that collection itself remains possible.
- Pinball FX tables take part in the draw whatever store the game comes from (Steam, Epic…), and Pinball FX3 tables too, just like with Start.
- Guest mode: the draw uses the imposed collection, minus excluded tables.
- The wheel no longer moves during the gesture: while both flippers are held, their repeats are ignored.

### 0.2.4-essai.52 · 2026-11-26

- Night mode: an optional button toggles it with one press, in the front-end as well as during a game. It is recorded with the other buttons, in the collapsed "Advanced buttons" section of the summary (System menu > My cabinet > "Cabinet setup" > Buttons); empty by default.
- Night mode: a direct entry in System menu > My cabinet > "Night mode" opens its settings (screens, sound, LEDs, toys, schedule), without going through "Sound and attract mode".

### 0.2.4-essai.51 · 2026-11-26

- LED effects: ROM-less tables that have their own Sub DOF in the script (Stranger Things, for example) now light the LEDs. Before, their DOF calls did not go through controller.vbs and had no effect. Cyber Pinball's .vbs hooks the listener into the table's Sub DOF without moving any line. The game log says when the script's DOF calls reach no listener.
- LED effects of original tables that have a DOF configuration: Cyber Pinball counts the DOF calls the table script really sends. If the configuration follows less than half of those calls on the LED strips (another version of the script, effects meant for toys only), it is completed on every strip: the most frequent events take the table's colors, the rarer ones varied colors. The original configuration's effects stay as they are. Seen on JP's Space Cadet (no effect), The Matrix and City Hunter (weak effects, on one strip only).
- After every game whose score is known, the end screen opens, even for a first score, a game quit midway or a game without a record: your score, your place in the ranking and the next player to beat. On a table without an online ranking (original table), the screen shows the table's scoreboard, with your game highlighted.
- The log says why a table is not tracked live: no memory map for its ROM (original table), map not downloaded yet, or VPX inspector missing.
- Future Pinball: Cyber Pinball no longer asks you to install PinUP Player or PinUP Popper. "PinEvent" tables play with Future Pinball's DMD and sounds, with nothing more to install.
- LEDs: the opening animation now matches the screen: a green beam starts at the bottom of the playfield, on the flipper side, rises to the middle, then bursts into a green wave spreading up and down.
- LEDs: rising effects (opening, wheel sweeps, table effects) now start at the bottom whichever end of the strip is wired first: the direction comes from each strip's declared layout.
- Stutter report (3D vision): the thread that records where VPX was during a stutter now runs at top priority; on a busy machine it was itself delayed and missed the moment to record.
- Stutter report: the search for VPX's threads (slow on a busy machine) runs on a thread of its own; done by the report's thread, it blinded it, and a stutter that started during the search was not recorded at all. The report's test bench waits for the first search before causing its stalls.
- First-launch wizard: automated tests wait until the screen has shown each step before pressing a button, and the button timeout can be set for tests; a test no longer depends on the machine's speed. Keys and buttons replayed by these tests are released right after being pressed; on a busy machine the release came several seconds later and the press counted as a hold, which opened "Quit without saving?". Before concluding that a button is held, the wizard reads the joysticks again: a button released while the computer was busy is no longer taken for a held one.
- Built-in browser: a page that asks for the camera or microphone is refused at once, and the refusal is logged; it waited more than 30 s for the answer on a busy machine, while Chromium started its device services.
- Phone remote: an entry tapped just as a detail of the screen changes (a progress, a note) now does what it says; the cabinet ignored it, the screen having changed version in the meantime. A tap on a screen that really changed is still ignored.
- Checks: six test files that sometimes failed on a busy machine (table colour, frame pacing, real keyboard, update, robust input, phone remote) now pass 20 times in a row (under load, except the phone remote, tried on an ordinary machine); the tests' fake phone answers the cabinet's pings like a real one, and the table colour is tested on a simulated clock.

### 0.2.4-essai.50 · 2026-11-26

- LEDs: the animations' maximum brightness (menus, wheel, opening) and the in-game effects intensity for tables without a ROM can be set in steps of 10, from 0% (off) to 100%; each choice shows on the strips right away.
- LEDs: the percentages now follow perceived brightness: 50% looks half as bright as 100%, 10% is barely lit, and the colour holds all the way down without visible steps. An existing setting keeps the same light (30% becomes 60%, for example).

### 0.2.4-essai.49 · 2026-11-26

- Surprise table (beta, contributed by lechable472-cloud): on the wheel, hold both flippers for 1.5 seconds to draw a random table from the active collection, with a logo lottery on the playfield; the game starts when you release both flippers. Exit or a MagnaSave cancels.
- Only tables you have allowed take part in the draw: table sheet, Manage table > Surprise table. Guest mode only draws tables marked family-friendly.
- During a game, joystick buttons no longer go to the front-end, so it no longer takes the foreground back from VPX.

### 0.2.4-essai.48 · 2026-11-26

- LEDs: a table is no longer treated as a ROM table just because its script calls VPinMAME; it needs its ROM name and the ROM file on the cabinet. Original tables that copy that code without a ROM (Stranger Things, for example) get their no-ROM effects back instead of dark LEDs.
- LEDs: during the game, Cyber Pinball checks the VPX log to confirm that PinMAME really started. If not, the game switches to the no-ROM effects; conversely, a table that starts PinMAME hands the LEDs back to DOF. The finding is remembered for the table until its file changes.
- LEDs (original tables relayed to DOF: The Matrix, City Hunter, JP's Space Cadet…): the script's DOF pulses, which are nearly all of their effects, finally reach DOF. They were lost, hence nearly silent LEDs.
- LEDs: if the DOF relay of an original table fails to start or stops during the game, the no-ROM effects take over (when enabled).
- Log: summary of each game relayed to DOF (events received, including pulses), and LED mode changes during the game.

### 0.2.4-essai.47 · 2026-11-26

- Live score tracking: when a game starts, some tables still show the previous game's score for a moment. That score is no longer counted as an abandoned game: no more duplicates on the cabinet's board or in the rankings. Duplicates already kept by previous pre-releases are removed.

### 0.2.4-essai.46 · 2026-11-26

- The slow automatic checks before each prerelease are faster: the longest test (the walk through the loaded cabinet's screens, up to 167 s) is split into four parts that run at the same time (about fifty seconds each), and the same screens are still visited and timed. The test cabinet it builds is no longer wiped by another check started at the same time, which made it take longer than it should.
- The screen layout tests (one language per file), the Shift and Ctrl key capture tests (one test per file) and the chained network games test (shorter countdown and resend delays for the test only, never on the cabinet) no longer make each other wait.
- Every slow check now writes the duration of each test file, and warns about any file over 90 s, which alone delays the whole suite; a test rule fixes it.
- NVIDIA 3D Vision glasses: reading the driver at launch no longer freezes Cyber Pinball for about 5 s before its first windows; it now runs during startup, and stereoscopic 3D is still turned off before the front-end shows.
- NVIDIA 3D Vision glasses: the cabinet Health check and launching a game in 3D no longer freeze the front-end for a few seconds to read the driver.
- Launching Cyber Pinball a second time while it is open no longer turns off stereoscopic 3D during a game in 3D.
- The log reports any call that would still block startup before the first windows.

### 0.2.4-essai.45 · 2026-11-26

- VPX no longer freezes for a few seconds mid-game when Windows keeps bringing the taskbar back (Copilot, the Start menu or a notification in front): Cyber Pinball no longer hides it again in bursts, it leaves it for a moment, and the log says which program was in front. These bursts also knocked the backglass out of full screen, as if the screens were being detected again.

### 0.2.4-essai.44 · 2026-11-25

- After a light update, Cyber Pinball froze for about a minute at every launch: the old version, still held by the Start relaunch watcher, was removed while blocking the whole front-end. It is now removed without blocking anything, the watcher left on the old version is stopped and restarted from the new one, and it is no longer restarted during an update.
- A delayed launch no longer logs the error "app.getSystemLocale() can only be called after app is ready".
- Installation tests no longer suffer from a cluttered temporary folder: each test process now has its own folder, emptied on exit, instead of leaving hundreds of thousands of folders in the Windows temporary folder.
- The checks now time each fast test file (`tmp/durees-tests-rapides.json`) and warn, with its name and duration, about any file over 60 s, which would on its own set the length of the whole suite.

### 0.2.4-essai.43 · 2026-11-25

- Prereleases come out faster: code that was already checked is no longer tested twice, it is compiled only once per release, and the next changes are prepared while the current prerelease is being uploaded. You get fixes sooner, with the same checks as before.

### 0.2.4-essai.42 · 2026-11-25

- LEDs (ROM tables): a table that had never been read was treated as a table without a ROM; the game then took the LED port for the no-ROM effects, and DOF could not open it (no ROM effects, bumpers not detected). The table's script is now read once from the table file, without launching VPX; a PinMAME table stays a ROM table even when its ROM name is not found.
- LEDs (tables without a ROM): the strips are off between events; no more permanent background glow, and a held flipper no longer keeps the bottom lit.
- LEDs (tables without a ROM): in-game effect brightness no longer goes above the maximum brightness set for LED animations.
- LEDs: strip colours blend the dominant colours of the backglass and the playfield (up to four); the wheel is only used as a last resort. The table colour in the menu follows the same order: backglass, playfield, then wheel.
- Log: each game's LED mode (VPX DOF with its ROM, or no-ROM effects with their colours and brightness), and at the end of a no-ROM game, a summary of the events received and the share of time the strips were lit.

### 0.2.4-essai.41 · 2026-11-25

- End-of-game card: when a solo game ends on a table whose score is read live, a card appears over the playfield, without leaving VPX or taking focus from it. It shows your score (and "Your best!" when you beat your record), your country's top 3, your own place on a 4th line if you are not in it, then your world rank.
- Left flipper: challenge a player on this table. Right flipper: continue, the card closes and you are back in the game. The card waits until you have finished entering your initials, and closes by itself if you start a new game.
- Without a ranking (guest mode, sharing turned off, trial VPX…), the card shows your score and says why the ranking is missing.

### 0.2.4-essai.40 · 2026-11-25

- LEDs (ROM tables): a ROM whose DOF configuration animates almost nothing on the strips gets fallback effects that react to the game (the ROM's coils, switches and lamps: flippers, slingshots, bumpers, flashers…), written separately into the DOF configuration. Only reacting effects count: a configuration that only lights the strips steadily (general illumination) is completed; a rich configuration is never touched.
- LEDs (tables without a ROM): each event's role is read from the table's script (flipper, slingshot, bumper, plunger, ball drain, target, ramp, spinner, jackpot, multiball, extra ball, tilt, game start and end…), and each has its own effect: on every flip, a sweep rising from the bottom on the flipper's side; on ball launch, a comet climbing the shooter lane; ball drain in red; big moments with the new effect library.
- LEDs (tables without a ROM): what happens often (flips, slingshots, bumpers, launch, targets) stays in the table's colours, the same as the wheel and the DMD; contrasting colours are kept for rare moments (jackpot, extra ball, multiball, tilt, game start and end).
- LEDs (tables without a ROM): the cabinet buttons (flippers, plunger, start) and the analog plunger also trigger their effect.
- Future Pinball on a cabinet without a keyboard: during a game, press both MagnaSave buttons together to open the BAM menu and adjust the table's view with the cabinet buttons. The flippers change the value, the MagnaSave buttons pick the line, Start confirms, Exit closes the menu (the game goes on).
- BAM saves the table's view by itself and reloads it at the next launch. The opening key is read from BAM's bam.cfg file (Menu); without a readable setting, the manual's key is used. With the menu closed, your buttons behave as before.
- This covers joystick buttons (Pinscape, encoder in gamepad mode): a cabinet whose MagnaSave buttons are keyboard keys keeps BAM's menu on its keyboard. The help appears at the top of the Future Pinball tables screen.
- LEDs: at the wheel, the animations now use the table's colours (the dominant one, then the next ones), in every style.
- LEDs: new "Medley" style, the default: in the menus and at rest, the effects follow one another (comets, beams, waves, sparkles, rainbows…) in the table's colours, a different one at each screen change. A style you already chose stays yours.
- LEDs: when Cyber Pinball opens, the strips play their own animation, timed with the screens' one and in the brand colours (power-up, rising ball, flash at ignition, sweep, sheen), then blend into the menu mood.
- Night mode: to play without disturbing anyone, the cabinet lowers what you choose in one go, line by line: black veil over the front-end screens, sound (a percentage of the Windows volume, 0% for muted), LED brightness or LEDs off, toys off (solenoids, shaker…). Settings: System menu > Tables > “Sound and attract mode” > Night mode; the previous volume comes back when you turn it off, except for an output you adjusted with the buttons in the meantime.
- Night mode turns on from the settings or, optionally, during the cabinet hours' night (optional link); turned off during the night, the hours do not turn it back on before the next night.
- During a game, toys and LEDs follow too, through a Cabinet.xml variant put in place for the game's duration (restore journal: a crash is repaired at the next start). Only when the DOF configuration is the one written by Cyber Pinball; a hand-made configuration is never touched, and the settings screen says why the option has no effect.

### 0.2.4-essai.39 · 2026-11-25

- Advanced buttons: in the "Buttons" step (wizard and the cabinet buttons settings), a collapsed section at the bottom of the list lets you assign Credit 2, 3 and 4 (other coin slots), Fire (the lockbar), Show rules and Debug mode (VPX display statistics). All are optional and empty by default; the wizard does not ask for them one by one.
- Windows desktop: the button screen now says that the same joystick button brings Cyber Pinball back, and that with a keyboard key you need Ctrl+Shift+D or the taskbar.
- Scores: each game's score is now read while you play, not only when VPX closes. A table session with several games keeps every one of them on the scoreboard, each with its time.
- Scores: a game left midway (on ball 2, for instance) keeps its last score and counts like any other: the cabinet scoreboard, rankings, challenges and level. It is no longer set aside because it was not finished.
- The reading goes through VPX's inspector, as for games with friends, without copying or changing your table; it needs the VPX firewall rule (System menu > Community > Community settings > Sharing and network). Without it, the score is read as before, when VPX closes.

### 0.2.4-essai.38 · 2026-11-25

- LEDs: a much richer effect library prepares the next animations (33 looping effects in 12 families: breathing, waves, gradients, comets with trails, beams rising or falling, light packets crossing each other, twinkling, sparks, slow rainbows, fire, aurora, chasers; and 11 one-shot effects for game events).
- LEDs: each table's colour is now measured as several dominant colours of its artwork (up to four), and an all-green table keeps green LEDs; each table's first measure is redone once.

### 0.2.4-essai.36 · 2026-11-25

- NVIDIA 3D Vision glasses: a game launched in 3D that plays flat now says so on screen, over the game, with the reason ("3D Fix Manager is blocking 3D: close it" when it is open). Cyber Pinball tries to turn 3D on again for each game: closing 3D Fix Manager is enough, no need to restart Cyber Pinball.
- DOF now works on original tables (without a ROM) that your DOF config knows, such as Space Cadet, Stranger Things, Matrix or City Hunter. VPX 10.8's DOF plugin only starts with a ROM, so these tables stayed dark even though the config had their line. Cyber Pinball now runs VPX's libdof separately during the game, with the table's B2S name, and passes it the script's events: every configtool effect, on all your hardware (Pinscape, LedWiz, LED strips…). On by default; the "DOF for original tables" switch in "LEDs and feedback (DOF)" turns it off. Tables with a ROM are unchanged.
- Future Pinball: when a game starts, the log now says which sound output the game plays on (Future Pinball has no output choice: it follows the Windows default output), its level, and whether it is muted or at 0%. When the cabinet's "Sound" step targets another output, the log says so too.
- Future Pinball: taking over an existing installation now also takes over the BAM views (each table's tuned camera). A view that BAM had created by default and nobody had tuned is replaced, keeping the old one next to it; a view you saved is never overwritten. At launch, the log says which view will be read and flags those of an older installation that were not taken over.
- Future Pinball: before the game, Cyber Pinball reads the libraries (.fpl) the table cites and spots those missing from the game (for example Ghostbusters' sounds, shipped in a second archive). A library the older installation still had is put back without overwriting anything; otherwise the log says so, names the received archive that may hold it and reminds you to use "Add a table" on it.
- Future Pinball: the log also says how the table will be framed (game resolution and mode, table rotation, arcade mode and camera, playfield screen and flipper side) and flags what does not go together: a resolution that does not fill the screen, the game in a window, arcade mode off, a tall table not rotated on a wide screen. Nothing is changed.
- Analog plunger: the wizard's test no longer shows the spring's rebound strength instead of the release strength (pulled all the way, it read 20 to 30 %). The log notes each shot and each rebound that was ignored.
- LED animations outside games: in the menus and at the table wheel, your addressable LED strips show a soft mood (breathing, slow gradient, twinkle, wave or embers), in the colours of the chosen table (tint already measured) or in a fixed colour. Each change of table starts a sweep in the direction of the scroll, and opening a table sheet a pulse.
- They go quiet as soon as a game is being prepared (the port is handed back to DOF, as before) and come back afterwards. Nothing runs without a described strip, with the animations off, or on a board that carries its own strips; 25 frames per second at most.
- Settings in System menu › My cabinet › DMD and LED › LED and feedback (DOF) › LED animations: on or off, style (5), maximum brightness (40% to begin with, never exceeded), speed, the table's colours or a fixed colour, turn-off after inactivity (30 minutes to begin with). The strip test keeps priority over the animations.
- LEDs during a game on a table without a ROM: new "LED effects for tables without a ROM" switch in "LEDs and feedback (DOF)", off by default, with an adjustable intensity (30, 50, 70 or 100%). When on, it lights the left or right strip while a flipper is held and flashes orange on a slingshot hit, even for a table with no ROM and no entry in the DOF config. To do this, Cyber Pinball adds a short listener to VPX's `scripts/controller.vbs` (the original copy is kept next to it, `controller.vbs.cyberpinball-avant`). The listener does nothing outside games launched by Cyber Pinball, cannot make the script fail, and tables with a ROM keep DOF as before. The strips are turned off and the port is released at the end of the game.
- LED and feedback (DOF): each addressable LED strip can now be tested from the configuration screen ("Test this strip"), without launching a table. Red, green, blue, white, chaser (direction and length), start and end of the strip, colour order, matrix wiring, brightness, a ruler to count the LEDs, rainbow and "Turn everything off". "If you see…" finds the colour order (GRB, RGB…) from what you see, and applies it. Teensy, Wemos D1 (serial port) and Art-Net / WLED (network) are driven directly; DudesCab and Pinscape Pico are described in their board's own tool and only DOF drives them.
- The LED serial port is handed back to DOF as soon as a game is being prepared (any table, any game): the LEDs go dark, the port is closed and only reopens when you are back. A port in use by another program, a missing port, or a board that does not answer gives a message that says what to do.

### 0.2.4-essai.35 · 2026-11-25

- NVIDIA 3D Vision glasses: Cyber Pinball no longer freezes on the first frame of its opening when the NVIDIA driver's 3D is turned on (NVIDIA Control Panel or "Enable 3D" in 3D Fix Manager). It turns it off at launch, before opening its windows, and turns it back on for each game in 3D. If a program turns it back on right away, this is written to the incident log with the steps to fix it.

### 0.2.4-essai.34 · 2026-11-25

- NVIDIA 3D Vision glasses: a 4K playfield is no longer reported as out of the emitter's reach; only a mode below 100 Hz is reported, with the steps to follow.

### 0.2.4-essai.33 · 2026-11-25

- DMD screen: the chosen type (DMD only or FullDMD) is never recomputed from the shape of its area anymore. A DMD placed freely at 1280x481 on a 1280x720 screen stayed a DMD up to 480 lines, then switched to FullDMD: it now stays a DMD, whatever size its area gets in the setup wizard or in Screen layout.
- Setup wizard: a DMD placed freely on part of a screen, with no known type, now asks "FullDMD or DMD only?" for that spot, instead of guessing it down to the pixel.
- Cabinet setup > DMD screen: "It's a DMD only" keeps the area placed by hand instead of replacing it with a 4:1 strip; an area alone on a wide screen with no chosen type is flagged "To check" whatever its shape.

### 0.2.4-essai.32 · 2026-11-25

- NVIDIA 3D Vision glasses: the playfield display is found by its name, the way VPX 10.8.1 looks for it; a playfield set to a named display is no longer marked "Not checked". An emitter that is plugged in but whose driver does not start is reported, with the steps to fix it.

### 0.2.4-essai.31 · 2026-11-25

- NVIDIA 3D Vision glasses (beta): Cyber Pinball turns the driver's stereoscopic 3D on itself before each 3D game and off afterwards; there is no need to tick it in the NVIDIA Control Panel anymore.
- Every other game (flat, in the headset, with another VPX) starts with the driver's 3D turned off: when on, it made table elements disappear.
- The 3D state is read afresh at each check: Cyber Pinball no longer thinks 3D is off when it was turned on after it started.
- When 3D Fix Manager, while open, keeps Cyber Pinball from turning 3D on ("Enable 3D" button), the 3D glasses screen says so and explains what to do.
- A playfield whose mode is beyond what the 3D Vision emitter can sync (about 2560x1440 at 120 Hz, and 100 Hz or more) is reported, instead of 3D that never starts.

### 0.2.4-essai.30 · 2026-11-24

- NVIDIA 3D Vision shutter glasses (beta): in System menu > My cabinet > Virtual reality and 3D vision > 3D glasses, the "Glasses" choice switches from colour filter glasses to shutter glasses. Each eye sees the table at full resolution, the backglass and the DMD stay flat. You need a GeForce card, NVIDIA driver 452.06 or older with 3D turned on, the emitter, and the playfield as the main display.
- The screen checks each of these points (driver and version, 3D turned on, emitter plugged in, main display, VPX version) and gives the steps for what is missing; the cabinet health shows it too. While something is missing, games are played flat; what could not be checked is shown, and the game tries 3D anyway. After each game, the screen says whether 3D turned on.
- Patched VPX, series 7: NVIDIA 3D Vision direct mode (Direct3D 11, exclusive fullscreen on the playfield, each eye presented to the driver). If it fails, the game goes on with both views side by side, and the VPX log says why.
- No more false "PinUP Popper is open" alert after a Future Pinball "PinEvent" table: the PuP-Pack player (PinUP Player) it starts is no longer mistaken for Popper, and it closes with the game.
- Future Pinball tables: a "PuP-Packs" line explains that "PinEvent" tables play their videos (backglass, DMD, topper) through PinUP Player, installed with PinUP Popper, without Popper having to be open. It says whether it is on the PC and where PuP-Packs go; installing Future Pinball and adding a PinEvent table remind you when it is missing.

### 0.2.4-essai.29 · 2026-11-24

- New "Automatic update at launch" checkbox in System menu > Help and info > Cyber Pinball update, checked by default: at startup, a newer version downloads and installs itself (never during a game, and no new attempt if the previous one failed). "Cancel" during the download postpones it; unchecking the box goes back to the red dot only.

### 0.2.4-essai.28 · 2026-11-24

- Point of view previews: what VPX renders as pure black around the table (bands, margins) is painted with a bluish striped pattern, to show where the table edges really begin; the clear outline around the card is kept. Previews are rendered once more with this background.
- Point of view previews: choosing a framing no longer restarts VPX for the other cards. Under an automatic framing, the view left in the .ini (saved custom view, imported POV) no longer counts in the cache key, since VPX recomputes it.
- Point of view: new trial preset (beta), "Low eye, wider table", for one table only: the characteristics of a view tuned by hand on a cabinet (lower eye, lowered glass to see the back of the cabinet, table enlarged in width and a little in height, raised). It is a starting point to adjust in the VPX menu; the preview shows the result on the table.

### 0.2.4-essai.27 · 2026-11-24

- Community: on the suggested-player cards, the name is no longer squeezed out and its level no longer overlaps the buttons; "View profile" and "Add friend" now sit on their own row below the text.
- The "+25 XP" on buttons stays readable on the cabinet (same size as the button).

### 0.2.4-essai.26 · 2026-11-24

- Table point of view: the "corners as close as possible" framing now comes in two variants, "tilted screen" (the back of the playfield is slightly cut to keep the table corners in the screen corners) and "flat screen", each with its own VPX-rendered preview; the eye is the one tuned by hand on Monster Bash (the maximum of VPX's slider), the old setting went beyond the range VPX can set.
- Point of view previews are no longer rendered again when a configuration is chosen: their cache key follows the framing actually applied, not the text of the .ini.
- Point of view previews have a clear outline around the image, to show where the table edges begin in a very dark render.

### 0.2.4-essai.25 · 2026-11-24

- VPX menu during a game: the buttons now follow Cyber Pinball's own navigation. The flippers change line (left: previous, right: next); the MagnaSave buttons adjust, confirm or cancel (left: decrease or cancel, right: increase or confirm). It used to be the other way round: the flippers confirmed and went back, the MagnaSave buttons changed line.
- On a cabinet without MagnaSave buttons, the flippers keep adjusting (VPX then has no other button to increase or confirm).
- The in-game display adjustment reminder ("Changer de ligne", "Régler, valider ou annuler") shows the right buttons; VPX's keys are rewritten by themselves at the next launch.

### 0.2.4-essai.24 · 2026-11-24

- Light update fixed: when Cyber Pinball had been relaunched by a long press on Start, the update closed the application without installing anything or relaunching it, and left the screens upside down. Stopping the Start relaunch watcher no longer touches the application that asks for it, nor the installer and the deployment.
- At startup, an update interrupted this way is flagged in the log ("Mise à jour interrompue"), and the screens get their original orientation back.

### 0.2.4-essai.23 · 2026-11-24

- Future Pinball: before downloading, Cyber Pinball checks that 300 MB are free on its disk and says so clearly if not. If extraction fails on your PC (antivirus, permissions, disk), an "Install by hand" screen guides you: open the author's installer, already downloaded and verified, read and accept its agreement, then "I'm done: check" finds Future Pinball wherever you installed it.
- Search the System menu: type a letter (on-screen keyboard, real keyboard or phone), and the matching settings, sections and keywords show up with each letter; a result opens its screen with the cursor on the setting. Also in Help and info › Search.
- The back button of a screen opened after typing on the on-screen keyboard leads to the screen before the typing, no longer to the keyboard.

### 0.2.4-essai.22 · 2026-11-24

- A table's point of view: "Find a POV online…" next to "Import a POV…". It opens the same search as the other game parts: the POVs the table database knows, those on VPUniverse and VPForums, those already in Downloads, and "Search the web…" for the rest. The POV you pick is filed with the table. A source that has nothing for this game says so ("VPForums: nothing found for Point of view (POV)") instead of leaving you to wonder whether it was asked. Picking a file from your hard drive is still offered.

### 0.2.4-essai.21 · 2026-11-24

- Future Pinball: installing it from Cyber Pinball did not work (the author's installer stops at its licence page, even in silent mode). It is no longer run: Cyber Pinball downloads the file from the author of BAM, checks its fingerprint, shows you both licences in full (Future Pinball's and BAM's) and only extracts the files once you accept, your acceptance being kept next to the game. Extraction uses innoextract, a small free tool also downloaded on demand, with no administrator prompt; files are placed unmodified, and the tables, libraries, music and scripts you already have are never overwritten.
- Future Pinball: this installation has no uninstaller, no shortcuts and no .fpt file association: Cyber Pinball launches the tables itself, and deleting the Future Pinball folder inside Cyber Pinball removes everything. The prompt screen says so before the download.

### 0.2.4-essai.20 · 2026-11-24

- Choosing a table's framing: while VPX prepares the preview, the thumbnail shows "VPX is rendering…" with an animated loader, instead of a plain "Rendered by VPX…" that looked like a title. The other "Preview on its way…" tiles (game images, media proposals) get the same loader.
- A table's point of view: the view you set in the VPX menu is kept when a style, an imported POV or the original framing replaces it, and stays offered as "My custom view" so you can go back to it without losing it.
- Table framing: the three formats are renamed to say what they do: "Full frame, bottom cropped", "Whole table, side bands" and "Full frame, table widened".
- A table's point of view (beta): a "Full frame, corners as close as possible" trial brings the playfield corners closer to the screen corners (stretch up to 50% and a raised eye). It is offered for a single table only, never for the cabinet, and the result depends on the table: compare the previews. The raised eye is removed as soon as another framing takes the table back.

### 0.2.4-essai.19 · 2026-11-24

- Debug mode: "Windows desktop" (Ctrl+Shift+D) works again while debug mode is on; its window steps aside on the desktop instead of immediately bringing the front-end back.

### 0.2.4-essai.18 · 2026-11-24

- Future Pinball: the playfield and the backglass go back to the right cabinet screens. The game remembers the Windows name of a screen ("\\.\DISPLAY2"), which Windows sometimes renumbers: the playfield could open on the DMD screen, screens were rearranged (backglass briefly skewed) and the playfield kept a still image during the game. Cyber Pinball now sets these two screens from your cabinet before every game.
- Future Pinball: Cyber Pinball can now download and install it for you, together with BAM, in its own folder. System menu > Tables > Add a table > "Future Pinball tables" > "Install Future Pinball and BAM…": the screen tells what is downloaded, from where and to where, checks the file's fingerprint, then installs it without a window (Windows asks for your permission). Nothing ships with Cyber Pinball: the authors say nothing about redistribution, so you download from them, with your approval.
- Future Pinball: if the game is already installed elsewhere (C:\vPinball\FuturePinball, C:\Games…), it is still detected and used as is, and nothing is moved. The "Future Pinball tables" screen and adding a table tell which folder is used and why. You can also take over the tables, libraries, music and scripts of the old installation into the Cyber Pinball one: the list, size and destination are shown before the copy, nothing is overwritten, the old installation stays untouched.

### 0.2.4-essai.17 · 2026-11-24

- With debug mode on, Cyber Pinball no longer stops at startup on "A JavaScript error occurred in the main process": its first measurement waits for startup to finish, and a failed measurement is logged without interrupting the front-end.

### 0.2.4-essai.16 · 2026-11-23

- Challenges: the Arena tab finally has its "Lancer un défi" (Start a challenge) button: it opens the choice of the table, then of the player, instead of explaining a path through the table sheets; with no game played yet it is greyed out with its reason.
- Sharing off: "Régler le partage" (Set up sharing) opens on the spot from the Challenges tab, the Community and my profile, no long path through the settings to follow.
- Players to discover: each suggestion offers "Voir le profil" (View profile) before "Ajouter en ami" (Add as friend); the profile button is also called "Ajouter en ami".
- My profile tells the truth about its state: "Partage désactivé" (Sharing off), "Profil public désactivé" (Public profile off) or "Profil public en cours de préparation" (Public profile being prepared), three situations that are no longer mixed up.
- Profile of a player whose activity is hidden: the header says so, the Badges tab no longer shows a false "Aucun encore" (None yet), and Start on the card shows the activity again in one gesture.
- A level too high for the known seniority shows "Niveau en cours de vérification" (Level being checked) instead of "Niveau ?".
- Start on another player's post announces "Tu aimes cette publication" (You like this post) or "Tu n'aimes plus cette publication" (You no longer like this post), and the title note says what Start does.
- The daily tables opened from the Arena offer "Retour : Arène" (Back: Arena) rather than "Retour : Classements".
- "À proximité" (Nearby) becomes "Sur mon réseau local" (On my local network) in the player filter and in the "Find a player" section.
- "Instantanée" (Instant) becomes "Parties en direct" (Live games) everywhere (menus, sheets, notes); the generic labels of a game between friends are now called "Partie entre amis" (Game between friends), so they are no longer mixed up with a live game.
- The whole interface now addresses the player informally in French: no more formal "vous", "votre", "vos", "veuillez" or plural imperatives in screens, phone page and messages; a test guards the rule.

### 0.2.4-essai.15 · 2026-11-23

- Table framing and Point of view: the framing pictures now show. VPX rendered them, but the front-end refused to display them (empty cards).
- Fixed: when playing alone at a table, leaving the table in the middle of a game no longer passes what the ROM had at the moment of the stop off as a final score. The score is only read when VPX closes (the ROM only writes its memory then): if it says the game was not over, the score is kept on your cabinet, marked "game left" in the table's score board, but it is not published to the rankings, not counted in a challenge and not kept as a level record.
- A game played to the end, or whose score enters the table's high score list, counts as before. When the ROM's map does not say whether the game is over (some machines), the game also counts as before.

### 0.2.4-essai.14 · 2026-11-23

- New: debug mode (System menu > My cabinet > Health and backups > Debug mode). It shows live, in a corner of the screen of your choice (the backglass by default, otherwise the DMD, otherwise the playfield), the measurements of all your screens: frame rate of each front-end window, VPX frame rate during a game over the last minute, stalls and their likely cause, media loading times and launch steps, processor, memory, graphics card. A compact line or a detailed panel, and on the DMD a bar readable from a distance.
- Debug mode stays out of the way of the game: the window is transparent, never takes focus or clicks, does not show in recordings and never opens in the headset; on the playfield the panel is reduced so it does not hide the table. When it is off, nothing runs.
- The last 10 minutes of measurements can go with the technical report (debogage.json file, with no path or account name): "Attach to reports" on the same screen.
- The VPX DMD plugin can report its frame rate every second; it only does so when Cyber Pinball asks for it, from the next build of the plugin.

### 0.2.4-essai.13 · 2026-11-23

- Patched VPX "patched Cyber Pinball 6": on a cabinet with DudesCab boards, VPX no longer crashes while closing (0xC0000005) when DOF is unloaded. The VPX 10.8.1 DOF library shut the board down a second time after it was really closed; Cyber Pinball now installs before every game a DOF library (`plugins/dof/dof64.dll`) rebuilt with the fixes its authors have published since. The VPX DOF plugin and your configuration do not change.
- If VPX still crashes this way while closing, the failure screen says so clearly: the game was played, nothing needs fixing in the table, it is a known flaw of the VPX 10.8.1 DOF library, fixed from patch set 6 of Cyber Pinball's VPX on.

### 0.2.4-essai.12 · 2026-11-23

- Table framing (beta): System menu › My cabinet › VPX › Table framing. On a cabinet, a table cannot fill a 16:9 screen without a compromise: you choose between "Full screen, apron cropped" (default), "Whole table" and "Full screen, table widened", each shown on your own table, rendered by VPX without anything appearing on the cabinet.
- Point of view of a table: each framing is shown there on a picture of the table, another style can be chosen for that table alone, and "Restore the previous framing" goes back. A table taken over before this version gets back the framing of its original installation if that installation is still on the disk.
- A table's journey offers "Choose the framing" and, when the VPS database knows one, a community POV.
- In game, the MagnaSave settings have a "Framing of this table" line, which opens the "Point of View" page of the VPX menu: framing is adjusted there live and saved for the table.

### 0.2.4-essai.11 · 2026-11-23

- Profile, Community and Arena: in the tab bar, Exit no longer leaves the screen at once. It hands you back the content of the tab on screen, and a second Exit leaves the screen. From the content, the flippers reach the tab bar in its place, below the header.
- In the tab bar, Tab and Shift+Tab on the keyboard switch tabs like the flippers: the lit tab is always the one you see, never a tab you passed over without its content.

### 0.2.4-essai.10 · 2026-11-23

- Virtual reality enabled but headset unplugged or taken off: Cyber Pinball no longer looks for the headset during a game on the screens. Those attempts, every 15 seconds, made VPX drop frames on every table (about 115 fps instead of 120, with regular stutters).

### 0.2.4-essai.9 · 2026-11-23

- Tables taken over from another installation (PinUP Popper, PinballY, a VPX folder) keep exactly the framing they had. Cyber Pinball reads the settings of the VPX that played them (its VPinballX.ini, or the registry for a VPX older than 10.8) and freezes for each one its mode (Manual, Fit Table, Fit Screen), the screen measurements and the view it read, without ever touching the original installation. A POV lying next to the table, which the old VPX ignored, is no longer applied on its own. Table page > Manage the table… > Point of view shows it ("Framing from the original installation") and lets you switch to the cabinet framing.

### 0.2.4-essai.8 · 2026-11-23

- A temporary file that is still open no longer blocks cancelling or completing a table import. Cleanup retries in the background; if it still fails, temporary files are kept and navigation continues.

### 0.2.4-essai.7 · 2026-11-23

- Colour sampling no longer accumulates videos from tables that have been left: only one sample stays active and replaced subjects are discarded. Temporarily unreadable media wait before being retried.
- Hidden video sampling players release their decoder after success, failure or timeout. An unresponsive frame seek is stopped, and a conversion page whose renderer crashed is recreated on its next use.
- After the graphics decoding service disconnects, the front-end retries the video once. This incident no longer marks the file as damaged in diagnostics; previous errors of this type are ignored.
- The phone remote removes its listeners when leaving the built-in browser: successive openings no longer accumulate loading notifications.

### 0.2.4-essai.6 · 2026-11-23

- Patched VPX, patch set 5: automatically importing a legacy POV view file no longer crashes when launching a table directly. Empty or invalid legacy numeric fields are ignored without aborting loading; valid view and quality settings are preserved.

### 0.2.4-essai.5 · 2026-11-23

- A green check is still recognized after merging the shared branch in when only the line numbers of the work have shifted.

### 0.2.4-essai.4 · 2026-11-23

- The tech sheet lists all graphics cards in its summary and names the card concerned by each driver warning, without assuming which one the game uses.
- The diagnosis shows companion scripts that VPX could not load before subsequent variable or object errors, only for the last game of the relevant table.

### 0.2.4-essai.3 · 2026-11-23

- Analog gamepad triggers can be assigned to front-end and game buttons, with their SDL axis and direction passed through to VPX. Cabinet analog sensors are not treated as buttons.
- On a single display, the wizard continues to the embedded playfield DMD option even when no display is available for the backglass.

### 0.2.4-essai.2 · 2026-11-23

- VPX 10.8.0: launch without the editor window and exit with the cabinet’s Quit button even when this VPX uses different button mappings.
- VPX 10.8.0: use the supplied POV when partial view settings hid it, in a separate settings file; an existing custom view keeps priority. Diagnostics read the log from this version’s folder.
- Diagnostics: small, nearly empty volumes are no longer reported as almost full; EDID refresh rate margins no longer trigger advice to change cables.

### 0.2.4-essai.1 · 2026-11-22

- Legacy .NET ActiveX components used by table scripts now use the .NET runtime available on Windows, even without .NET 3.5. This prevents music initialization failures followed by cascading UltraDMD errors, without changing tables.
- The diagnosis shows the first script error and the number of errors from the table’s last game. It keeps different tables separate and clears the finding after a new game without errors.

## 0.2.3

- What’s new: eight highlights for 0.2.3, including each table’s point of view and Cyber Pinball’s patched VPX, with previews and direct links.
- Profile Badges tab: full catalogue of earned and unearned badges, with XP rewards for each; my profile shows current progress and the remaining target.
- Builds reuse VPX and its PuP plugin when their hashes and those of the sources, patches, dependencies and build tools match the last successful build.

### 0.2.3-essai.52 · 2026-11-22

- Profile: all information remains reachable with the flippers, even without an associated action. My activity also opens an empty likes list; current tables can be found on the wheel when only their title is shared.

### 0.2.3-essai.51 · 2026-11-22

- Profile: the tab bar receives focus on arrival, as in Arena and Community. Flippers display each section immediately; Start enters its content and Exit returns to the tabs.

### 0.2.3-essai.50 · 2026-11-22

- Community: online players appear first in Players; the discovery strip has a clearer heading.
- Arena: score rankings come first, with country and worldwide position badges on recently played tables.
- VPX: the active preset has a checkmark and a contrasting badge.

### 0.2.3-essai.49 · 2026-11-22

- In System menu > My cabinet > VPX > Presets, choose Auto, Performance, Balanced, Quality, Ultra or Custom. Existing cabinets keep their current settings in Custom after updating; no preset applies without your choice.
- Auto starts conservatively from the graphics card and playfield, then adjusts quality between games using measured GPU rendering times. VR profiles, table-specific settings and cabinet configurations remain independent.
- Custom is always available and restores the settings saved before choosing a preset. Manually changing a graphics setting also disables automatic adaptation.
- VPX 10.8.1-5436 patched Cyber Pinball 4 records GPU rendering times in its log for this adaptation; previous fixes remain included.

### 0.2.3-essai.48 · 2026-11-22

- Arena opens with the tab bar selected, so the flippers switch tabs immediately. In Arena and Community, the entire tab responds to clicks, even during a refresh.

### 0.2.3-essai.47 · 2026-11-22

- A player's profile is redesigned like a social network profile, in the spirit of the tabbed Community: at the top, their large avatar (ring of their level, green ring when online), their flag, name and level, what they are doing right now and their numbers (friends, records, badges, groups, tables in common).
- The actions of your relationship sit at the top of the profile, the main one first and selected on opening: Invite to play, Write and Their library for a friend; Add (+25 XP), Accept or Decline, Cancel the request for another player; Welcome them for a newcomer. An unavailable action stays visible, greyed out, with its reason ("Offline", "Friends only").
- Four tabs, MagnaSave switches between them: Activity (their records, badges and games, each with its thumb; their tables of the week; their level and rarest badges), Records (their published scores, your tables first, with what you still have to catch up; Start puts the wheel on the table), Badges (all of theirs, by rarity) and About (country, friendship, library, identifier, invited players, public groups, then Hide their activity, Remove from my friends and Block).
- My profile is the same screen: what other players see, with Edit my profile, Privacy and My account at the top; Start on one of my posts shows who liked it.

### 0.2.3-essai.46 · 2026-11-22

- An interrupted prerelease can be resumed through grouped publishing without changing its version number.
- Community and Arena: the top tabs remain clickable with the mouse from every navigation state, without having to press Exit.

### 0.2.3-essai.45 · 2026-11-22

- Player challenges: challenge a friend or a ranked player on the exact version of a table, with your best score or the one from the game you just played; they have 48 h, unlimited tries, and both of you can still raise your score. At the deadline, the higher score wins 40 XP, then "Rematch" in one press. The challenged player can decline.
- Challenges travel without a server, from cabinet to cabinet, signed by each player: they arrive even if your two cabinets are never on at the same time. Only scores read by Cyber Pinball count; a blocked player, or one banned from the rooms, cannot challenge you.
- In the Arena, the "Challenges" tab opens (your turn, sent, recent results), the "Challenge from …" card shows up in "Play now", and the dot-matrix board of the poster announces a challenge about to expire. "Challenge" now works on "Your place is taken" and on the game return screen, and a table sheet offers "Play together… › Challenge a player…".
- Notifications: challenge received, "Nina beat your score: your turn", 6 h left, result, declined; a single line per challenge in Recent activity. A table version you do not have stays visible, greyed out, with "Get this version" from a friend who has it. None of this in local play.

### 0.2.3-essai.44 · 2026-11-22

- Community: suggested players and friend requests show the tables you have in common as overlapping medallions (your favourites first), then "+2 tables in common" when there are more.
- Community: the Players tab shows who is online right now, and "Everyone online" opens the full list.
- Community: friends in common show on suggested players and on received friend requests as overlapping avatars, and bring those players to the top of the suggestions. You choose who sees your friends (My profile › Privacy › What others see): public (the default), your friends only, or private.

### 0.2.3-essai.43 · 2026-11-22

- Arena: a Scores tab leads straight to the scoreboards. It lists the tables you played recently, with the leader of each and your place; Start opens a table's scoreboard. Below come all tables (search, scope, period) and the player ranking.
- Arena: outside Home, each tab reads as a list. The flippers move from one line to the next and Start confirms it, with no block to enter; Home keeps its blocks for its summaries and shortcuts.
- Arena and Community: in a tab, Exit puts the cursor back on the tab bar, on the open tab; a second Exit returns to the wheel. The help bar says so.
- Arena: the Challenges tab gets the crossed flippers icon, and the trophy moves to Scores.

### 0.2.3-essai.42 · 2026-11-22

- 3D glasses: the wheel is in 3D too. Its medallions come out of the screen (the selected one in front of its neighbours), along with the band, the title plate, the counter, the help bar, the logo and the gear button; the table background and, on a desktop, the chrome frames stay flat. "Wheel in 3D" setting in System menu > My cabinet > Virtual reality and 3D vision > 3D glasses, on by default with the glasses.

### 0.2.3-essai.41 · 2026-11-22

- Point of view (beta): a table's sheet, under "Manage the table…", says what frames it and lets you choose: the cabinet framing (the same for every table), the POV supplied with the table, or "Import a POV…" (a .pov, or the .ini of a POV for VPX 10.8, from Downloads, a USB stick or a drive). The imported POV is stored with the table and applied to it only; a POV that would turn it the wrong way on the cabinet is refused, with the reason.

### 0.2.3-essai.40 · 2026-11-22

- Arena: the world player ranking is on Home, right under the card of the moment. It shows the top three and your place, and Start opens the full ranking (Exit returns to the Arena). Your world and country places also open their ranking directly.
- Levels: a game you open that others join brings 25 XP, once per group of players. Playing again with the same people brings nothing more; a different group (one more player, one less, or others) brings it again.

### 0.2.3-essai.39 · 2026-11-22

- Arena and Community: the entries at the bottom of the sections (open a game, all games, all rankings, my badges, see everything…) look like the other menus, as action lines with no box around them; the flippers reach them and Start confirms.

### 0.2.3-essai.38 · 2026-11-21

- Patched VPX "patched Cyber Pinball 3": the PuP plugin no longer freezes the game when a table shows a large animated image (full screen GIF of the PuP-Pack). It decoded the image while blocking rendering, 200 to 300 ms each time (stutters in The Matrix); decoding now runs alongside, without stopping the game.

### 0.2.3-essai.37 · 2026-11-21

- Table framing (beta): on a 16:9 screen, a table is 17 to 29% too narrow, and VPX's "Fit table" framing filled the width with a zoom that could cut off the back of the playfield (on Attack from Mars, the saucer left the screen). With Cyber Pinball's patched VPX (patched Cyber Pinball 2), the table is enlarged as long as the back of the playfield stays on screen: the decorative bottom, below the flippers, and the empty space above the table are what leave the screen, and the rest of the width is filled by a slight stretch (15% at most). "Keep the top of the table" and "Maximum width stretch" settings in VPX settings > Table view and fitting, also in the VPX menu in game, with eye height and distance for the perspective.
- POV files (beta): the point of view prepared by the community for a table (.pov, or "<table> POV.ini") is now applied to that table only, if the flippers stay on your side of the cabinet; a POV made for another screen is set aside. When a framing was already chosen for the table, the POV is offered in the diagnosis.
- Diagnosis: a table switched to manual view in the VPX menu without a view set is no longer shown as "Framing set for this table"; a repair gives it back the cabinet's framing.

### 0.2.3-essai.36 · 2026-11-21

- Community: the screen opens with the cursor in the tab bar; the flippers move from tab to tab and show its content right away, Start enters it, Exit goes back up to the bar.
- The Community home sums up each tab (Messages, Players, Groups, Rooms, Profile): Start on a summary opens the tab on the same strip, Exit brings you back.
- Online players are shown in wider cards, two per row: the nickname fits on one line, "Add" no longer moves when the cursor passes, and "All players" opens the full list.

### 0.2.3-essai.35 · 2026-11-21

- 3D glasses (beta): tables are played in 3D with simple colour filter glasses (red / cyan, green / magenta or amber / blue), in System menu > My cabinet > Virtual reality and 3D vision > 3D glasses. They combine with 3D vision: the depth then follows your head too.
- Glasses calibration with the cabinet buttons, in front of the playfield screen: six settings, one eye closed each time, for less ghosting and truer colours. Depth and colours are set in the same place.
- The 3D effect goes through a copy of the table's settings, given to VPX for the game: neither the cabinet's VPinballX.ini nor the table's own file is changed. SMAA anti-aliasing, which VPX does not apply in 3D, is replaced by quality FXAA for the game.

### 0.2.3-essai.34 · 2026-11-21

- What's new: the System menu entry now counts its nine sections, the Arena included.

### 0.2.3-essai.32 · 2026-11-21

- What's new: every entry now has its picture, a screen of the feature or an illustration, in English and French (twelve had none: the Arena, today's tables, conversations with the team, the System menu, sound, Future Pinball, Pinball FX, importing without duplicating, other VPX versions, DOF, credits, 3D vision).
- Install plan from another installation: it now says large files are linked and the others copied, instead of saying everything is copied.
- English: texts that mention a screen or a button use its English name (backups, DOF, friends, DMD, headset controllers), instead of the French one.

### 0.2.3-essai.30 · 2026-11-21

- Place taken: when a player passes you in today's (or the all-time) ranking on a table version you have played, a notification says so ("Léa passed you on Attack from Mars"), at most once per table and per day, and stays in Recent activity; "Win back my place" starts the table directly.
- Arena: the place just taken from you becomes the top card of the home tab ("Win back my place", "Write to them" between friends, "Challenge" greyed out until challenges exist) and the first page of the poster's board.
- Game return: after a game that brings something new (record beaten, player passed), a screen shows the score and the record, the XP earned on the level bar with their breakdown, the player passed, the place gained and the next one to beat, then "Play again", "A word to …" (ready-made phrases, between friends) and "Back to the tables"; the badge and level animation comes next.

### 0.2.3-essai.29 · 2026-11-21

- The Community moves to the Arena's tabbed screen: Home, Messages, Players, Groups, Rooms and Profile, with the same block navigation (flippers move from block to block, Start enters, Exit leaves, MagnaSave switches tabs).
- The Community home leads with what is waiting for you: the conversation where someone wrote to you, with the last message's bubble and three ready-made replies sent with one press.
- "Online" shows your friends with their presence ring and what they are doing; when few people are around, players close to you (tables in common, same country, close level, newcomers) are suggested, to add with one press (+25 XP per new friend).
- Your country's room can be read live on the home tab, with its ready-made phrases; "What's happening" offers to welcome a newcomer or congratulate a friend's feat.
- Each player shows their level ("Lvl 18") and their tier ring.
- "Introduce Cyber Pinball": a QR code to the download page, on the home tab on a desktop and in the Players tab on a cabinet.
- New Community medallion poster: the message waiting for you, your friends online, your country's room scrolling by, your groups and friend requests. Level and rankings are now on the Arena poster.
- "My friends" and "Online players" are now a single entry, "Players" (System menu > Community > Players): the Friends tab comes first, with received requests at the top.

### 0.2.3-essai.27 · 2026-11-21

- After the update that brings it, the patched VPX is installed as soon as Cyber Pinball starts: the technical sheet shows "patched Cyber Pinball 1" right away, and the cabinet health no longer keeps the backglass refresh rate warning.

### 0.2.3-essai.26 · 2026-11-21

- Table search: clearing the "Search for a title" field and confirming now clears the search, as stated; before, it stayed until Cyber Pinball was restarted. "Clear the filters" also removes the searched title.
- All text fields: a field cleared and confirmed is now taken into account (room topic removed, ZeDMD Wi-Fi turned off, Art-Net address on the whole network, Juke-box correction back to the original information, Rankings search cleared). Exit still cancels.

### 0.2.3-essai.25 · 2026-11-21

- New "Arena" medallion on the wheel, between Community and Collections: everything played against others. Its live medallion shows a cup and confetti; hide it in System menu › Tables › Wheel ("Arena on the wheel").
- When focused, the Arena poster shows your level and what one game can still bring, then a records board in DMD dots whose pages turn every six seconds, the most pressing first (open game, place to win back, your ranking, your records), and who is playing right now.
- Start opens the Arena screen: the "Your level" band, icon tabs switched with the MagnaSave buttons, and cards picked with the flippers. On top, the most pressing action (a place just taken from you, an instant game waiting for you), then the games open on your tables and the XP each action brings. The Daily tab opens the tables of the day; the Challenges and League tabs arrive in a coming version.
- System menu: new Arena section, with Instant games, Rankings and Progress (My level, My badges, Game history), which leave Community. "Play locally" also removes the Arena.

### 0.2.3-essai.24 · 2026-11-21

- DMD colors (Serum, PIN2DMD): a colorization dropped on its own is stored under the name of the ROM the table plays, with the file names VPX reads (`<rom>.cRZ`, `pin2dmd.pal` and `pin2dmd.vni`). Before, a `pin2dmd.pal` ended up in `vni\pin2dmd` and the DMD stayed uncolored. There is nothing to tick: VPinMAME's F1 window does not exist with Cyber Pinball's VPX, the colors apply by themselves.
- Colors already stored under the wrong name are renamed automatically before the next game. The table diagnostic also reports a colorization made for another revision of the ROM (one click to try it) and files VPX never reads (`.pac`, `.cROM`).

### 0.2.3-essai.23 · 2026-11-21

- Stutters in game: the cabinet report now also tells where the VPX render thread was during each freeze (graphics driver, video, texture loading…), not only the game loop, which is then just waiting for that thread.
- A game slowed down by freezes (antivirus, script) is no longer mistaken for a game limited by a screen's refresh rate.

### 0.2.3-essai.22 · 2026-11-21

- Tables of the day (Community › Leaderboards): the most played tables today worldwide, in your country or among friends, the record of the day with its author's avatar and level, your place and your gap to the player just ahead of you; Start launches the table. Few games today: the week shows instead, never an empty board. A version other than yours stays visible, greyed, with "Get this version" from a friend who has it.
- Your games of the day and of the week, per exact table version, travel with your signed public card (capped; "?" when they are implausible).
- Table page: "On this table" shows the goal (the player just above you), the record of the day, the friend playing it right now and your friends this week; a table nobody has played online says your next score will be the first. Your record and your group move to the statistics; the files stay in "Manage the table…".
- Table page: an instant game open on your version comes before "Play", which states the goal; "Play together…" groups "Play with a friend" and "Instant game" ("Challenge a player" comes later).
- Launching a table: the "Goal" card on Cyber Pinball's loading screen and in the desktop panel, never over a loading video or image you chose, and with no added sound.

### 0.2.3-essai.21 · 2026-11-21

- ROM tables: the first game no longer stops on the "FACTORY SETTINGS RESTORED" screen, where coins made a sound without giving credits and you had to quit and relaunch. Without a memory, a ROM starts like a machine with a dead battery and waits for the coin door button. Cyber Pinball now does this first start-up itself, with no screen and no sound: in the background as soon as a ROM table has no memory yet (a table just installed), and while the game loads if it is still missing. A memory already there is never replaced.
- Loading: when this start-up happens before a game, the loading screen says so right away; Exit stops it as it stops the loading.
- ROM volume: since the memory exists from the first game, the recommended volume is set from that game on, instead of the next one.
- ROM music: a ROM shipped without its sound ROMs (Attack from Mars afm_113b alone, without its parent set) no longer crashes the recorder; with no sound to record, it is simply noted as having no music.

### 0.2.3-essai.19 · 2026-11-21

- Catalog: a PuP-Pack, backglass or ROM that the VPS database announces "with the table" is no longer taken at its word. Until the table has arrived, "What it takes" says it will be checked on arrival; if the received archive does not contain it, it becomes something to get separately again. The Galaxy Edition of JP's Space Cadet, announced with its PuP-Pack, arrived without it: it was shown as included, never fetched, and the table, whose whole display is that pack, looked frozen.
- Quick install: what the received table reveals (a PuP-Pack announced with it and missing from its archive) joins the install and is fetched next, instead of being discovered while playing.
- "What's missing to play" offers the separate PuP-Pack files of an installed table announced with its pack; the list used to be empty.
- "Get" window: a file is filed for the item whose page was open when it started, even if the window closes or moves to another page before it finishes saving. A 1.2 GB PuP-Pack from mega.nz used to stay "set aside" and had to be downloaded again.

### 0.2.3-essai.18 · 2026-11-21

- Cabinet network: at startup and after a network change, the search for other cabinets is repeated every few seconds for two minutes. One failed search no longer leaves two cabinets started together unable to see each other for three minutes.

### 0.2.3-essai.17 · 2026-11-21

- Table diagnosis: pressing Start twice no longer sends a report to the developers by mistake. When the table has no problem, Start leads to the next table or back to the table sheet, and a report is only sent with a description of what is wrong.
- Across the front-end, an action that sends something (report, friend request, publishing scores, sharing the library) is never under the cursor when a screen opens: reach it with the flippers.

### 0.2.3-essai.16 · 2026-11-21

- Updates: when GitHub does not answer from the cabinet, Cyber Pinball automatically gets them through its own service, which fetches them on its behalf. They are still checked as usual (signature, hash), and the player has nothing to set up.
- "Update failed" screen: new "Install the latest version automatically" button, which finds, downloads and installs the latest version through this service in one click; tables, media and configuration are kept.
- Network errors of updates and downloads now say why (address unreachable, site name not found, certificate refused…), instead of a bare "fetch failed".

### 0.2.3-essai.14 · 2026-11-21

- Table screen: the color of a table already seen now changes along with its video, instead of arriving a quarter of a second later while the wheel stops.
- Holding a flipper on the table screen: the wheel scrolls at 10 tables per second instead of 30, readable and without overload; every separate press, however quick, still moves one table.
- Wheel logos are scaled down once to their display size and cached, in the background and never during a game: no more hitch when a large logo first appears. Animated logos stay as they are.
- The log records how smooth the table screen is while scrolling (slow frames, the longest one, screen rate), to measure it on every cabinet.

### 0.2.3-essai.13 · 2026-11-21

- Table screen: the green glow of the table name no longer vanishes while the name appears and pops back at the end; it follows the text throughout the effect.

### 0.2.3-essai.12 · 2026-11-21

- Cyber Pinball update: the search for a new version starts as soon as the entry opens, with no need to choose "Check again". A version published a few minutes earlier is no longer hidden behind "Cyber Pinball is up to date".

### 0.2.3-essai.11 · 2026-11-21

- Scrolling the wheel fast no longer starts the video of every table passed on every screen (playfield, backglass, DMD, topper): the table's media wait until the wheel stops (a fifth of a second); a single press still changes them at once.
- The table title still "spreads out and sharpens" on a single press; during fast scrolling it changes without the effect, which then plays once on the table where the wheel stops.

### 0.2.3-essai.10 · 2026-11-21

- Conversations with the team: while a conversation is active (less than two hours since the last message), the cabinet checks for replies every minute instead of every 20 minutes; the notification arrives almost right away.

### 0.2.3-essai.8 · 2026-11-21

- The table wheel is smoother: moving from one table to the next no longer recomputes the whole page during the table color fade (on a 4K playfield, from 40 to 60 frames per second on single presses). The color fade looks the same.
- The green halo of the selected table still dims while sliding and breathes when the wheel stops, but without repainting its glow on every frame: the wheel keeps 60 frames per second at each stop.
- The glint across the selected medallion and the shine along the menu screens' rule slide without recomputing the layout; the live medallions (Juke-box, Community, Collections) no longer wake the page when nothing moves.

### 0.2.3-essai.7 · 2026-11-21

- Startup animation: "CYBER" and "PINBALL" now sit on either side of the tornado's centre, so the P of PINBALL no longer blends into its green threads.

### 0.2.3-essai.6 · 2026-11-21

- Games are no longer limited by a backglass slower than the playfield: Cyber Pinball ships VPX 10.8.1-5436 with the VPX fix that makes each ancillary screen follow its own refresh rate (backglass at 50 or 60 Hz, playfield at 120 Hz: the game runs at 120 frames per second). Only the VPX executable changes; its plugins stay the same.

### 0.2.3-essai.5 · 2026-11-21

- Cabinet health and tech sheet: a screen's refresh rate is only flagged when it changes something in the game. A backglass, DMD or topper set below its possible refresh rate is no longer "To check": the sheet mentions it on the screen's line, "no effect on the ball". The playfield below its possible refresh rate is still flagged, and so is a secondary screen slower than the playfield, with the reason: VPX 10.8.1 then locks the whole game to it (except with Cyber Pinball's patched VPX).
- Mouse: a click anywhere skips the Cyber Pinball intro, like a button; it also wakes the attract mode, the night veil and the shutdown notice.
- Mouse: the wheel arrows (Medallions and Minimal wheels) can be clicked to go to the previous or next table.
- Mouse: the scroll wheel turns the table wheel, one table per notch.

### 0.2.3-essai.4 · 2026-11-21

- Conversation with the team: every report (written, sent to the developers or an automatic crash report) opens a conversation. The team's reply arrives on the cabinet with a notification and in your waiting messages, and you can reply back; everything stays encrypted between the cabinet and the team (System menu > Help and info > Feedback and ideas > My conversations with the team).
- A reply from the team on one of your public ideas is also announced to you, and you can answer it privately.
- Your reports now go with your nickname, so the team knows who it is replying to; you can choose to send them anonymously (the choice is kept), and the team can still reply to you.

### 0.2.3-essai.3 · 2026-11-21

- Updates: the cabinet looks for a new version every 30 minutes (instead of 6 hours), and also when the PC wakes up and after a game. The red dot shows up soon after a release, without opening "Cyber Pinball update".
- "Cyber Pinball update" screen: when the search finds a version, its back button now leads to the screen you came from (Recent activity, for example), no longer to "Help and info".

### 0.2.3-essai.2 · 2026-11-21

- Table diagnosis: a backglass whose proportions differ from its screen is no longer described with "black bars" and a partly unused screen. It is stretched to the whole screen, as during the game, and the diagnosis says how much the image is distorted. The DMD and topper keep their black bars.

## 0.2.2

### 0.2.2-essai.40 · 2026-11-20

- A game paced by a screen slower than the playfield (backglass at 50 or 60 Hz with a 120 Hz playfield) is no longer reported as "The table is sluggish": the diagnosis names the screen that limits the game and says how to raise its refresh rate. VPX 10.8.1 draws all its screens at the pace of the slowest one.

### 0.2.2-essai.38 · 2026-11-20

- Future Pinball: an archive holding only libraries (.fpl), such as a table's sounds, voices and music shipped separately (Ghostbusters), is put into the game's Libraries folder. Before, it stayed unfiled and the table ran without them.

### 0.2.2-essai.37 · 2026-11-20

- Future Pinball: a table's PuP-Pack ("PinEvent" tables, such as Retroflair BAM Edition) finally shows in its place. PinUP Player placed its windows from its own setting, written for another screen layout: its backglass covered 90% of the game's, shifted, and its DMD fell off every screen. During the game, Cyber Pinball puts each PuP-Pack window on its role's screen (backglass, FullDMD, topper) and goes behind it; PinUP's setting is left untouched.

### 0.2.2-essai.36 · 2026-11-20

- Backglass: on the table screen, the backglass picture fills its whole screen, as during the game (Visual Pinball's B2S, Pinball FX3). A picture narrower than the screen (4:3 on a 16:9 screen) no longer has black bars around it.
- Pinball FX: Cyber Pinball no longer places backglass pictures in the game's cabinet-mode folder (Table_<number>.png, PFX.png): the cabinet's backglass stays Cyber Pinball's, the table's media.
- Adding a Pinball FX or Pinball FX3 table: the picture from FX3's backglass catalog (archive.org) is one of the backglass choices, without being taken by default.
- Find a table online: a game's editions now have their own line in the results. Searching "Space Cadet" shows "JP's Space Cadet: Galaxy Edition" and "JP's Space Cadet: Family Edition" right below their game, with their picture; one press leads straight to what is needed to install that edition. They used to stay hidden among the game's versions, and you could install another version without knowing.
- An edition's name alone finds its game: "galaxy edition", "galaxy" or "space cadet galaxy" find JP's Space Cadet and put the Galaxy Edition first; likewise "seahawks" for the NFL editions, "LE" for JP's Deadpool's. Outside a search, a game's card names its editions.
- Quick install of a table for which the VPS database knows no ROM (many original creations, JP's Space Cadet among them): it is no longer refused for "ROM not found". Once installed, the table's script tells whether one is needed, and "What's missing to play" takes care of it.

### 0.2.2-essai.35 · 2026-11-20

- Pinball FX on a cabinet: a single image on the backglass, the one chosen when the table was added, shown by Cyber Pinball as before cabinet mode. Pinball FX's own backglass window is turned off in its cabinet mode: it sat on top and showed a file path when its image was missing (game menus, table chosen inside the game). The game's DMD keeps its place on the DMD screen.

### 0.2.2-essai.34 · 2026-11-20

- Pinball FX3: after a game, the backglass pictures of all installed tables arrive in the background (archive.org catalog, once per start, shown in Downloads). FX3 also shows other tables' pictures during its transitions: no more file path shown instead.
- Pinball FX: when the game sends its DMD to dmdext (the "external device" option of its cabinet mode: colorization, PuP-Packs), dmdext's virtual DMD is placed on the cabinet's DMD screen during the game, like Future Pinball's DMD. Before, it opened where DmdDevice.ini put it, sometimes over the backglass.
- Pinball FX: in the game's menus, the backglass window shows the cabinet's shared backglass (or black) instead of the path of the picture the game was looking for. A picture the player already set is never replaced.

### 0.2.2-essai.33 · 2026-11-20

- Pinball FX in cabinet mode, on a cabinet with joystick buttons: the buttons work again during play. The game opens several windows (table, backglass, DMD) and the keyboard could go to the backglass or DMD window, which the table doesn't listen to. Before every press, and twice a second, the table window takes the foreground back when another game window has it; the log names the window involved.

### 0.2.2-essai.32 · 2026-11-20

- RAR archives that Windows' tar can't read (RAR5 with a large dictionary: "Declared dictionary size is not supported", for instance the Ghostbusters table for Future Pinball): Cyber Pinball now reads them with RARLAB's official decompressor (node-unrar-js, in WebAssembly, nothing to install). Before, the table stayed "Nothing to install".
- Future Pinball table archive: a script library (.vbs) goes into the game's Scripts folder, and the table's BAM physics settings (.xml of the same name) next to it; they follow it when it is added to the front-end.

### 0.2.2-essai.31 · 2026-11-20

- System menu > My cabinet: the section is called "Virtual reality and 3D vision"; its line no longer shows the VR state or the BETA badge, which are read on each entry once inside.

### 0.2.2-essai.30 · 2026-11-20

- Media for a table missing from VPinMediaDB (Ghostbusters Limited Edition, for instance): the backglass image (preview of its most recent .directb2s) and the playfield image from the VPS database are planned in "What it takes", then stored at installation, instead of only the drawn dressing. Nothing is replaced, the source is noted.
- "What it takes" for a Future Pinball version: the animated backglass (.directb2s) is no longer said to be "unknown to VPS"; the screen explains it is for VPX and that Future Pinball draws its own backglass.

### 0.2.2-essai.29 · 2026-11-20

- Catalog filtered "Games: for Future Pinball": a game's card only counts its Future Pinball versions (no VPX versions, no ROM) and names the latest of them; its sheet lists only those.
- Catalog: each game shows tags for the software it exists for (VPX, FP for Future Pinball, FX, FX3…), even without a filter; in its sheet, each version shows its own software's tag.

### 0.2.2-essai.27 · 2026-11-20

- System menu redone to be shorter: at most eight lines per screen (Cabinet had 17, Cyber Pinball 14), in order of use: Tables, My cabinet, Downloads, Recent activity, Community, Juke-box, Help and info, Quit or shut down.
- My cabinet gathers what depends on the cabinet: Cabinet setup, VPX, DMD and LEDs, VR and 3D vision, Phone remote, Startup and access, Health and backups.
- Cabinet setup fits in six lines: Buttons, Screens, Sound, Language / Langue, Cabinet configurations, Full wizard.
- The Community in the System menu is now the same screen as the wheel medallion, with My profile (level, badges, history, nickname, avatar, country, privacy, account) and the community settings gathered.
- Help and info gathers Cabinet controls, What's new, Update, Feedback and ideas, Follow us, Terms of use and Credits (formerly "The community").
- Quit or shut down gathers the Windows desktop, quitting or restarting Cyber Pinball, sleep, restarting and shutting down the cabinet.
- The System menu opens on the last section chosen at its root, even after a restart.
- Collections and Migration move into Tables; the Juke-box settings open from its own screen.

### 0.2.2-essai.26 · 2026-11-20

- Future Pinball, Pinball FX or Pinball FX3 game: the loading image no longer stays in front of the game's backglass. When the game goes full screen, Windows moves screens; shifted by a few pixels, the front-end window was no longer recognised as hiding the game and stayed in front for the whole game. It now goes behind as soon as it covers half of the screen the game uses.

### 0.2.2-essai.25 · 2026-11-20

- Pinball FX3: before each game, the table gets its backglass picture if it has none: its backglass in Cyber Pinball, otherwise the one from the archive.org catalog (along with the game's home picture). FX3's backglass window then shows the table's picture instead of the path of the file it was looking for. A picture already there is never replaced. A table without a backglass in Cyber Pinball takes that picture, and the wheel shows it.
- Pinball FX and FX3: a landscape picture stored next to a table counts as its backglass (that is where FX3 shows it), no longer as a playfield picture.

### 0.2.2-essai.24 · 2026-11-20

- Adding a Pinball FX or Pinball FX3 table: a media with several choices says so on its card, and Start shows them all (each VPinMediaDB version, picture or video, the picture from the game's folder, the VPS capture, each VPForums or VPUniverse file page). The one you take replaces the suggested one, and it is the one that arrives after adding. "Leave this media out" drops it.
- After "Add to the menu", the table's media open right away, as for a VPX table: each media shows as it arrives, and each one can be replaced (VPinMediaDB, sites, web, a file from this PC), adjusted and saved there. Before, adding went back to the list without showing what had been stored.
- VPinMediaDB thumbnails: they all show, even when the screen redraws while they arrive. Before, some stayed grey boxes (the Pinball FX table list, notably).
- Pinball FX: before each game, Cyber Pinball places the backglass picture it has for the table in the game's cabinet-mode folder (PinballFX\Mods\Cabinet), under the name the game expects (Table_ followed by the table number), converted to PNG if needed. In cabinet mode, the game's backglass window then shows the table's picture. A picture already there, set by the player or from a pack, is never replaced; nothing is placed for a backglass video.
- Pinball FX: before each game, Cyber Pinball also turns on the game's cabinet mode and places its DMD and backglass windows on the cabinet's screens, from its own screen setup (on a FullDMD, the DMD takes the middle band, like Visual Pinball's). Nothing to set in the game's "Cabinet Support" menu. Only the activation, positions and sizes are written in its settings file; the rest (external DMD, padding, dot size) is left as it is.
- Pinball FX3: new "Download the tables' backglasses" entry on the Pinball FX3 tables screen. In cabinet mode, with backglass repositioning on, the game shows on the backglass screen a picture stored next to each table's file; without one, it only writes the path it looked for. Cyber Pinball downloads these pictures from the "FX3 Backglass art" catalog on archive.org (pictures made by players, including the one for the game's home screen), checks each one, and places them under the name the game expects, with or without Steam. A picture already there is never replaced, and an interrupted download resumes where it stopped. Cyber Pinball also uses these pictures as backglass media on its own screens.
- Site media (VPForums, VPUniverse): when a file page does not download by itself (waiting page, a click needed, a check), its page stays open and what you download there goes into the table's media. Before, the file landed in the general downloads and the table stayed without it, for example a Pinball FX3 table's backglass chosen when adding it.

### 0.2.2-essai.23 · 2026-11-20

- Future Pinball: nudging the cabinet finally moves the ball. The game doesn't read a Pinscape's accelerometer (its gamepad setting only works on an English Windows); Cyber Pinball follows the accelerometer set at the "Tilt" step and taps the game's nudge key on the right side at each bump.

### 0.2.2-essai.22 · 2026-11-20

- Development-only features (trial VPX) now only open on a machine that has its developer key, signed by Cyber Pinball's publishing key and tied to that machine: it cannot be forged or copied to another PC, even when running Cyber Pinball from its sources.

### 0.2.2-essai.21 · 2026-11-20

- "Follow us": the Facebook page (French-speaking or English-speaking, depending on the interface language), the video tutorials on YouTube, and GitHub, in one list. The QR code of the selected line opens it on your phone; Start opens the page in the built-in browser. A discreet line leads there from Feedback and ideas, after sending feedback or a report, and from a table's diagnosis.
- Phone remote: "Follow us" in the phone's ⋮ menu, with links that open straight on the phone, no QR code needed.
- Setup wizard: the "Quit without saving?" question also shows the QR code of the step-by-step video tutorials.

### 0.2.2-essai.20 · 2026-11-20

- Getting ready for VPX 10.9: Cyber Pinball can describe the next VPX version alongside its own (settings, renamed plugins, screens named with their position), and have it tried on a development cabinet without reinstalling or touching the VPX 10.8.1 settings. Scores made with this trial version stay on the cabinet.

### 0.2.2-essai.19 · 2026-11-20

- Future Pinball: the game keeps the session's playfield orientation; started on Windows' own (previous prerelease), the table showed upside down.
- Future Pinball: the DMD copied by dmdext is placed by Cyber Pinball on the DMD screen as it is during the game. The game's full screen makes Windows move screens, and the position written in DmdDevice.ini ended up off every screen. A DMD the player already placed on the DMD screen stays where it is.
- Catalog: "Games: for Future Pinball" filter, showing only games that have a Future Pinball version, with those versions first and recommended. The "Future Pinball tables" screen has its own "Find a table online" entry, which opens the catalog filtered that way.

### 0.2.2-essai.18 · 2026-11-20

- Future Pinball: when dmdext is installed with the game and set up (its DmdDevice.ini next to it), the DMD the game draws in its backglass is copied to the cabinet's DMD screen during the game, as with PinUP Popper; dmdext is closed at the end.

### 0.2.2-essai.17 · 2026-11-20

- Future Pinball: the buttons of a Pinscape cabinet (or an encoder in gamepad mode) finally work in game. The game only reads the keyboard; Cyber Pinball hands it each button as the key set in its preferences (flippers, plunger, Start, credit, nudges, MagnaSave), Exit leaves the table.
- Future Pinball: like Pinball FX3, the game starts on the playfield's Windows orientation. Its full screen used to reset the screen to 0° mid-game, which also shifted the backglass and the DMD.

### 0.2.2-essai.16 · 2026-11-20

- Catalog: the Future Pinball versions from the VPS database (over 500, on Pinball Nirvana, VPUniverse and VPForums) are offered next to the VPX versions, marked as such; a game that only exists for Future Pinball is there too. Such a version needs only the table: no backglass, no ROM.
- A received Future Pinball table archive (catalog or Downloads) is put into the game: the .fpt in Tables, the libraries (.fpl) in Libraries, music, scripts and BAM settings in their place, without overwriting anything; the table reaches the wheel with the chosen game's name and its version noted. Before, it stayed "not filed", or its files went into the folder of a VPX table of the same game.

### 0.2.2-essai.15 · 2026-11-20

- Future Pinball: when BAM is installed (the game's BAM folder with FPLoader.exe), the game starts through it, as with other front-ends; recent tables (FizX physics) finally play as intended. The table's sheet says whether BAM is there.
- Future Pinball through BAM: the game is recognised even though FPLoader starts it separately, a Future Pinball already open isn't taken for the game, and FPLoader is closed at the end.

### 0.2.2-essai.14 · 2026-11-20

- Friend messages and groups: pick a message, then reply (with a ready-made phrase or the keyboard) to quote it. The quote, with its author and first two lines, shows above the reply, in the front-end and on the phone; with the flippers or the mouse, picking it takes you back to the quoted message. A quoted message deleted later keeps its excerpt, marked "message deleted".
- Groups: "Mention a member…" picks a member from the list and writes "@nickname"; an "@nickname" typed on the keyboard or the phone counts too. The mentioned player gets a notification of its own ("Bruno mentioned you in …"), even with the group muted, and the mention is highlighted in the bubble, more strongly when it is you.
- A cabinet that is not up to date yet still receives these messages and shows their text.

### 0.2.2-essai.13 · 2026-11-20

- Cabinet sound: a jack is only called "plugged in" when it can sense a cable (Windows tells, jack by jack). A card whose jacks sense nothing is still offered for SSF, but "to be checked by ear", after the stereo suggestions.
- Cabinet sound: a cable is sensed in the exciters' jack but nothing vibrated during the check: the summary suggests looking at the exciters' amplifier (on, volume), instead of mentioning a three-jack card.

### 0.2.2-essai.12 · 2026-11-20

- Pinball FX3: since version 0.2.2-essai.10, the game starts on the playfield screen as Windows orients it. On a cabinet where Cyber Pinball turns that screen for Visual Pinball, the orientation set earlier in FX3's cabinet mode gives an upside-down picture. Before the next FX3 game, Cyber Pinball says so once, with the old and the new value to enter (for example "change Orientation from 270° to 90°"); Start opens the game to change it, Exit goes back to the menu. The message only shows if Cyber Pinball has already started FX3 on this cabinet and if the value really changes.

### 0.2.2-essai.11 · 2026-11-20

- Media import from PinUP Popper or PinballX: the original menu's database now links each game to its .vpx file. Media of a table brought in under another name ("AC-DC Premium" for "AC-DC LUCI Premium (Stern 2013).vpx") find their table.
- Media import: a game whose table is in the installation but not in Cyber Pinball yet is shown as such, and "Bring in these tables too" opens "From another installation..." with those tables already ticked, to add them with their VPX and media.

### 0.2.2-essai.10 · 2026-11-20

- Pinball FX3 now starts on the playfield screen as Windows orients it, as it does with another front-end. During its session, Cyber Pinball turns that screen for Visual Pinball (180°, for example), so FX3 started on a flipped playfield, and its cabinet-mode settings (orientation, display and backglass positions), typed in by hand in the game, didn't carry over from one front-end to another. Windows' orientation comes back just before FX3 starts, stays put during the game, and Visual Pinball's comes back on return to the menu.
- Pinball FX3 on a keyboard cabinet (keyboard encoder, keyboard): the flippers now move through the game's menus, as on a joystick cabinet. Their key reached the game alone, fine in a game but with no effect in the menus, which use the left and right arrow keys. During the game, Cyber Pinball reads those keys and also sends the arrow on their side, without delaying the flippers.

### 0.2.2-essai.9 · 2026-11-20

- Pinball FX3 tables: Zen's own tables (Aliens, Archer, American Dad, Portal, The Walking Dead…) are linked to their VPS database game. They now have their thumbnail and media, including those already added ("Search for missing media"). A Pinball FX or FX3 table that the catalog doesn't link is recognized by its exact title.
- An image kept next to a table in the game folder ("Archer.png" next to "Archer.pxp") is used as its thumbnail in the list, and is stored with the table when it is added: as its logo if roughly square, otherwise as its table image.

### 0.2.2-essai.8 · 2026-11-20

- Cabinet sound: the step first suggests setups, from what the cabinet detects (jacks plugged into the motherboard sound card, screen speakers, HDMI amplifier, settings already saved), the most likely first, with a drawing of the cabinet showing where each sound should play. Trying a setup checks it pair by pair ("do you hear it there?"); a card set to stereo goes through the Windows Sound panel first. "Step by step" remains the last choice.
- Cabinet sound: jacks are only read on a motherboard card, which describes them; a USB card or an HDMI output is checked by ear, never by an assumed jack colour.

### 0.2.2-essai.7 · 2026-11-20

- Add a table: a Pinball FX3 folder chosen with "Choose a folder…" (or dropped on the window) no longer ends in "Nothing to install". It is recognized, kept as the game folder, and the "Pinball FX3 tables" screen opens with its tables. The rest of the selection follows the usual add.

### 0.2.2-essai.6 · 2026-11-20

- Updates on a slow connection: the cabinet now finds its updates even at a low speed. The check no longer stops after 20 seconds of transfer, only when the site stays completely silent for 20 seconds; a passing network drop is retried twice, with a growing wait, and the list of releases it reads is three times lighter. Same fix for the table database (VPS), the media index, the table rules and the pages of the download sites.

### 0.2.2-essai.5 · 2026-11-20

- Cabinet sound: when a sound card (or an amplifier connected over HDMI) is set to stereo in Windows, the wizard asks whether there are exciters or speakers on the playfield (SSF, surround). On a yes, it opens the Windows Sound panel, explains the 5.1 or 7.1 setting and starts the speaker test as soon as the card reports it. Before, SSF was never offered on a card left in stereo, without a word.
- Cabinet sound: setups with only two exciters are recognized. SSF in 5.1 sends them the whole playfield sound, and the wizard recommends this setting over 7.1, where part of each sound went to a silent jack. The summary no longer reports SSF in 5.1 as an error.
- Cabinet sound: nothing heard on the rear or sides of a motherboard card: the wizard explains the case of three-jack cards (jack to reassign in the maker's audio console, or the front headphone jack).
- System menu > My cabinet > Cabinet setup: the "Cabinet sound" entry now mentions SSF and exciters.

### 0.2.2-essai.4 · 2026-11-20

- My account: checking the recovery code now only offers its first three words, shuffled, to put back in order with the flippers (no extra decoy words any more).

### 0.2.2-essai.3 · 2026-11-20

- Publishing: the release date and the manuals review date use the computer's local time instead of UTC, so a version published just after midnight is no longer dated the day before.

### 0.2.2-essai.2 · 2026-11-20

- Pinball FX3 from a game folder chosen by hand: System menu > Tables > Add a table > "Pinball FX3 tables" > "Choose the game folder…", for tables kept outside the Steam library. The folder is checked ("Pinball FX Classic.exe" or "Pinball FX3.exe", tables in data\steam), kept, and the screen's tables come from it; "Forget this folder" goes back to Steam.
- With a chosen folder, games start from the game executable (`-offline`, `-class` for Williams and Bally, `-table_<name>`), without going through Steam. Cyber Pinball writes nothing in the game folder: if the game requires Steam, the game refuses to open, and the message says so right away. The Steam folder chosen by hand still goes through Steam; with no chosen folder, nothing changes.
- "Pinball FX3 tables" also opens when the game isn't found: install it with Steam, or choose its folder. The screen shows where the game is (Steam or chosen folder) and why a chosen folder is no longer used (drive unplugged, executable missing).

### 0.2.2-essai.1 · 2026-11-20

- My account: the recovery code is checked with the flippers, without a keyboard. Among six suggested words, you pick the code's first three in order; each chosen word gets its number in its box (the word under the cursor shows in advance the number it would get), the last one can be picked again to remove it, and the screen offers "Start over" or "Quit".

## 0.2.1

- Add a table: the "From another installation…" entry carries the "BETA" badge, like the duplication-free import it offers.
- Table page, Files section: a script adapted for the B2S backglass or for the DMD folder now says what was changed, instead of "adapted by Cyber Pinball:" followed by nothing.

### 0.2.1-essai.40 · 2026-11-19

- Pinball FX3 on a cabinet whose buttons are joystick buttons (Pinscape, encoder in gamepad mode): the flippers now move through the game's menus. Those menus use the left and right arrow keys, which the flippers didn't send; each flipper now also sends the arrow on its side. You can reach the cabinet icon and turn on cabinet mode without a keyboard. In a game, the flippers still flip.
- Zen games: at the end of each game, the log counts the button presses sent to the game and those held back because the game wasn't in front.

### 0.2.1-essai.38 · 2026-11-19

- Setup wizard, buttons: a MagnaSave (or any other button) chosen for the quick reference, the VPX settings, the Windows desktop or "Quit without saving" keeps its key in the game. On a board in keyboard mode such as the CSD PinOne, a MagnaSave set on one of these menu buttons ended up with no key in the game buttons, its line empty, and did nothing during a game.
- Button mapping: a button that loses its key because another one took it now says so on its own line, in orange ("now on Extra Ball"), until it is mapped again; no line is ever empty.
- Button mapping: a button sent as AltGr (right Alt on a European keyboard) is no longer mapped twice; Windows sends a left Ctrl just before it, which the wizard took for one more button.
- Log: every button mapped, skipped or refused, and the keys accepted at the end of each mapping, are written to it; a report to the developers is enough to see what happened.

### 0.2.1-essai.37 · 2026-11-19

- A game that changes a screen's resolution during play (Pinball FX3 in 1080p full screen on a 4K playfield, for example) no longer shifts the front-end's screens: each window follows its role's screen, instead of showing the rotated playfield on the DMD screen and the DMD card on the backglass. A window found on another role's screen is logged and put back.
- Pinball FX, Pinball FX3 and Future Pinball: the front-end detects the screens the game draws on itself (cabinet mode, extra windows), from the game's own windows only; it leaves them to the game and no longer hides them. The other screens show their media according to "Media during play".

### 0.2.1-essai.36 · 2026-11-19

- Pinball FX3: when the game has never been opened on the PC, Cyber Pinball says so before starting the table: its cabinet mode isn't turned on there and the game would open on its home screen, in landscape. The message explains what to do in the game (cabinet icon next to the profile, "Activate", rotation, backglass and DMD); Start opens the game anyway to set it up, Exit goes back to the menu. The game encrypts these settings: Cyber Pinball can't write them for you, as it does for Pinball FX.
- Pinball FX3: only Fish Tales and Sorcerer's Lair are free; for any other table, the messages remind you it must be bought on the Steam account. For those two tables, the message after a very short game no longer suspects a missing purchase.

### 0.2.1-essai.35 · 2026-11-19

- Level up: the wheel table's music goes quiet during the badge or level animation, then resumes where it left off; levelling up now has a real fanfare (4 s) instead of two barely audible bell notes.

### 0.2.1-essai.34 · 2026-11-19

- Pinball FX and Pinball FX3 on a cabinet with joystick buttons: each button now sends the key the game expects, from its Controls > Keyboard screen, instead of the VPX encoder key. Flippers on Left and Right Shift, plunger and Start on Enter (launch, confirm), Exit and Pause on Esc (back, pause), MagnaSave on the Up and Down arrows (menu windows), nudges on Left Alt, Right Alt and Space. In the game's menus: flippers for the top bar, MagnaSave for the windows it opens.

### 0.2.1-essai.33 · 2026-11-19

- Accelerometer without an analog plunger: with a button plunger, or a plunger wired to another board than the KL25Z, the Pinscape nudging is now offered automatically at the "Tilt" step of the cabinet setup. A new "Accelerometer" line there picks the board, or "None".
- "No analog plunger" no longer turns the accelerometer off: this choice used to cut nudging in VPX too, and the tilt bob test stayed still.

### 0.2.1-essai.32 · 2026-11-19

- "Encoder default keys" (System menu > Cabinet > Cabinet setup, and VPX settings) no longer replaces the buttons with a single press. On a cabinet with joystick buttons (Pinscape, encoder in gamepad mode), it stays visible but greyed out: keyboard keys can't replace these buttons, and none would respond anymore. The screen it opens says why and offers to redo the "Buttons" step. On a keyboard cabinet, it first says what will change, with "Cancel" preselected, and "Replace" has to be chosen on purpose. The replaced mapping is always kept: "Restore the previous buttons" puts it back. Every reset and every restore is written to the log.

### 0.2.1-essai.31 · 2026-11-19

- Cyber Pinball is no longer mistaken for a Trojan by antivirus products that watch program behaviour (Kaspersky had quarantined it at startup). Its PowerShell scripts now run from readable files, never encoded, without bypassing Windows' execution policy, and the technical sheet no longer collects the list of installed antivirus products.
- The automatic firewall repair now runs a readable script, stored in a ProgramData folder that only administrators can modify. On a PC where it was already allowed, Windows will ask for permission once more, the next time a firewall rule needs to be restored.

### 0.2.1-essai.30 · 2026-11-19

- Pinball FX and Pinball FX3 on a cabinet with joystick buttons (Pinscape, encoder in gamepad mode): each button sends the game the key a keyboard encoder sends for its in-game role, the same as in VPX (flippers on Shift, MagnaSave on Ctrl, Start on 1, plunger on Enter, Exit on Esc, credit on 5…). The cabinet works like a keyboard-encoder cabinet, in play and in the game's menus: flippers in the top bar, MagnaSave in the windows it opens. Volume buttons stay with Cyber Pinball.

### 0.2.1-essai.29 · 2026-11-19

- When a signing certificate is configured, the build also signs the binaries Cyber Pinball ships itself (VPX plugins, OpenXR layer, headset companion, DMD server), not only the executable and installers: a single unsigned binary is enough for some antivirus products to block the application.

### 0.2.1-essai.28 · 2026-11-19

- Pinball FX and Pinball FX3 on a cabinet with joystick buttons: in the game's menus, the cabinet's interface buttons do the same as on the wheel (Previous and Next on Left and Right arrows, Confirm on Enter, Back on Esc), on top of their role in play. A MagnaSave button used for Confirm or Back in Cyber Pinball also confirms or goes back in Pinball FX, which has no MagnaSave command; MagnaSave buttons no longer send the Up and Down arrows.

### 0.2.1-essai.27 · 2026-11-19

- Groups, rooms and private messages open on the latest messages, at the bottom, on the cabinet and on the phone: a group opened on its table of the week, and on the phone a thread reopened from another tab went back to the oldest message.

### 0.2.1-essai.26 · 2026-11-19

- Pinball FX on a cabinet: before each game, Cyber Pinball sets the game's forced display rotation in the same direction as its own playfield screens (the game's Options > Video, `LocalSettings.cfg` file). The table faces the player instead of staying in landscape. A PC with an upright screen keeps its setting.
- Pinball FX and Pinball FX3 on a cabinet whose buttons are joystick buttons (Pinscape, encoder in gamepad mode): these games don't read a joystick, only the keyboard and Xbox controllers. During the game, Cyber Pinball hands them the buttons as keyboard keys: flippers on Left and Right Shift (plus Left and Right arrows for the menus), Start and plunger on Enter, Exit on Esc, MagnaSave on Up and Down arrows, nudges on Left Alt, Right Alt and Space. Nothing to install (x360ce, JoyToKey).

### 0.2.1-essai.25 · 2026-11-19

- Real DMD: a PIN2DMD finally lights up, both in games and in the frontend. VPX 10.8.1's DMD module cannot drive it (its support was not compiled in), so Cyber Pinball's DMD server now drives it itself, in the frame format other frontends use (with the colour order read from the board), and VPX sends it its frames during games.
- Real DMD: the DMD server finally receives frames, for every model (ZeDMD included). The one in VPX's DMD module dropped every connection on Windows and spun idle while flooding the log; Cyber Pinball now has its own.
- Real DMD: for a PIN2DMD, the DMD server runs even with "Menu image: no"; the PIN2DMD then stays dark between games.
- Real DMD: the log says why a PIN2DMD does not open (no card, open refused, interface taken, unknown name), with the libusb code.

### 0.2.1-essai.24 · 2026-11-19

- Moving the table shown on the wheel to the bin no longer fails with "operation not permitted": Cyber Pinball no longer keeps its videos open while they play, so Windows lets its folder move.

### 0.2.1-essai.23 · 2026-11-19

- Setup wizard, button mapping: every screen now says plainly how to skip a button the cabinet doesn't have, go back, finish the step and fix a mistake. Two new mouse actions: "Skip this button" (optional buttons) and "Finish mapping" (once the required buttons are mapped, the others keep their current key). "Default keys" is now called "Encoder default keys" for the game buttons.
- Setup wizard: a step bar at the top of every screen, one numbered dot per step; the current one shows its name and progress ("Interface buttons · Button 1 of 4", "Screens · Role 2 of 4", "Sound · Output 1 of 3"), replacing the line that said so in the middle of the screen.
- Setup wizard with keyboard and mouse: every step (plunger, tilt, screens and roles, orientation, diagonal, sound, speakers, summary, end) has clickable on-screen buttons, each showing the keys that do the same thing (arrows, Enter, Esc, Backspace, or the cabinet buttons). The whole first setup can be done from a PC, remote desktop included; only button mapping needs the real cabinet buttons to be pressed.

### 0.2.1-essai.22 · 2026-11-19

- Jukebox: the fix for local tracks stopping every few seconds now works in the installed application. The separate reader was not shipped with it, so the Jukebox fell back to the old playback.

### 0.2.1-essai.21 · 2026-11-19

- Project page on GitHub: it now says right away that Cyber Pinball installs next to PinUP Popper, PinballX or PinballY without touching their installation, and takes over their tables without duplicating them when they are on the same drive.
- For developers: an English guide (CONTRIBUTING.md) explains how the code is organised, how to build and test it and how to propose a change; the comments of the main core modules are now in English.

### 0.2.1-essai.20 · 2026-11-19

- A table saved by a newer VPX than the one that plays it (a 10.9 prerelease and Cyber Pinball's VPX 10.8.1) is detected: the Diagnosis and the Cabinet health report it, installation says so, and the game is refused with an explanation instead of failing. If a recent enough VPX is already in System menu > Cabinet > Other VPX versions, the Diagnosis offers to play it with that VPX and installation picks it by default; otherwise, Cyber Pinball says where to add one.
- The script of such a table is read straight from the file, without launching a VPX that cannot open it and would stay stuck on its error window.
- A 10.9 prerelease added to the other VPX versions is named with its revision ("VPX 10.8.1.6012"), so it is no longer mistaken for 10.8.1.

### 0.2.1-essai.19 · 2026-11-19

- Future Pinball tables (beta, first level, without BAM): System menu > Tables > Add a table > "Future Pinball tables". Cyber Pinball finds the game in the usual places (`C:\Games\Future Pinball`, the root and Program Files of C:, D: and E:), or in the folder you show it (remembered in `future-pinball.json`), and lists the `.fpt` files in its Tables folder; Start adds a table: its "Title (Manufacturer Year)" folder, the `.fpt` linked (same drive, no extra space) or copied, its name from the VPS database ("FP" format), otherwise from the file, then its front-end media. A `.fpt` picked with "Choose files…" or dropped on the window goes through the same add.
- Playing a Future Pinball table: `"Future Pinball.exe" /open "<table>.fpt" /play /exit`, started from the game folder, with the same game flow as Pinball FX (loading, taskbars, other open front-ends, hold Exit, statistics, back to the wheel). The game is recognised by its own process's window; opened as a window elsewhere, it is moved onto the playfield, while full screen stays where the game put it. If it closes without opening the table, the failure is reported at once.
- Future Pinball table sheet: what is specific to VPX (diagnosis, ROM, PuP-Pack, settings, DMD on the wheel, games with friends, scores) stays greyed out with its reason; the Files section shows the `.fpt`, the game found and that BAM isn't supported yet. The diagnosis now reads VPX tables only: never a "missing ROM" on another program's table.

### 0.2.1-essai.18 · 2026-11-19

- Feedback and ideas: every idea reads in your language. The service translates the title, the description and the team's reply into all of Cyber Pinball's languages as soon as an idea is published, including ideas already published; a small note marks translated text, and "See the original" on an idea's page shows what the author wrote.
- Feedback and ideas: "Already suggested? Vote instead" also finds ideas written in another language, and the word filter applies to translated text.

### 0.2.1-essai.17 · 2026-11-19

- Jukebox: videos and sounds played from disk no longer stop every few seconds. A heavy video (4K, with sound and picture stored far apart in the file) could freeze, sound included, whenever the front-end was busy; its files are now read by a separate process.
- Jukebox: every interruption while playing a local track is written to the log, with its cause (waiting for data, frozen picture, frozen sound) and how much was loaded ahead.

### 0.2.1-essai.16 · 2026-11-19

- Putting a table in the trash while one of its files is open elsewhere: the screen now says which file is held and, when Windows knows, by which program, instead of silently failing at every press. Any front-end action that fails is caught and explained the same way.
- Tables whose script sends the B2S backglass plain text where VPX expects a number: the fixed copy of the script is played from the very first game, without waiting for VPX to log its refusal.
- DMD folder put by mistake in the folder of another table, which does not load it: the diagnosis gives it back to its table (instead of copying it), and says so.
- DMD images that do not load: the diagnosis tells a missing image from an image that is there but unreadable.

### 0.2.1-essai.15 · 2026-11-19

- Bringing in tables from another installation (PinUP Popper, PinballX, PinballY, plain VPX) no longer duplicates their big files when it sits on the same drive as Cyber Pinball: tables, backglasses, PuP-Pack videos, images and sounds, ROMs and music become NTFS hard links, taking no extra space, and the original installation stays as it is. Only the small files VPX, PinMAME or the PuP-Pack may rewrite (.pup, .ini, .cfg, scripts...) are copied. The add plan shows what will be linked and what will be copied, with the space needed.
- Original installation on another drive than Cyber Pinball: the import screen and the add plan say so, with the space the copy will take, and explain that installing Cyber Pinball on the same drive avoids any duplication. Copying is still possible.
- No write by Cyber Pinball can change a file shared with another installation: before writing to a linked file (a PuP-Pack option, the backglass image taken from the .directb2s, a replacement...), its link is broken, and the original keeps its bytes and its date.

### 0.2.1-essai.14 · 2026-11-19

- Feedback and ideas: each status of an idea has its own badge (icon and colour), outlined until the team commits to it and filled once it does. "New", "Under review", "Planned", "In development", "Done" and "Not planned" are told apart at a glance, and an idea's page says what its status means.

### 0.2.1-essai.13 · 2026-11-19

- Tables without sound: after each game, the cabinet log says which sound outputs VPX opened, which ones it did not find, and the music it did not find. The diagnosis reports music not found during the last game, and sound muted by the table's own setting (volume at 0 in its .ini), with a way to bring it back.
- PuP-Pack whose music playlist is empty (Goldorak): the diagnosis reports it as a warning, and says the table will be silent until the pack is complete.
- Music named through a variable, or played by a script procedure ("PlaySong "theme.mp3""): it is now recognised, brought along with the table from another installation, and reported when it is missing.
- UltraDMD and FlexDMD tables: after each game, the cabinet log says which image folder the DMD used, how many images it loaded, and which ones are missing or in an unsupported format. The diagnosis reports images not found during the last game (a DMD that only shows its texts, in orange).
- Tables whose script sends text to the B2S backglass where VPX expects a number (Champions League 2023): VPX's backglass refused the call, and the table's initialisation stopped there ("Object required: 'UltraDMD'" all over the playfield). After a game where VPX logged that refusal, Cyber Pinball plays a copy of the script where a number written as text is converted, and where a call still refused no longer stops the script; the table itself is unchanged.

### 0.2.1-essai.12 · 2026-11-19

- The "table doctor" is now called the diagnosis everywhere, like the screen opened by "Diagnose and fix": "Open the table's diagnosis" in cabinet health, and the same word in the manuals and the project pages.

### 0.2.1-essai.11 · 2026-11-19

- Taking over a large existing installation: the scan no longer stops on "File size (…) is greater than 2 GiB". A multi-GB archive stored with the tables (a table's downloaded archive with its PuP-Pack) was taken for a ROM and read in one go; it is now recognized as an archive and left where it is.
- .zip archives are read through their table of contents only, whatever their size (Zip64 included), and fingerprints of ROMs, media and PuP-Packs are computed piece by piece: no file placed by the user is read in one go any more.
- The installation plan shows how much space it will take on each drive and how much is free. If space is short, it says so before copying ("Not enough space on D:\: 182 GB needed, 40 GB free") and offers "Check space again" instead of "Install".

### 0.2.1-essai.10 · 2026-11-19

- GitHub download page: release notes now come first in English, then in French, and the explanations about updating, the installers and the VPX license are given in both languages.

### 0.2.1-essai.9 · 2026-11-19

- Tables whose script shows a plain message with a single OK button (Goldorak: "UltraDMD userfiles directory … does not exist"): the game used to stop as if it were an error. The message is now accepted with OK, the game goes on and the message stays in the log. Questions (Yes/No, Cancel) and VPX errors still stop the game.
- UltraDMD tables whose script names its folder through a variable ("DirName = curDir & … & ".UltraDMD"", the most copied form): that folder is now recognised. It follows the table when another installation is imported, and the doctor reports it when it is missing. A folder named like the table ("Table.UltraDMD", "Table.FlexDMD") follows the table too.
- Script errors repeated during the game ("Object required: 'UltraDMD'" at every tick): the cabinet log sums them up in one line, with the script line and how many times.

### 0.2.1-essai.8 · 2026-11-18

- UltraDMD and FlexDMD tables: when the doctor moves a loose table into its own folder, it now also moves its DMD folder ("Table.UltraDMD"), which used to stay behind and leave the DMD empty.
- The doctor finds a DMD folder left at the top of the tables folder, or in another version's folder, and offers to put it with the table.
- A table whose script looks for its DMD folder in TablesDirectory (VPX's Tables folder, not the table's) now finds it in its own folder: VPX plays a fixed copy of its script, the table itself is unchanged.

### 0.2.1-essai.7 · 2026-11-18

- The file picker now opens sorted by name, like Windows File Explorer; "Sort by date" is still one gesture away.

### 0.2.1-essai.6 · 2026-11-18

- Script fixes never applied on a cabinet where the tables had already been read (Daredevil and Hellboy still stopped at every blink): Cyber Pinball kept what each table's script said, without noticing that a newer version could find more in it. A new script fix now makes it read the scripts again, from the tables themselves, without starting VPX.

### 0.2.1-essai.5 · 2026-11-18

- System menu > Community > Local play: for a cabinet that only plays locally, a single setting removes the whole social side at once, levels included: levels, XP and badges (player card, badge and level moments), friends, players online, messages, rooms, groups, instant games, online rankings, the Community medallion, the Community on the phone. The cabinet network stops; updates, What's new, tables and their scores stay. Nothing is deleted: "Bring the community back" restores everything, XP included.

### 0.2.1-essai.4 · 2026-11-18

- What's new: the players' reactions now always sit on their own line, at the start of each item, under the preview and the text.

### 0.2.1-essai.3 · 2026-11-18

- Tables that stop for a moment when one of their script's timers fires (Guardians of the Galaxy, Game of Thrones, and the tables that describe their `vpmTimer` timers as text): VPX compiled that text every time, and Windows had its antivirus scan it while the game waited. Cyber Pinball now plays a copy of the script where each repeated text is compiled only once; the table is not modified.

### 0.2.1-essai.2 · 2026-11-18

- Feedback and ideas: "Attach files…" adds files from this PC to a private report (the form and "Send a report to the developers"). They are chosen in the Cyber Pinball file picker, with the flippers, the mouse or the keyboard. Five files and 1.2 MB in all at most; a screenshot that is too large is shrunk rather than refused. The files are sent encrypted with the report, read by the team only, never published; only their name is sent, never their location on the disk. Start on a file in the list removes it.

### 0.2.1-essai.1 · 2026-11-18

- Phone: the Android Back button (or back gesture) now steps back through the remote's screens instead of closing it. It closes an open sheet, leaves a conversation, profile or page, goes up a section in Menus or out of a playlist in the Jukebox, brings the other tabs back to Screen, and goes back on the screen open on the cabinet. On the starting screen, it leaves the page as before.

## 0.2.0

- Community: the Community poster and the Players "My country" filter point to the right place (System menu › Community › Sharing and network, My account › My country); they still named the old Friends section.
- Phone, What's new: the cabinet's timeline on the phone too. The date and version head each day; each line has its thread and dot (green while it is new), its description, its "New" and "BETA" badges, its reactions at a glance and its small preview.
- Phone, an opened news item: its date, version, preview, full text and where to find it. The seven reactions are chips side by side, with each one's player count and yours highlighted; they used to be stacked one under the other, with no count.
- LED and feedback (DOF): a configtool configuration with addressable LEDs (directoutputconfig30.ini…) but no Cabinet.xml saying where they are connected is now reported, on the screen and in the Cabinet health, with the likely serial port of their controller (Teensy, or the CH340/CP210x bridge of a Wemos D1 or an ESP32). Until now the screen said "Nothing prevents DOF from lighting the cabinet" while the strips stayed dark; "Addressable LED strips…" now starts from that port.
- Real DMD: a common USB-serial bridge (CH340, CP210x) is no longer turned on as a ZeDMD by default when it did not answer like a ZeDMD in the last game, when the DOF Cabinet.xml points to it, or when addressable LEDs are still waiting for their controller. The Real DMD screen shows it for what it is ("COM3: USB-serial bridge, not a ZeDMD"); "ZeDMD: yes" overrides it.
- LED and feedback (DOF): reusing the old DOF configuration also reuses its Cabinet.xml when it has addressable LEDs, if it is consistent and its ports are connected.
- LED and feedback (DOF): strips described for a Wemos D1 now get the baud rate (2,000,000), compression and per-strip length its firmware expects; without them, the VPX DOF plugin talked to it at 9600 baud and nothing lit up. A Cabinet.xml reread in the editor keeps all its controller settings.
- What's new: the players' reactions now sit under the text of each line, as under a message, and four more items have their preview (your account, the Community on the phone, virtual reality, backups).
- Tables that stop for a moment at every blink of a light (Daredevil, Hellboy, and the many tables that copy the FlashForMs or SetFlash routine): their script redefined a procedure at every blink, and Windows had its antivirus scan each one while the game waited. Cyber Pinball now plays a copy of the script where a procedure is only redefined when it changes; the table is not modified.
- After a game with stutters, the cabinet log says what VPX was waiting on (Windows antivirus, script, video decoding, graphics driver).
- LED and feedback (DOF): a cabinet coming from PinUP Popper, PinballX or PinballY gets its configtool configuration back. Cyber Pinball looks for the old DOF on the drives (C:\DirectOutput, C:\vPinball\DirectOutput, Program Files…); when the VPX DOF plugin has no file, the screen and the Cabinet health show the folder found, and "Reuse the old DOF configuration" copies its directoutputconfig.ini and tablemappings files there, backing up what was there. The old DOF's GlobalConfig is never reused; its Cabinet.xml (Teensy, addressable LEDs) is shown next and reused only if it is consistent and no other one is already in place.
- Feedback and ideas: ideas posted before nicknames arrived get their author's nickname as soon as their cabinet is up to date, without voting again.
- Secret badges: their glitchy "signal caught" entrance now actually plays; a rule mistake replaced it with the regular badge entrance.
- Phone, Scores: a summary of "My level" at the top (the level, the tier, the bar, this week's XP); a tap opens My level full screen, as on the cabinet: the bar, the week, this week's rankings, the closest badges drawn as on the cabinet, then "My badges" and "How to earn XP".
- Phone, Scores: a "One table / All tables" switch. All tables: one line per table, the most recently played first, with each table's leader and your place, at the chosen scope and period; a table without a ranking stays greyed out with its reason. Tapping a line opens that table's scoreboard.
- Phone: a bell in the Community top bar, with the number of unread notifications. It opens the recent activity, day by day; each line leads to its screen: a friend's or a group's thread, a profile, Players or a room open on the phone, the rest on the cabinet. "Clear recent activity" after a confirmation.
- What's new: the Community on your phone.
- What's new: each line of the list shows the players' reactions at a glance, the three most chosen and their total, marked in blue once you have reacted.
- Feedback and ideas: each idea shows its author's nickname ("by Ressort"), and its page lists its supporters, with their flags, most recent first. Your nickname joins them when you vote. Votes given before this version still count, without a name.
- Phone, Messages: "Create a group" and "Public groups" at the top, then the group invitations you received (Accept, Decline), before the conversations. Creating a group opens on the cabinet, where the name is typed with the phone's keyboard.
- Phone: "Public groups" full screen: search a group by name, join it, see its preview (its table of the week, its members); your own public groups are marked "Already a member", a full group is greyed out with its reason.
- Phone, a group: its table of the week ("Play" launches it on the cabinet) and its ranking at the top of the thread, the author's nickname above each message; the ⋮ menu gives the members (and their profile), invite friends, mute or unmute the group's notifications, leave it after a confirmation.
- Phone, Players: the open instant games at the top (Join; a game on another version of the table stays greyed out with its reason), then "Open an instant game": the table picked on the cabinet by default, "Change" for another one, 2 to 4 players.
- Phone: "Your game" full screen: the taken and free seats, the start, the time it closes if it is not full, invite online friends, cancel it (or leave it) after a confirmation.
- What the phone cannot do during a game (create a group, play the table of the week, join or open an instant game) stays visible, greyed out, with its reason.
- Tables whose DMD runs through FlexDMD (JP tables such as Hellboy or Daredevil): loading their images ahead now also covers the ones whose name the script builds (Hellboy's DMD letters) and every image of large tables (Daredevil was cut short). Parameters that are not image options are no longer sent to FlexDMD.
- When a game stops for a moment, the VPX log now says what VPX was doing during the stop (script, video decoding, plugin, graphics driver): one report is enough to find why a table lags.
- Development: the test doubles of the app's services and hosts (cabinet network, table screen, live games, friends' content, downloads, feedback, built-in browser, phone, score boards) each have a factory, typed on the real interface, that fills in neutral values around what a test or a demo provides. A member added to an interface is handled once, in its factory and in the branch that adds it: the 111 hand-written doubles in tests and demos now go through them, and a test rejects any new hand-written copy as well as any override that is not a member of the contract.
- Badge moment: the veil stays in place from one badge to the next, the table screen no longer flashes back under the next badge.
- Phone, Rooms: the room is picked at the top (yours, World, the active ones, "Other countries…"), independently of the one open on the cabinet; writing and canned phrases go to the picked room.
- Phone, Rooms: tapping a line opens its options, as on the cabinet: react (seven reactions), reply (the field starts with @nickname), see their profile, send a friend request, ignore them, report the message with a reason, block them; on your own line, delete it. Blocking and deleting are confirmed on the phone. Reactions show under each line.
- Phone: a line hidden by moderation is now hidden on the phone too, where it was shown in full.
- Phone, Community: the "Players" tab now mirrors the cabinet's list, with received friend requests on top (Accept, Decline), filters as chips (All, My country, Nearby, Same tables) and players grouped as on the cabinet, each with their flag.
- Phone: tapping a player opens their profile, the same as on the cabinet: level, official badges, activity with likes, public groups; send a friend request, write to a friend, invite them to a game or browse their library (on the cabinet), and under "More" hide their activity, remove them from your friends or block them, after a confirmation on the phone.
- Phone: the Community tabs become Messages, Players, Rooms and Scores; the unread count moves to a capsule in the corner, so "Messages" is no longer cut off.
- Tables whose DMD runs through FlexDMD with images stored in the table (JP tables such as Hellboy or Daredevil): these images are now loaded during the loading screen instead of when first shown, which stopped the game for a moment, flippers included. The table is not modified.
- What's new: on an enlarged item, react with one of the seven message reactions (👍 ❤️ 🥰 😆 😮 😢 😡). Each tile shows how many players chose it, all over the world, and yours is marked; Start on it removes it. One reaction per cabinet and per item; deleting your account also erases your reactions.
- Player profile: a record's or badge's "Like" now shows a thumbs-up instead of a star, so it is clear you can like it; the thumb is filled once you have liked it. The same thumb appears on the "Liked by" screen, the notification for a like you receive, the experience points breakdown and the "Appreciated", "Popular" and "Generous" badges.
- New section System menu > My account, at the top: protect and transfer your account, nickname, avatar, country, badges, public profile, what others see, and account deletion.
- Backup copy of the account, written automatically outside the Cyber Pinball folder: a reinstall, even in another folder, finds the account and offers to take it back on first launch.
- Recovery code: 24 words to write down, or their QR code to photograph, which bring the account back on any PC; two words are asked again to check it is written down.
- Optional password: the nickname becomes the ID, and the account is kept encrypted on the Cyber Pinball server, which cannot open it; at most ten failed tries per hour.
- "I already have an account" on first launch: take back an account with its code, its password, a backup or the PC's backup copy.
- The Friends section is now called Community, like the wheel medallion; "Sharing and network" only keeps the network there.
- Fix: the avatar picture is now included in backups.
- Tables whose DMD runs through UltraDMD or FlexDMD: their oversized videos, which VPX 10.8.1 decodes whole for every scene (the game froze for one to several seconds, flippers included), are brought down to the DMD size before the game; they look the same, and the original goes to Cyber Pinball's recycle bin. Health and the table's sheet point it out.
- PuP-Packs with options whose current option declares no screens (Hellboy, Daredevil, 24…): their screens are now declared before the game, as for packs without options; the pack shows again.
- Real DMD (beta), PIN2DMD staying dark during games with "Menu image: yes": the DMD server that could not find the display kept searching for it during the game and held on to the board, so VPX could no longer open it. It now stops after 20 seconds without an answer, and always before a game where VPX drives the DMD itself.
- Real DMD: the PIN2DMD check now does everything VPX does, up to reading the board's name. A board that does not give its name, or gives a name VPX's DMD module does not know (it only accepts PIN2DMD, PIN2DMD XL and PIN2DMD HD), is reported with the name it gave, on the "Real DMD" screen and in the cabinet Health.
- Real DMD: when the DMD server cannot find the display, the "Real DMD" screen and the Health say so, with the cause found by the PIN2DMD check, and VPX takes the DMD back itself during games.
- Feedback and ideas, form: "Send to the team only" now comes first, then "Publish publicly", so what should stay private is no longer published by mistake; for a reported problem, the private option is the highlighted one.
- Phone: canned phrases and reactions now show as chips, side by side on at most two lines, and the strip scrolls to the right when there are more; no more one big box per phrase in the Screen view ("Write in the room", "Reply"), and the same chips in the room, a friend's thread and the in-game messages, with reactions on their own line above the phrases.
- Community medallion: the playfield poster shows your level (its tier and its bar), your place in the worldwide and national rankings, and your week in one line (XP earned, places this week). A place not known yet keeps its box, greyed out, with the reason. To keep it light, the country room now only shows on the backglass poster.
- Failed game: a flipper sends a report to the developers in one press (the problem already filled in, the technical sheet attached, encrypted and anonymised), a description remaining optional.
- VPX crash whose automatic report has been sent: a 👌 box under the error says the team has been told and will look into it; the flipper then only adds your details.
- Table Diagnosis: "Send a report to the developers" attaches the findings, what was just repaired, the technical sheet and the logs.
- Other VPX versions: a table can be played with a VPX already installed on the PC (10.8.0, 10.7…). It is added in System menu > Cabinet > Other VPX versions, where those of the PC's other installations are offered right away; it is then chosen on the table's sheet (Manage table, "Played with") and in a table's installation plan. As long as no other VPX is added, none of this shows.
- A table taken over from another installation keeps the VPX that played it: Cyber Pinball finds which executable launched each table there, and the installation plan keeps that VPX if it is in the list.
- Cyber Pinball launches that other VPX with its own settings (screens, backglass, DMD, VPinMAME, B2S Server, PinUP Player), without ever writing to its folder. Virtual reality, in-game display adjustment, games with friends, Vision 3D, Cyber Pinball's VPX settings and PuP-Pack preparation stay with its own VPX; the sheet says so.
- Tech sheet: the cabinet number ("7KQ2-M9XD"), on the last line of the Cyber Pinball block, to give to the team so they can find this cabinet's reports.
- VPX files replaced outside Cyber Pinball (another VPX copied over it): Cabinet health and the tech sheet name them, with their version, and "Put the original files back" takes them from the verified VPX archive, leaving the rest of the folder alone.
- VPX stopping before writing its log: the failure screen says "VPX stopped while starting", a VPX fault rather than the table's, and Start puts its original files back when they changed.
- Cyber Pinball always launches its own VPX executable, even when another VPX was put in the same folder.
- Crash report: the VPX crash report (crash.txt, call stack) is attached, and a VPX log older than the launch is attached as "earlier game" instead of passing for the crash's log.
- Leaderboards: players' levels now also show on scores published before levels arrived, taken from their public card.
- Leaderboards and Leaderboards > Players: Start moves to the next scope (Friends, National, World), Exit goes back; a cabinet whose MagnaSave buttons confirm and go back in the OS can finally change scope.

## 0.1.15

### 0.1.15-essai.8 · 2026-11-17

- Profile: a badge name no longer breaks in the middle of a word ("Ambassado / r"), and each medal shows below it the XP it awards, in the colour of its rarity.
- My badges: a badge not yet earned says what it awards ("+400 XP to earn"), secret badges included.
- My public profile: the reward for invited players is shown (+100 XP per invited player, +25 XP for each of their tiers, Ambassador badge from the first one), with a nudge to introduce Cyber Pinball to friends while nobody has been invited yet.

### 0.1.15-essai.7 · 2026-11-17

- The pills at the top of the screen (profile, badges, friends online, downloads) can now be clicked from the System menu and other full-screen pages, not only from the wheel; "Back" returns to the page you came from.

### 0.1.15-essai.5 · 2026-11-17

- Another cabinet program still open during the game (PinUP Popper, its PuP-Pack player, dmdext…) is now shown over the game, even if you chose to carry on at startup; it is noted with the game's measurement and mentioned in “The table is sluggish on this cabinet”.
- Adjusting the display in game: the reminder says why “Save” is greyed out (nothing changed) and that Launch turns it back on.

### 0.1.15-essai.4 · 2026-11-17

- Badge unlocked and level gained: on the desktop, the stars and dust of the background spread across the whole screen, on both sides of the badge, instead of crowding on the left.

### 0.1.15-essai.3 · 2026-11-17

- Catalog: a version's edition (JP's Space Cadet's "Galaxy Edition", for example) is shown before its authors and can be searched. "Space Cadet Galaxy Edition" finds the game and puts that version first, and a file that names the edition is recognised as it. A version's VPS note ("Pup Pack installation is REQUIRED") is shown too.
- Doctor: a PuP-Pack made for another version of the game is reported ("PuP-Pack made for another version of the table"). When the table script doesn't drive PuP, the pack shows nothing without events this script never sends, and the backglass stays black: the finding says so, with the expected numbers and the ones the script sends.

### 0.1.15-essai.2 · 2026-11-17

- What's new: levels have their line there, with a badge moment as the preview; "Try it" opens "My level". A cabinet that had already seen everything gets the red dot again for this new item.

### 0.1.15-essai.1 · 2026-11-17

- My badges shows each badge's artwork, in its shape and rarity: an earned badge shines, with a glow in its colour and a passing gleam; a badge not yet earned stays grey and dim. The closest badges, in My level, show the same artwork.
- A table brought in from another installation keeps the framing that had been set for it there: Cyber Pinball switches it to manual framing for that table alone, as long as the game still faces the right way on your cabinet.
- A framing set for a table, in game or brought in, is no longer shown as a problem on its sheet; switching it back to automatic framing now lasts from one game to the next.

## 0.1.14

### 0.1.14-essai.47 · 2026-11-17

- DMD screen: when a table has two DMD media files, "(DMD)" and "(FullDMD)", the front-end shows the one whose proportions best fill the screen, whatever its name. A 21:9 "(DMD)" from PinUP Popper now wins over a 16:9 "(FullDMD)" on a 4:1 DMD, instead of leaving half the screen empty.
- Checking an added table: "DMD media filed under the wrong type" no longer asks you to keep one of the two files. It only appears when a DMD media file can be renamed to match its proportions, in one step; when both names are taken, there is nothing to do.
- "No backglass" says what the backglass screen really shows during the game: the table's Backglass media, otherwise its title. It stays quiet when a PuP-Pack of the table fills the backglass or when the cabinet has no backglass screen, and no longer invites a VR table with its own room to get a .directb2s.
- Information with nothing to fix (a media file's proportions, no backglass) moves to a "Good to know" section at the bottom of the diagnostic, without "Ignore": checking an imported table keeps only what can be repaired at the top.

### 0.1.14-essai.46 · 2026-11-17

- A VR version of a table played on the screens no longer draws its VR room (cabinet, room, 3D backglass) for nothing: Cyber Pinball keeps it for the headset, without changing the table, and says so on its sheet.

### 0.1.14-essai.45 · 2026-11-17

- DMD shown on tables that set it for desktop mode: some tables (JPSalas's JP's Space Cadet v7.0, for example) pick their DMD with a VPX menu option (F12) that defaults to "Desktop DMD", a DMD drawn in the desktop-mode scenery, invisible on a cabinet. On a cabinet with a DMD screen or zone, Cyber Pinball now sets these options to FlexDMD in the table's .ini, at install time and before every game, without touching the table and never overriding a choice made in the VPX menu. The doctor shows this setting ("DMD set for desktop mode").
- In-game settings: a DMD the table doesn't send is no longer shown as "Hidden". VPX only shows the DMD window once it gets its first frame; the menu took that for a hidden DMD, which came back every game even after "Show". It now keeps the saved position and explains that the table sends no DMD.

### 0.1.14-essai.44 · 2026-11-17

- Every game is measured: Cyber Pinball logs how many frames per second VPX held, the picture freezes and the memory VPX used, and every report you send includes it.
- A table that is sluggish or stutters on your cabinet now says so in Cabinet health and on its sheet, with the figures of the last game; the notice goes away as soon as a game keeps up.

### 0.1.14-essai.43 · 2026-11-17

- ROM volume: Williams WPC machines (Monster Bash, The Addams Family…) and some Stern SAM machines keep their volume in their ROM's memory, not in VPX. Without memory, they play their factory volume (12 of 31 on WPC), often nearly silent next to the table's mechanical sounds. Cyber Pinball reads it and shows it on the table's page; it raises a low factory volume to the recommended volume (23 of 31) on its own just before the game, with the checksums redone.
- The ROM volume can be set in "Settings for this table" > Sound, from 0 to the machine's maximum, or left on automatic. A volume set at the coin door during a game (End, then 8 or 9) is kept as your choice. A low volume set in another front-end is reported in the table's diagnosis and in the cabinet's health, with "Raise the ROM volume"; a machine that does not keep its volume in memory says so, and reminds you of the coin door gesture.
- Invited players: on first launch, or later in System menu > Friends > My public profile, the cabinet asks "Who introduced you to Cyber Pinball?" (players on your local network first, your friends, or a directory search). The invitation counts after your first completed game: the profile of the player who invited you then shows "Introduced N players to Cyber Pinball", with their avatars. Your own profile never says who invited you.
- Each invited player earns the inviter 100 XP, then 25 XP for every tier they reach, and a notification announces their first game. Every cabinet checks the count: each invited player signs their arrival, and a machine only counts once.
- New "Community" badge family: Ambassador from the first invited player, Gatherer at five, Community builder at twenty; A voice that counts for your first review, feedback or suggestion, Idea machine at ten, and Your idea made it in when one of your suggestions lands in Cyber Pinball (with its notification).

### 0.1.14-essai.42 · 2026-11-17

- Waiting messages: a dedicated pill in the corner of the tables menu counts the unread messages from your friends and groups and the mentions in rooms; a click opens "Waiting messages", one line per conversation, with the community shortcuts.
- Recent activity: messages are grouped on one line per conversation ("3 messages from Nova", "4 messages · Les Flippeurs du Nord"), which opens the conversation and becomes read with it.

### 0.1.14-essai.41 · 2026-11-17

- Leaderboards: the screen opens on two doors, "Players" and "Tables".
- Leaderboards > Players: players ranked by their XP, among friends, in your country and worldwide, for the week (back to zero every Monday) or of all time; your place always stays visible.
- Leaderboards > Tables: all your tables are listed, the most recently played first, then from A to Z; a table without a ranking stays in the list, greyed, with its reason, and a search by name filters them.

### 0.1.14-essai.40 · 2026-11-17

- One screen per player: a friend's page and their public profile are now one and the same. A friend's profile also shows their presence, their library and the games they played, in the same activity list as the records and badges you can like, with the live game invitation and "Remove from my friends". My friends, the directory, messages, rooms, groups and Recent activity all lead straight to it.

### 0.1.14-essai.39 · 2026-11-17

- Consistent header: the System menu gear is now a round pill, the same size and height as the badges and friends pills, with the same hover; it is no longer offset from them.
- The player card (avatar, level, XP bar) and the badges pill now stay at the top of full-screen pages (System menu, My badges, help…), not only on the table screen.

### 0.1.14-essai.38 · 2026-11-17

- "Typing": in messages between friends, groups and rooms, the badge of whoever is typing (avatar, nickname and three animated dots) appears under the last message, on the cabinet as on the phone.

### 0.1.14-essai.37 · 2026-11-17

- **Public profile**: at the top, the player's level and its bar; their badges as medals, rarest first; then their country, number of friends, records, public groups and activity. A player whose cabinet does not have this version yet: "Level not known yet".
- Table received from a friend: its ROM is offered even when it is only in the friend's ROM library (found through PinMAME's shared folder); it used to arrive missing.
- A friend's ROM comes with their table's aliases (`pinmame\alias.txt`): a ROM loaded under another name starts on your side too.
- The parts screen of a friend's table warns when their cabinet does not offer the ROM the table asks for, before anything is received.
- Log: a download's title and a notification's subject are written in plain text, no more "[object Object]".

### 0.1.14-essai.36 · 2026-11-17

- Playing a table from the Library, a group or a game with friends while the wheel showed a medallion (Community, Jukebox, Collections): the loading screen now shows the table's name, and the wheel returns to it after the game.
- The French name of “Feedback and ideas” now says that problems can be reported there too, not only ideas.
- Pinball FX3 ("Pinball FX Classic" on Steam) in beta: System menu > Tables > Add a table > "Pinball FX3 tables" lists the tables installed with the game; you choose the ones you own, with their media, as for Pinball FX.
- Pinball FX3: Williams and Bally tables start in their classic mode; holding Exit closes the game and returns to the wheel.
- Pinball FX3: no cabinet code to ask Zen for since November 2024; turning cabinet mode on once in the game is enough, and Cyber Pinball explains it on the tables screen and on their page.
- Pinball FX3: a game shorter than 45 s shows on return the possible causes of a game stuck on its home screen (table not on this Steam account, cabinet mode not turned on) instead of a silent return.
- Pinball FX and Pinball FX3 now share the same code (Steam detection, entry, game, closing); the same machine in both games, or in VPX, keeps its own folder.

### 0.1.14-essai.35 · 2026-11-17

- Leaderboards: "Fingerprints of … tables being computed…" no longer stays on screen once the fingerprints are ready, and leaderboards received from the network right after opening show up without reopening the screen.
- Tables taken over from another installation (PinUP Popper, PinballX, old-style VPX): they now come with their settings. Their ROM's DIP switches (`VPinMAME\cfg`) and what their script had saved in VPX (table menu options, high scores of original tables, credits) are carried over, only each table's own; no more setting everything up again.
- PuP-Packs without `screens.pup`: PinUP Player used its default screens, VPX's PUP plugin creates none and the pack stayed dark. The screens the pack uses are now declared automatically before the game.
- Real DMD (beta): on a cabinet with a ZeDMD, VPX often crashed while closing after a FlexDMD or Serum-colored table: the DMDUtil plugin started looking for the display again during shutdown and was unloaded before it finished. Cyber Pinball now lets that search finish before VPX closes. A VPX crash that happens after the game ended is now reported as such, without blaming the table.

### 0.1.14-essai.34 · 2026-11-17

- **Levels**: your games, your progress, the weekly rankings, your badges and life between players earn XP, which raises a level that never goes down. Your player card (avatar, name, level and bar) stays at the top of the tables screen, next to your badges and online friends.
- **My level**, first in Community: the bar, latest gains, the weekly rankings with expected XP, the closest badges and the scale, "How to earn XP".
- **50 badges** in 11 families, from common to legendary, including secret badges; a new "My badges" showcase.
- **The badge moment**: back from a game, each badge earned gets its animation, with a background of its family, and its music; levelling up has its rays.
- The level also shows on the public profile, with the number of friends, and in a column of the score tables.
- **Public groups on the profile**: a player's public profile shows their public groups, with their number of members and table of the week; Start opens the group to join it. Never a private group.

### 0.1.14-essai.33 · 2026-11-17

- What's new (System menu > What's new): the big new things in Cyber Pinball, picked one by one, as a timeline; the date given once per day, a small preview, and Start to see one full size, read on and "Try it" straight away. A red dot invites you there, from the very first installation; the entry stays at the top of the system menu while they are recent, then in the Cyber Pinball section.
- Bringing tables in from another installation (PinUP Popper, PinballX, PinballY): tables now arrive with their ROM even when VPinMAME keeps it in another folder of its "rompath", has it under another name (VPMAlias.txt, old name), or is installed far from the tables; the ROM is read from the script VPX actually plays (the .vbs next to the table), or else from the original front-end.
- A ROM that cannot be found is reported with the folders it was looked for in, in the add plan and then on the table's sheet.

### 0.1.14-essai.32 · 2026-11-17

- Game parts: the recognised game's action is now called "Game: …" and the "Which game is it?" screen no longer mentions "VPS".

### 0.1.14-essai.31 · 2026-11-17

- Real DMD (beta): a PIN2DMD that was recognised but stayed dark during games now says why. Cyber Pinball opens it then releases it at once, as VPX will, at startup, after a game and on "Check again". Already opened by another program (dmdext, PinUP Popper…), a driver VPX cannot use, board not found: it is shown on the "Real DMD" page, in cabinet health and before the game, with what to do. When all is well, the row says "opened then released: VPX will be able to light it".
- Real DMD (beta): a program that often holds the real DMD (dmdext, PinUP Popper, PinballX, PinballY, another VPX) is reported before each game, for the ZeDMD and the Pixelcade too.

### 0.1.14-essai.30 · 2026-11-17

- Media suggestions: the screen goes straight to the results. At the top, the title and a single line; no more line per site or technical detail before the suggestions. "Search more" becomes the last tile of the list, like a next page: Start fetches the rest. Each entry's downloads show as an icon and a number (also in Game parts and when choosing a file).

### 0.1.14-essai.29 · 2026-11-17

- "Game media" now speaks plainly: what Cyber Pinball draws when a media item is missing is now called "Default display", what stands in for the game's file shows as "Instead: …", and the file shared by every table becomes the "cabinet shared media".

### 0.1.14-essai.28 · 2026-11-17

- Real DMD (beta): a ZeDMD, PIN2DMD or Pixelcade plugged into the cabinet is recognised on its own, without opening its port, and VPX lights it during games. Everything is set in System menu > Cabinet > DMD > "Real DMD": one choice per model (automatic, yes, no), the ZeDMD over Wi-Fi, and a missing driver shown on screen and in cabinet health.
- Real DMD (beta): "Menu image: yes" makes it show the menu's DMD between games too (clock, credits, Jukebox…); VPX takes it over as soon as a game starts, then hands it back afterwards.
- Real DMD (beta): a PIN2DMD still on the libusb-win32 driver of older tools, which VPX cannot open on most PCs, is reported with what to do (switch to WinUSB with Zadig). Cabinet health also says where to turn on the menu image.

### 0.1.14-essai.27 · 2026-11-17

- Mandatory nickname: at start, the "Your player profile" screen can no longer be left without choosing a nickname ("Continue" greyed out, Exit reminds you); it comes back as long as the profile keeps the default name, the avatar stays optional.

### 0.1.14-essai.26 · 2026-11-17

- Groups (Community): "Private groups" become "Groups", public or private. A private group appears nowhere, you get in by invitation; a public group appears in the public group list of every cabinet, and any player joins it with one press. The creator chooses the access when creating the group and changes it later in "Members". The chat, the table of the week and the leaderboard stay between members.

### 0.1.14-essai.25 · 2026-11-17

- Pinball FX (beta), add page: a media file downloaded from a site (VPUniverse, VPForums) is no longer taken by default; its card says its size, whether it is a pack shared by several tables (Cyber Pinball only takes the table's file from it) and that the site page opens during its wait. A Pinball FX logo pack already received gives each table its logo, from its number in the game ("Table_97.png").
- Media suggestions: a received pack of several games now only offers the table's file (1 instead of 386 for Back to the Future Pinball). Searches you resume ("Search for another title…", "Add words to the search…") show the title currently searched, and their field opens pre-filled with it.

### 0.1.14-essai.24 · 2026-11-17

- Technical manual: one page per section, lighter to open on GitHub; the contents page keeps the same links.
- Snappier table-management screens: a table's sheet, “Add a table”, game media and game parts, and Leaderboards read the disk when they open, then answer the flippers without reading it again. On a loaded cabinet (a PuP-Pack of thousands of files, hundreds of downloads), each press no longer freezes the screen.

### 0.1.14-essai.23 · 2026-11-17

- Faster, safer: launching a table no longer starts a Windows tool for each screen; table and PuP-Pack checks read far less from the disk; the checks run after startup no longer freeze the table screen or a game launch. Cabinet settings, files repaired by Cyber Pinball and those of a game between friends are written in one go: a power cut no longer leaves them half-written.

### 0.1.14-essai.22 · 2026-11-17

- Adding a table, “What it takes”: the screen is arranged by cabinet screen (backglass, display, playfield, wheel, sound). Each one first shows what is planned by default, with no account: the VPinMediaDB media, or else artwork drawn with the table’s name. Below, an “Other choices” block already shows their previews; Start opens the gallery. A banner at the top says what is really missing to play.
- Animated content: a play icon marks every video, GIF or APNG, and a note every sound. Already on the cabinet, the animation plays right away; still to download, the preview stays a picture and Start fetches the video or music, then plays it full size.
- Game parts: every known file for a part (backglass, PuP-Pack…) is in the list itself, with its preview, even when the site shows none. There is no separate list to open any more.
- Galleries: all tiles have the same height, and a picture no longer spills out of its frame.

### 0.1.14-essai.21 · 2026-11-17

- Pinball FX (beta): choosing a table first opens its page, as for a VPX table: the table, then each of its media files with its preview and source, to take or leave out. Nothing is added before "Add to the menu", which then downloads only the taken media.
- Pinball FX (beta): a table VPinMediaDB doesn't know ("Back to the Future Pinball") gets its logo, backglass and topper from the VPUniverse or VPForums entries the VPS database links to it, with your site account (Add a table > Site accounts). Without an account, the message after adding says what is missing and where to sign in. For tables added earlier: "Find missing media", on the "Pinball FX tables" screen. A .directb2s backglass is now also offered in "Game media", for every table.
- Game type: on the wheel, a chip before the manufacturer and year says which program plays the table, "VPX" or "Pinball FX". A cabinet that mixes both also gets a "Game types" group in the collections: Visual Pinball X, Pinball FX.

### 0.1.14-essai.20 · 2026-11-17

- A table's scoreboard now opens on this week's World ranking. Change the scope or the period (click, flippers, MagnaSave): your choice is kept and reopened next time, on every table, even after a restart. Without sharing, it opens on This cabinet. The phone's Scores view does the same and keeps its own choice.

### 0.1.14-essai.19 · 2026-11-17

- Private groups (Community): create a group with your friends, by invitation only. A chat, a table of the week chosen for everyone (Start launches it) and the group leaderboard on that table, filled by the published scores. Every member can invite their friends; an invitation never shows the messages before it is accepted. Everything goes between the members' cabinets, with no server: an absent member receives the messages when they come back.

### 0.1.14-essai.18 · 2026-11-17

- Media proposals and game parts: VPForums entries (and those the VPS database lists under a game) now show their preview, the image the author posted on their page, instead of "No preview". Their download count shows too.

### 0.1.14-essai.17 · 2026-11-17

- Game with friends: each cabinet keeps its own volume. The table's sound no longer drops (or rises) on the guest's cabinet: only the host's game settings travel (balls, ball save, tilt, extras), never their sound level.

### 0.1.14-essai.16 · 2026-11-17

- Pinball FX (beta): the "Pinball FX tables" list shows a thumbnail of each table. A table added to the menu gets its media in the background when they exist (logo, backglass, videos), otherwise at least its playfield image; tables added earlier find them through "Find missing media".
- Community: the number of players online, and that of your country, only shows above five (medallion, poster, System menu, phone); your online friends are always counted.

### 0.1.14-essai.15 · 2026-11-16

- Wording (French interface): Cyber Pinball's interface is now called "le front-end" instead of "le menu" across every screen, the manual and the project page; "menu" now only names real menus (System menu, VPX menu, service menu). The English interface is unchanged.

### 0.1.14-essai.14 · 2026-11-16

- Project page on GitHub: the Cyber Pinball trailer now shows at the top, right after "Download", in English on the English page and in French on the French page. Clicking the thumbnail opens the video on YouTube.

### 0.1.14-essai.13 · 2026-11-16

- A table's credits: Start on a line that has a page (VPUniverse, VPForums…) opens it directly in the cabinet's browser, with all its authors in the banner. While the line is selected, its QR code shows next to the options, to open it on your phone too. In guest mode the browser stays closed: Start shows the authors and the QR code.

### 0.1.14-essai.12 · 2026-11-16

- On-screen keyboard: the flippers browse the letters again after text typed on a keyboard, on the phone or through the emoji panel; they stopped responding once the field had received text.
- Emoji reactions: 👍 Like, ❤️ Love, 🥰 Care, 😆 Haha, 😮 Wow, 😢 Sad, 😡 Angry, in private messages (they replace Bravo, Rematch?…) and in the rooms: Start on a line, then "Réagir" (React). Reactions show as chips under the line.
- Rooms: when a line arrives in your room (or in a room you wrote in since yesterday), a discreet notification announces it in the menu, for up to two minutes. Setting: Community settings > "Nouveaux messages de mes salons" (New messages in my rooms).
- Rooms: when you leave a room, you stay present there for one more minute, and you no longer vanish while typing. The number of people present only shows above five.
- Rooms: "Clavier à l'écran…" becomes "Écrire…" (Write…), with an example of /me ("/me arrives" shows as "<Name> arrives", in italics). A line already read in the room is no longer announced afterwards.

### 0.1.14-essai.11 · 2026-11-16

- Moving to a new PC: on a new PC (no friends, no messages), restoring the old one's backup (Backups > Restore a backup) now offers “Take over “…”'s identity” by default: your nickname, friends and messages come over to the new PC, after a confirmation. The old PC must not connect again.

### 0.1.14-essai.10 · 2026-11-16

- Community: “Feedback and ideas” is now also at the bottom of the Community home; its “Back” returns there.

### 0.1.14-essai.9 · 2026-11-16

- Pinball FX (beta): "Install Pinball FX" finds Steam again; it was greyed out ("Neither Steam nor Epic on this PC") on a PC that had it. Cabinet schedule: the list of buttons that can wake the cabinet finally gives their names.

### 0.1.14-essai.8 · 2026-11-16

- On-screen keyboard: the keyboard's left and right arrows, and the new ◀ ▶ keys, move the position in the text; fix a typo in the middle without erasing everything.
- On-screen keyboard: a 😀 key opens an emoji panel next to the keys, without hiding the text. On a desktop, the Windows panel (Win + period) also types into the field.
- Messages and rooms: delete your message (Start on it, then “Delete this message…” or “Delete my line…”); it also disappears for the other players.
- Sharing and network: “Delete my account…” erases your account, here and on other players' cabinets (name, friends, messages, rooms, published scores, suggestions and votes), then Cyber Pinball starts again with a new account.

### 0.1.14-essai.7 · 2026-11-16

- Windows desktop: on return, you are where you left off (the "Borne" (Cabinet) section on "Bureau Windows" (Windows desktop), the open screen, the selected table), no longer on the wheel. Also when the menu relaunches to turn the screen, or after changing the language or the DMD type. On a keyboard, the Ctrl and Shift of Ctrl+Shift+D no longer change collection or move the selection: on their own, pressed or held, they stay MagnaSave and flippers as before.

### 0.1.14-essai.6 · 2026-11-16

- Installing a table: while a file is downloading, its card ("Table", "Fronton" (backglass)…) shows it itself, with the "Téléchargement en cours" (Downloading) badge, a green bar and the percentage, amount and rate. Likewise in the waiting list and in the game parts of an installed table. The message at the top of the screen stays.

### 0.1.14-essai.5 · 2026-11-16

- My avatar: taking a picture from the web (right-click, "Download this image") no longer closes Cyber Pinball. The crash came from any context menu clicked after an image or sound conversion (the ROM's music, for instance): fixed for all of those menus.

### 0.1.14-essai.4 · 2026-11-16

- Wizard, new cabinet: the first screen "Are your buttons already right?" now shows the interface buttons (previous, next, confirm, back) instead of the game ones. "Keep these keys" then offers the game buttons on these same buttons; "Change my buttons" opens the interface mapping.

### 0.1.14-essai.3 · 2026-11-16

- Wizard: the interface buttons (previous, next, confirm, back) are set first, since they drive the menus and the rest of the wizard; the game buttons are then offered on the same buttons. "◀ Previous" goes back to the step before instead of going round in circles, and each screen bears its step's name ("Interface buttons · Button 2 of 4").

### 0.1.14-essai.2 · 2026-11-16

- Instant games (Community): open a live game to everyone, on the table of your choice, choosing the number of players (2 to 4). It shows up for every player online; anyone can join, friend or not, if they have the same version of the table, and it starts by itself for everyone as soon as it is full. Also from a table's sheet ("Instant game"). The host is told of each arrival.

### 0.1.14-essai.1 · 2026-11-16

- First buttons screen ("Are your buttons already right?"): the flippers and arrows move from one choice to the other, as in any menu, without ever changing screen; Start or Enter confirm the selected choice. In 0.1.13, an arrow or a flipper kept the keys and moved on to the next screen.

## 0.1.13

### 0.1.13-essai.15 · 2026-11-16

- First launch: the wizard starts with "Are your buttons already right?", showing the current keys. Start, Enter or a flipper keep them and the wizard moves on; Exit or "Change my buttons" opens the button mapping. The countdown is always visible and no longer freezes while Visual Pinball X downloads: the keyboard works right away, and a Pinscape cabinet comes back to the mapping with any joystick button once VPX is installed.
- Cabinet buttons: on the summary, "Confirm" stays greyed out until every changed button has been pressed, with the remaining ones shown below it ("To press: Start ○ · Exit ○"). "Map all" becomes "Change all".

### 0.1.13-essai.14 · 2026-11-16

- Pinball FX (beta): Cyber Pinball also launches Pinball FX tables, bought on Steam or Epic. System menu > Tables > Add a table > "Pinball FX tables": choose the ones you own, and they join the wheel with their collections, favourites and statistics. Holding Exit (2 s) closes the game and returns to the menu. Not installed yet: "Install Pinball FX" opens Steam (or Epic) on its installation, and the table list shows up as soon as the game is ready. What Pinball FX doesn't provide (scores, playing with a friend, virtual reality…) stays greyed out on the table page, with the reason.

### 0.1.13-essai.13 · 2026-11-16

- Feedback and ideas (System menu > Cyber Pinball): a public board of the ideas and problems reported by players, most requested first. Vote for an existing idea or publish a new one (on the on-screen keyboard or the phone); similar ideas show up as you type. It can also be reached from the screen of a failed game ("Flipper : signaler ce problème", Flipper: report this problem), the tech sheet ("Envoyer un rapport" > "À l'équipe de Cyber Pinball", To the Cyber Pinball team) and the phone's ⋮ menu. At the first VPX crash, Cyber Pinball asks whether it may send crash reports; they go encrypted, readable by the team only.

### 0.1.13-essai.12 · 2026-11-16

- Cabinet buttons: a gamepad's D-pad (I-PAC, Pinscape Pico or Raspberry Pico board set to XInput gamepad) can be set up as buttons. Two identical button boards are flagged in the "Buttons" step and in Cabinet health: Windows can swap them from one start-up to the next.

### 0.1.13-essai.11 · 2026-11-16

- Cyber Pinball update: "Versions received" chooses between final versions and pre-releases. For whoever maintains Cyber Pinball, a private test channel adds "Private tests", which only their own cabinets see. A cabinet never goes back to an older version.
- Switching language no longer leaves text in the old one: "What's missing to play" on the sheet ("Resume: step 3 of 4"), the waiting list, Recent activity, downloads and their log, refused web search media and screen orientation all speak the chosen language, including what was recorded before the update.
- Community: every player's avatar shows everywhere, friend or not (Players online, rooms, leaderboards, public profiles, friend requests). A blocked player receives nothing; "Appear online to everyone" still applies.

### 0.1.13-essai.10 · 2026-11-15

- The installer speaks French or English: a small window offers the language at the very start (Windows’ language by default), and this choice also becomes Cyber Pinball’s. Pages, terms of use and uninstaller follow; `/LANGUE=fr` or `/LANGUE=en` for a command-line install.

### 0.1.13-essai.9 · 2026-11-15

- Scores written in the interface (My friends, messages, activity) follow the cabinet’s language: “3 215 480 250” in French instead of “3,215,480,250”. The online catalogue also gives file sizes in the cabinet’s language (“381 Mo” instead of “381.1 MB” in French).

### 0.1.13-essai.8 · 2026-11-15

- Phone remote: on Android, the Home screen shortcut finds the cabinet even when the router changes its address, without scanning the QR code. The phone offers it once (then in its ⋮ menu); it goes through t.cyberpinball.com, which sees neither the phone's key nor the cabinet's address: everything is encrypted. Can be turned off in System menu > Cabinet > Phone remote.

### 0.1.13-essai.7 · 2026-11-14

- Backups: choosing a level in "Sauvegarder maintenant" (Back up now) follows the flippers again, with no wait and no lost press; on a restore plan, including or excluding a part is immediate.

### 0.1.13-essai.6 · 2026-11-14

- Virtual reality: the alignment during a game is checked; if it did not take, the step says so instead of showing "Borne calée".
- Virtual reality: after the headset sleeps in the middle of a game, the table comes back to its place on its own; headset lying down, no more restart loop; a table whose settings ask for SMAA (refused by VPX in the headset) switches to FXAA for the game in the headset, without touching its settings.

### 0.1.13-essai.5 · 2026-11-14

- Virtual reality: a headset session that fails at start no longer passes for a stationary boundary or an outdated alignment, and Cyber Pinball no longer takes Air Link for the cable at the start of a connection. If a game in the headset closes abruptly with the table correction, the next ones start without it until the next update.

### 0.1.13-essai.4 · 2026-11-14

- Virtual reality: in the middle of a game, when the headset is taken off and put back on, the table stays in its place on the cabinet (the Quest redoes the room, Cyber Pinball corrects VPX at once).

### 0.1.13-essai.3 · 2026-11-14

- Virtual reality: Link cut then back, Cyber Pinball finds the room measurement again on its own; the cabinet is never moved again from the boundary of a past connection.

### 0.1.13-essai.2 · 2026-11-13

- Virtual reality: a cabinet aligned before this version says so when the headset is first put on and offers the alignment once; it then puts itself back in place.

### 0.1.13-essai.1 · 2026-11-13

- Virtual reality with Air Link: the cabinet no longer follows the head when the headset is put back on. Cyber Pinball recognises the Quest remaking the room, measured on the head at that very moment, and puts the cabinet back in place at once, at the menu as in a game, height included; the Quest boundary, read again through a new session when needed (a short black), confirms it. Moving the headset around in the hand no longer moves anything.
- Rooms: the ready-made phrases can now be set (Community settings > Ready-made phrases, or "Manage phrases…" from "Write in the room"): add with the on-screen keyboard or the phone, edit, move up, move down, delete, restore the original ones. `{table}` in them becomes the table chosen on the wheel. The phone offers the same ones, "Thanks!" included.
- 3D vision with the Kinect: the perspective follows your head from the start of the game. The Kinect now turns on as soon as you press Start, while the table loads and you are still moving (it only picks up a player who moves), and stays on for two minutes after the game, for the next one. The 3D vision screen says how long it took to track your head in the last game.

## 0.1.12

- DMD position during a game: a width, height or format changed now fills the new position at once, with no black bars and no DMD left small in a corner, without waiting for the next game.

### 0.1.12-essai.15 · 2026-11-13

- Players online: the list shows every player your cabinet has come across, even offline. Those online come first ("Online in France", "Online elsewhere"), their badge ringed in green, with what they are doing below ("Playing", "Online"); the others follow under "Offline", your friends first, with when they were last seen.
- Each player's flag is before their name; a player who has not given their country has the Cyber Pinball flag, a comet ball (players, leaderboards, chat rooms).
- Writing in a chat room: the latest messages stay above the ready-made phrases, so you reply knowing what was just said; the phone's QR code is back to its normal size, below the phrases.

### 0.1.12-essai.14 · 2026-11-13

- Table details: the “PuP-Pack” line shows as soon as the table has a pack, even with no options to choose; Start opens its part, where it can be disabled.

### 0.1.12-essai.13 · 2026-11-13

- Tables that crashed VPX at launch (“0xC0000005, memory access violation”) because of an empty backglass: a .directb2s file with no image at all, often left behind by another cabinet frontend (seen on Indiana Jones coming from a PinUP Popper installation). VPX’s backglass plugin crashes on it at the very first frame. Cyber Pinball now moves that file to the trash by itself, on installation and before each game: the table plays, with its PuP-Pack. The table doctor also reports it (“Backglass without an image”).
- Virtual reality (Quest with a roomscale boundary): the cabinet stays on the real one when Link moves the room. Cyber Pinball re-reads the Quest boundary and puts the cabinet back in place by itself, with no gesture and no controllers; if the boundary was redrawn, the alignment is offered once. The "Automatic alignment" option (controllers laid on the lockbar) is gone: the cabinet now puts itself back on the room's outline. When Air Link remakes the room as the headset comes back, Cyber Pinball measures the move on the head itself and puts the cabinet back in place, height included, without offering the alignment when the head confirms it.
- Virtual reality: when the Quest moves the room as the headset is put back on (frequent with Air Link), Cyber Pinball notices: the cabinet puts itself back on the Quest boundary when the head position confirms it, otherwise the alignment opens and says so.
- Virtual reality: the headset readings finally start with Meta's current software (they looked for a file under another name).

### 0.1.12-essai.12 · 2026-11-13

- DMD position in game: hiding then showing the DMD again takes effect at once, without restarting the table (before, a hidden DMD only came back at the next game). The frame showing the DMD now reaches the bottom of the screen, and when VPX has no window for the DMD, it shows a preview of the place it will take.
- Virtual reality: Cyber Pinball keeps Windows' precise timer for VPX during the whole game in the headset, and no longer captures a hidden VPX window: it was at that capture, eight seconds after the start, that games dropped to 28 frames per second on every table. After each game the log says whether the frame rate was capped at a plateau and whether the timer held.
- Virtual reality: quitting a game with the headset off freezes VPX, which waits for a frame the headset no longer asks for; Cyber Pinball closes it as before, and the log now says the game was over, not crashed.

### 0.1.12-essai.10 · 2026-11-13

- Add a table > "From another installation…": a table kept in its own folder (`Tables\<Name>\`), at any depth, now comes with that whole folder, its PuP-Pack, its ROM (even unzipped), its save, colours, sounds, music and all its media (loading video, topper…), found under every name PinUP Popper, PinballX or PinballY gives them. Logs, crash reports and original archives are no longer copied.
- "From another installation…" first shows the tables you actually play: those in your PinUP Popper playlists (or enabled in PinballX and PinballY), with the names of their lists. "Tick the list" ticks them all at once; "Show every table on the drive" adds the copies and old versions.

### 0.1.12-essai.7 · 2026-11-13

- Virtual reality: the controllers drawn, the command to use in green, also in the in-game pause ("Align the cabinet"), at each step of the controller wizard, and in the headset menu's legend.

### 0.1.12-essai.6 · 2026-11-13

- Virtual reality: the cabinet alignment shows the controllers drawn, the command to use in green, and reminds at the bottom that you can align again any time by pressing both sticks down for 3 s. The gesture is explained the same way the first time the headset is worn and when the triggers are held instead.

### 0.1.12-essai.5 · 2026-11-13

- Table wheel: the MagnaSave buttons change collection without showing the list of collections over the tables any more; only the marker under the title changes. The full list opens from the Collections medallion.

### 0.1.12-essai.4 · 2026-11-13

- Buttons: a cabinet button can now lead straight to the Windows desktop (System menu > Cabinet > Cabinet setup > Interface buttons > “Windows desktop”, optional). One press, from any menu screen, frees every PC screen; if it is a joystick button (Pinscape, encoder in gamepad mode), pressing it again on the desktop brings the menu back.

### 0.1.12-essai.3 · 2026-11-13

- Virtual reality: in a game, both triggers pressed together at the "Align the cabinet" step align only once. In the menu, holding both triggers reminds you that the gesture uses both sticks.

### 0.1.12-essai.2 · 2026-11-13

- Table wheel: new Collections medallion, after the Jukebox and Community, with its animated star. Start opens the list of your collections (All, Favourites, Recent, manufacturers, decades, your own); Start on one shows it on the wheel, Exit goes back to the medallion. When selected, it shows its poster on the playfield and backglass. It can be hidden in System menu > Tables > Wheel.

### 0.1.12-essai.1 · 2026-11-13

- Virtual reality: the log records what the headset passes on (room boundary, head and controller positions, each button), in the menu as in a game, to prepare an alignment that holds from one Link connection to the next. Nothing changes in use.

## 0.1.11

### 0.1.11-essai.53 · 2026-11-13

- Virtual reality: new "Automatic alignment" option (System menu > Cabinet > Virtual reality, off by default): both controllers laid on the lower corners of the table, still for one second, and the cabinet aligns again by itself, in the menu. Never with the controllers in the hand.

### 0.1.11-essai.52 · 2026-11-13

- Virtual reality: when the Quest's boundary changes (stationary or roomscale, or another size), the cabinet alignment is offered only once in the menu. After each game and each new alignment, the log says whether the room stayed in place or by how much it moved.

### 0.1.11-essai.51 · 2026-11-13

- Virtual reality: at the "Align the cabinet" step in a game, a trigger pressed fully no longer aligns twice in a row; at the end of the game, the log says which controller commands arrived.
- Virtual reality: both thumbsticks held 3 s open the cabinet alignment also from the "Headset controllers" screen, which closes without changing anything; each step of the gesture is written to the log.

### 0.1.11-essai.50 · 2026-11-13

- Menus: the flippers always follow the screen's order, top to bottom: the tabs, then the list, then the actions, never jumping back up to the tabs from the bottom of the list (Leaderboards, Players online). A setting you cycle through (the Leaderboards period, a filter, an option) keeps the selection on it at each press, and coming back from a screen (a table's leaderboard, a profile) puts the selection back on the item you left from.

### 0.1.11-essai.49 · 2026-11-13

- Virtual reality: taking the headset off in the menu no longer restarts the headset menu; it resumes where it was when the headset comes back, without going through the Meta Horizon Link home.
- Tables wheel: scrolling fast no longer doubles the medallions (the chosen table's green halo now always glides with it), and each press asks the display for three times less work: the wheel keeps up better with bursts.

### 0.1.11-essai.48 · 2026-11-13

- Community: the "Leaderboards" door on the home screen opens the leaderboards of all your tables (each table's leader, their score, your place), in This cabinet, Friends, National and Worldwide tabs, over the period of your choice; it no longer opens a single table's board, the one left chosen on the wheel. An empty room simply says "Nothing new for now".

### 0.1.11-essai.47 · 2026-11-13

- Williams and Bally tables from the 1990s (Medieval Madness, Terminator 2, The Addams Family…): they no longer run their several-second “TESTING…” check before every game. The « Démarrage rapide des ROM » (Fast ROM startup) setting (« Réglages de VPX » (VPX settings), « Essentiels » (Essentials) tab) is on by default, unless you had already set it; rules and scores unchanged.

### 0.1.11-essai.46 · 2026-11-13

- Virtual reality: in System menu > Cabinet, the virtual reality row shows again whether it is on, with its Beta badge. The alignment no longer opens by itself the first time the headset is worn: only when the headset is put back on with a stationary boundary.

### 0.1.11-essai.45 · 2026-11-13

- Opening on a cabinet with a vertical playfield: leaving the animation, the playfield no longer flips to landscape for a moment (nor at the end of a game), and the opening breath's chord lands right on the playfield's burst instead of coming before it.
- Cabinet setup: every screen now states, under "Quit without saving", the gesture that leaves at this step (Exit held 2 s, or any key held 3 s while buttons are being recorded). A cabinet button can also be assigned to it (Interface buttons > "Quit without saving"): one press asks the question, a second leaves without changing anything, at any step, full wizard or single step.
- Buttons: a cabinet button already used by another role is no longer refused; it moves to the new role, the old one is emptied and the screen says so (asked again if it is required). A cabinet whose buttons are all taken can now swap them.

### 0.1.11-essai.44 · 2026-11-13

- Juke-box on several outputs: the sound no longer slows down and speeds up. Each output now has its own playback of the song, clocked by its sound card, and they all stay aligned. In the Juke-box management, the chosen tile at the top (Import from YouTube, New playlist, YouTube account, Juke-box settings) finally shows: green frame and tinted background.

### 0.1.11-essai.43 · 2026-11-13

- Community: when the medallion is chosen on the wheel, its poster shows behind the wheel and on the backglass, like the Jukebox one: the number of players online, those from your country and your friends, your country's room with its last line, and the friends online.

### 0.1.11-essai.42 · 2026-11-13

- Juke-box settings: a section of its own (System menu > Media > Juke-box settings, and at the top of the Juke-box management) gathers its settings. The Juke-box can play on several outputs at once (the backglass, the playfield screen, a subwoofer…), each with its own volume, a profile (full, bass only, mids and highs, or your own bass, mids and treble from −12 to +12 dB) and a delay; “Listen to this output” plays five seconds on it alone. Everything is heard at once, even on the current song. The DMD visualiser and the medallion in the wheel are set there too.

### 0.1.11-essai.41 · 2026-11-13

- Community: the home screen also has a "My friends" door; "Write in the room" shows the phone's QR code, and the ready-made phrases are badges side by side, chosen with one press.

### 0.1.11-essai.40 · 2026-11-13

- Jukebox: the first song played after startup came out of Windows' default output (often the playfield screen's speakers) instead of the backglass output; it now follows the cabinet's output, and the log records which output each song plays on.

### 0.1.11-essai.39 · 2026-11-13

- Virtual reality: when the Quest uses a stationary boundary, the cabinet says once how to switch to a roomscale boundary, which keeps the cabinet in place better when the headset is put back on.

### 0.1.11-essai.38 · 2026-11-13

- Jukebox: the glow of the progress bar's green thread is no longer cut off by a dark rectangle; it fades out smoothly.

### 0.1.11-essai.37 · 2026-11-13

- Virtual reality: on the "Put the headset on" screen, the cabinet's Exit now stops the game and goes back to the wheel (like Esc and Ctrl+Shift+K); the two instructions at the bottom are on two lines.

### 0.1.11-essai.36 · 2026-11-13

- Living medallions: in the wheel, the Jukebox medallion is animated (three glowing threads wave around the note), and so is the Community one (chat bubbles with emojis rise behind the player). Only the medallion in the center moves; its neighbors stay still.
- Jukebox: the animated medallion heads the screen, its threads cross the backglass poster, and the progress bar becomes a green thread with a spark as the playhead.

### 0.1.11-essai.34 · 2026-11-13

- Room moderation: on a line, "Report this message" with its reason; the report is sent encrypted to the moderators only, and the reported player does not know who. Moderators (a charter signed by the project, shipped with Cyber Pinball) have System menu > Friends > Moderation: the report queue, the context, and the decisions (hide the message, mute for 1 h, 24 h or 7 days, ban, lift, dismiss), applied by every cabinet; they also set each room's topic. A sanctioned player can still read, and sees why they can no longer write and until when.

### 0.1.11-essai.33 · 2026-11-13

- Rooms by country: a public chat room per country, plus "World", from the room door on the Community home screen. An old-school log, one line per message, with each player's time, flag and name, and those present alongside. You write with one-tap phrases, the on-screen keyboard or the phone, after accepting the room rules once; one line every 3 seconds at most, and rude words are hidden (adjustable). A line that mentions you (@your name) is announced by a notification, even during a game if you want. Start on a line: reply, see the profile, friend request, ignore or block this player. All settings are in System menu > Friends > Community settings.
- Phone: the "Players" part of Community now really shows the other players online (the previous pre-release only kept your friends), and a "Room" part lets you read and write in the room.

### 0.1.11-essai.32 · 2026-11-13

- Community: a medallion on the wheel, right after the Juke-box, opens "Players online", your messages and the leaderboards. "Players online" (also at the top of System menu > Friends) shows every connected player, friends or not: your friends first, then those from your country, then the others, with their flag and "Online" or "Playing"; never their table, which stays between friends. MagnaSave goes from All to My country, Nearby and Same tables; Start opens the player's profile. To stop appearing to others: "Stop appearing online to everyone" in Sharing and network (your friends still see you). On the phone, the Community tab has a "Players" part.

### 0.1.11-essai.31 · 2026-11-12

- Game volume set from the cabinet: three new optional buttons in the "Boutons" (Buttons) step, "Porte du monnayeur" (Coin door), "Porte : bouton −" (Door: − button) and "Porte : bouton +" (Door: + button). With the door open, − and + raise or lower the volume of the ROM itself (WPC, Stern, Data East), without touching the table's mechanical sounds, and the machine keeps it from one game to the next: enough to bring back a table that is too quiet, like Medieval Madness. Without these buttons, End, 8 and 9 on the keyboard still do the same.

### 0.1.11-essai.30 · 2026-11-12

- Virtual reality: in the headset menu, the cabinet has a real sheet-metal lockdown bar wrapping the front corner, with rails and legs in metallic green-black; glass, rails and bar sit level and the playfield screen is right under the glass. The plunger has a mushroom knob.

### 0.1.11-essai.29 · 2026-11-12

- Virtual reality: align the cabinet again in one gesture, any time, in the menu or in the middle of a game: both thumbsticks pressed together for 3 s (a gauge fills up; a short press does nothing). In a game, the game pauses, you put the controllers on the corners of the real lockbar, pull a trigger, and resume where you were; "Align the cabinet" is also in the pause menu. When the headset is put back on after being taken off and the Quest uses a stationary boundary (it then moves the room every time), the alignment is offered by itself. "Launch the ball" moves to the Y button.

### 0.1.11-essai.28 · 2026-11-12

- Friends and rankings: "Seen … ago" gives the last time each player was really online. Before, every player in the directory seemed seen at the same moment (when another cabinet had relayed the list), and those who no longer came back never left it; dates already distorted fix themselves.

### 0.1.11-essai.27 · 2026-11-12

- First launch of a cabinet with a Pinscape or an encoder in gamepad mode: Visual Pinball X installs as soon as the wizard opens, and the button setup waits for the installation to finish. The cabinet buttons and plunger are set up directly, without a keyboard.
- The installer installs Microsoft’s Visual C++ runtime if Windows lacks it (Windows asks for your consent once), while you have the mouse in hand: on a fresh Windows, VPX starts and a Pinscape’s buttons are read from the first launch.
- VPX or its runtime installed from the menu: a Pinscape seen for the first time is read right away, and the menu says where to set up its buttons.

### 0.1.11-essai.26 · 2026-11-12

- Play and record: VPX's red plumb bob circle (simulated tilt from the accelerometer) no longer appears in the videos. During the take, nudges move the ball but do not tilt; everything is back to normal for the next game.

### 0.1.11-essai.25 · 2026-11-12

- DMD in the table colour: the dots' colour now comes first from the DMD screen's media (FullDMD, or a capture of the machine's DMD), closer to the real DMD than the backglass; with no colour there, the backglass's. The menu ambience keeps the backglass colour.

### 0.1.11-essai.24 · 2026-11-12

- Virtual reality: back from a game, the menu screens always come back in the headset (they vanished after the first game). The scenery no longer flickers (lockdown bar, side lettering), the playfield sits almost flush with the cabinet, and the backbox, slightly flared towards the top and the front, rests on the cabinet.

### 0.1.11-essai.23 · 2026-11-12

- Virtual reality: when a game goes to the headset while it isn't on your head, the cabinet's playfield and backglass say so in large type ("Game in the headset · Put the headset on"), with how to stop or play on the screens. VPX waits for the headset to start the table: without this instruction, loading looked frozen.
- Wheel: the selected table's ring is fully closed (no more dark gap at the top), and the pointer's halo is no longer cut off.

### 0.1.11-essai.22 · 2026-11-12

- Tables that offer their options at first launch (VPW's The Addams Family: "TABLE OPTIONS MENU"): the options window is accepted as is and the game plays. Before, "The game could not run" came back at every launch and the table could never be played.

### 0.1.11-essai.21 · 2026-11-12

- DMD on the wheel, in-game DMD position and screen layout: width and height grow and shrink on both sides at once, the area stays in place (one pixel on one side, the next on the other).

### 0.1.11-essai.20 · 2026-11-12

- Play and record: the take's countdown and counter move to the bottom left of the playfield, by the flippers, where the eyes are; they never appear in the video. Videos at 60 frames per second weigh half as much (about 200 MB for 30 s in 4K instead of 370), at the same quality.

### 0.1.11-essai.19 · 2026-11-12

- Wheel: animated logos stay still away from the centre, as intended (in the previous pre-release, the page refused to read their file and they all kept moving).

### 0.1.11-essai.18 · 2026-11-12

- Play and record: the playfield video is filmed at 60 frames per second, the ball glides instead of jumping. Capture goes through the graphics card: a 4K cabinet did not exceed 20 to 25 frames per second. The frame rate actually obtained is shown on the take's preview.
- DMD on the wheel and in-game DMD position: "Taille" (Size) becomes "Largeur" (Width) and "Hauteur" (Height), each set on its own. "Format" then gives the current proportions ("Libre · 4,4:1"); a left flipper there brings back 4:1.
- DMD: no more black bars when its position is not 4:1. In the menu, the dots fill the whole set area; in game, VPX's DMD fills its window from the next game. A whole 16:9 screen keeps the DMD at its proportions, in the middle.

### 0.1.11-essai.16 · 2026-11-12

- Community credits: a table's details screen has a “Crédits” (Credits) entry that says who made the table, its backglass, PuP-Pack, colours and sounds, its media and its rules, from the VPS database. Start on a line shows all its authors and the page the part comes from, as a QR code to scan with your phone. An unknown author is still listed, greyed out, never with a guessed name.
- Community credits: the wheel names the table's main author (“Data East · 1990 · par TastyWasps”), and System menu > Cyber Pinball > “La communauté” (The community) gathers the authors of your tables, from most to least present, then the software and sites. Parts installed from the catalogue now keep their authors.
- Attract mode: a discreet line at the bottom names the authors of the table shown. All its settings are now in System menu > Media > “Médias, son et attente” (Media, sound and attract) > “Mode attente” (Attract mode): delay, next table, sound, credits (shown or hidden) and cabinet schedule.

### 0.1.11-essai.15 · 2026-11-12

- Virtual reality: in the headset menu, the screens now sit in a real dressed pinball cabinet (CYBER PINBALL sides, lit buttons, coin door, legs), inside a capsule open on a sky of nebulas and stars. After “Caler la borne” (Align the cabinet), the cabinet takes the width of your lockdown bar.

### 0.1.11-essai.14 · 2026-11-12

- Phone remote: Android browsers don't find this name. The phone stays on the cabinet's IP address and says so, also in its ⋮ menu ("Cabinet address"); the cabinet's Health page says so too.

### 0.1.11-essai.13 · 2026-11-12

- DMD on the wheel: position, size and format can be adjusted again. The chosen line stayed open for an instant then closed by itself, and releasing a flipper moved the DMD one pixel too far.

### 0.1.11-essai.12 · 2026-11-12

- Wheel: all its settings are gathered in System menu > Tables > Wheel (layout, table order, table at startup, Start on the wheel, colour of each table, Juke-box in the wheel); "Media, sound and attract mode" keeps sound, attract mode and the DMD.
- Wheel: animated logos no longer all move at once. Only the chosen table's logo moves, its neighbours stay on their first frame; "Animated logos: all" (System menu > Tables > Wheel) animates them all as before.

### 0.1.11-essai.11 · 2026-11-12

- Virtual reality (BETA): every table shows a backglass and a DMD in the headset. The table's DMD (PinMAME, FlexDMD, UltraDMD) appears in a band under the backglass; without a PuP-Pack or a .directb2s, the table's backglass and DMD images take over. Tables no longer show their cabinet body in front of the backglass. A table's VR room DMD frame (City Hunter) is no longer grey: it shows the PuP-Pack's DMD screen, or else the table's DMD image. Every screen (backglass, DMD) fills its place, without distortion, for every table: Cyber Pinball learns the PuP-Pack's shape from the first game and flags a poorly filled screen in Cabinet health. As a last resort, in the pause: "Adjust screens" (position with the sticks, size with the grips, A to keep), kept for the table. The scores DMD (ROM, FlexDMD, UltraDMD) is never hidden any more: it shows over the PuP-Pack's full DMD (2001), or alone under the backglass, and never over the backglass artwork.

### 0.1.11-essai.10 · 2026-11-12

- Virtual reality: with the headset off or unplugged, the game starts right away in normal mode, with the message "Headset not detected: game in normal mode"; the option stays on.
- Virtual reality: every headset setting is now in System menu > Borne (Cabinet) > “Réalité virtuelle” (Virtual reality): turning it on, “Caler la borne” (Align the cabinet), “Manettes du casque” (Headset controllers) and the new “Recopie sur le playfield” (Mirror on the playfield), off by default: the playfield screen keeps Cyber Pinball during a game in the headset.

### 0.1.11-essai.9 · 2026-11-12

- Game media, suggestions: on a landscape screen, the selected card always fits whole in the list, and the detail below keeps the same height from one card to the next.

### 0.1.11-essai.8 · 2026-11-12

- Play and record: the playfield video is filmed in 4K, as sharp as the game (it stopped at 1080p). Set the quality in “Jouer et enregistrer” (Play and record) > “Qualité de la vidéo” (Video quality) or in System menu > Media > “Médias, son et attente” (Media, sound and attract): 4K, 1440p, 1080p or 720p, with the weight of a take; never above the screen.

### 0.1.11-essai.7 · 2026-11-12

- Game media, suggestions: "Search more" widens the search on VPUniverse and VPForums (up to 10 pages, every edition of the game, close titles, marked as such).
- Game media, suggestions: "Animated only" keeps only videos and animated wheels (APNG, GIF); VPUniverse then searches its animated wheels category.
- Game media, suggestions: "Add words to the search…" narrows the search by a style, an author, a color ("tarcisio", "diagonal", "glass orb"…), on the sites as on the web.
- Game media, suggestions: the wheels, toppers and packs the VPS database lists under the game are offered right away, even when their title cannot be found, and VPForums ones without an account.

### 0.1.11-essai.6 · 2026-11-12

- Add a table: the catalog responds at once to the buttons. Pages show without waiting for their thumbnails, which arrive right after (the next page is prepared ahead), and the filters screen no longer freezes the cabinet on every press.
- Add a table: the filters no longer move under the cursor on the cabinet. One line per filter, always in the same place; Start opens its choices, each with its number of games, instead of cycling through the values one by one.
- Add a table: the catalog opens on the most popular games (those the most authors have made tables, backglasses, PuP-Packs… for). The filters and sort you choose are kept, even after a restart.
- Search the web: the "Your accounts" line under the search gives direct access to vpuniverse.com, vpforums.org, pinballnirvana.com and pinsound-community.org. Signed in, the pill searches the title on the site; not yet, it opens its sign-in page.

### 0.1.11-essai.5 · 2026-11-12

- Terms of use: the cabinet shows them at startup until they are accepted, one page per part, with the buttons (third-party content and copyright, sharing between cabinets, commercial use, health, no warranty). You can read them again in System menu > Cyber Pinball > Terms of use; the next installer will ask you to accept them before installing.

### 0.1.11-essai.4 · 2026-11-12

- Wheel: the ring fits the medallion's chrome for any wheel image added or replaced, without being fooled by a drop shadow, a glow around the medallion or a title spilling over.

### 0.1.11-essai.3 · 2026-11-12

- Relaunch with Start: with Cyber Pinball closed, or switched to the Windows desktop, a long press (2 s) on the cabinet's Start button reopens it. For cabinets whose Start is a joystick button (Pinscape, encoder in gamepad mode); set it in System menu > Borne (Cabinet) > “Relance par Start” (Relaunch with Start).

### 0.1.11-essai.1 · 2026-11-12

- Phone remote: Cyber Pinball announces its name on the local network, cyberpinball.local (cyberpinball-2.local if another cabinet has it). A kept iPhone goes through this name and finds the cabinet even if the router gives it another address; redo its shortcut once when the page offers it.
- Phone remote: without the cabinet (another Wi-Fi, cabinet off), the page says "Cabinet unreachable" and reconnects by itself as soon as the cabinet answers, without reloading or rescanning the QR code.

## 0.1.10

### 0.1.10-essai.6 · 2026-11-12

- Wheel: the ring stays on the edge of medallions whose title spills over the disc, and the spark really keeps circling after its first lap.

### 0.1.10-essai.5 · 2026-11-12

- Wheel: the green ring and the spark sit behind the chosen medallion, hugging its edge, without going behind its neighbours; the spark then keeps circling slowly. The animation no longer cuts out midway.

### 0.1.10-essai.4 · 2026-11-12

- Wheel: the green halo around the chosen medallion is back, and the ring drawn by the spark sits exactly on the medallion's chrome edge. The animation replays for every new table in the centre.

### 0.1.10-essai.3 · 2026-11-12

- Wheel: when it stops, a white spark circles the chosen medallion, drawing a green halo behind it until it surrounds the medallion, then keeps circling. The medallion sheen now also shows on the cabinet.

### 0.1.10-essai.2 · 2026-11-11

- Wheel: the ring, the spark and the halo are back to the mock-up's look and motion; only the halo moves behind the neighbouring medallions. The sheen across the chosen medallion is slower and softer.

### 0.1.10-essai.1 · 2026-11-11

- Wheel: the green ring, its spark and the glow fit each medallion's size, and the halo stays behind the neighbouring medallions.

## 0.1.9

### 0.1.9-essai.73 · 2026-11-11

- Phone remote: the kept phone no longer has to rescan the QR code after an update or a restart (the cabinet waits for its port to be released instead of taking another one), and a phone that goes through the QR code again replaces its entry instead of adding one.
- Phone remote: on Android, the page goes full screen at the first tap (no address bar). Left on purpose, it is no longer taken back by itself: the ⋮ menu offers "Full screen" or "Exit full screen".

### 0.1.9-essai.71 · 2026-11-11

- New opening, the approved mock-up's, identical: the light threads weave up from the bottom, the spark rises and ignites at the centre, "CYBER PINBALL" spreads out as it comes into focus, and the prompt breathes under the spindle. The backglass and the DMD light up with the ignition. It is drawn by the graphics card: smooth in 4K on the cabinet. The threads cross at the centre, and a few of them are green.

### 0.1.9-essai.70 · 2026-11-11

- Phone remote: "Manage" in the Juke-box is clearly arranged (additions, YouTube account, playlists with their thumbnail); a playlist's options open from its ⋮ menu. The Listen / Manage switch no longer disappears.

### 0.1.9-essai.68 · 2026-11-11

- Menu screens: titles in capitals, more discreet, and a glowing rule under the header. When it opens, the screen arrives in one second: the rule draws itself, the lines come in one by one. The chosen entry's glow is no longer cut off at the edge of the list.
- Startup opening: a light breath rises with the spark and opens into a chord at ignition (it follows the interface sounds setting, and stays quiet if an opening music is chosen). On a PC, the "Soie" (silk) opening plays too, laid out in landscape, and "Redémarrer Cyber Pinball" (Restart Cyber Pinball) replays it.
- New Tech sheet (System menu > Cabinet > "Tech sheet"): the PC, Windows, screens, controllers, software and Cyber Pinball on one page, each block with its state; Start opens the detail and the screen that fixes it.
- A screen set below the refresh rate it advertises (a 4K at 60 Hz that accepts 144 Hz) is flagged, with what to check; Cabinet health gets a "PC and Windows" group (screen refresh rate, Windows restart pending, power plan, old graphics driver, memory).
- Send a cabinet report without a mail app: the connected phone downloads it, writes an email with the summary or copies the summary; or on a USB stick, or its summary to a friend in messages. The report is anonymised (no user name, PC name, IP address or friends' names) and can describe the problem.

### 0.1.9-essai.67 · 2026-11-11

- Phone remote: it starts again on a cabinet with a kept phone (it stayed "Unavailable" at every start). If listening fails, it retries by itself, with a clear message.
- DMD pages alternate three effects: threads of light running along each row and leaving a trail, a light wipe, then a diagonal sparkle; from one table to the next, the new one slides in the wheel's direction.
- A livelier wheel: the chosen table lights up with a green glow coming from behind its medallion, over a glow in the table's colour. When the wheel stops, a green thread wraps around the medallion's edge, a spark circles it and a soft gleam crosses it. Each press sends a wave of light along the arc of medallions, and the new title widens as it arrives. The chosen wheel's scenery does not change.
- Starting a table: a bundle of light threads follows the logo off the playfield, rises onto the backglass and closes around it, with a flash as the logo lands.
- The Juke-box medallion has the same chrome ring as the tables' medallions; a lightweight version shows on the wheel, the full resolution on the backglass.

### 0.1.9-essai.66 · 2026-11-11

- Phone remote: the table menu shows each table's medallion, or as a grid its backglass image, always up to date (a table added has its own). A button at the top changes collection, like MagnaSave.

### 0.1.9-essai.65 · 2026-11-11

- Phone remote: the Juke-box is driven from the phone, as at the cabinet. Playlists with their covers, tracks, play and pause, previous and next, shuffle and repeat, moving through a track; a mini player above the tabs; "Manage" opens the management at the cabinet.

### 0.1.9-essai.64 · 2026-11-11

- Phone remote: more room on screen. A single slim bar at the top, with "Keyboard" when the cabinet is waiting for input and the ⋮ menu (send a file, disconnect); four slim tabs at the bottom: Screen, Menus, Community and Buttons.
- Phone remote: the Community tab gathers messages, friends and scores. Conversations open as a thread, the friend's messages on the left and yours on the right, with reactions and quick phrases in one tap; you write in the menu as during a game (if the setting allows it). A red dot flags an unread message.

### 0.1.9-essai.63 · 2026-11-11

- In the headset, Cyber Pinball warns when Air Link goes through a PC on Wi-Fi (frames get lost) and recommends an Ethernet cable or the USB Link cable; the cabinet's health has a "Headset" check. After each game, the log gives Link's network report and a smoothness verdict (network, rendering, or smooth).

### 0.1.9-essai.62 · 2026-11-11

- Phone remote: the Home screen shortcut carries the Cyber Pinball icon on an installed cabinet (it stayed blank), sharp on iPhone and Android alike.

### 0.1.9-essai.61 · 2026-11-11

- Phone remote: the rankings of every table in the Scores view, as at the cabinet (this cabinet, friends, national, world; four periods; flags, avatars and presence). The table chosen or launched at the cabinet opens first, another one can be chosen from the list, during a game too; an unavailable ranking is greyed out, with its reason.

### 0.1.9-essai.60 · 2026-11-11

- VPX starts on a freshly installed Windows: Microsoft’s Visual C++ runtime was missing. Cyber Pinball detects it at startup and in Cabinet health, then installs Microsoft’s official version (19 MB, no window); Windows asks for your approval once. If VPX stops for lack of a library, the failure screen says so.

### 0.1.9-essai.58 · 2026-11-11

- Phone remote: open any menu directly. The Screen view shows the entries of the screen open at the cabinet, which you tap directly (on the table menu, its tables: tap to choose, again for Start); the Menus view arranges every menu like the system menu and opens one with a tap; the Buttons view keeps the cabinet's buttons. During a game, only the in-game settings open from the phone. Guest mode applies: menus locked, nothing gets unlocked.

### 0.1.9-essai.57 · 2026-11-11

- Menu: the message that follows an action ("Name changed", "Avatar saved", "Nickname refused"…) stays on screen until the next action instead of vanishing at once, on every screen.

### 0.1.9-essai.56 · 2026-11-11

- Nicknames show alone, without the "#A1B2" tag attached: friend lists, scores, live game, directory. A player's unique ID now only appears on their page, and can still be searched in "Find a player".

### 0.1.9-essai.55 · 2026-11-10

- First start: right after the screen wizard, Cyber Pinball offers to choose your nickname (with the on-screen keyboard) and to add an avatar (a photo or a picture, cropped with the buttons). Nothing is mandatory: "Continue" resumes the setup, and everything can be changed later in System menu > Friends > "Sharing and network".

### 0.1.9-essai.54 · 2026-11-10

- Juke-box import: the preview can be seen. “▶ Listen” on the selected track, “Right MagnaSave · listen” first in the command bar; while listening, the row plays with its progress bar. It also works when the MagnaSave buttons are not recorded (left and right Ctrl, as on the wheel).
- The flippers follow the screen order, top to bottom: at the desktop import, the choices at the top, every track, then “Importer” (Import) and “Annuler” (Cancel); wrapping only happens at both ends. The same goes for every management screen.
- Juke-box, a playlist track: “Déplacer vers…” (Move to…) and “Copier vers…” (Copy to…) another playlist, or a new one. It is added at the end, with no file copied; a playlist that already has it is greyed out, nothing is doubled. Moved while it plays, it goes on without a break, then playback resumes in its original playlist.

### 0.1.9-essai.53 · 2026-11-10

- A nicer Juke-box: a new disc on the wheel, backglass and playfield posters redesigned and animated.
- Entering the Juke-box in one move: the disc leaves the playfield and takes the stage on all three screens; any button skips it.
- Colour DMD while music plays: the visualiser takes the cover's colours (or Multicolour, or the DMD colour), set in System menu > Media > "Media, sound and attract mode" > "Juke-box visualiser".
- Juke-box announcement on the DMD: playlist and track counts centred, never run together.

### 0.1.9-essai.52 · 2026-11-10

- Juke-box on the desktop: the playlist title is no longer cut in height; the mouse wheel scrolls the list, a click selects, a double click plays, and the “↑ before · after ↓” arrows at the foot are clickable.

### 0.1.9-essai.51 · 2026-11-10

- In the headset, the backglass and the pause are drawn in the part of the backglass that the table's VR room leaves visible (computed for each table): no more half-hidden backglass. Each game notes in the log the frame rate of VPX and of the PuP videos, and keeps two captures of the VR preview.

### 0.1.9-essai.50 · 2026-11-10

- In the headset, the backglass fills its frame while keeping its proportions (B2S and PuP alike), and the pause fits entirely in it. The pause shows Resume or Quit, the choice framed, with the thumbstick or the flippers; A confirms.
- In the headset, the sound of PuP-Pack videos no longer stutters: since VPX does not draw the DMD and topper in VR, their videos moved in jerks.

### 0.1.9-essai.49 · 2026-11-10

- Windows desktop (Ctrl+Shift+D): no sound at all from Cyber Pinball while you are on Windows, jukebox included; sound comes back when you return to the menu.
- In the headset: pausing and leaving a game always respond; Pause, Escape and the VPX menu are never swallowed any more, and Quit closes VPX for sure.
- In the headset: controllers set up the wrong way round (A and B swapped) are flagged when you put the headset on, with the default setup offered.
- Downloads: the red dot on the gear and on the Tables section goes away as soon as the downloads list is opened; no need to open each finished download any more.

### 0.1.9-essai.48 · 2026-11-10

- Phone remote: once accepted, the phone is kept. It then comes back without a QR code or acceptance, from a shortcut on its Home screen (Android and iPhone alike, with nothing to install), and reconnects by itself when Cyber Pinball restarts. Kept phones are listed in System menu > Phone remote, where you can forget one.

### 0.1.9-essai.47 · 2026-11-10

- Signing in to YouTube with Edge: the playfield shows the phone remote’s QR code in large, “Scan to drive Edge with your phone”; once accepted, the phone becomes Edge’s mouse and keyboard right away.
- Importing a playlist: “Choose tracks” starts from an empty selection, with “Tick all” and “Untick all”; the count of kept tracks stays at the top of the screen.
- Import: every track shows its thumbnail and can be previewed before you tick it. On the cabinet, the right MagnaSave listens or stops, a flipper held moves forward or back in the track; on the desktop, the space bar. The video plays on the backglass, the sound on its output; the Juke-box music pauses while you listen. The same goes for your account’s playlists.

### 0.1.9-essai.46 · 2026-11-10

- Incomplete PuP-Packs: every installed pack is checked (missing files, playlists played but empty). The table's diagnostic and the log report them, never blocking the launch, and offer to complete the pack.

### 0.1.9-essai.45 · 2026-11-10

- In the headset, the sound plays in its earphones: menu, interface sounds, Juke-box and game. Out of the headset, the configuration's output takes over again.

### 0.1.9-essai.44 · 2026-11-10

- In game in the headset, the pause shows on the scene's backglass: Resume or Quit. Holding Pause for 1.5 s fills a "Quit" circle and leaves the game; letting go cancels. The Pause button is required in the controller wizard.
- In VR, tables whose backglass is a PuP-Pack (no directb2s) no longer show an empty backglass; a diagnostic in the log lists the tables concerned.
- Alignment in the headset: one controller on each corner of the bar, a trigger places the cabinet, as many times as you like; A confirms and leaves, B leaves without changing anything. The cabinet always extends away from your head, whatever the order of the corners or the hand.

### 0.1.9-essai.43 · 2026-11-10

- Juke-box: sign in to your YouTube account (Juke-box management > “YouTube account” > “Sign in to YouTube”) to import your own playlists, private ones included, as well as “Liked videos” and “Watch later”. Microsoft Edge opens on the screen chosen for browsers; you sign in there (on the phone, the touchpad is its mouse and the keyboard types into it), then close it: the sign-in is kept. Nothing to create at Google, no password ever seen or kept by Cyber Pinball.
- Juke-box: a flipper held moves forward or back in the track, by 5 s steps, then 10 s, then 30 s; a short press still changes track. On the desktop, the arrow keys held do the same, and a click in the progress bar jumps there.
- Juke-box: Start on the playlist that is playing opens it on the current track; Start again pauses it, as the card reminds you.
- “Get” reopened on Google’s sign-in page no longer resumes the previous page: it says Google refuses it and offers “Sign in to YouTube”.

### 0.1.9-essai.42 · 2026-11-10

- In the headset, VPX gets a graphics profile suited to the machine's graphics card (only for settings left empty), and each game notes in the log the smoothness measured by Link. The manual explains Link's settings (resolution, bitrate, ASW) for each kind of machine.

### 0.1.9-essai.41 · 2026-11-10

- Simpler alignment in the headset: a single short instruction, written very large in the middle of your view, and one press per step. The height is taken from the first alignment, even if the Quest's floor is wrongly set. The shadows around the menu's screens are removed.
- In the headset, a game always has a button to quit (Y by default), shown large during loading; the controller wizard requires it.

### 0.1.9-essai.40 · 2026-11-10

- In the headset, Link's "Reset view" no longer puts the game's table behind you: the headset menu stays in the same room as VPX. A game played with your back to the cabinet, or a recentre done in game, is reported on the alignment screen.
- The menu's screens stay steady in space when you move your head, even when the computer struggles to keep up with the headset's frame rate.
- Every time the headset starts, alignment is offered: A to align, B to skip and keep the previous one. Each confirmed alignment applies at once; redo it as often as you like, then B finishes and keeps the last one.

### 0.1.9-essai.39 · 2026-11-10

- Before every Windows permission request (dedicated cabinet, firewall, Kinect driver), a screen warns that it must be answered with the keyboard or the mouse (Alt+Y for Yes, Esc for No): the cabinet buttons cannot do it. “Later, at the desk” is selected by default, and Cyber Pinball stops waiting for the answer after 3 minutes.
- YouTube account: “Install Firefox” installs it for this account only, with no Windows permission request.
- “Open in my browser” opens Firefox directly when it is installed, without asking to choose the Windows default browser.

### 0.1.9-essai.38 · 2026-11-10

- Juke-box, play modes: inside a playlist, under “Gestion du Juke-box”, “Tout lire” (play all, in order), “Lecture aléatoire” (shuffle: every track once before any replays) and “Répétition: playlist / track / off”, which Start cycles. The mode is kept per playlist and shows on the now-playing card (⤮, ⟳); on a desktop, its ⤮ and ⟳ buttons.
- Juke-box: holding Start on a playlist starts it straight away in shuffle; elsewhere it still opens management.

### 0.1.9-essai.37 · 2026-11-10

- Typing from the phone no longer crashes Cyber Pinball: the cause was a keyboard shortcut (Ctrl+A) of a hidden menu inherited from Electron, which brought the application down; that menu is removed, and copy, paste and selection work as before.
- “Get” no longer opens Google’s sign-in page, which refuses the built-in browser: the window explains why and offers “Sign in to YouTube” (with Edge).

### 0.1.9-essai.36 · 2026-11-10

- Juke-box: on entry, all your playlists as large rows (covers, track count, duration, sources), the one playing marked, “Gestion du Juke-box” first. Start opens a playlist, its name at the top with “Playlists › Name”; Exit goes back up to the playlists without stopping the music, then back to the wheel. The neighboring-playlists line is gone.
- Juke-box: each button does what it does on the wheel, whatever buttons were recorded in the “Buttons” step; the MagnaSave buttons move to the neighboring playlist inside an open playlist, and are only offered when recorded.
- Juke-box: the page fits the screen at every playfield size, from 720 × 1280 to 4K, whatever the Windows scaling.

### 0.1.9-essai.35 · 2026-11-10

- My collections: personal collections, named as you like. "Ajouter à une collection…" (Add to a collection…) on a table's page ticks or unticks it in each one, or creates a new one with it; "Gérer mes collections…" (Manage my collections…, System menu > Collections) renames or deletes them.
- Collections: "Boutons des collections" (Collection buttons, System menu > Collections) picks two cabinet buttons, any except the flippers, Start and Exit, to go to the previous or next collection. Collections is also at the top of the system menu: Exit, then Collections.

### 0.1.9-essai.34 · 2026-11-10

- Headset controller wizard: it opens the first time a headset is worn, offers its controllers' default buttons (Touch, Index, Vive, Windows Mixed Reality), then lets you pick each button one by one. Setting kept per headset and per configuration, applied in the menu and in game alike; reopen it from ≡ > "Manettes" or System menu > Cabinet.
- In game in the headset, B pauses and resumes; only ≡ opens VPX's menu.

### 0.1.9-essai.33 · 2026-11-10

- In the headset, the game's playfield lands exactly on the menu's, everywhere, real cabinet included: same place, same height, same width.
- In VPX's menu during a game, the controllers' thumbsticks respond without being pushed all the way.

### 0.1.9-essai.32 · 2026-11-10

- The menu in the headset is smoother: the screens no longer shake when the media move. The headset's frame rate is noted in the log.
- At a desk, the cabinet head in the headset has a real one's proportions: backglass slightly wider than the playfield, small topper on top, DMD half as wide centred below.

### 0.1.9-essai.31 · 2026-11-10

- In the headset, Link's "Reset view" no longer moves the cabinet: it stays in the same place in the room, in the menu and in game alike, without realigning.
- At a desk, the game's playfield lands exactly on the menu's, at the same height.
- After a game, the menu comes straight back into the headset, without going through Link's home.

### 0.1.9-essai.30 · 2026-11-10

- Typing from the phone into Google's sign-in page no longer crashes Cyber Pinball: text goes in as from a keyboard. A page that crashes anyway is reloaded.
- Always a way out: Exit closes “Get” even when Windows has taken the foreground, and holding Exit two seconds force-closes it. A menu window that crashes is reloaded instead of staying black; a Windows window (Task Manager, a dialog) comes in front.
- The built-in browser refuses what a cabinet cannot serve (camera, microphone, location, notifications, devices) instead of granting it.
- On a YouTube video, “Get” offers “Add to the Juke-box” first, and no longer claims yt-dlp is missing.
- Caught incidents and crashes are logged in logs\erreurs.txt; on a dedicated cabinet, a frozen Cyber Pinball is relaunched by itself.

### 0.1.9-essai.29 · 2026-11-10

- Downloads: each list now runs from newest to oldest, in progress and finished alike.

### 0.1.9-essai.28 · 2026-11-10

- In the headset, at the menu, X moves to the next collection (in game, X stays the credit button).

### 0.1.9-essai.27 · 2026-11-10

- In the headset, one rule for the controllers, everywhere, menu and game alike: A confirms, B goes back, the thumbsticks move the selection, the triggers are the flippers, the grips MagnaSave in game. Clicking the left thumbstick no longer moves the table.
- The ≡ button of the left controller opens the headset menu: align the cabinet (guided step by step, B cancels), recentre, button legend.
- The game's table no longer ends up behind you or below the floor when the Quest rebuilt its room during the menu: the headset restarts on the new room and offers to realign.
- Headset turned off or Link cut: the game closes and the menu returns to the PC screens by itself. Merely taking the headset off changes nothing.

### 0.1.9-essai.26 · 2026-11-10

- 3D vision, three settings on its screen: "Calibrer la position de jeu" (Calibrate the playing position: two seconds still in playing position), "Intensité" (Intensity) from 25 % to 150 % (75 % by default, also adjustable in game with the MagnaSave buttons, against seasickness), and "Réactivité" (Responsiveness) gentle, normal or quick: the table follows the head with clearly less lag.

### 0.1.9-essai.25 · 2026-11-10

- Juke-box: “Search YouTube” in the import opens “Get” on results showing playlists only; “Add to the Juke-box” on a playlist or a video brings you back to the import with that link.
- Juke-box: on the on-screen keyboard, the link already starts with a playlist address (or a video one, with the “Video” key): you only type the ID. An ID alone (PL…, OLAK5uy_…) is accepted everywhere, on the phone too, and a whole pasted link is never doubled.

### 0.1.9-essai.24 · 2026-11-10

- 3D vision: stepping back or coming closer now moves the table the right way. While the Kinect driver installs, the mouse pointer is placed on the Windows consent window, and the screen says how to answer with the keyboard (Alt+Y).

### 0.1.9-essai.23 · 2026-11-10

- Juke-box: a medallion at the head of the table wheel plays your playlists. The backglass shows the music video, the playfield the list of tracks, the DMD a spectrum in dots. Flippers: choose a track; Start: play or pause; MagnaSave: next or previous playlist; Exit: back to the wheel. The medallion can be hidden in System menu > Media.
- Playlist management, the Juke-box's own, with the buttons as with the mouse: from the player, the “Juke-box management” line at the top of the list, or Start held for one second on any track (also in System menu > Juke-box). Create your playlists, import a YouTube playlist or video, add your files, rename, reorder, delete; the space used and the free space are shown. Exit returns to the player, where playback resumes.
- Importing a YouTube playlist: paste its link from the phone remote, on the keyboard (Ctrl+V), or from “Get” (the “Add to the Juke-box” button). You see the number of tracks, the duration, the estimated size and the skipped videos with their reason, then choose the tracks, the playlist, online playback or download to the cabinet, and the quality (1080p, 720p, sound only).
- Each track plays online, downloaded to the cabinet, or from a file on your drive (a whole folder, subfolders included); “Download everything” and “Free up space” move a playlist from one mode to the other. Without network or space, these functions stay visible, greyed with their reason.
- A track's title, artist and album can be corrected in “Tracks and details”; your correction wins over what YouTube says.

### 0.1.9-essai.22 · 2026-11-09

- 3D vision with a Kinect for Xbox 360: Microsoft's driver alone refuses it; "Installer le pilote de la Kinect" (Install the Kinect driver) now also installs Microsoft's kit (SDK 1.8) that allows it, still without any window. When the Kinect refuses to start, the 3D vision screen gives the real reason (not supported, no power, already in use, USB port overloaded…).

### 0.1.9-essai.21 · 2026-11-09

- 3D vision: a dedicated screen tells where the sensor stands (ready, no power, driver to install, restart needed, blocked by Windows), lets you test it without starting a table and reinstall the Kinect driver; after each game, a report tells whether VPX really followed your head.
- Kinect driver installed without any window (no more licence checkbox hidden behind the menu). If Windows memory integrity refuses this driver, Cyber Pinball says so, takes a webcam instead if one is plugged in, and opens the right Windows Security page.

### 0.1.9-essai.20 · 2026-11-09

- One alignment per configuration: the desk one never serves the cabinet, nor the other way round. At a desk, with no real cabinet, the headset's cabinet is placed once in front of you (or on the edge of the desk, touched with the controllers), then no longer moves.

### 0.1.9-essai.19 · 2026-11-09

- In the headset, the cabinet no longer moves: the menu and the game are in the same place, the aligned one, with no automatic recentring. As long as the cabinet is not aligned, "Caler la borne" (Align the cabinet) opens by itself in the headset before the menu; if the Quest's floor is wrongly set, the headset says where to set it.

### 0.1.9-essai.18 · 2026-11-09

- 3D vision, in System menu > Cabinet (BETA): the table perspective follows your head, like a window opened onto the playfield. A plain webcam is enough; a Kinect for Xbox 360 does even better and aims at your head by itself. Camera pictures never leave the PC.
- Kinect plugged in without its driver: choosing "Vision 3D" (3D vision) downloads it from Microsoft and installs it, with nothing else to do than accept the Windows prompt. In game, both MagnaSave buttons offer "Recentrer la vue 3D" (Recenter the 3D view).

### 0.1.9-essai.17 · 2026-11-09

- In the headset, the menu shows the cabinet's screens where the real ones are (once the cabinet is aligned, they land on them), on a plain floor, with the glow of the chosen table's hue around the head. The screens have their depth and stay sharp, even the playfield seen at an angle. Before each game, a fade to black hands over to VPX.

### 0.1.9-essai.16 · 2026-11-09

- "Caler la borne" (Align the cabinet), in System menu > Cabinet (or both grips held for 3 s in the headset): touch the left corner of the real front bar with the tip of a controller, then the right corner, and the headset's cabinet settles on it. The alignment serves the menu and the games alike, and is kept; redo it only after resetting the Quest's floor or boundary.

### 0.1.9-essai.15 · 2026-11-09

- In the headset, the menu is driven with the Quest controllers: triggers for the flippers, A for Start, B for Exit, grips for the MagnaSave buttons.

### 0.1.9-essai.13 · 2026-11-09

- A screen that Windows disconnects and reconnects, during a game or in the menu, gets its role and its picture back instead of staying black; when a game ends, each window takes back its screen.

### 0.1.9-essai.12 · 2026-11-09

- In the headset, the playfield's background image follows the playfield's orientation (portrait): the table is seen in full while browsing.

### 0.1.9-essai.11 · 2026-11-09

- The menu is drawn specially for the headset: the playfield is in portrait there, while the PC keeps its menu in landscape. With the headset on, the PC screens go to rest and show "Dans le casque" (In the headset); with the headset off, or the Meta menu open, the PC takes over again.

### 0.1.9-essai.10 · 2026-11-09

- In the headset, the menu's screens stay in their place in the room from one time to the next; the 5 key of the numeric keypad brings them back in front of you.

### 0.1.9-essai.9 · 2026-11-09

- "Virtual reality" carries a "BETA" badge in the menu: the feature is still being tested.
- In the headset: the playfield shows in portrait, as on the cabinet; the backglass, DMD and topper windows turn off during a game in VR; a VPX that freezes while quitting is closed cleanly.

### 0.1.9-essai.5 · 2026-11-09

- System menu > Cyber Pinball > "Restart Cyber Pinball" restarts the software alone, without restarting the PC.

### 0.1.9-essai.4 · 2026-11-09

- Virtual reality: the Cyber Pinball menu also shows in the headset, outside games. The cabinet stands in front of you at the real size of its screens: tilted playfield, flippers towards you, DMD, backglass and topper upright. During a game, the headset goes to VPX, then comes back to the menu.
- In the headset, the menu recentres in front of you when you put the headset on, and a table played in VR for the first time places itself in front of you.
- Scoreboard: "Friends", "National" and "Worldwide" rankings, next to "This cabinet", switched with the MagnaSave buttons. A score is only compared with the same version of the table and the same number of balls; your place is given under each ranking.

### 0.1.9-essai.3 · 2026-11-09

- In the headset, a table that looks pixelated or placed around you is recentred in front of you with the 5 key of the numeric keypad; its position is kept for the following games.
- Scoreboard on each table's page: all time, this year, this week, today, switched with the flippers. Every game played on the cabinet leaves its scores there; "All time" also includes the high scores the table already kept.

### 0.1.9-essai.2 · 2026-11-09

- Virtual reality, in System menu > Cabinet: with a headset (Meta Quest through Link or Virtual Desktop, SteamVR), tables start in the headset when it is ready, otherwise on the screens, never with a VPX question. Without headset software installed, the entry stays visible, greyed with its reason.
- In the headset: the backglass shows above the playfield of tables that have no VR room of their own, the table's position is kept from one game to the next, and both MagnaSave buttons open the VPX menu in the headset to realign it. On the cabinet, the playfield screen shows spectators what the player sees; the backglass, the DMD and the topper stay on their screens.

### 0.1.9-essai.1 · 2026-11-09

- Menu DMD: the dots now stay on screen at all times on the wheel; they no longer disappear for a few seconds each cycle to make way for the table's media, which shows around them on a FullDMD.
- A livelier menu DMD: on arriving at a table, a close-up of its wheel in dots (often its logotype) lights up, slides, then makes way for the title.
- Every other cycle, a short gameplay scene in dots after the high scores: bumpers, plunger, flippers, "BANK COMPLETE", "BALL LOCKED", multiball, never the same twice in a row.

## 0.1.8

- Game guide for ten tables (Back to the Future, Terminator 2, Game of Thrones, Guardians of the Galaxy, Star Trek, The Walking Dead, The Goonies, The Matrix, City Hunter, 2001): at the top of the rules, the goal, then one objective per page, with the shots numbered on the playfield and drawn from the flippers.

### 0.1.8-essai.18 · 2026-11-07

- A table's rules found automatically: the card and text the author stored in the table, a public rulesheet (The Pinball Primer, Pinball Rule Sheets) for over 800 machines, a tutorial video to watch on the phone through a QR code. Each page states its source; the game controls come last, with what each source gave.

### 0.1.8-essai.17 · 2026-11-07

- Collections: also in System menu > Tables > Collections, with the flippers and Start, for a cabinet whose MagnaSave buttons don't respond. A MagnaSave the "Boutons" step didn't record takes its default keyboard key (Left Ctrl, Right Ctrl).

### 0.1.8-essai.16 · 2026-11-07

- Remote, after the first test: the code can be confirmed with the keyboard ("Accepter" (Accept) is selected by default, arrow keys for "Refuser" (Refuse), Enter), the pointer glides without jerks, it moves up into the banner (Web, Images, YouTube, Video, search field), "Plus" (More) also offers the engines, and a field that is already filled arrives on the phone with its text, ready to be corrected (never a password).

### 0.1.8-essai.14 · 2026-11-06

- Collections: on the Arche, Bandeau and Minimaliste wheels too, the collection and the table's place have their inset, drawn in the wheel's design (under the Arche, between the medallions and the title).

### 0.1.8-essai.13 · 2026-11-06

- Collections: the collection shown and the table's place ("☆ FAVOURITES │ 1 / 4") sit on a single line, in an inset on top of the title cartouche, in place of the pill and the counter.

### 0.1.8-essai.12 · 2026-11-06

- DMD on the wheel, table by table: the table's page > "Gérer la table…" (Manage the table…) > "DMD sur la roue" (DMD on the wheel). Show or hide the menu DMD's dots for this table (hidden, the FullDMD screen shows its media alone), and place them wherever you like on the DMD screen, with the cabinet buttons, watching the result live. The in-game DMD keeps its own setting (both MagnaSaves during the game).

### 0.1.8-essai.11 · 2026-11-06

- Start on the wheel, in Media, sound and attract: "open the game page" (as before) or "play right away". With "play right away", the game page opens on a held Start (or F6 on a keyboard); the help line and the controls reminder say so.
- Tighter game page: "Play", "Play with a friend" and "Flyer and rules" at the top, everything else under "Manage the table…", which shows from the game page what needs checking. The flyer and the rules form a single booklet, turned with the flippers.
- The back button at the top of every screen says where it leads ("‹ Neon Abyss", "‹ Manage the table", "‹ Table menu"); in a list, it shows "Exit: actions".
- On a desk PC, a table slow to load says so: after 8 s, the loading panel gives the step actually seen (VPX running, then its windows open), the elapsed time, and Exit or Ctrl+Shift+K to stop; the wheel comes back, with no game counted. On the cabinet, the loading media stays alone.

### 0.1.8-essai.9 · 2026-11-06

- Remote for the whole menu: System menu > Phone remote (Exit on the table menu), or the QR code under the on-screen keyboard. The accepted phone holds the cabinet's buttons (Start, flippers, Exit, MagnaSave; a held flipper scrolls fast), types instead of the on-screen keyboard and sends a file to the import folder (2 GB at most), which then shows up in Add a table. The link follows the cabinet from the browser to the menu and ends after 20 minutes without a gesture in the menu; guest mode applies to the phone too.

### 0.1.8-essai.8 · 2026-11-06

- Collections on the table menu wheel: All, Favourites, Recent, Never played, With my online friends, each manufacturer and each decade. Left or right MagnaSave goes to the previous or next one; the list of collections shows for a few seconds, an empty collection greyed out with its reason. A fixed marker above the wheel says which one is shown and how many tables it has; each collection keeps its table.
- Favourites: "Ajouter aux favoris" (Add to favourites) on a table's page, a white star before its title. The favourite of a table taken over from another installation is kept.
- Guest mode: "Tables proposées" (Tables offered) restricts it to a collection (favourites, a manufacturer…); on unlocking, the previous collection comes back. Attract mode only shows the tables of the collection shown.

### 0.1.8-essai.7 · 2026-11-06

- Friends: a local network failure ("addMembership EHOSTUNREACH", a cabinet started before its network, a VPN, an unplugged cable) no longer blocks the friends network. The Internet carries on, "Sharing and network" shows "Local network: unavailable" with its reason, and the local network comes back by itself as soon as a network adapter is ready. A failed start is also retried by itself, without restarting Cyber Pinball.

### 0.1.8-essai.6 · 2026-11-06

- Remote: drive the built-in browser with your phone. Scan the QR code in the banner (same Wi-Fi as the cabinet, nothing to install), accept the phone at the cabinet with Start (the same code shows on both sides), then move the pointer with the touchpad, click, scroll and type your username and password with the phone's keyboard. One phone at a time, encrypted link on the local network, cut when the browser closes.

### 0.1.8-essai.4 · 2026-11-06

- Recent activity, at the top of the system menu: every notification in full, by day, to read back the ones you missed (during a game, in a "4 new notifications" summary, gone too fast). Start does what it announces: the friend's page, the invitation while it holds, the results, the downloads, the update; what no longer holds stays, greyed with its reason. Repeats fit on one line ("Chloé: 3 sign-ins"); unread is marked there without a red dot: an installed update or a friend signing in no longer light one, and what waits has its own where you answer it (Friends, Downloads, Cyber Pinball update, which also takes it for an update that did not go through); the entry is filed under Cyber Pinball, no longer under Friends; the last 50 kept from one start to the next.

### 0.1.8-essai.3 · 2026-11-06

- Each table has its colour in the menu: the wheel's light, the frames' glow and the background of screens without media take the hue of its backglass (or of its logo, its playfield), with a fade once the chosen table stops, never while scrolling. The chosen table stays green. A black-and-white backglass keeps Cyber Pinball's teal. To keep the teal everywhere: System menu > Media > "Médias, son et attente" > "Couleur de chaque table au menu" (Colour of each table in the menu).
- The menu DMD can take each table's colour: "Couleur du DMD" (DMD colour) > "Couleur de la table" (Table colour). Signal green stays the default colour.

### 0.1.8-essai.2 · 2026-11-06

- Startup intro: once the animation is over, the playfield no longer freezes. The threads of light keep turning slowly and the glowing dust drifts on several depths, smoothly, until someone presses a button. The other screens, and your own intro image or video, stay as they are.

### 0.1.8-essai.1 · 2026-11-06

- Avatar, in System menu > Friends > "My avatar": a photo or a picture of your own, chosen on this PC or in the built-in browser (right-click a picture: "Download this image"), then cropped with the cabinet buttons (zoom, move the frame, recenter) or the mouse. A photo loses its metadata, GPS position included.
- Your friends see your avatar wherever your name is shown: My friends, your sheet, friend requests, the game history, the live game, the invitation card and the score band during the game, notifications. Without an avatar, your initials on a hue of your own. Only your friends and players with a pending request receive it, never the directory.

## 0.1.7

- Table doctor: a folder whose accents a copy damaged (“Ã©” instead of “é”) is pointed out, and its content goes back under its real name in one step.

### 0.1.7-essai.9 · 2026-11-06

- PuP-Pack disabled, table by table: in Game parts > PuP-Pack, “Disable the PuP-Pack” makes the table play as if the pack were not installed, without its videos; “Re-enable the PuP-Pack” restores it exactly. A pack shared with another version of the table is pointed out first.
- Cabinet started with Windows: the taskbars no longer show, neither in the menu nor during games. They come back when you go back to Windows (Windows desktop, or Ctrl+Shift+D) and when you quit Cyber Pinball, then hide again on returning to the menu. If Cyber Pinball stops abruptly, they come back by themselves a few seconds later.
- Add a table > “From a friend…”: your friends, those who have tables you lack first; pick one, and their library opens on those tables, to get as from their friend page.

### 0.1.7-essai.8 · 2026-11-06

- Backglass and DMD on two screens of the same model (same name): the PuP-Pack no longer disappears from the backglass when it also uses the DMD screen. VPX opened both of its windows fullscreen on the same screen and Windows minimized the first one; they now open as windows the size of the screen, then Cyber Pinball puts each one back on its own.

### 0.1.7-essai.7 · 2026-11-06

- PuP-Pack made for a single large screen, score at the bottom of the backglass (like City Hunter): on a cabinet with a DMD screen, the score now shows there, with the proportions the author intended, whether the DMD is a long one or a 16:9 FullDMD (readable text, no overlap), instead of leaving that screen empty; the backglass keeps its videos. Without a DMD screen, it stays at the bottom of the backglass. Set up automatically before the game, and again if you switch cabinet setup, for every table in this case.

### 0.1.7-essai.6 · 2026-11-05

- Add a table > “From another installation…”: the PinUP Popper or PinballX tables, listed one by one; tick the ones you want, and each arrives with its PuP-Pack, its ROM, its colours and sounds, its DMD folder, its backglass and its media. A table chosen alone in the Tables folder brings them too. The plan says what was found and what is missing; the original installation does not change.
- Game parts: “Look for a file or a folder…” also takes a folder (“Take this whole folder”), a PuP-Pack for instance. In a folder that holds several, such as the whole PUPVideos, the table's own is taken alone, or chosen from the list.

### 0.1.7-essai.3 · 2026-11-05

- Screen layout: on the screens other than the panel's, the mouse gesture reminder moves to the hint line at the bottom and no longer covers the label of the top zone. Guest mode: each padlock stays in front of its text. The file drag-and-drop prompts now show in English when the interface is.
- LED and feedback (DOF), in System menu > Borne: Cyber Pinball recognises the cabinet's controllers (Pinscape, LedWiz, Teensy, DudesCab, PacLed…) without sending them anything, turns on the VPX DOF plugin, and says what keeps an LED from lighting up: no configtool configuration, a controller without its file, an undeclared Teensy. "Ouvrir configtool.vpuniverse.com" opens the site in "Récupérer": the downloaded ZIP comes back and is imported, the previous configuration is backed up.
- Addressable LEDs (WS2812): describe your strips (Teensy or Wemos D1 controller, port, outputs, rows and columns, wiring, colours, brightness) and Cyber Pinball writes the DOF Cabinet.xml, never replacing a hand-written file. Also over Art-Net (WLED on an ESP32, 170 LEDs per universe); for a DudesCab or a Pinscape Pico, the screen explains that their strips are described in the board's tool. The screen points out that a KL25Z does not drive addressable LEDs. A table's doctor reports a ROM without DOF effects or a table without PinMAME, and the "Essentiels" tab of the VPX settings picks, for the contactors, knocker or shaker, the table sound, the cabinet or both.

### 0.1.7-essai.2 · 2026-11-04

- Automatic backup (off by default): settings and scores every day or every week, "As soon as possible" (the first time the cabinet is free during the day or the week, since it is not on all day) or "At a set time" (the chosen time and day; if missed, as soon as possible). A game started takes priority: the backup stops and resumes at the next free moment. Kept on the cabinet (the last 10) then copied to the drive as soon as it is plugged in.

### 0.1.7-essai.1 · 2026-11-04

- Backups, in System menu > Cyber Pinball: copy your settings and scores, your tables too, or the whole installation, to a USB drive, a disk or a network drive, at its root or in the folder of your choice ("Choose a folder…"). Only changed files are copied again, and every file written is read back. A level that does not fit on the drive is greyed out with its reason (not enough space, FAT32 drive and a file over 4 GB).
- During a backup the menu stays free, but tables wait for the copy to end. A copy that was stopped, or whose drive was removed, keeps what was verified: "Resume the backup" only copies what is missing.
- Restore: a plan first shows, part by part, what will be replaced, put back or kept, and Start includes or excludes each part. Cyber Pinball restarts and puts the files in place before reading them; the previous state goes to the trash, and "Undo the last restore" brings it back. A backup from another cabinet does not take its screens or its identity on the friends network by default.

## 0.1.6

- Game with friends on a table whose DMD is drawn by its script (FlexDMD, like The Goonies): VPX no longer stops mid-game. Cyber Pinball read that DMD during the game in a way that could damage VPX's memory; it now only reads the DMD of ROM tables (the friends' scores still go on its score screen, on the backglass for the others). If VPX stops anyway, the screen says why (the table's script error, line and message, or exit code explained) and Start plays the table again, or opens the game with friends, instead of looking for what is missing to play.
- Notifications on every screen: the number of friends online and every notification now show in the system menu and each of its sub-screens, the help, messages and attract mode, not only on the wheel; over the built-in browser too. An invitation opens by itself over the open screen, and "Answer later" gives it back as it was. During a game: no counter, only the invitation, a friend coming online and the game with friends. Invitation endings reach both cabinets: a refusal shows right away at the top of the room (their seat freed), a cancellation, an expiry or a friend gone offline changes the invitation's screen ("Invitation cancelled by Bruno"), and the message is sent again if it gets lost.
- Game with friends: the others' scores really show on the DMD, every 12 s during play, on the table's score screen (never during an animation, the BONUS, a choice to make or initials entry); with the ball in play they almost never did. On a FlexDMD table (The Goonies), whose image is no longer read, they show at the same pace, with the ball in play. The log says, for each game, how many passes there were, or why none. The strip's cards have a slightly more opaque background: it stands out better from an animated PuP-Pack.

### 0.1.6-essai.8 · 2026-11-04

- Game with friends: several games in a row each start, and original tables such as The Goonies or The Matrix no longer stay on "Loading table…": their "ready" is read before the game. A table on screen that does not say it is ready is ready anyway after 20 s, and the log says why. An invitation or an answer lost on the way is sent again.
- Notifications during games: a friend coming online, an invitation ("Bruno invites you to join a game") and news of a game with friends now show all the time, also in the system menu and at the top of the playfield during games, over VPX without taking control from it, with their sound. A friend coming online has their own little sound, at most once a quarter of an hour. System menu > Friends > "Hide notifications during games" turns them off during games: everything then waits for the menu.
- Game with friends: on automatic, the others' scores strip goes on the backglass, even when the table uses it (B2S, PuP-Pack): discreet, at the bottom, always in front. Without a backglass, on the topper; with neither, at the bottom of the playfield. "Scores on the DMD" becomes a separate setting, on by default: the scores show there at quiet moments, and not at all once it is off.

### 0.1.6-essai.7 · 2026-11-02

- Dedicated cabinet on Windows Pro and Home, and launch at startup: System menu > Cabinet > "Dedicated cabinet" (or the new "Launch at startup") offers two ways, your choice. "Replace the desktop for this account" starts the session straight in Cyber Pinball, with no desktop or taskbar, and restarts it if it closes (Shell Launcher does not exist on Pro: the option offered nothing). "Launch at Windows startup" opens it with Windows, the desktop hidden behind it (black background, no icons). Before writing, each Windows setting it changes is backed up; "Turn off" puts it back as it was and checks it, and a rescue script does the same outside Cyber Pinball.

### 0.1.6-essai.5 · 2026-11-02

- The built-in browser blocks ads: on YouTube (before and during videos), in search results and on the pages you look at before downloading a media file. The table forums are never filtered, so signing in and downloading there work as before. "Bloquer les publicités" (Block ads) setting in Site accounts, on by default; the filter lists are updated every day.

### 0.1.6-essai.4 · 2026-11-01

- The cabinet no longer always opens on the same table: in "Médias, son et attente" (Media, sound and attract mode), "Table au démarrage" (Table at startup) picks the first one, a random table or the last one played, and "Ordre des tables" (Table order) sorts the wheel's medallions by title, last played, most played, year, manufacturer, or in an order shuffled at every start.
- System menu > Tables > "Toutes les tables" (All tables): the list of all your tables; Start opens the table's page, the same as from the wheel (Play, Edit, media, parts, files, settings…), and its "Retour" (Back) goes back to the list.
- Sharing and network: "Limiter le débit des téléchargements…" (Limit download speed…) caps what your friends send you (from 256 KB/s to 20 MB/s, or no limit), all transfers together, to keep the connection free for the rest of the house. A friend whose cabinet is not up to date still sends at full speed.
- The volume buttons now really set the sound of the whole cabinet (the Windows volume: VPX, PinMAME, PuP, the menu), in the menu as well as during a game: 5% per press, and Volume − held for one second mutes or restores the sound. A "Muet" (Mute) button can also be captured in the "Boutons" (Buttons) step. A badge shows the level at the top of the playfield. Before, they only moved VPX's mix, by 1% per press, with no audible effect.

### 0.1.6-essai.3 · 2026-11-01

- Getting a table from a friend: the parts screen opens in the list, on the first part, and each line says "Ticked" or "Unticked". The ROM and the PuP-Pack say how to take them: Start on their line, then the declaration of your rights; once ticked, you are back on the ROM's line, ticked. The flippers go down from the list to "Get the n ticked parts", then to "Back".
- A transfer from a friend no longer starts twice. While it runs, waits for your friend or is not installed, the table shows it in their library ("Transfer in progress", its bar, its percentage) and on its page ("See the table transfer"); Start leads to it instead of starting it again. The transfer screen says it has started and carries on if you leave it; the friend's page counts their transfers in progress.
- In the built-in browser, a link clicked a second time while it is downloading does not start again: "Already in progress".
- Getting a table from a friend: every unticked part says it is available and how to tick it; the PuP-Pack is taken like the ROM, with Start and the declaration of your rights.
- A table received from a friend says "Received, not installed yet" and offers first "Install in my library", on the transfer screen as in Downloads, instead of "Back to …'s library".
- A friend's table no longer stops at a refused media file (such as a ".png" that is really a JPEG): such a file is no longer announced, and a file refused on the way is skipped with its real reason ("media refused by the checks: …") while the rest of the table arrives. "No longer shares it" is no longer shown wrongly.
- On the cabinet, a screen's actions follow its content, right below it, instead of staying stuck at the bottom of the screen under a large gap.
- Windows Firewall: the cabinet network and VPX rules are checked at every startup and right after every update, and set again on their own, with nothing to confirm, if one is missing. Windows' permission is needed only once, from "Allow in Windows Firewall": after an update, the "Windows Firewall" screen offers it if needed, never in the middle of a game.
- Windows Firewall: a rule Windows blocks on its own (its "Allow access" prompt left unanswered) is no longer taken for a permission. "Sharing and network" says "Cyber Pinball blocked" with the reason, and "My friends" says "Cabinet network blocked by Windows Firewall" instead of showing your friends offline.
- Startup intro: when Cyber Pinball opens, the playfield, backglass, topper, DMD and FullDMD play the Cyber Pinball animation together, then keep their last frame: "Press a button to choose a table", and the first button shows the wheel. On the playfield, the ball leaves the plunger, takes the orbit and hits the target, and the logo settles in. In "Startup intro", play it or turn it off, "Watch the intro", and put your own image or video on each screen and your own background music; going back to the Cyber Pinball animations deletes nothing.

### 0.1.6-essai.2 · 2026-11-01

- Friends: presence no longer flickers. A friend stays online as long as a link connects them to your cabinet, over the Internet or the local network, and a link that drops is remade without taking them offline (15 s of grace); both cabinets see each other the same way. A cabinet turned on at the same time as another finds it within a minute, no longer after several minutes, even when one of them blocks incoming connections. "Seen" dates the last moment the friend was really online.
- Friends: the list says whether it can be trusted. "Looking for friends…" at startup, "Updating…" when a link just dropped, then "List up to date: 1 friend online"; in "My friends", "Play with a friend", the system menu and the table menu pill. A friend's sheet says how they are linked (Internet, local network).
- Game with friends: "Go!" always fades after 4 s, even on a table without live tracking or when the connection goes quiet (it could stay on screen). A "ready" or a "go" lost during a cut is sent again: nobody waits for the delay for nothing any more.
- Game with friends: a table without live tracking of the game state is marked "Manual start, no live score", with the reason, when choosing the table, in the room and in the invitation. Its score counts if it enters the table's high score table; otherwise the results say why it is missing. An error after the game no longer loses its result.

### 0.1.6-essai.1 · 2026-11-01

- Cyber Pinball no longer closes by itself when Windows briefly refuses to save a file (antivirus, indexing): the save is retried, and if it still fails, it is noted in the log and done again at the next one. During a game with friends, the cabinet no longer restarted and no longer went offline for the others.

## 0.1.5

### 0.1.5-essai.22 · 2026-10-31

- Game with friends: the others' scores no longer land on the DMD at random, only when it shows the table's score screen (never during an animation, a mode or initials entry). New setting, System menu > Friends > "Friends' scores during the game": automatic, on the DMD, the backglass, the topper, at the bottom or on the side of the playfield; a choice impossible on the cabinet is greyed with its reason. With a PuP-Pack, the strip stays above its windows.

### 0.1.5-essai.21 · 2026-10-31

- Game with friends: when choosing the table, the ones your friends have in the same version come first. The others stay visible, greyed out with the reason and the name of who blocks ("Other version at Bruno’s", "Bruno does not have this table"); Start on another version opens theirs in their library, to get it. No more refusal at the invitation because of a different version. With several friends, "Change table" in the room and "Another table, same players" on the results.
- Game with friends: when you are not on the game's screen, a one-line notification says right away that a guest accepts ("Bruno and Léa accepted") or declines, and why, that a player leaves the game, or that the game is over for everyone (the winner, your rank, where to see the results). On the tables menu, in the system menu, and over a game on another table if you finished before the others; back in the menu, the results open by themselves. Even with notifications off.
- Game with friends: everyone starts at the same time. Each cabinet waits until every table has loaded; while waiting, a card in the middle of the playfield says who is awaited and how far along they are (“Waiting for Bruno — Loading table…”), then “Go!” on every cabinet. A player who is not ready after 90 s no longer holds the others up: they start as soon as their table is. A cabinet left on an old version is flagged and not awaited.

### 0.1.5-essai.20 · 2026-10-30

- On a desktop, the backglass behind the table menu now shows a video too: a table whose backglass is a video kept the previous image, or even the previous table's, while the backglass screen showed the video.

### 0.1.5-essai.19 · 2026-10-30

- Tables whose script calls vpmInit twice, such as Back to the Future (Data East 1990), now start: VPX 10.8 stopped them at every launch ("Table script bug: cvpmFlips2.Init is called twice"). Cyber Pinball plays a fixed copy of their script, without modifying the table, from installation and before each game; if a game still stops on that message, the script is fixed for the next one.

### 0.1.5-essai.18 · 2026-10-30

- Game with friends, on Stern SAM ROM tables (Star Trek, The Walking Dead): the same automatic start, live strip and end of game. Player, ball and game over, which their settings memory does not hold, are read through VPX's inspector, enabled for the game with friends only and read on the cabinet itself; a Windows Firewall rule closes VPX to the network, added by the installer along with the cabinet network's rule. On a cabinet already installed: System menu > Friends > Partage et réseau > "Autoriser dans le pare-feu de Windows" (Allow in Windows Firewall), a single Windows request (and again when VPX changes version). As long as the rule is missing, the "État en direct des tables Stern SAM" (Live state of Stern SAM tables) line says so, and these tables play as before. To be confirmed on a real cabinet: the memory addresses of these two games come from their public map.
- The Walking Dead: its balls per game are read, for the ranking as well as for the strip.

### 0.1.5-essai.17 · 2026-10-30

- Game with friends: the other players' strip no longer hides the ball. It leaves the top of the playfield: the scores show on the DMD from time to time (at the start, at each ball, when someone else takes the lead), and stay on the backglass or the topper when the table does not use it. Without these screens, a small inset at the bottom left of the playfield, on the apron.

### 0.1.5-essai.16 · 2026-10-30

- Game history with friends (System menu > Friends > "Game history"): every finished live game is kept on the cabinet, newest first, the table as the title and the players below with their rank and score. Open a game to review its details: table version, each player's time, why a score was not ranked.

### 0.1.5-essai.15 · 2026-10-30

- Game with friends: a cabinet left on an old Cyber Pinball version is flagged in the room, the invitation and the strip ("no automatic start or live score, needs updating"), instead of looking buggy. The results give each player's rank in the game and their score, no longer "place 1 of the table".

### 0.1.5-essai.14 · 2026-10-30

- Game with friends, on Williams WPC ROM tables (Terminator 2): the same automatic start, live strip and end of game as on original tables, read from the ROM's memory; while entering initials, VPX stays open and Start confirms the letters.
- A table that loads another revision of its ROM (an alias, like Star Trek) now gets the group's records, the right ball count and the host's settings in a game with friends: its memory is looked up under the name of the loaded ROM.

### 0.1.5-essai.13 · 2026-10-30

- Game with friends, on original tables (Game of Thrones, GOTG, The Goonies, The Matrix): the game starts by itself (a credit, then Start), the coin door and Start are then ignored; a strip shows everyone's score and ball live; once the game is over, VPX closes by itself and the results open with everyone's score, even without initials entered.
- A game that ran counts as played even if VPX closes badly ("The game did not start on their side" no longer shows by mistake).

### 0.1.5-essai.12 · 2026-10-30

- Text longer than the screen can be read with the buttons: the release notes of an update, a message… Left flipper on the first action to enter the text (or MagnaSave), right flipper or Start to go down one page, and at the bottom of the text the first action; Exit goes back to the actions. The text frame shows how much has been read. In the VPX settings, MagnaSave scrolls the details of the chosen setting.

### 0.1.5-essai.11 · 2026-10-30

- An application log, `data\logs\journal.txt`: everything it does is written down, dated, to understand afterwards what happened on a cabinet.

### 0.1.5-essai.10 · 2026-10-30

- Live game: the group's high score board, per table version. The room gives the record to beat, the results the top five, and in the game the machine shows the group's records instead of the host's. ROM tables too (Terminator 2, Star Trek, The Walking Dead…): their high score table is read and written in the ROM memory of the copy, according to its memory map, checksums included.

### 0.1.5-essai.8 · 2026-10-30

- Live game: everyone plays with the host's settings (balls per game, ball save, tilt…), sent to each friend who accepts and applied to their copy of the table. To play with 5 balls, set your table to 5 before inviting. A friend who did not receive them plays out of the ranking.

### 0.1.5-essai.7 · 2026-10-30

- Live game: everyone plays the same version of the table, mandatorily, for a score to compete on: the same `.vpx` file and the same script. Without it, no "Accept": "Fetch …'s version" opens their table in their shared library, ticked.

### 0.1.5-essai.6 · 2026-10-30

- Live game: your usual table is never modified. The game is played on a copy of the table, made just before launch and deleted on return: the ROM memory, your high scores and your settings stay as they are.

### 0.1.5-essai.5 · 2026-10-29

- Live game: the number of balls per game counts. Set differently from the host (5 against 3), you still play, but your score stays out of the ranking; the invitation says so before you accept. It is read from the ROM (ROM tables described by the Pinball Memory Maps project), the script or the table's service menu.

### 0.1.5-essai.3 · 2026-10-29

- A table fetched from a friend is recognised in their invitations, even when your cabinet named it differently ("Game of Thrones (Limited Edition)" here, "Game of Thrones LE" on theirs): the same `.vpx` file is the same table. It now keeps, when installed, the name it has on the friend's cabinet.

### 0.1.5-essai.2 · 2026-10-29

- "Play with a friend" on a table's page, right under "Play": choose the friend to invite to a live game. An invitation that cannot be sent is no longer hidden: it stays visible, greyed out with its reason ("Offline", "No friend online right now").
- An invitation now arrives even during a game: a chime and a discreet card in the playfield corner (who sends it, the table, the time left), without getting in the way. Leave your game to join your friend, the invitation opens back in the menu; or keep playing, it fades away by itself.

### 0.1.5-essai.1 · 2026-10-29

- Cinema launch: the game logo now lands whole and centered on the backglass, and leaves the playfield whole; a large wheel (medallion) used to spill out the bottom, cut off. A logo taller than it is wide also stays in its slot on the menu wheel.

## 0.1.4

### 0.1.4-essai.22 · 2026-10-29

- Tables menu on a desktop, on a screen narrower than 16:9 (5:4, 4:3): the playfield and the rest of the menu no longer overlap.
- "Récupérer" (Fetch) window: its banner follows the size of the screen, and its texts read as well in 4K as on a small screen; in portrait, its buttons move below.

### 0.1.4-essai.21 · 2026-10-29

- Friends online at a glance on the tables menu, and small, discreet notifications, one at a time: a friend coming online, a friend request, a finished download. Nothing shows during a game: a summary waits for you when you come back. Can be turned off in "Médias, son et attente" (Media, sound and attract mode).
- "Jouer et enregistrer" (Play and record), on a table's page: Cyber Pinball films the game, from the moment you chose until the length you chose or until you leave the table, with a small witness in the corner of the playfield. Back in the menu, the video can become the table's presentation on the wheel, after confirmation, or be kept aside.

### 0.1.4-essai.20 · 2026-10-29

- The names under the small medallions of the wheel are larger and can be read from a distance, like every text of the menu.

### 0.1.4-essai.19 · 2026-10-29

- Downloads, in the system menu and as a pill on the tables menu: follows everything coming from sites and your friends, resumes by itself where it stopped if the connection drops, even the next day, and takes you back in one move to the screen you asked from.
- Long lists: in a content list (games, media, files…), marked by its frame and the "Exit · Leave the list" cue, Exit takes you back to the screen's actions instead of leaving it; MagnaSave (F6 on the keyboard) switches between the two and keeps your place, and holding a flipper scrolls letter by letter.

### 0.1.4-essai.18 · 2026-10-29

- The Windows taskbar no longer shows over the DMD, backglass or playfield when you come back from a game: Cyber Pinball puts it straight back behind, and "Cabinet health" tells you if it had to.

### 0.1.4-essai.17 · 2026-10-29

- Friends' library, shared by default between friends (turned off in "Sharing and network"): "See their library" on a friend's page shows their tables and the media you are missing. You can fetch a whole table you don't have, or pick part by part those of a table you already have, their version and yours side by side; ROM and PuP-Pack are unticked by default, with a note on rights. Everything goes through the add plan before it is installed; saves, high scores and programs are never sent.

### 0.1.4-essai.16 · 2026-10-28

- The table wheel has sound right after installation: each game's music plays by default, and a table without music plays its playfield video (40%). Cabinets already set up keep their choice: turn "Game music" back on in System menu > Media > "Media, sound and attract mode".

### 0.1.4-essai.15 · 2026-10-28

- Live game between friends, up to 4 cabinets: the invitation opens on the friend's cabinet on the same table (version checked), a 5-second countdown starts the game everywhere, then everyone sees the results.
- A friend's name always follows their latest rename, and a pending friend request is sent again when the cabinets meet.

### 0.1.4-essai.14 · 2026-10-28

- All sound goes through the cabinet speakers: the music and sounds offered in "Game media", and videos watched in "Get" (YouTube…), no longer go to the Windows default output, often silent on a PinCab.

### 0.1.4-essai.13 · 2026-10-28

- PuP-Packs: images shipped under a video name (Game of Thrones LE) finally show as images, with no flicker, and files with accented names are found; Cyber Pinball fixes this for every pack, on install and before each game.

### 0.1.4-essai.12 · 2026-10-28

- PuP-Packs: the backglass no longer flickers when the same background video is requested several times in a row (Game of Thrones LE, house selection screen).

### 0.1.4-essai.11 · 2026-10-28

- PuP-Pack videos triggered by DMD frames on FlexDMD tables without ROM (Game of Thrones LE): Cyber Pinball recognises these frames during the game and starts the videos, like PinUP Player.

### 0.1.4-essai.10 · 2026-10-28

- PuP-Packs the table does not start itself (Game of Thrones LE): Cyber Pinball stores them under the right name and starts them before each game; the doctor says which of the pack's videos cannot trigger with the table's DMD.

### 0.1.4-essai.9 · 2026-10-28

- Friends (System menu > Friends), between cabinets and with no central server: your friends online with the table they are playing and their latest high scores, finding a player by name or on the local network, friend requests, first badges. Sharing is on by default and is turned off in "Sharing and network", which also says what other cabinets see; Windows asks once to allow Cyber Pinball through its firewall.

### 0.1.4-essai.8 · 2026-10-28

- VPX windows in their place in game: when two screens share the same name, the backglass, the DMD and the score view no longer pile up; Cyber Pinball moves each one back to the screen of its role.

### 0.1.4-essai.7 · 2026-10-27

- Every file to choose (media, backglass, table, PuP-Pack…) is shown as a gallery: preview, download count and rating read from the site, author, version and date, with a sort by popularity; the media saved is always the one you picked.
- "Search the web…" on every add or choice screen: the built-in browser opens on a search already filled in. A part missing from a game starts a search on VPS, Downloads, VPForums and VPUniverse right away.
- More reliable VPUniverse search: short words in the title ("say", "die") no longer empty the search, and the wait imposed by the site is no longer taken for "no results".
- PuP-Packs visible in game: when a table's script keeps its PuP-Pack or PuP-DMD switched off, Cyber Pinball switches it on at install and before each game.

### 0.1.4-essai.6 · 2026-10-27

- Game parts: every file received goes to the part its content calls for (table, PuP-Pack, backglass, ROM, colours, sounds, music…), even when something else was expected; a file to fix no longer blocks installing the rest. A table's sheet has a "Game parts" section to add, replace, reassign or remove each part.
- Downloads: a file can be added to a table, to another game, or installed as a new table.
- Backglass and DMD in the brand's colours, with a dot font drawn for Cyber Pinball; the DMD colour is adjustable (signal green by default, presets or a free colour).
- Lists no longer move during a download: only a user gesture scrolls them.
- Game buttons: keyboard keys can be captured again.

### 0.1.4-essai.5 · 2026-10-27

- Windows desktop given back the right way up: Cyber Pinball no longer rotates the playfield screen in the Windows setting, only while it is open; every exit, even after a crash, gives the desktop its previous orientation back. A cabinet already left rotated offers it on first start.
- Table orientation kept from one start to the next: after a restart or a reconnection, tables no longer show upside down in game. "Cabinet health" says whether they face you, and repairs those that were turned in the VPX menu.

### 0.1.4-essai.4 · 2026-10-26

- Cabinet schedule ("Media, sound and attract mode", off by default): like in an arcade, the cabinet dims its screens and goes quiet at night, then sleeps or shuts down at the chosen time if nobody is playing, after a 30-second warning that any button cancels.

### 0.1.4-essai.3 · 2026-10-26

- Cinematic launch: on Start, the game logo flies from the playfield to the backglass, the DMD shows loading, a coil thumps when VPX takes over; VPX never waits, and "Media, sound and attract mode" turns it off.
- Menu lists: a list too long for the screen is marked by a rule at the top or bottom instead of a fade, the selected entry stays whole and every list starts just below its title.
- Shut down, restart and sleep from the Cyber Pinball section, right after "Quit Cyber Pinball": one confirmation, then settings are saved and every screen turns black, never showing the desktop; on wake, the menu comes back as it was.
- Guest mode (Cabinet section): for a party or the kids, guests can only choose a table, play and read its game page; holding both flippers and both MagnaSaves for 3 seconds unlocks it.
- Accelerometer nudge strength, adjustable in the "Tilt" step of the cabinet setup: ×2 is proposed for a Pinscape, which VPX almost ignored at the original scale.

### 0.1.4-essai.1 · 2026-10-26

- System menu in five sections, in this order: Friends, Tables, Media, then Downloads, Cabinet and Cyber Pinball; what is only used when coming from another frontend sits in "Migration".
- Live menu DMD: Cyber Pinball draws the display itself, with the title, PRESS START, credits, the clock and high scores.
- Interface sounds: a solenoid click when changing table, a coin on Start, the knocker when a high score falls; can be turned off in "Media, sound and attract mode".
- Cabinet health (Cabinet section): disk space, tables that don't start, missing media, screens and VPX version on a single screen.
- Dedicated cabinet (Cabinet section), off by default: Cyber Pinball can replace the Windows Explorer, with a way to bring it back.

## 0.1.3

### 0.1.3-essai.10 · 2026-10-26

- A media file added, replaced or removed (wheel logo, backglass, video, music…) and a table added or renamed show up immediately on every screen, without restarting.
- System menu, settings, help and messages: backglass, display and topper switch to the Cyber Pinball display, without the last table's video or music; a table's details screen keeps its media.
- "Table sounds" (Game media > Music or Launch sound): listen to the PuP-Pack's music and its videos' sound, and make one the game's presentation music or launch sound.
- Media: "Search the web myself…" on each media item opens the built-in browser on a search you change as you like; the downloaded file is checked, converted if needed (music can be trimmed) and assigned at once.
- "Bureau Windows" (Windows desktop) now frees every screen of the PC, rather than often just one; Ctrl+Shift+D goes there straight from the menu and back, the shortcut shown next to the entry.
- Wide display (FullDMD) in game: the menu's artwork stays on screen and the game's DMD sits in its frame; its placement is fine-tuned in game, table by table, from the VPX menu.
- Media: on a YouTube, Vimeo or Dailymotion page, "Get the sound" or "Get the video" through the yt-dlp tool, downloaded from GitHub and checked on first use.
- PuP-Pack: the applied option is finally shown as it is (option 2 of Guardians of the Galaxy no longer passes for option 0), each option only once, the one best suited to the cabinet recommended; "applied" is only announced once the option is checked in place, otherwise the message says why.
- Loading screen: on the cabinet, the game's loading video alone, full screen, with no text; on a desktop, the video in the playfield frame and the title with the game's controls in a panel beside it, no longer covering anything.

### 0.1.3-essai.9 · 2026-10-26

- Tilt: new "Tilt" step (the cabinet's plumb bob, or a plumb bob simulated by VPX from the accelerometer), plumb bob and slam tilt captured in the "Buttons" step.

### 0.1.3-essai.8 · 2026-10-26

- DMD screen: say whether it is a FullDMD (the whole screen, game DMD inset) or a DMD only; the menu, VPX and PuP-Packs follow it.
- PuP-Pack on the backglass: the pack option is chosen from the cabinet's screens, the game DMD stays in front of the pack, and the pack is checked before each game.

### 0.1.3-essai.7 · 2026-10-25

- Optional Pause button in the "Buttons" step: one press pauses the game, another resumes it (P on the keyboard by default).

### 0.1.3-essai.6 · 2026-10-25

- PuP-Pack turned off by its table's script (2001, for instance): turned on at install, and repaired by "Diagnose and fix" for tables already installed.

### 0.1.3-essai.5 · 2026-10-25

- Analog plunger (a Pinscape sensor plunger): detected by pulling it, set and tested in the "Plunger" step, along with the accelerometer for nudging.
- Only the table file and its ROM are required to play; DMD content, backglass and PuP-Pack are offered as extras.
- "Downloads" screen: files already received, to reuse or delete; a built-in file picker replaces the Windows one.
- "Fetch" window: progress of each download (percentage, size, speed, time left) and a "Cancel" button.
- The screen where the "Fetch" window opens is chosen in the cabinet configuration.

### 0.1.3-essai.4 · 2026-10-25

- Table menu on a cabinet: help bar reduced to Flippers, Start and Exit ("Cabinet controls" in the system menu), glow of the arrows and the name no longer cut off.
- Tables show the right way up during a game on a cabinet whose flippers are at the bottom.

### 0.1.3-essai.3 · 2026-10-25

- The "Récupérer" window stays in front: the backglass no longer comes over it on the first click.

### 0.1.3-essai.2 · 2026-10-25

- Game buttons and interface buttons set separately; keyboard keys and joystick buttons mix freely.
- "Add a table" brings every way of adding a table together in one place, with filters in the catalogue and quick install.
- "What's missing to play": a guided path, from a missing ROM or backglass all the way to "Play".
- A ROM stored in a subfolder of its zip is recognised; "Diagnose and fix" gathers a ROM scattered in a table.
- Correctable waiting list: reassign, empty, replace or remove a file received by mistake; a table's page has a "Files" section.
- An icon for each menu.

### 0.1.3-essai.1 · 2026-10-25

- Buttons of a Pinscape (KL25Z) or of an encoder in gamepad mode: captured in the "Buttons" step and followed by the whole menu and by VPX.
- "Fetch" window on a cabinet: it opens on a readable screen (the backglass if the playfield is turned), with the pointer brought onto it; Exit closes it.
- The "Fetch" window, when reopened, picks up the page where you were; more thorough site search.
- No more white screen when a window opens or moves to another screen.
- Lighter updates (the application alone, in a few seconds) and test pre-releases, to receive or not from the update menu.

## 0.1.2

- Updates: the check runs right at start-up, then every 6 hours; the red dot appears without opening the menu.
- Updates: installing no longer gets stuck when Cyber Pinball is started from its shortcut, and a failure restarts Cyber Pinball with no click needed.
- A "‹ Back" button above the title of every menu, and in the VPX settings.
- Media suggested by sites: displays the cabinet does not show are flagged, number of sites per media item, web search.

## 0.1.1

- Updating from the cabinet also works on a cabinet copied without the installer: its shortcuts stay as they are.
- A subtler red dot on the gear; the system menu opens on the entry that needs you.

## 0.1.0

- First public release: screen, button and sound setup wizard, table menu driven by the cabinet buttons.
- Adding tables, ROM library, PuP-Packs, VPS catalog and download queue.
- Game media: import from PinUP Popper or PinballX, download from VPinMediaDB, then VPForums and VPUniverse with your account, attract mode.
- Updates from the system menu: "Cyber Pinball update", flagged by a red dot on the gear when a new version is out.
- English or French interface, chosen in the system menu: "Language / Langue".
- Installs alongside PinUP Popper, PinballX or PinballY: waits for another running frontend to close, warns before flipping a screen in Windows.
