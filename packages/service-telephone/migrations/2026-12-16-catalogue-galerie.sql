-- Galerie d'une création du Catalogue : les images de présentation (octets dans le seau R2 IMAGES), et les créations qui les montrent.
CREATE TABLE IF NOT EXISTS cat_images (
  id TEXT PRIMARY KEY,
  compte TEXT,
  type TEXT NOT NULL,
  taille INTEGER NOT NULL,
  largeur INTEGER NOT NULL,
  hauteur INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  mini_taille INTEGER NOT NULL,
  mini_sha256 TEXT NOT NULL,
  mini_type TEXT NOT NULL,
  cree INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cat_images_compte ON cat_images (compte, sha256);
CREATE TABLE IF NOT EXISTS cat_images_oeuvres (
  image TEXT NOT NULL,
  oeuvre TEXT NOT NULL,
  PRIMARY KEY (image, oeuvre)
);
CREATE INDEX IF NOT EXISTS cat_images_oeuvres_oeuvre ON cat_images_oeuvres (oeuvre);
