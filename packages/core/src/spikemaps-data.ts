// Cartes de table d'UnSpike 1.1.0 (mGGk, licence MIT), dans l'ordre où son outil les essaie. Tiré de
// packages/unspike-vpxtool/vendor/compat/vpx ; le test unspike-installer compare les deux.

import type { SpikeMap } from './spikemaps';

// i18n-ignore-file : données d'UnSpike (noms de fichiers et repères du script), jamais affichées seules
export const SPIKE_MAPS: readonly SpikeMap[] = [
  {"stem":"aerosmith","game":"aerosmith","detect":["Allknowing2012","ToyBoxMB_Start"],"output":"Aerosmith Pro Sterntribute 2017 v1.02zip with VR (UnSpike).vpx"},
  {"stem":"batman","game":"batman","detect":["b66_orig","Daphishbowl and Mr H."],"version":{"constant":"myVersion","values":["1.1.0"]},"output":"Batman 66 1.1.0 (UnSpike).vpx"},
  {"stem":"beatles","game":"beatles","detect":["seawitfp","Beatles"],"output":"The Beatles_007 (UnSpike).vpx"},
  {"stem":"deadpool_pro","game":"deadpool_pro","detect":["JP's Deadpool","jpsdeadpool"],"detectNot":["pupflasher3"],"version":{"constant":"myVersion","values":["6.1.0","6.10","6.10.0"]},"output":"JP's Deadpool v610 (UnSpike).vpx"},
  {"stem":"deadpool_pro_mod","game":"deadpool_pro","detect":["JP's Deadpool","jpsdeadpool","pupflasher3"],"detectNot":[],"version":{"constant":"myVersion","values":["6.1.0","6.10","6.10.0"]},"output":"Deadpool v610 nfozzy Color Rush (UnSpike).vpx"},
  {"stem":"deadpool_pro_v7","game":"deadpool_pro","detect":["JP's Deadpool","jpsdeadpool"],"detectNot":["pupflasher3"],"version":{"constant":"myVersion","values":["7.0.0"]},"output":"JP's Deadpool v700 (UnSpike).vpx"},
  {"stem":"deadpool_pro_v701","game":"deadpool_pro","detect":["JP's Deadpool","jpsdeadpool"],"detectNot":["pupflasher3"],"version":{"constant":"myVersion","values":["7.0.1"]},"output":"JP's Deadpool v701 (UnSpike).vpx"},
  {"stem":"dungeons_and_dragons_le","game":"dungeons_and_dragons_le","detect":[],"output":""},
  {"stem":"foo_fighters_le","game":"foo_fighters_le","detect":["JP's Foo Fighters","jpsalas"],"version":{"constant":"myVersion","values":["0.50","0.5.0"]},"output":"JP's Foo Fighters LE (UnSpike).vpx"},
  {"stem":"foo_fighters_pro","game":"foo_fighters_pro","detect":["JP's Foo Fighters","jpsalas"],"version":{"constant":"myVersion","values":["0.50","0.5.0"]},"output":"JP's Foo Fighters (UnSpike).vpx"},
  {"stem":"godzilla_le","game":"godzilla_le","detect":["Godzilla","SEGA.VBS"],"detectNot":["godzillabwpup"],"output":"Godzilla limited edition (UnSpike).vpx"},
  {"stem":"godzilla_le_70th","game":"godzilla_le","detect":["Godzilla","SEGA.VBS","godzillabwpup"],"output":"Godzilla limited edition v3.1_nFozzy 70th B&W (UnSpike).vpx"},
  {"stem":"guardians","game":"guardians","detect":["Guardians of the Galaxy Script","gotg_2020"],"output":"GOTG_2.1.1 (UnSpike).vpx"},
  {"stem":"guardians_le","game":"guardians_le","detect":["Guardians of the Galaxy Script","gotg_2020"],"output":"GOTG_2.1.1 (UnSpike).vpx"},
  {"stem":"iron_maiden_le","game":"iron_maiden_le","detect":["IM_LOTB","Team Hackjob"],"output":"Iron Maiden (Original 2022) VPW 1.0.12 (UnSpike).vpx"},
  {"stem":"james_bond_le","game":"james_bond_le","detect":["BOND for VISUAL PINBALL X 10.7","bondjetpack"],"output":"bond (UnSpike).vpx"},
  {"stem":"james_bond_pro","game":"james_bond_pro","detect":["BOND for VISUAL PINBALL X 10.7","bondjetpack"],"output":"bond (UnSpike).vpx"},
  {"stem":"jaws_le","game":"jaws_le","detect":["JAWS Script JPSalas & marty","JAWS_50Th_Anniversary"],"output":"JAWS_50Th_Anniversary (UnSpike).vpx"},
  {"stem":"john_wick_le","game":"john_wick_le","detect":["JOHN WICK Script JPSalas & marty"],"output":"John_Wick_Legend (UnSpike).vpx"},
  {"stem":"john_wick_pro","game":"john_wick_pro","detect":["JOHN WICK Script JPSalas & marty"],"output":"John_Wick_Legend (UnSpike).vpx"},
  {"stem":"jurassic_park_30th_le","game":"jurassic_park_le","detect":["Jurassic Park 30TH LE","Created by Rebel B"],"detectNot":["BallsPerGame = 1 "],"output":"Jurassic Park 30TH LE (Stern 2023) (UnSpike).vpx"},
  {"stem":"jurassic_park_30th_pro","game":"jurassic_park_pro","detect":["Jurassic Park 30TH LE","Created by Rebel B"],"detectNot":["BallsPerGame = 1 "],"output":"Jurassic Park 30TH LE (Stern 2023) (UnSpike).vpx"},
  {"stem":"jurassic_park_le","game":"jurassic_park_le","detect":["Jurassic Park Le Script JPSalas & marty"],"output":"Jurassic Park Pro Le (UnSpike).vpx"},
  {"stem":"jurassic_park_pro","game":"jurassic_park_pro","detect":["Jurassic Park Le Script JPSalas & marty"],"output":"Jurassic Park Pro Le (UnSpike).vpx"},
  {"stem":"mando_le","game":"mando_le","detect":["cGameName = \"mandalorian\"","The mandalorian Script"],"output":"The Mandalorian (UnSpike).vpx"},
  {"stem":"metallica_spike","game":"metallica_spike","detect":["Metallica (Stern 2013) VPW","sam.VBS"],"output":"Metallica Premium Monsters (Stern 2013) VPW 2.0.2 (UnSpike).vpx"},
  {"stem":"munsters_pro","game":"munsters_pro","detect":["Allknowing2012","mmunsters"],"detectNot":["BallNotAtHermanTrigger"],"output":"Munsters (Original 2020) 1.05 (UnSpike).vpx"},
  {"stem":"munsters_pro_mod","game":"munsters_pro","detect":["Allknowing2012","mmunsters","BallNotAtHermanTrigger"],"output":"The Munsters (PRO)(Original 2020) (MOD) (UnSpike).vpx"},
  {"stem":"rush_le","game":"rush_le","detect":["Rush LE ver","DrHotWing"],"output":"Rush LE 2.0.2 (UnSpike).vpx"},
  {"stem":"star_wars_pro","game":"star_wars_pro","detect":["Llyrric","BigTieInit"],"output":"star wars stern layout llyrric 13 Jul 25 (UnSpike).vpx"},
  {"stem":"sword_of_rage_le","game":"sword_of_rage_le","detect":["Meakin68","cGameName = \"bksor\""],"output":"Black Knight Sword Of Rage LE (Stern 2019) (UnSpike).vpx"},
  {"stem":"turtles_le","game":"turtles_le","detect":["tmnt_104","Bigus / Cheese3075"],"output":"Teenage Mutant Ninja Turtles (Stern-Data East mash-up) v2.86d LE (UnSpike).vpx"},
  {"stem":"turtles_pro","game":"turtles_pro","detect":["tmnt_104","Bigus / Cheese3075"],"output":"Teenage Mutant Ninja Turtles (Stern-Data East mash-up) v2.86d (UnSpike).vpx"},
];
