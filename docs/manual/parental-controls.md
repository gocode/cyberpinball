[Français](../manuel/controle-parental.md) · English · [Manual contents](../manual.md)

## Parental controls

Optional, off by default: System menu > My cabinet > Contrôle parental (Parental controls).
There you choose a four-digit PIN, then protect whole collections or tables one by one.
- **Entering the code**: on the cabinet, the flippers scroll the digit from 0 to 9, Confirm accepts a digit, Back cancels.
  After five mistakes, you must wait a minute between tries, even after a restart.
  The code is never stored in clear (scrypt hash with a random salt).
- **What is protected**: a protected collection covers all its tables, also in All, Favourites, Recent or another collection.
  A table's protection follows its folder when you replace its game file.
- **Unlocking**: a correct code opens the requested table or collection until a collection change, a manual lock ("Reverrouiller maintenant", Lock now), guest mode, a restart or the chosen idle timeout (2, 5, 15 or 30 minutes).
  A game in progress is never interrupted by a re-lock.
- **What the child sees**: protected tables do not appear in the Surprise table or in the idle scrolling, and their media and loading give way to the cabinet's visuals while they are locked.
  A setting hides them completely from the wheel ("Collections protégées : masquées", Protected collections: hidden), or leaves them with a padlock.
- **Guest mode**: it keeps its restrictions and cannot open protected items (see [Guest mode](guest-mode.md#guest-mode)).
- **Phone**: it keeps driving ordinary items, but neither protected items nor the parental-controls menu, which can only be set on the cabinet.
- **Removing the PIN**: parental controls settings > Supprimer le code PIN (Remove the PIN).
  Without a PIN, "Qui joue ?" opens the main profile without asking anything.
  If a Child profile exists, the confirmation screen warns you that it will be able to switch to the main profile.
- **Profiles**: this PIN is also the main profile's PIN (see [Cabinet profiles](cabinet-profiles.md)); it is shown at the right size on a 4K playfield.
- **Lost code or unreadable file**: close Cyber Pinball, keep a copy of `controle-parental.json` (data folder), remove it, restart, choose a new code and set your protections again.
- **Limit**: the protection only applies to access from Cyber Pinball; also limit access to Windows, Steam and other front-ends.

Thanks to lechable472-cloud for this feature (see [Community credits](community-credits.md#community-credits)).
