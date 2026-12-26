// Catalogue anglais : DMD réel (packages/core/src/dmd.ts, app/src/hardware-dmd-menu.ts, santé et réglages).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // dmd.ts
  'Indique le nom ou l’adresse IP du ZeDMD.': 'Enter the name or IP address of the ZeDMD.',
  'Le nom ou l’adresse seuls, sans « http:// » ni chemin : par exemple {example} ou 192.168.1.50.': 'Just the name or address, without “http://” or a path: for example {example} or 192.168.1.50.',
  'Lettres, chiffres, points et tirets seulement : par exemple {example} ou 192.168.1.50.': 'Letters, digits, dots and hyphens only: for example {example} or 192.168.1.50.',
  'Adresse IP impossible : chaque nombre va de 0 à 255.': 'Impossible IP address: each number goes from 0 to 255.',
  'code {code} du Gestionnaire de périphériques': 'Device Manager code {code}',
  ' (pilote actuel : {service})': ' (current driver: {service})',
  'PIN2DMD : Windows ne lui a pas donné de pilote USB générique (WinUSB ou libusbK){why}. Cyber Pinball ne pourra pas l’ouvrir et le DMD restera noir. Installe ce pilote avec l’outil fourni avec le PIN2DMD ou avec Zadig, puis « Vérifier de nouveau ».':
    'PIN2DMD: Windows has not given it a generic USB driver (WinUSB or libusbK){why}. Cyber Pinball will not be able to open it and the DMD will stay dark. Install that driver with the tool that comes with the PIN2DMD or with Zadig, then “Check again”.',
  'PIN2DMD : son pilote {service} ne s’ouvre que par libusbK.dll, absente de Windows. Cyber Pinball ne pourra pas l’ouvrir et le DMD restera noir. Remplace ce pilote par WinUSB avec Zadig (Options > List All Devices, choisir le PIN2DMD, WinUSB, Replace Driver), puis « Vérifier de nouveau ».':
    'PIN2DMD: its {service} driver can only be opened through libusbK.dll, which Windows does not have. Cyber Pinball will not be able to open it and the DMD will stay dark. Replace that driver with WinUSB using Zadig (Options > List All Devices, pick the PIN2DMD, WinUSB, Replace Driver), then “Check again”.',
  'PIN2DMD : Windows le voit, mais la libusb de VPX ne le trouve pas. Débranche-le, rebranche-le, puis « Vérifier de nouveau ».':
    'PIN2DMD: Windows sees it, but VPX’s libusb cannot find it. Unplug it, plug it back in, then “Check again”.',
  'PIN2DMD : déjà ouvert par un autre programme ({programs}). Cyber Pinball ne pourra pas l’allumer et le DMD restera noir. Ferme-le, ou retire-le du démarrage de Windows, puis « Vérifier de nouveau ».':
    'PIN2DMD: already opened by another program ({programs}). Cyber Pinball will not be able to light it and the DMD will stay dark. Close it, or remove it from Windows startup, then “Check again”.',
  'PIN2DMD : déjà ouvert par un autre programme (dmdext, un autre front-end, l’éditeur du PIN2DMD…). Cyber Pinball ne pourra pas l’allumer et le DMD restera noir. Ferme-le, ou retire-le du démarrage de Windows, puis « Vérifier de nouveau ».':
    'PIN2DMD: already opened by another program (dmdext, another frontend, the PIN2DMD editor…). Cyber Pinball will not be able to light it and the DMD will stay dark. Close it, or remove it from Windows startup, then “Check again”.',
  'PIN2DMD : la libusb de VPX ne sait pas l’ouvrir avec son pilote actuel ({service}). Le DMD restera noir. Remplace ce pilote par WinUSB avec Zadig (Options > List All Devices, choisir le PIN2DMD, WinUSB, Replace Driver), puis « Vérifier de nouveau ».':
    'PIN2DMD: VPX’s libusb cannot open it with its current driver ({service}). The DMD will stay dark. Replace that driver with WinUSB using Zadig (Options > List All Devices, pick the PIN2DMD, WinUSB, Replace Driver), then “Check again”.',
  'inconnu': 'unknown',
  'PIN2DMD : la libusb de VPX n’arrive pas à l’ouvrir (erreur {code}, étape {stage}). Le DMD restera sans doute noir. Débranche-le, rebranche-le, puis « Vérifier de nouveau » ; si rien ne change, envoie un rapport (Menu système > Aide et infos > Retours et propositions).':
    'PIN2DMD: VPX’s libusb cannot open it (error {code}, step {stage}). The DMD will probably stay dark. Unplug it, plug it back in, then “Check again”; if nothing changes, send a report (System menu > Help and info > Feedback and ideas).',
  'DMD réel : {programs} est ouvert et garde peut-être le DMD réel ; VPX ne pourrait pas l’allumer. Ferme-le avant de jouer.':
    'Real DMD: {programs} is open and may be holding the real DMD; VPX could not light it. Close it before playing.',
  'DMD réel : {programs} sont ouverts et gardent peut-être le DMD réel ; VPX ne pourrait pas l’allumer. Ferme-les avant de jouer.':
    'Real DMD: {programs} are open and may be holding the real DMD; VPX could not light it. Close them before playing.',
  'ouvert puis relâché : le serveur du DMD pourra l’allumer': 'opened then released: the DMD server will be able to light it',
  'pilote CH340/CH343 de WCH': 'WCH CH340/CH343 driver',
  'pilote CP210x de Silicon Labs': 'Silicon Labs CP210x driver',
  'pilote du port série USB': 'USB serial port driver',
  '{model} : Windows ne lui a pas donné de port COM{why}. VPX ne pourra pas l’ouvrir. Installe le {chip} (souvent proposé par Windows Update), débranche et rebranche, puis « Vérifier de nouveau ».':
    '{model}: Windows has not given it a COM port{why}. VPX will not be able to open it. Install the {chip} (often offered by Windows Update), unplug and plug it back in, then “Check again”.',
  '{model} reconnu ({usb}), mais éteint : « {model} : non » dans Menu système > Ma borne > DMD et LED > DMD réel.': '{model} recognized ({usb}), but turned off: “{model}: no” in System menu > My cabinet > DMD and LEDs > Real DMD.',
  "{model} : {usb} est un convertisseur USB-série courant. Si ce n'est pas un {model} (carte Arduino, contrôleur de boutons…), DMDUtil lui enverra quand même sa demande de connexion : choisis « {model} : non » dans Menu système > Ma borne > DMD et LED > DMD réel.":
    '{model}: {usb} is a common USB-serial converter. If it is not a {model} (Arduino board, button controller…), DMDUtil will still send it its connection request: choose “{model}: no” in System menu > My cabinet > DMD and LEDs > Real DMD.',
  'ZeDMD en wifi ({address})': 'ZeDMD over Wi-Fi ({address})',
  // health.ts
  'Ouvrir DMD réel': 'Open Real DMD',
  'DMD réel prêt : {devices}': 'Real DMD ready: {devices}',
  'VPX l’alimente pendant les parties, le front-end entre elles (prise en charge en bêta)': 'VPX drives it during games, the menu between them (beta support)',
  'VPX l’alimente pendant les parties ; « Image du front-end » lui fait aussi montrer le front-end (prise en charge en bêta)':
    'VPX drives it during games; “Menu image” makes it show the menu too (beta support)',
  // settings.ts
  'Elle suit le DMD réel reconnu à son identifiant USB (ZeDMD, PIN2DMD, Pixelcade) et les choix de « DMD réel ».': 'It follows the real DMD recognized by its USB ID (ZeDMD, PIN2DMD, Pixelcade) and the choices in “Real DMD”.',
  'Elle change quand on branche le DMD, ou dans Menu système > Ma borne > DMD et LED > DMD réel (automatique, oui, non, ZeDMD en wifi). {keep}': 'It changes when the DMD is plugged in, or in System menu > My cabinet > DMD and LEDs > Real DMD (automatic, yes, no, ZeDMD over Wi-Fi). {keep}',
  // Rubrique Borne > DMD (systemmenu.ts, frontend.ts)
  'DMD du front-end': 'Menu DMD',
  'Indisponible : la borne n’a pas d’écran de DMD (assistant d’écrans, étape « Disposition »)': 'Unavailable: the cabinet has no DMD screen (screen wizard, “Layout” step)',
  // hardware-dmd-menu.ts
  'Toujours allumé, même s’il n’est pas reconnu : DMDUtil le cherche au début de chaque partie (Valider : non)': 'Always on, even when not recognized: DMDUtil looks for it at the start of each game (Confirm: no)',
  'Jamais allumé : DMDUtil ne lui envoie rien, même branché (Valider : automatique)': 'Never on: DMDUtil sends it nothing, even when plugged in (Confirm: automatic)',
  'Reconnu ({names}) : allumé pendant les parties (Valider : oui)': 'Recognized ({names}): on during games (Confirm: yes)',
  'Allumé dès qu’un {model} est reconnu à son identifiant USB (Valider : oui)': 'On as soon as a {model} is recognized by its USB ID (Confirm: yes)',
  'Borne à configurer': 'Cabinet to set up',
  'Les choix du DMD réel sont gardés avec la configuration de la borne : fais d’abord l’assistant d’écrans (Menu système > Ma borne > Configuration de la borne).':
    'The real DMD choices are kept with the cabinet configuration: run the screen wizard first (System menu > My cabinet > Cabinet setup).',
  '{width} × {height} points': '{width} × {height} dots',
  'éteint par « {model} : non »': 'turned off by “{model}: no”',
  'pilote à installer': 'driver to install',
  'pilote prêt': 'driver ready',
  'ZeDMD en wifi': 'ZeDMD over Wi-Fi',
  '{address} · VPX s’y connecte au début de chaque partie': '{address} · VPX connects to it at the start of each game',
  'Aucun DMD réel branché en USB': 'No real DMD plugged in over USB',
  'ZeDMD, PIN2DMD, Pixelcade : branche-le, puis « Vérifier de nouveau ».': 'ZeDMD, PIN2DMD, Pixelcade: plug it in, then “Check again”.',
  Reconnus: 'Recognized',
  '{usb} est une puce USB-série courante : si ce n’est pas un {model} (carte Arduino, contrôleur de boutons…), choisis « {model} : non ».':
    '{usb} is a common USB-serial chip: if it is not a {model} (Arduino board, button controller…), choose “{model}: no”.',
  '{model} : {choice}': '{model}: {choice}',
  'Indisponible : configure d’abord la borne (assistant d’écrans)': 'Unavailable: set up the cabinet first (screen wizard)',
  '{model} : {choice}. Appliqué au lancement de la prochaine partie.': '{model}: {choice}. Applied when the next game starts.',
  'ZeDMD en wifi : {address}': 'ZeDMD over Wi-Fi: {address}',
  'ZeDMD en wifi : non': 'ZeDMD over Wi-Fi: no',
  'VPX s’y connecte au début de chaque partie (Valider : changer l’adresse, ou la vider pour couper)': 'VPX connects to it at the start of each game (Confirm: change the address, or clear it to turn off)',
  'Un ZeDMD relié par le réseau, que l’USB ne voit pas (Valider : indiquer son adresse)': 'A ZeDMD connected over the network, which USB cannot see (Confirm: enter its address)',
  'Relit les périphériques USB et leurs pilotes': 'Reads the USB devices and their drivers again',
  'Un afficheur à LED branché à la borne (ZeDMD, PIN2DMD, Pixelcade). VPX l’allume pendant les parties ; « Image du front-end » lui fait aussi montrer le front-end. Bêta : à confirmer sur les bornes équipées.':
    'An LED display connected to the cabinet (ZeDMD, PIN2DMD, Pixelcade). VPX lights it during games; “Menu image” makes it show the menu too. Beta: to be confirmed on equipped cabinets.',
  'Nom ou adresse IP du ZeDMD': 'Name or IP address of the ZeDMD',
  'ZeDMD en wifi coupé. Appliqué au lancement de la prochaine partie.': 'ZeDMD over Wi-Fi turned off. Applied when the next game starts.',
  'Adresse refusée': 'Address refused',
  'ZeDMD en wifi : {address}. Appliqué au lancement de la prochaine partie.': 'ZeDMD over Wi-Fi: {address}. Applied when the next game starts.',
  'Le ZeDMD et la borne sur le même réseau local. Sans réglage, le ZeDMD s’annonce sous le nom {name}. Laisse vide pour couper le wifi.':
    'The ZeDMD and the cabinet on the same local network. Without any setting, the ZeDMD announces itself as {name}. Leave empty to turn Wi-Fi off.',
  'ZeDMD, PIN2DMD, Pixelcade : aucun reconnu': 'ZeDMD, PIN2DMD, Pixelcade: none recognized',
  'ne s’ouvre pas : voir « À vérifier »': 'does not open: see “To check”',
  // Image du menu : le serveur du DMD (app/src/dmd-server.ts, packages/core/src/dmdserver.ts)
  'Le module DMD de VPX ne se charge pas (Visual C++ 2015-2022 x64 manquant ?)': 'The VPX DMD module does not load (Visual C++ 2015-2022 x64 missing?)',
  'Version de VPX non prise en charge par le serveur du DMD (prévu pour {versions})': 'VPX version not supported by the DMD server (made for {versions})',
  'Serveur du DMD lancé avec de mauvais arguments': 'DMD server started with wrong arguments',
  'Serveur du DMD absent de cette version de Cyber Pinball': 'DMD server missing from this version of Cyber Pinball',
  'VPX n’est pas installé : le serveur du DMD s’appuie sur ses fichiers': 'VPX is not installed: the DMD server relies on its files',
  'VPX sans son module DMD (plugins\\dmdutil) : réinstalle VPX depuis Cyber Pinball': 'VPX without its DMD module (plugins\\dmdutil): reinstall VPX from Cyber Pinball',
  'Serveur du DMD': 'DMD server',
  '{problem} ; VPX ouvre le DMD lui-même pendant les parties': '{problem}; VPX opens the DMD itself during games',
  '{problem} ; le PIN2DMD restera noir : le module DMD de VPX ne sait pas le piloter seul': '{problem}; the PIN2DMD will stay dark: VPX’s DMD module cannot drive it on its own',
  'Pilote le PIN2DMD ; VPX lui envoie ses images pendant les parties': 'Drives the PIN2DMD; VPX sends it its frames during games',
  'Démarre, ou attend que le PIN2DMD réponde': 'Starting, or waiting for the PIN2DMD to answer',
  // PinDMD v3 (packages/dmdserver/src/pindmd3.h)
  'Démarre, ou attend que le PinDMD3 réponde': 'Starting, or waiting for the PinDMD3 to answer',
  'Pilote le PinDMD3 ; VPX lui envoie ses images pendant les parties': 'Drives the PinDMD3; VPX sends it its images during games',
  '{problem} ; le PinDMD3 restera noir : le module DMD de VPX ne sait pas le piloter seul': '{problem}; the PinDMD3 will stay dark: VPX’s DMD module cannot drive it on its own',
  'Port série cherché par le serveur du DMD (voir son journal si le DMD reste noir)': 'Serial port searched for by the DMD server (see its log if the DMD stays dark)',
  'PinDMD3 : {problem}': 'PinDMD3: {problem}',
  'Allumé : le serveur du DMD cherche le port série dont le firmware répond « rev-vpin-… » et lui envoie les images, au front-end comme en partie (Valider : non)': 'On: the DMD server looks for the serial port whose firmware answers “rev-vpin-…” and sends it the images, in the frontend and during games (Confirm: no)',
  'Jamais allumé (Valider : oui)': 'Never on (Confirm: yes)',
  'Pas reconnu automatiquement (aucun identifiant USB connu) : choisis « oui » si tu as un PinDMD v3 (bêta, à confirmer sur matériel réel ; Valider : oui)': 'Not recognised automatically (no known USB ID): choose “yes” if you have a PinDMD v3 (beta, to be confirmed on real hardware; Confirm: yes)',
  'Le serveur du DMD ne trouve pas le PinDMD3 (aucune réponse en {seconds} s) : aucun port série (COM) ne répond comme un PinDMD3 (firmware « rev-vpin-… »). Vérifie que Windows lui a donné un port COM (Gestionnaire de périphériques > Ports), ferme Popper, dmdext ou tout programme qui garde ce port, puis débranche et rebranche la carte. Si rien n’aide, envoie un rapport (Menu système > Aide et infos > Retours et propositions) : le journal du serveur du DMD dit ce que chaque port a répondu':
    'The DMD server cannot find the PinDMD3 (no answer within {seconds} s): no serial (COM) port answers like a PinDMD3 (firmware “rev-vpin-…”). Check that Windows gave it a COM port (Device Manager > Ports), close Popper, dmdext or any program holding that port, then unplug and replug the board. If nothing helps, send a report (System menu > Help and info > Feedback and ideas): the DMD server log says what each port answered',
  'PIN2DMD : {problem}': 'PIN2DMD: {problem}',
  'Le front-end tient le DMD réel ; VPX le reprend pendant les parties': 'The menu holds the real DMD; VPX takes it back during games',
  'Démarre, ou attend que le DMD réponde ; en attendant, VPX ouvre le DMD lui-même': 'Starting, or waiting for the DMD to answer; meanwhile, VPX opens the DMD itself',
  'Image du front-end : oui': 'Menu image: yes',
  'Image du front-end : non': 'Menu image: no',
  'Image du front-end': 'Menu image',
  'Le DMD réel montre aussi le DMD du front-end ; VPX le reprend pendant les parties (Valider : non)': 'The real DMD also shows the menu DMD; VPX takes it back during games (Confirm: no)',
  'Indisponible : aucun DMD réel allumé (branche-le, ou choisis « oui » pour son modèle)': 'Unavailable: no real DMD turned on (plug it in, or choose “yes” for its model)',
  'Indisponible : {problem}': 'Unavailable: {problem}',
  'Le DMD réel montre aussi le DMD du front-end, entre les parties (Valider : oui)': 'The real DMD also shows the menu DMD, between games (Confirm: yes)',
  'Image du front-end : non. VPX ouvre de nouveau le DMD lui-même.': 'Menu image: no. VPX opens the DMD itself again.',
  'Aucun DMD réel n’est allumé : branche-le (puis « Vérifier de nouveau »), ou choisis « oui » pour son modèle, ou indique un ZeDMD en wifi.':
    'No real DMD is turned on: plug it in (then “Check again”), or choose “yes” for its model, or enter a ZeDMD over Wi-Fi.',
  'Le DMD réel reste piloté par VPX pendant les parties.': 'The real DMD stays driven by VPX during games.',
  'Image du front-end : oui. Le serveur du DMD démarre ; le DMD réel montre le front-end dès qu’il répond.': 'Menu image: yes. The DMD server is starting; the real DMD shows the menu as soon as it answers.',
  'DMD réel : dmdserver tient l’afficheur (image du front-end, bêta) ; VPX lui envoie ses images pendant les parties.': 'Real DMD: dmdserver holds the display (menu image, beta); VPX sends it its frames during games.',
  'Image du front-end sur le DMD réel : {problem}': 'Menu image on the real DMD: {problem}',
  'Écrit par Cyber Pinball (Menu système > Ma borne > DMD et LED > DMD réel) : réécrit à chaque lancement du serveur.': 'Written by Cyber Pinball (System menu > My cabinet > DMD and LEDs > Real DMD): rewritten each time the server starts.',
  // Sonde du PIN2DMD : le nom de la carte (dmd.ts), serveur du DMD sans afficheur (dmdserver.ts)
  'PIN2DMD : la carte se présente sous le nom « {product} », que le module DMD de VPX (libdmdutil) ne connaît pas : il n’accepte que {known}. VPX ne la pilotera pas et le DMD restera noir. Cyber Pinball ne peut pas le contourner : envoie un rapport (Menu système > Aide et infos > Retours et propositions) pour que ce nom soit signalé aux auteurs de VPX.':
    'PIN2DMD: the board calls itself “{product}”, a name VPX’s DMD module (libdmdutil) does not know: it only accepts {known}. VPX will not drive it and the DMD will stay dark. Cyber Pinball cannot work around this: send a report (System menu > Help and info > Feedback and ideas) so that this name is reported to the VPX authors.',
  'PIN2DMD : la carte s’ouvre, mais ne donne pas son nom à la libusb de VPX ({why}). Le module DMD de VPX (libdmdutil) ne la pilote qu’après l’avoir lu : le DMD restera noir. Débranche-la, rebranche-la, puis « Vérifier de nouveau » ; si rien ne change, envoie un rapport (Menu système > Aide et infos > Retours et propositions).':
    'PIN2DMD: the board opens, but does not give its name to VPX’s libusb ({why}). VPX’s DMD module (libdmdutil) only drives it after reading that name: the DMD will stay dark. Unplug it, plug it back in, then “Check again”; if nothing changes, send a report (System menu > Help and info > Feedback and ideas).',
  'erreur {code}': 'error {code}',
  'nom vide': 'empty name',
  'Le serveur du DMD ne trouve pas l’afficheur (aucune réponse en {seconds} s)': 'The DMD server cannot find the display (no answer within {seconds} s)',
  'Le serveur du DMD ne trouve pas l’afficheur (aucune réponse en {seconds} s), sans cause trouvée : envoie un rapport (Menu système > Aide et infos > Retours et propositions)':
    'The DMD server cannot find the display (no answer within {seconds} s), and no cause was found: send a report (System menu > Help and info > Feedback and ideas)',
  // Pont USB-série qui n'est sans doute pas un ZeDMD (contrôleur de LED…)
  'ton ZeDMD : refusé pour les LED': 'your ZeDMD: refused for the LEDs',
  '« ZeDMD : oui » si c’en est bien un': '“ZeDMD: yes” if it really is one',
  '{port} est le port d’un contrôleur de DOF (Cabinet.xml) : ZeDMD n’y est pas allumé d’office ({yes}).': '{port} is the port of a DOF controller (Cabinet.xml): ZeDMD is not turned on there by default ({yes}).',
  '{port} est le port d’un contrôleur de DOF (Cabinet.xml) : même avec « ZeDMD : oui », ZeDMD n’y est pas allumé. Ton ZeDMD est sur un autre port.': '{port} is the port of a DOF controller (Cabinet.xml): even with “ZeDMD: yes”, ZeDMD is not turned on there. Your ZeDMD is on another port.',
  '{port} est le port de ton ZeDMD, pas celui des LED : il n’est pas ouvert. Choisis le port de la carte de LED dans « Port série », ou « ZeDMD : non » si ce port n’est pas un ZeDMD.': '{port} is your ZeDMD’s port, not the LEDs’: it is not opened. Pick the LED board’s port in “Serial port”, or set “ZeDMD: no” if this port is not a ZeDMD.',
  '{port} ne répond pas comme un ZeDMD (dernière partie : « handshake response error ») : c’est peut-être ton contrôleur de LED. ZeDMD n’y est plus allumé d’office ({yes}).':
    '{port} does not answer like a ZeDMD (last game: “handshake response error”): it may be your LED controller. ZeDMD is no longer turned on there by default ({yes}).',
  'Si c’est bien ton ZeDMD, son firmware est peut-être trop ancien (4.x) : mets-le à jour, puis choisis « ZeDMD : oui ».':
    'If it really is your ZeDMD, its firmware may be too old (4.x): update it, then choose “ZeDMD: yes”.',
  '{port} : « ZeDMD : oui » est choisi, mais le ZeDMD ne répond pas à VPX (dernière partie : « handshake response error »). Cause fréquente : un firmware ancien (4.x) que VPX ne comprend plus ; mets le firmware du ZeDMD à jour. Sinon, un autre programme garde le port : ferme-le.':
    '{port}: “ZeDMD: yes” is chosen, but the ZeDMD does not answer VPX (last game: “handshake response error”). Common cause: an old firmware (4.x) that VPX no longer understands; update the ZeDMD firmware. Otherwise another program is holding the port: close it.',
  '{port} : pont USB-série courant, et ta configuration DOF a des LED adressables : c’est peut-être leur contrôleur. ZeDMD n’y est pas allumé d’office ({yes}).':
    '{port}: common USB-serial bridge, and your DOF configuration has addressable LEDs: it may be their controller. ZeDMD is not turned on there by default ({yes}).',
  '{port} : pont USB-série, pas un ZeDMD': '{port}: USB-serial bridge, not a ZeDMD',
  'USB {usb} · ZeDMD pas allumé d’office': 'USB {usb} · ZeDMD not turned on by default',
  'Écran DMD du PuP-Pack : {mode}': 'PuP-Pack DMD screen: {mode}',
  'Écran DMD du PuP-Pack : {mode}. Appliqué au lancement de la prochaine partie.': 'PuP-Pack DMD screen: {mode}. Applied when the next game starts.',
  'Les vidéos du DMD d’un PuP-Pack passent aussi sur le DMD réel, par le serveur du DMD (bêta, à confirmer sur les bornes équipées). Valider : changer': 'The videos of a PuP-Pack DMD screen also play on the real DMD, through the DMD server (beta, to be confirmed on equipped cabinets). Confirm: change',
  'Écran DMD du PuP-Pack sur le DMD réel : inactif, {reason}.': 'PuP-Pack DMD screen on the real DMD: inactive, {reason}.',
  'aucun DMD réel allumé': 'no real DMD turned on',
  'le serveur du DMD ne tient pas l’afficheur (« Image du front-end : oui » le démarre ; un PIN2DMD le démarre d’office)': 'the DMD server does not hold the display ("Menu image: yes" starts it; a PIN2DMD starts it by default)',
  'le plugin PUP est coupé': 'the PUP plugin is turned off',
  'toujours': 'always',
  // dmd-reel-ini.ts, dmd-reel-partie.ts, hardware-dmd-menu.ts
  '[Plugin.DMDUtil] Enable = {value} : VPX n’ouvre aucun DMD pendant les parties, le DMD réel restera noir.':
    '[Plugin.DMDUtil] Enable = {value}: VPX opens no DMD during games, the real DMD will stay dark.',
  '[Plugin.DMDUtil] DMDServer = {value} : VPX n’envoie pas ses images au serveur du DMD, le DMD réel restera noir pendant les parties.':
    '[Plugin.DMDUtil] DMDServer = {value}: VPX does not send its images to the DMD server, the real DMD will stay dark during games.',
  '[Plugin.DMDUtil] DMDServerAddr = {value} n’est ni une adresse IPv4 ni un nom d’hôte valide : VPX plantera au lancement de chaque table à DMD (« A buggy plugin has put VPX in an invalid state »).':
    '[Plugin.DMDUtil] DMDServerAddr = {value} is neither an IPv4 address nor a valid host name: VPX will crash when launching every table with a DMD ("A buggy plugin has put VPX in an invalid state").',
  '[Plugin.DMDUtil] DMDServerAddr = {value} : le serveur du DMD n’écoute que la borne ({expected}), VPX ne l’atteindra pas et le DMD réel restera noir.':
    '[Plugin.DMDUtil] DMDServerAddr = {value}: the DMD server only listens on the cabinet ({expected}), VPX will not reach it and the real DMD will stay dark.',
  '[Plugin.DMDUtil] DMDServerPort = {value} : le serveur du DMD écoute le port {expected}, VPX ne l’atteindra pas et le DMD réel restera noir.':
    '[Plugin.DMDUtil] DMDServerPort = {value}: the DMD server listens on port {expected}, VPX will not reach it and the real DMD will stay dark.',
  '[Plugin.DMDUtil] PIN2DMD = {value} : le module DMD de cette version de VPX ne sait pas piloter un PIN2DMD, seul le serveur du DMD le fait ; le DMD réel restera noir.':
    '[Plugin.DMDUtil] PIN2DMD = {value}: the DMD module of this VPX version cannot drive a PIN2DMD, only the DMD server does; the real DMD will stay dark.',
  'Les valeurs de Cyber Pinball pour le DMD réel : DMDServer = 1, DMDServerAddr = {addr}, DMDServerPort = {port}, PIN2DMD = 0.':
    'Cyber Pinball\'s values for the real DMD: DMDServer = 1, DMDServerAddr = {addr}, DMDServerPort = {port}, PIN2DMD = 0.',
  'Une adresse impossible n’est pas gardée : Valider la remet à {addr}, les autres valeurs sont gardées.':
    'An impossible address is not kept: Confirm puts it back to {addr}, the other values are kept.',
  'VPX a pourtant tenté de joindre le serveur du DMD à {addr}':
    'VPX did try to reach the DMD server at {addr}',
  'VPX n’a même pas essayé de le joindre (aucune ligne « Connecting DMDServer » dans vpinball.log)':
    'VPX did not even try to reach it (no "Connecting DMDServer" line in vpinball.log)',
  ' ; le plugin CyberPinballDmd est éteint dans VPinballX.ini ([Plugin.CyberPinballDmd] Enable = 0)':
    '; the CyberPinballDmd plugin is turned off in VPinballX.ini ([Plugin.CyberPinballDmd] Enable = 0)',
  'DMD réel : aucun client VPX ne s’est connecté au serveur du DMD pendant la partie, le DMD est resté noir. {reason}{plugin}.':
    'Real DMD: no VPX client connected to the DMD server during the game, the DMD stayed dark. {reason}{plugin}.',
  'Cause : VPX a tenté de joindre le serveur du DMD à « {addr} », qui n’est ni une adresse IPv4 ni un nom d’hôte valide, et son module DMD a planté. Remets [Plugin.DMDUtil] DMDServerAddr = 127.0.0.1 (Menu système > Ma borne > DMD et LED > « DMD réel » : « Remettre les réglages de VPX pour le DMD »).':
    'Cause: VPX tried to reach the DMD server at "{addr}", which is neither an IPv4 address nor a valid host name, and its DMD module crashed. Put [Plugin.DMDUtil] DMDServerAddr = 127.0.0.1 back (System menu > My cabinet > “DMD and LEDs” > “Real DMD”: “Put back VPX’s DMD settings”).',
  'Remettre les réglages de VPX pour le DMD':
    'Put back VPX\'s DMD settings',
  'Remet [Plugin.DMDUtil] aux valeurs de Cyber Pinball (serveur du DMD à 127.0.0.1, port 6789), pour que VPX envoie ses images au DMD réel':
    'Puts [Plugin.DMDUtil] back to Cyber Pinball\'s values (DMD server at 127.0.0.1, port 6789), so that VPX sends its images to the real DMD',
  'Réglages de VPX remis ({keys}). Appliqué au lancement de la prochaine partie.':
    'VPX settings put back ({keys}). Applied when the next game starts.',
  'Rien à remettre : VPinballX.ini est déjà d’accord.':
    'Nothing to put back: VPinballX.ini already agrees.',
};
