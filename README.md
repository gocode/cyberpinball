# Cyber Pinball

<p align="center"><img src="docs/images/en/brand-backglass.webp?v=5147d8931c" width="900" alt="The Cyber Pinball backglass, as the cabinet shows it by default: the words CYBER PINBALL on the left, PINBALL in signal green, beside a glossy black ball streaking between two teal-lit flippers."></p>

**A free, open-source frontend for virtual pinball cabinets. Describe your cabinet once: Cyber Pinball sets up everything else, you drive it all from the flipper buttons or your phone, and you play online with your friends' cabinets.**

[Français](README.fr.md) · [Download](#download) · [Every feature](docs/features.md) · [Technical manual](docs/manual.md) · [What's new](CHANGELOG.en.md)

## Download

[![Latest version](https://img.shields.io/github/v/release/gocode/cyberpinball?label=latest%20version&color=8BE23A&labelColor=0A1A18)](https://github.com/gocode/cyberpinball/releases/latest)

- **[⬇ Download Cyber Pinball](https://github.com/gocode/cyberpinball/releases/latest/download/CyberPinball-Setup.exe)** (`CyberPinball-Setup.exe`, about 110 MiB): the recommended installer. Visual Pinball X is downloaded and checked on first launch.
- **[⬇ Full installer](https://github.com/gocode/cyberpinball/releases/latest/download/CyberPinball-Setup-complet.exe)** (`CyberPinball-Setup-complet.exe`, about 280 MiB): Visual Pinball X included, for a cabinet without Internet access.

Windows 10 or 11, 64-bit. These links always fetch the latest version, straight away. Already installed? The cabinet updates itself from its system menu. Earlier versions and release notes: [all releases](https://github.com/gocode/cyberpinball/releases).

**Already running PinUP Popper, PinballX or PinballY?** Cyber Pinball installs next to it without changing anything in its installation, and can take over its tables without duplicating them: on the same drive, the big files (tables, backglasses, PuP-Pack media, ROMs) become NTFS hard links that take no extra space. See [Coexisting with another cabinet frontend](docs/manual/coexisting-with-another-cabinet-frontend.md).

<p align="center"><a href="https://www.youtube.com/watch?v=wXy39LGCA80"><img src="docs/images/en/trailer.webp?v=45671d6bc5" width="760" alt="The Cyber Pinball trailer on YouTube: YOUR PINCAB CONNECTED, next to a live game with friends and its shared start. Watch the trailer button."></a></p>

<p align="center"><sub><a href="https://www.youtube.com/watch?v=wXy39LGCA80">▶ The Cyber Pinball trailer, on YouTube</a></sub></p>

<p align="center"><sub>Follow us: <a href="https://www.facebook.com/cyberpinball">news and your questions on Facebook</a> · <a href="https://www.youtube.com/@cyberpinball">step-by-step video tutorials on YouTube</a></sub></p>

<p align="center"><img src="docs/images/en/cabinet.webp?v=9bb563a1c9" width="900" alt="The table menu on a four-screen cabinet: the playfield screen, shown upright, with the selected table's playfield, the wheel of round table medallions and the button hints; next to it the topper and the backglass of the same game, Neon Abyss, and the menu's animated DMD."></p>

<p align="center"><sub>Tables shown are fictional.</sub></p>

Cyber Pinball turns a PC full of Visual Pinball X tables into a real arcade cabinet: a table wheel worthy of the machine, every screen of the cabinet used, and no keyboard, mouse or `.ini` file in sight. It writes and maintains the configuration of every component for you (VPX, backglass, PuP-Packs and DMD, screen positions, sound outputs, keys), finds what a table needs before you can play it, gathers its media from the community sites, and links your cabinet to your friends' cabinets to swap tables, messages and high scores and to play live together, with no server in between.

> **Status: early prototype (0.1.x).** Windows only, built around Visual Pinball X 10.8.1 in plugin mode. Expect rough edges, and back up your tables before trying it.

## Highlights

- **[Play with friends, cabinet to cabinet](#play-with-friends-cabinet-to-cabinet)**: live online games on up to four cabinets, everyone's score live, messages, and tables you can swap. No server, no account.
- **[Leaderboards, all the way to the world](#leaderboards-all-the-way-to-the-world)**: every table's scoreboard, from your cabinet to the whole world, on the same table version.
- **[A menu with real cabinet presence](#a-menu-with-real-cabinet-presence)**: a wheel of medallions that comes alive, a live DMD, a cinematic intro and launch, collections, and never a glimpse of the Windows desktop.
- **[A jukebox on the cabinet](#a-jukebox-on-the-cabinet)**: your YouTube playlists and your own files, the music video on the backglass and a glowing spectrum on the DMD.
- **[Your phone as the cabinet's remote](#your-phone-as-the-cabinets-remote)**: every menu, the jukebox, messages and scores in your hand, with nothing to install.
- **[Set up from the cabinet itself](#set-up-from-the-cabinet-itself)**: a wizard driven by the flipper buttons, screens recognised by their hardware fingerprint, so nothing breaks when Windows renumbers them.
- **[Virtual reality and 3D vision](#virtual-reality-and-3d-vision-beta)**: tables in a headset, or a perspective that follows your head with a plain webcam (in beta).
- **[From "I want this table" to "Play"](#from-i-want-this-table-to-play)**: the VPS catalogue, a guided "What's missing to play" path, a table diagnosis, every downloaded file sent where it belongs.
- **[Media from every source, chosen by you](#media-from-every-source-chosen-by-you)**: galleries of what each site offers, a built-in browser, and your own games recorded as wheel videos.
- **[A cabinet that looks after itself](#a-cabinet-that-looks-after-itself)**: a health check, a tech sheet, backups, signed updates, a night schedule, guest mode for parties.

**[Every feature, in detail →](docs/features.md)** The full list, section by section, with a screenshot of each screen.

## Play with friends, cabinet to cabinet

<p align="center"><img src="docs/images/en/live-game.webp?v=1db3208de7" width="760" alt="A live game between cabinets: on the left, Bruno's invitation opens by itself on this cabinet, on Atlas Rising; on the right, the shared start, a countdown with both players ready, before the table starts on every cabinet at the same time."></p>

Your cabinet is no longer an island. Cyber Pinball links cabinets directly to each other, over the Internet or the local network, with no account to create and no server in between.

- **Live online games.** Invite up to three friends on the same table: the invitation opens on their cabinet, the table version is checked, a shared countdown starts the game on every cabinet at once, then everyone sees the results side by side.
- **Your nickname and your avatar.** On first start, you choose a nickname and, if you like, a photo or picture cropped with the buttons. Your friends see them everywhere: friend list, invitations, scores, messages.
- **Who's playing, right now.** Your friends online at a glance on the table menu: the table each one is on, their latest high scores, their badges. Every player also has a public profile, where you can like a high score or a badge.
- **Messages between friends.** Write to a friend from the cabinet: a thread like on a phone, reactions and ready-made phrases from the buttons, or real text typed on your phone. A friend who is offline gets the message as soon as your cabinets meet again.
- **Notifications that follow the group.** "Bruno just came online", "Bruno invites you to play", a message, a game that ends with the winner and your place: one discreet line at the top of the playfield, with its own little sound. They show up even during a game, over VPX, without taking control from it. "Recent activity" keeps everything you missed.
- **Everyone else's score while you play.** In a game with friends, a strip shows each player's score and ball live, on the backglass or the topper, and on the DMD during quiet moments. It never hides the ball.
- **Shared tables and media.** Browse a friend's library: the tables you don't have, the media you are missing. Fetch a whole table, or part by part (table, backglass, sounds, media), their version and yours side by side. Everything is checked on arrival and shown in the add plan before anything is installed; ROM and PuP-Pack are unticked by default, and only ticked once you attest that you hold the rights.
- **Find players.** Search for a player by name in a directory the cabinets pass to each other, or find the cabinets around you on the local network, even without the Internet. Send a friend request; they accept on their side.
- **Your cabinet, your rules.** Saves, high-score files and programs never leave your cabinet. Sharing is on by default and turned off in one place, "Sharing and network", which also shows what other cabinets can see. Built on [Holepunch](https://holepunch.to)'s Hyperswarm.

<p align="center"><img src="docs/images/en/friends-notifications.webp?v=3ed1612d4f" width="760" alt="Two moments of a game. On Star Courier, one discreet line at the top of the playfield: Bruno just came online. A little later, on Neon Abyss, his invitation card: Bruno invites you to play, on Neon Harbor, with the time left to answer."></p>

<p align="center"><img src="docs/images/en/live-scores.webp?v=29773bd3be" width="760" alt="A game with friends in progress on Atlas Rising. At the bottom of the backglass, the Game with friends strip shows Bruno's and Alexis's scores live, with each player's ball; below it, the DMD shows the same scores in glowing dots."></p>

<p align="center">
  <img src="docs/images/en/friends.webp?v=9353564220" width="440" alt="My friends: Bruno is online and playing Star Courier, with his new high score just now, and Émile is offline; next to it, Bruno's page with his latest events and See their library.">
  <img src="docs/images/en/messages.webp?v=eb9b0423c5" width="300" alt="The conversation with Bruno on the cabinet: the card of his new high score on Star Courier, his messages, then your reply, received and greeted with a “Bravo”; next to it, Write a message, Quick reply and Conversation options.">
</p>

<p align="center"><img src="docs/images/en/friends-library.webp?v=937265c14c" width="760" alt="Bruno's library: the tables on both cabinets and the one this cabinet does not have, Glass Lagoon, with its media and Get the whole table."></p>

## Leaderboards, all the way to the world

<p align="center"><img src="docs/images/en/leaderboard.webp?v=e71ce7fd79" width="360" alt="A table's scoreboard: this year's World ranking, each player with their country's flag, their avatar and their presence, and your own place under the board."></p>

- **A scoreboard on every table's page.** Every game played on the cabinet leaves its scores there, read from the table or from its ROM's memory, alongside the high scores it already kept. All time, this year, this week or today: the flippers change the period.
- **From your cabinet to the whole world.** The MagnaSaves switch from "This cabinet" to "Friends", "National" and "World". Your place is shown under each ranking, even far from the top rows.
- **A fair comparison.** A score is only compared with those of the same table version, played with the same number of balls.
- **Still no server.** Each score leaves signed by its player's key and travels from cabinet to cabinet. Every player is shown with their country's flag, their avatar and their presence; one setting stops publishing yours.
- **A weekly league.** Three tables a week, the same version for everyone: one point per player beaten, one for playing. Your two best games count, and your cabinet tells you when a version or a ball count does not fit.

## A menu with real cabinet presence

<p align="center"><img src="docs/images/en/launch.webp?v=d9a0c78278" width="900" alt="Animation of the launch on a four-screen cabinet: after Start, the Neon Abyss logo lights up on the playfield, flies up through the DMD and lands on the backglass, then the screens fade out as Visual Pinball X takes over."></p>

- **A wheel of medallions that comes alive.** Over the table's own playfield video, with one window per cabinet screen: the topper, backglass and DMD follow the selected game. The chosen table lights up with a glow in its own colour, a spark runs around its medallion, and every press sends a wave of light along the wheel.
- **An intro at power-up.** Threads of light weave across the playfield, a spark rises and ignites, and the cabinet's name appears as the backglass and DMD light up. You can replace it with your own picture or video.
- **A living DMD.** Cyber Pinball draws the display itself, with its own dot font: the table's logo in dots, its title, PRESS START, credits, the clock and high scores, chained by light effects, and now and then a short game scene. It takes the colour you choose, or each table's own.
- **A cinematic launch.** On Start, the game's logo flies from the playfield to the backglass, trailed by a beam of light, the DMD shows the loading, and a coil thumps when VPX takes over. VPX never waits for the show.
- **Collections.** The MagnaSaves switch from one collection to the next: your favourites, recent tables, never-played ones, those your friends have online, each manufacturer, each decade, and collections you create yourself.
- **Sounds of the machine.** A solenoid click when changing table, a coin on Start, the knocker when a high score falls; and each game's music on the wheel.
- **Never a white flash, never the desktop.** From start-up to the end of a game and back, every screen stays covered; Ctrl+Shift+D frees all of them when you want Windows back.
- **On a desk PC too.** The playfield in a 9:16 frame, the wheel and the game beside it, the backglass on a second monitor if you have one.
- **Other games too (beta).** A "Games" entry on the wheel opens Diapason, Cyber Pinball's rhythm game, a catalogue of free games and the games already installed on the PC, all played with the cabinet buttons.

<p align="center"><img src="docs/images/en/live-dmd.webp?v=7a6e43e169" width="760" alt="The menu's live DMD drawn by Cyber Pinball: the game title, PRESS START, the top high score and the clock, in turn."></p>

<p align="center"><img src="docs/images/en/desktop.webp?v=5191eb8fc7" width="900" alt="The table menu on a desk PC: the playfield of Neon Abyss in an upright 9:16 frame on the left; on the right its backglass, the wheel of medallions and the title panel."></p>

## A jukebox on the cabinet

<p align="center"><img src="docs/images/en/jukebox.webp?v=588b41addb" width="900" alt="The jukebox on a four-screen cabinet: on the playfield, the Néon nocturne playlist, its play modes and the track playing; on the backglass, the track's artwork; on the DMD, the artist's name and a spectrum in glowing dots."></p>

- **One more medallion on the wheel.** At the head of the table wheel, it opens your playlists. The backglass plays the music video, the playfield shows the track list, and the DMD draws a dot spectrum in the colours of the cover. The buttons do what they do on the wheel: flippers choose, Start plays or pauses, MagnaSaves change playlist.
- **Your YouTube playlists and your own files.** Import a YouTube playlist or video from its link, or those of your account (private ones included), and add music from your disk, a whole folder at once. Every track can be previewed before importing.
- **Streamed or stored on the cabinet.** Each track plays online or is downloaded, in the quality you choose; "Download everything" and "Free up space" switch a playlist from one mode to the other.
- **All managed from the buttons.** Create, rename, reorder, move a track to another playlist, shuffle or repeat, fix a title or an artist: no keyboard or mouse needed.

## Your phone as the cabinet's remote

<p align="center"><img src="docs/images/en/phone.webp?v=e0e7c35344" width="760" alt="The phone page, served by the cabinet: the Menus view that opens any menu directly, the jukebox player, and a table's World ranking in the Community tab."></p>

- **Nothing to install.** Scan the cabinet's QR code, on the same Wi-Fi, and accept the phone at the cabinet. It is then remembered: it comes back from a shortcut on its home screen, with no QR code or approval, on Android and iPhone alike.
- **Every menu in one tap.** The Screen view shows what the cabinet displays, to tap directly; the Menus view opens any menu; the Buttons view gives you the cabinet's buttons. The phone's keyboard types instead of the on-screen keyboard, and a file can be sent to the import folder.
- **Jukebox, messages and scores.** The phone drives the jukebox with its covers and mini player, opens conversations with your friends, even during a game, and shows each table's leaderboard.
- **The built-in browser in your hand.** A touchpad and the phone's keyboard to sign in to the table sites, with no keyboard on the cabinet.
- **Encrypted, on the local network only.** Nobody on the Wi-Fi can read what you type, and guest mode applies to the phone too.

## Set up from the cabinet itself

<p align="center"><img src="docs/images/en/wizard.webp?v=6fd765b106" width="900" alt="The setup wizard, screens and roles step: each of the four screens shows its number, and the playfield screen asks “Playfield?” with the flipper and Start hints."></p>

- **A wizard you follow standing at the flippers.** Buttons (keyboard encoder, gamepad or Pinscape KL25Z), analog plunger, accelerometer and tilt bob, screens, playfield orientation and diagonal, sound outputs: each step is answered with the cabinet's own buttons.
- **Screens recognised, not numbered.** Each monitor is identified by its EDID fingerprint, and `VPinballX.ini` is rewritten at every start. Swap a monitor, wake the screens in a different order, let Windows renumber everything: the playfield stays the playfield. A screen that drops out and comes back, even mid-game, gets its role back.
- **Sound where it belongs.** One step plays a sound on every output, lets you pick the backglass and playfield outputs, and tests each speaker of a 5.1 or 7.1 card. The menu, its music and every video go through the cabinet speakers.
- **Several setups, one install.** The same installation serves a cabinet and a desk PC: the connected setup is recognised on its own, each with its screens, sound, buttons and `VPinballX.ini`.
- **Cabinet LEDs and feedback (DOF).** Controllers (Pinscape, LedWiz, Teensy…) are recognised, the configtool configuration imports itself, and your addressable LED strips are described on screen: Cyber Pinball writes the `Cabinet.xml` and tells you what keeps an LED from lighting.
- **The table's logo on the backboard.** An LED matrix behind the playfield shows the logo of the selected table, or its scrolling title, and the ambiance returns when nobody touches the cabinet.
- **VPX settings without the `.ini`.** Every VPX setting, read from VPX's own source code, is editable globally or table by table. Framing and the position of the backglass, DMD and topper are adjusted on the running table, from VPX's menu.

<p align="center"><img src="docs/images/en/vpx-settings.webp?v=facacf2474" width="760" alt="The VPX settings screen: the Essentials tab with table view and sound settings, the values managed by Cyber Pinball, and the description of the selected setting."></p>

## Virtual reality and 3D vision (beta)

- **Tables in a headset.** With a Meta Quest (over Link or Virtual Desktop) or a SteamVR headset, tables start in the headset when it is ready, otherwise on the screens, without VPX ever asking. Cyber Pinball's menu shows there too: the cabinet's screens set in front of you at their real size, driven with the controllers.
- **The virtual cabinet on the real one.** "Align the cabinet" sets the headset's cabinet on your real lockbar, touched with the tip of the controllers; menu and games then stay in the same place. Onlookers see on the playfield what the player sees.
- **3D vision.** The table's perspective follows your head, like a window opened onto the playfield. A plain webcam is enough; a Kinect for Xbox 360 does even better, and its driver installs in one click. Camera images never leave the PC.

## From "I want this table" to "Play"

<p align="center"><img src="docs/images/en/missing-to-play.webp?v=d751d66624" width="760" alt="What's missing to play, for Neon Abyss: on the left, step 3 of 4, the ROM is still to do and the suggested action is to get it from vpforums.org, or to play with a neighbouring revision already on the cabinet; on the right, once the ROM is installed, All set to play, with Play as the first action."></p>

- **"Add a table" gathers every way in.** An import folder, a USB stick, the PC, your Downloads folder, your phone or the [Virtual Pinball Spreadsheet](https://github.com/VirtualPinballSpreadsheet/vps-db) catalogue: every game, its versions and what this cabinet still needs to play it. Each table is named from that database.
- **"What's missing to play".** A step-by-step path, from a missing ROM or backglass to the right download page, then the install of what you fetched, ending on "Play". Only the table and its ROM are required; the rest is offered as extras.
- **Every file goes where it belongs.** A file you download is recognised by its content (table, backglass, ROM, PuP-Pack, DMD colours, sounds, music…) and filed into that part of the game, even when something else was expected. A table's "Game parts" lets you add, replace, reassign or remove each part.
- **A whole archive, sorted for you.** A complete archive installs in one go: each item, from the table to the PuP-Pack, backglass and music, is shown with its preview and the place it will go, and you can change or skip any line. The Creators Catalogue, soon open, will bring creators' own tables and media.
- **Rules found on their own.** The flyer and the rules make one booklet you leaf through with the flippers: the card and text the author stored in the table, a public rule sheet for more than 800 machines, an explanation video to open on your phone.
- **Rules and machine settings a button away (beta).** The rules open in the middle of a game, paused while you read; the ROM settings (balls, tilt, extra balls, language) are changed from the game page of supported tables, without the service menu.
- **Table diagnosis.** "Diagnose and fix" explains in plain words why a table fails, and repairs what it can: a ROM in the wrong folder, a PuP-Pack its script keeps switched off or that is missing files, a backglass on the wrong screen.
- **Tables kept up to date (beta).** A badge flags the tables that have a new version on VPS; nothing is downloaded on its own.
- **A shared ROM library.** Each ROM stored once, hard-linked into every table that uses it.
- **PuP-Packs that just work.** The pack option is chosen from your screens, the pack is checked before each game, and known pack problems (images under a video name, accented file names, videos triggered by the DMD) are fixed for every pack.
- **Downloads that resume** the next day if the connection drops, and bring you back in one move to the screen you started from. Cyber Pinball never downloads tables or ROMs on your behalf: you choose, from their authors' sites.

## Media from every source, chosen by you

<p align="center">
  <img src="docs/images/en/game-page.webp?v=18c87f4ff4" width="360" alt="The game page of Neon Abyss: its play statistics and files, then Play, Play with a friend, Scoreboard, Flyer and rules, Add to favourites, Add to a collection and Manage the table.">
  <img src="docs/images/en/game-media.webp?v=2c9b874489" width="360" alt="The Game media screen of Neon Abyss: each media item with its preview, where the menu shows it and its role (wheel logo, playfield, backglass, DMD…), then this game's volume and the actions Find media and Search the web.">
</p>

- **Every media item, side by side.** Wheel logo, playfield video, backglass, DMD, topper, loading video, music, flyer and rules: "Game media" shows what each one is, where the menu uses it, and lets you replace it.
- **Galleries, not guesses.** Each item lists what [VPinMediaDB](https://github.com/superhac/vpinmediadb), VPForums and VPUniverse offer, with previews, download counts, ratings, authors and dates; you pick, and the file you picked is the one saved. Sites that need an account use your own free account; their waiting times are queued for you.
- **A built-in browser** on every add or choice screen, with the search already filled in. A YouTube or Vimeo page? "Get the sound" or "Get the video", trimmed and assigned in one go.
- **Play and record.** From a table's page, Cyber Pinball films your game; back in the menu, the video can become the table's presentation on the wheel.
- **Never an empty wheel.** When a media file is missing, a default display is drawn in the table's colours. Already have media from another frontend? Import it.

## A cabinet that looks after itself

<p align="center">
  <img src="docs/images/en/health.webp?v=794ac8eb14" width="360" alt="Cabinet health: 1 blocking, 2 to check, 3 OK. Disk space is fine, Midnight Circuit won't start because its ROM is missing (selected, with Open the table's diagnosis), VPinMediaDB has media for 2 tables, the living-room cabinet is recognised with all 4 screens, tables are the right way round with the flippers at the bottom, and a newer VPX is available to install.">
  <img src="docs/images/en/tech-sheet.webp?v=be70aa361a" width="360" alt="The cabinet's tech sheet: the PC, Windows, the screens, the controllers, the software and Cyber Pinball, each block with its status (OK or To check), then Send a report and Cabinet health.">
</p>

- **Cabinet health.** Disk space, tables that don't start, incomplete PuP-Packs, missing media, screens, VPX version, and the PC and Windows too, on one screen, each with its repair.
- **A tech sheet, and a report to send.** The PC, Windows, the screens, the controllers and the software on one page, each block with its status; a screen set below the refresh rate it accepts is flagged. Need help? An anonymised report goes to your phone, a USB stick or a friend.
- **Signed updates, from the cabinet.** A red dot on the gear when a release is out; what's new in your language; one press installs it. Every release is signed, and the cabinet refuses anything that does not carry the publisher's signature. Tables, media and settings are kept.
- **Backups on a USB drive.** Settings and scores, the tables too, or the whole installation, copied and verified file by file; what has not changed is never copied again. Restoring shows the plan first, and can be undone. Settings and scores can also back themselves up every day or every week, as soon as the cabinet is free or at the time you choose, in the folder of your choice.
- **Arcade hours.** The cabinet dims and goes quiet at night, then sleeps or shuts down at the chosen time if nobody is playing, after a warning any button cancels.
- **Guest mode** for a party or the kids: guests can choose a table, play and read its page, nothing else, possibly within a single collection. To leave it: Back, then your profile in "Who's playing?", with its PIN if you gave it one.
- **A dedicated cabinet.** Optionally, Cyber Pinball replaces the Windows shell, with a way to bring it back, and restarts itself if it freezes; shut down, restart and sleep from the menu, every screen black until the end.
- **The desktop put back as it was.** The playfield screen is rotated only while Cyber Pinball runs; every exit, even after a crash, restores its orientation.
- **English or French**, chosen in the system menu ("Language / Langue"), with dates and numbers to match.

<p align="center"><img src="docs/images/en/system-menu.webp?v=ab053aa4a7" width="360" alt="The system menu: Tables, My cabinet, Downloads, Recent activity, Community, Juke-box, Help and info, Quit or shut down, each with what it holds."></p>

## Requirements

- Windows 10 or 11, 64-bit.
- A local disk with a few GB free. Program Files, Windows folders and network drives are refused, because VPX and the tables need to write next to themselves.
- Visual Pinball X 10.8.1: installed for you on first launch.
- Microsoft’s Visual C++ runtime, which VPX needs: installed with it if Windows lacks it (Windows asks for your approval once).
- Optional: a virtual reality headset (Meta Quest, or any SteamVR headset), a webcam or a Kinect for Xbox 360 for 3D vision, a phone for the remote.

## Installation

Download an installer from the [links above](#download), or from the [Releases](https://github.com/gocode/cyberpinball/releases) page for an earlier version:

| File | Size | Visual Pinball X |
| --- | --- | --- |
| `CyberPinball-Setup.exe` | about 110 MiB | downloaded on first launch from its official page, checked by SHA-256 |
| `CyberPinball-Setup-complet.exe` | about 280 MiB | official archive included, for a cabinet without Internet access |

- Everything lives in **one root folder** that you choose (for example `D:\CyberPinball`): the application in `app\`, and next to it the tables, media, configuration, data and emulators. Cyber Pinball keeps its own copy of VPX and its own `VPinballX.ini`, and registers nothing in Windows.
- No administrator rights are needed: it installs for the current user. For Friends and the phone remote, Windows asks once for permission to let Cyber Pinball through its firewall; declining only makes the local network less reliable.
- Options: a desktop shortcut, and start with Windows (for a dedicated cabinet). Silent install: `/S`, `/DEMARRAGE` (start with Windows), `/SANSBUREAU` (no desktop shortcut), `/PAREFEU` (ask for the firewall rule even when silent), `/D=D:\Cabinet` (root folder, last and without quotes).
- **Uninstalling removes the application only.** Tables, media, configuration and data stay in the root folder; reinstalling into the same folder finds them as they were.
- The installers are not code-signed yet, so Windows SmartScreen will warn when you run them.

On first launch, Cyber Pinball installs VPX while it walks you through buttons, the analog plunger, screens, playfield, layout and sound, all from the cabinet buttons. Finally, it offers to choose your nickname and avatar.

## Updating

From the cabinet: **system menu > "Help and info" > "Cyber Pinball update"**. Nothing is installed automatically: Cyber Pinball quietly checks for a new release after start-up and every 6 hours, and when one is out, a red dot appears on the menu's gear and on that entry. The entry then lists what's new in every version you missed, and installs it in one press if you choose "Update now". When only the application has changed, a light package installs in a few seconds; otherwise Cyber Pinball closes while the installer runs (about a minute), then restarts on its own and tells you which version is installed. If the installation fails, the previous version is put back.

Each release ships a signed feed (`cyberpinball-maj.json`, Ed25519). The installer is downloaded only if the signature matches the key built into the application, and it is launched only if its size and SHA-256 match. Pre-releases (`0.2.0-essai.1`) are offered only to cabinets set to "Versions received: pre-releases".

## Controls

The buttons are those learned by the wizard. Until then, the usual defaults of cabinet encoders apply:

| Button | Default key | Table menu |
| --- | --- | --- |
| Left / right flipper | Left / right Shift | Choose a table |
| Start | 1 | Open the table's page, or play straight away (your choice) |
| Left / right MagnaSave | Left / right Ctrl | Previous / next collection |
| Exit | Escape | System menu (settings, cabinet setup, updates, quit) |
| Keyboard | Tab, or ⚙ with the mouse | System menu, from anywhere |
| Keyboard | Ctrl+Shift+D | Windows desktop: frees every screen of the PC; again: back to the menu |
| Keyboard | Ctrl+Shift+K | Stop a game that hangs |

During a game, the keys are those in VPX's `[Input]` section, shown on the loading screen. Both MagnaSaves together open the in-game settings (DMD position, VPX's menu).

## Building from source

You need Windows 10 or 11 and Node.js 22 or later.

```bash
npm install
npm test            # builds and runs all the core tests
npm run verifier    # the fast tests only, while working
npm start           # table menu (screen wizard on first start)
npm run assistant   # full cabinet wizard
npm run probe       # lists detected screens and audio outputs
npm run installeur  # builds release\CyberPinball-Setup.exe and CyberPinball-Setup-complet.exe
```

`lanceur.cmd` opens a menu with the same actions. End-to-end tests run without an operator and entirely off-screen: Electron renders in memory on a hidden Windows desktop with simulated monitors, so they never take over the developer's screens.

| Folder | Role |
| --- | --- |
| `packages/core` | Cabinet model, EDID fingerprints, screen matching, INI and VPX generators, updates. No Electron, no Windows. |
| `packages/win-displays` | Windows APIs through FFI (koffi): displays, audio outputs, USB devices, windows, orientation. |
| `packages/installer` | Third-party component manifest, root folder, verified downloads, version junctions. |
| `app` | The Electron application: wizard, table menu, VPX settings, table management, game launcher. |
| `docs` | Technical manual, feature list and its screenshots, design system. |

The [technical manual](docs/manual.md) describes every part in detail: the files written, the commands, the off-screen tests and the known limitations. It also exists in French, the reference version.

### Publishing a release (maintainers)

Every step below is an action of `lanceur.cmd` (section "Fabrication et publication sur GitHub"): see the [cheat sheet](docs/manual/installation-and-file-layout.md#cheat-sheet-publishing-a-release) in the technical manual.

`npm run publier` checks that nothing personal or secret is about to be published, builds both installers, signs the update feed and pushes a snapshot of the code to `main`. It then creates the GitHub release `v<version>` with the installers and the feed. Release notes come from [CHANGELOG.md](CHANGELOG.md) (French, shown on the cabinet) and [CHANGELOG.en.md](CHANGELOG.en.md) (English, added to the GitHub release). It needs a fine-grained GitHub token, saved once in `%USERPROFILE%\.cyberpinball\jeton-github.txt` (or the `CYBERPINBALL_GITHUB_TOKEN` variable), and the publication key: neither ever lives in the repository, and `.gitignore` plus the publication check keep secret files out of it. The repository description and topics come from `package.json` and are set at each release, or with `npm run decrire` (the token then also needs the "Administration" permission). See [Updating from the cabinet](docs/manual/installation-and-file-layout.md#updating-from-the-cabinet) in the technical manual.

## Contributing

Bug reports, fixes and translations are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the repository is organised, how to build and test it, the conventions the code follows and how to propose a change.

## Third-party components and licences

- **Visual Pinball X** is not part of this repository. It is downloaded from its [official releases](https://github.com/vpinball/vpinball/releases) and checked against a pinned SHA-256. Its licence (GPLv3+, plus a MAME-derived licence for some files) allows redistribution only free of charge and outside any commercial product or activity. The complete installer therefore **must not be sold, nor shipped with a cabinet that is sold or operated commercially**.
- **Microsoft’s Visual C++ runtime**, which VPX needs, is installed from Microsoft’s official installer, checked against a pinned SHA-256 and Microsoft’s signature; Microsoft allows it to be redistributed with an application, and the complete installer includes it.
- The **VPS database** and **VPinMediaDB** declare no licence. Cyber Pinball does not ship them: they are downloaded from their official addresses when first used. Media from VPinMediaDB belong to their authors and the game artwork to its manufacturers, for **personal use on your own cabinet** only. Files from VPForums and VPUniverse are downloaded with your own account, one at a time, at your request, and stay on your cabinet: their sites forbid re-hosting or redistributing them.
- DMD colorizations in the `.pac` format are read by `pin2color64.dll`, a component of the PIN2DMD team, shipped with the installer and not part of this repository; its authors keep their rights. It requires the Microsoft Visual C++ 2013 runtime (x64).
- The cabinet network uses Holepunch's Hyperswarm, HyperDHT, Protomux and secret-stream, with sodium-native and udx-native (MIT and Apache-2.0 licences).
- The phone remote's QR code is drawn with Kazuhiko Arase's qrcode-generator (MIT licence); "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
- The built-in browser's ad blocking uses Ghostery's adblocker (MPL-2.0 licence). The **yt-dlp** tool (public domain, Unlicense), which fetches sound and video from pages and the jukebox tracks, is downloaded from GitHub on first use, then checked.
- **FFmpeg** (LGPL v3 build by BtbN, with libvpx; [ffmpeg.org](https://ffmpeg.org)) is not shipped either: when a table's DMD videos are in a format Chromium cannot read (wmv, avi, mkv, flv, mpg), a button in the table's checks offers to repair them and, only after your confirmation, downloads it once from GitHub (about 79 MB, 162 MB on disk), checks its SHA-256 sum and keeps it in the data folder, `tools\ffmpeg`, with its licence. It is a separate program, run as such, never linked into Cyber Pinball. Never downloaded when a game starts.
- 3D vision finds the face with Google's MediaPipe Tasks Vision and its BlazeFace model (Apache-2.0 licence), entirely on the PC. Microsoft's **Kinect for Windows SDK 1.8** is downloaded from Microsoft at your request, checked, and never redistributed.
- To compare the number of balls per game of ROM tables, Cyber Pinball reads PinMAME memory maps from the [Pinball Memory Maps](https://github.com/tomlogic/pinball-memory-maps) project, downloaded on demand: this program makes use of content from the Pinball Memory Maps project, made available under the Open Database License (ODbL v1.0).
- Recording a ROM table's music from its ROM follows the approach of Mike's VRTableManager (MIT licence, [github.com/mikebm/VRTableManager](https://github.com/mikebm/VRTableManager)); its licence sits in `packages/core/LICENSE-VRTableManager.txt`.
- Recognising a table prepared for UnSpike and checking what it needs follows mGGk's UnSpike (MIT licence, [github.com/mGGk-fr/unspike-emulator](https://github.com/mGGk-fr/unspike-emulator)): card catalogue and search rules; its licence sits in `packages/core/LICENSE-UnSpike.txt`.
- Country flags come from Panayiotis Lipiridis's flag-icons (MIT licence); its licence sits next to them in `app/renderer/drapeaux`.
- Fonts (Audiowide, Bebas Neue, Orbitron, Saira) are under the SIL Open Font License; their licence files sit next to them in `app/renderer/polices`.
- Cyber Pinball does not download tables or ROMs for you. Tables come from their authors' sites, and pinball manufacturers do not allow their ROMs to be shared.

## Terms of use

The installer, then the menu for as long as they have not been accepted, show Cyber Pinball's terms of use; they can be read again in System menu > Help and info > Terms of use. In short: Cyber Pinball supplies no table, ROM or media from any commercial game, and it is up to you to make sure you have the right to download, install, use and share each piece of content. It comes with no warranty, and its flashing lights can affect people with photosensitive epilepsy. These terms do not restrict the licence below.

## Licence

Cyber Pinball is free software, released under the GNU General Public License, version 3 or (at your option) any later version (GPL-3.0-or-later). You may use, study, modify and redistribute it, free of charge or not, provided that any redistributed version, modified or not, stays under this licence and comes with its source code. It comes with no warranty. The full text is in the [LICENSE](LICENSE) file.

The third-party components listed above keep their own licences. In particular, the full installer, which bundles Visual Pinball X, remains subject to the VPX licence: it must not be sold, nor supplied with a cabinet that is sold or run commercially.

© 2026 Go Code.
