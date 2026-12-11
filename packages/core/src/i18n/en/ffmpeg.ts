// Catalogue anglais : réparation des vidéos du DMD avec ffmpeg téléchargé à la demande (ffmpeg.ts, dmdvideos.ts, ffmpeg-tool.ts, dmd-videos-repair.ts).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // Constat
  'Réparer ces vidéos': 'Repair these videos',
  'Réparer ces vidéos (télécharge ffmpeg, environ {size})': 'Repair these videos (downloads ffmpeg, about {size})',
  'Le DMD n’a que 128 × 32 points : Cyber Pinball ramène à cette taille celles en H.264 (mp4, mov) avant la prochaine partie. Pour les autres (wmv, avi, mkv, flv, mpg, webm, autres codecs), il télécharge une fois ffmpeg (environ {size}, sur ton accord) ; les originaux vont à sa corbeille.':
    'The DMD has only 128 × 32 dots: Cyber Pinball shrinks the H.264 ones (mp4, mov) to that size before the next game. For the others (wmv, avi, mkv, flv, mpg, webm, other codecs), it downloads ffmpeg once (about {size}, with your consent); the originals go to its trash.',
  // Outil
  'extraction de ffmpeg impossible : {error}': 'could not extract ffmpeg: {error}',
  'version de ffmpeg illisible sur GitHub': 'unreadable ffmpeg version on GitHub',
  'ffmpeg introuvable sur GitHub : {error}': 'ffmpeg not found on GitHub: {error}',
  'téléchargement de ffmpeg impossible (HTTP {status})': 'could not download ffmpeg (HTTP {status})',
  'ffmpeg refusé : {reason} ; fichier supprimé': 'ffmpeg refused: {reason}; file deleted',
  'ffmpeg.exe absent de l’archive': 'ffmpeg.exe missing from the archive',
  'ffmpeg {version}': 'ffmpeg {version}',
  'ffmpeg n’est pas installé': 'ffmpeg is not installed',
  'ffmpeg ne démarre pas : {error}': 'ffmpeg does not start: {error}',
  'ffmpeg a échoué (code {code})': 'ffmpeg failed (code {code})',
  // Écrans
  'Réparer les vidéos du DMD': 'Repair the DMD videos',
  'Plus tard': 'Later',
  'Télécharger ffmpeg et réparer': 'Download ffmpeg and repair',
  'Cyber Pinball ramène à 128 × 32 les vidéos wmv, avi, mkv, flv et mpg du DMD avec ffmpeg, déjà installé. Les originaux vont à sa corbeille.':
    'Cyber Pinball shrinks the DMD’s wmv, avi, mkv, flv and mpg videos to 128 × 32 with ffmpeg, already installed. The originals go to its trash.',
  'Pour lire les vidéos wmv, avi, mkv, flv et mpg du DMD, Cyber Pinball télécharge une fois ffmpeg, puis les ramène à 128 × 32. Les originaux vont à sa corbeille.':
    'To read the DMD’s wmv, avi, mkv, flv and mpg videos, Cyber Pinball downloads ffmpeg once, then shrinks them to 128 × 32. The originals go to its trash.',
  'Téléchargement : environ {size}': 'Download: about {size}',
  'Depuis GitHub (compilation LGPL de BtbN), vérifié par empreinte SHA-256 ; il prend environ {disk} sur le disque, dans le dossier de données de Cyber Pinball, et ne se refait pas.':
    'From GitHub (BtbN’s LGPL build), checked by SHA-256 hash; it takes about {disk} on disk, in Cyber Pinball’s data folder, and is not downloaded again.',
  'Préparation…': 'Preparing…',
  'Annuler': 'Cancel',
  'Extraction de ffmpeg…': 'Extracting ffmpeg…',
  'Téléchargement de ffmpeg : {percent} % ({received} / {total})': 'Downloading ffmpeg: {percent}% ({received} / {total})',
  'Réduction des vidéos…': 'Shrinking the videos…',
  '{n} vidéo ramenée à la taille du DMD': '{n} video shrunk to the DMD size',
  '{n} vidéos ramenées à la taille du DMD': '{n} videos shrunk to the DMD size',
  'Les originaux sont à la corbeille de Cyber Pinball.': 'The originals are in Cyber Pinball’s trash.',
  'Aucune vidéo n’a pu être réduite': 'No video could be shrunk',
  'Le journal de Cyber Pinball dit pourquoi pour chacune ; les originaux n’ont pas bougé.': 'Cyber Pinball’s log says why for each one; the originals have not moved.',
  'Réparation arrêtée : rien n’a changé': 'Repair stopped: nothing has changed',
  'Le téléchargement reprendra là où il s’est arrêté.': 'The download will resume where it stopped.',
  'Réparation impossible : {error}': 'Repair impossible: {error}',
};
