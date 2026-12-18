[Français](../manuel/catalogue-des-createurs.md) · English · [Manual contents](../manual.md)

## Creators' Catalog

The Creators' Catalog gathers the community's creations (tables, backglasses, front-end media, PuP-Packs, sounds, colors…) that their authors publish from their own PC.
Cyber Pinball hosts no creation file: only the address, size and fingerprint of each file are in the record, plus the gallery's presentation images.
The registry runs on Cyber Pinball's server; if it does not answer, the cabinet keeps the last signed catalog it read.
The Catalog medallion (the stall, with its three shelves of tables, discs and scrolling images) sits by default right after the Jukebox, on its left; it is set, placed and hidden in "Wheel medallions".
An order arranged by the player is never touched.
Confirm opens it, with "My creator space" to submit and follow one's creations.
Since the preview (What's new > "The Creators' Catalog" > "See the Catalog in preview"), invited PCs read the Catalog, react to it, comment on it and install creations from it.
Once the team has opened the Catalog to everyone (at least five published creations), any PC reads it and installs creations without an invitation key; submitting a creation stays reserved for invited creators.

### Creator account

An invited creator enters their invitation key from "The Creators' Catalog" (What's new > Try), with the on-screen keyboard, by pasting it or from their phone.
The account is created with the phone, with no keyboard or mouse on the cabinet: the cabinet shows a QR code, the phone creates the access key and keeps the recovery codes, the same number appears on both sides and the cabinet confirms.
Windows Hello (face, fingerprint or PIN) remains offered as a second choice; ten recovery codes are given once only.
A lost access key is replaced with a recovery code, from the cabinet or the phone; when the phone and the codes are both lost, the team can give the account back with a single-use recovery key, entered on the cabinet.
The right to publish is tied to the account's submission PCs: a creator whose account was created on this PC gets it back even if the cabinet had not kept the trace, and the cabinet rereads the service when the Catalog opens.
A creator can give a support link (https, optional) from their account home; it appears in the credits (see [Community credits](community-credits.md#community-credits)).
In Community, the "My profile" tab offers "My creator space" to creator accounts.
"Delete my account" also erases the creator account and frees its name.

### Submitting a creation

"Submit a creation…" (My creator space) walks you through it: title, description, category, languages, target tables, links, gallery and files.
A creation gathers one or more files (twelve at most): "Add a file…" is a visible action of the submission.
Each file goes into a precise category, chosen by group then by category: Tables (VPX, Future Pinball), Backglasses (directB2S, backglass image), Front-end media (one per type: wheel, playfield, backglass, DMD, topper, audio…) and Add-ons (PuP-Pack, AltSound, DMD colors, POV, DOF configuration, music).
Cyber Pinball suggests the category from the file.
Files stay with the creator, and for each one the cabinet always reads the size and fingerprint on your PC.
Each file has two modes to choose from:
- **"Direct download link"**: the player installs in one gesture.
  As soon as a file is added, the next step asks for this link (the file must already be online: VPUniverse page, GitHub release, Google Drive or Dropbox); you can skip it, and the file's line then shows "+ Direct download link".
  A link that leads to a page rather than the file is flagged, and a link carrying the name of a file in the list is offered to you as its address.
- **"Through my page only"**: the player goes through your page (visits, donations, an account with you).
  You give your page's address; the service refuses a file with no size, no fingerprint or no https address.

An image file (png, jpg, webp…) is its own preview.
Other files ask, while the gallery is empty, for the link of an image showing them ("+ Preview image link" on their line and in the actions); as soon as an image is in the gallery, nothing more is asked.
Each warning names the file concerned and the real gesture with its exact label; "Remove the last link" says which page link it removes.
The screen reminds you that Cyber Pinball hosts only the gallery's presentation images: your files stay with you.
A creation can carry up to four links (video, forum, author's page) and eight compatible tables; tables are searched in the whole VPS database, with the flippers or the keyboard, even those you do not have on this PC, with the table's precise version (author and version) if needed.
You also tick your creation's properties: simulator, VPX version, cabinet use, desktop, VR or single screen, 2 or 3 screens, DMD, original nature, recreation or mod with its original author.
What Cyber Pinball reads in your files (VPX version, a medium's format and definition) is already filled in.
The language or languages (French, English, German, Spanish, Italian, Portuguese, Dutch) are ticked in the properties.
Drafts from before the precise categories remain valid.

### Packs

A pack is a single creation gathering many files of the same kind (300 wheels, one file per table, for example), up to 1000 files.
"Submit a pack…" reads the folder or archive on your PC (name, size, fingerprint, sending nothing) and finds by itself, from each file's name, the tables it suits; a file can go with several tables.
Safe matches pass without a gesture; you look only at doubtful cases or those with no table, to choose their tables or set them aside.
One link for the whole pack: you give your folder's online address, each file's link is deduced from it (spaces, accents and parentheses included), and the cabinet checks a few (presence and size) before sending to review.
If links cannot be deduced (Google Drive…), import a "name; link" list as CSV or text.
Only the pack's summary and the games it covers are in the signed record; the file list is read on demand and checked against the record.
Installing a pack downloads only the files for tables you have: each file is checked (size, fingerprint) then stored for every table it goes with, under the name that table expects.
When you add a table later, "Goes with this table" and the add plan offer the pack if it has a file for it.

### Gallery and videos

Each creation can have a gallery of at most ten images, hosted by Cyber Pinball (never with you, never with your files).
It is optional but strongly recommended: the Catalog says so clearly at submission, without ever blocking.
The "Gallery" section lets you choose one or several JPEG or PNG images, reorder them, choose the main image or remove some.
Each image is reduced on your PC before sending (1600 px at most, plus a thumbnail, orientation applied, EXIF and GPS position removed, weight capped).
The gallery also accepts animated images (GIF or animated WebP, 1 MB, 1280 px on a side, at most 150 frames and 15 seconds, at most three), hosted the same way; the card keeps a still image marked with a play badge.
A creation can show up to three short preview videos (MP4 or WebM, at most 12 MB and 20 seconds) that stay with the creator: they give the direct https link, and the cabinet reads its size, fingerprint and duration at submission.
The cabinet plays a video in a loop, without sound, only when it is on screen and never during a game; it is kept on the PC only after its fingerprint is checked, and as long as it is not playing, or if it fails, the gallery's still image stays displayed.
Cabinets from before these additions ignore them and keep the still-image gallery.
On the service side, each image is reread before being kept (real type, dimensions, weight, no metadata) and limited per account; until the creation is approved, only its creator and the team's console see it.
A refused or removed creation has its images erased, and an hourly cleanup removes orphan images.
The image storage stays closed until the service has its dedicated access: without it, the gallery is unavailable and the rest of the Catalog works.
Previews already linked to files remain displayed after the gallery.

### Following, editing and withdrawing

"My creations" says whether a creation is to be reviewed, published or refused with its reason.
You can edit a creation already submitted ("My creations", "Edit this creation"), even during review; a published creation stays online, as it is, until the team has reviewed your edit.
You can withdraw it.
The team can correct a creation (title, description, category, languages, target tables, links, gallery, files) from its console: you only see, in My creator space, that the team edited it, nothing is public.
It can also withdraw a published creation with no reason or message: it disappears from the Catalog and its creator simply sees it withdrawn.
Invited PCs react to a creation and comment on it, the author replies, hides comments on their creation, and anyone can report to the team.
The Catalog's wording says "take part", "relay", "published by", never "share" (sharing stays that of your friends).

### Browsing, searching and filtering

The preview shows the categories at the top, by group (Tables, Backglasses, Front-end media, Add-ons) with the number of creations in each: pressing a group lists its categories (Logo, Playfield, DMD, PuP-Pack, AltSound…), pressing a category shows only its creations, pressing the selected category removes it.
The main thumbnail illustrates the creation in the list; the record is browsed with the flippers, image by image, and preview images also show in large.
"Filter…" shows only the creations that meet your criteria: category, simulator, use, screens, media format, nature, language, VPS database game.
"Search…" looks in titles, descriptions, creators, tables and file names of creations, and in the file names of all packs: searching "Medieval Madness" finds the pack containing "Medieval Madness (Williams 1997).png", with the files found.
Offline, the local search answers alone.
A creation's record says which of its compatible tables are on this PC, and recognises what you have already installed, identical (table, backglass, point of view, media): "Already installed", or "Different version installed" when the name matches but not the file.

### Installing a creation

"Install" checks each file (size, fingerprint) before storing it; a file identical to one already received or installed is not downloaded again, and big files are reread only if they changed.
"Add to one of my tables…" lets you choose the table that receives the creation (suitable ones first, your tables of other games after); Cyber Pinball finds your table by its VPS database game, stores the media under the name it expects, or tells you which table to install first.
A file "through the creator's page" offers "Open the creator's page" (never during a game) and says which file to download.
As soon as it arrives in your Downloads folder, Cyber Pinball recognises it by itself (size, then fingerprint) and resumes the installation without you having to choose it; the folder is watched only during a pending installation, never in a game.
"Choose the downloaded file" stays as a fallback, and a file that is not the right one is refused in plain words.

### Add-ons, "Goes with" and the add plan

A table's page, "Goes with this table", shows all the Catalog creations that suit it, ranked as "Goes with your version", "Other versions of the table" and "Other games".
In "Game parts", each part (backglass, PuP-Pack, colors…) starts with the Catalog creations made for your table, before what the sites find; a creation made for another game appears only in "See all", last, with the warning that the screen may not follow the game.
A table's add plan offers the creations that go with it (the same table version first, then newer ones), three by default then "See all".
When a table has an update, its update screen offers "Add-ons for this version": creations made for the new version first (PuP-Packs, media, sounds, colors, files of a pack), three by default then "See all".
Add-ons you already have that no longer go with the new version are flagged, with their replacement from the same creator if there is one.
The add plan, "Goes with" and the add-ons flag "Through the creator's page" files without installing them automatically.
Nothing installs by itself, and nothing is read during a game.
