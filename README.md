# INDUCTA-XR — Phase 1 « Comprendre »

Prototype web (A-Frame 1.6) du PFE **INDUCTA** (Master IADAIG, ENS Fès — encadrant : Pr. Said Najah).
L'apprenant ouvre complètement un **moteur asynchrone triphasé à cage** (IEC 132M, 4 kW), choisit une pièce,
la fait venir devant lui, la tourne, zoome, et lit sa **fiche** (rôle, matériau, lien avec le cours)
avec son **dessin 2D** et, pour certaines pièces, une **animation** du phénomène physique.

> **Contenu pédagogique provisoire** — fiches, dessins et animations sont à valider par Pr. Najah.

## Version « moteur du F-16 » (branche `feature/moteur-f16`)

Le moteur asynchrone est remplacé par le **turbofan du F-16** (type F100-PW-229) construit sous Blender
(dépôt `saidnajah/f16-engine-xr`). Même parcours : ouvrir le moteur, choisir une pièce, fiche + image.

- `modeles/moteur_f16.glb` : modèle Blender, 11 groupes `F01`…`F11`, compressé Draco (0,7 Mo) ;
- `data/pieces.json` : 11 fiches (entrée d'air, soufflante, compresseur HP, chambre de combustion,
  turbines HP/BP, arbres, post-combustion, tuyère, carter, boîtier d'accessoires) ;
- `dessins/f16/F01…F11.png` : vue isolée de chaque pièce, rendue dans Blender ;
- bouton **Démarrer le moteur → Post-combustion → Arrêter** : rotors BP/HP, flamme et son synthétique.
- **atelier de travail** autour du moteur (`modeles/atelier.glb`, 0,2 Mo) : établi, panneau à outils, servante,
  étagères de pièces, porte de hangar, caisse de transport. Construit sous Blender par `outils/atelier_f16.py`
  (`blender -b -P outils/atelier_f16.py -- <chemin de f16_engine.blend>`), qui écrit aussi `outils/atelier_f16.blend`
  (atelier + moteur posé sur l'établi, à ouvrir dans Blender) et l'aperçu `outils/atelier_apercu.png`.

![Atelier](outils/atelier_apercu.png)

Les fiches du moteur asynchrone sont conservées dans `data/pieces_moteur_asynchrone.json`
(avec `modeles/moteur_inducta.glb`) ; le bouton « Entrefer » n'apparaît que pour ce moteur.

## Réalité augmentée : hologramme, étiquettes, calage (`ra.html`)

Trois outils pour superposer le moteur à une **vraie maquette** posée sur l'établi :

- **Hologramme** : le moteur passe en arêtes lumineuses translucides, colorées par arbre
  (**bleu** = arbre BP, **orange** = arbre HP, **vert** = pièces fixes, carter en filigrane). La pièce choisie devient jaune.
  Fonctionne avec la vue éclatée, le démarrage, la post-combustion et le bouton « Carter ».
- **Étiquettes** : le nom de chaque pièce flotte au-dessus d'elle (celle de la pièce choisie est en jaune).
- **Calage** (en AR) : après avoir touché l'écran pour poser le moteur, le bouton **Calage** ouvre quatre curseurs
  (taille, rotation, décalage le long de l'axe, hauteur) et des raccourcis **Ø 15 cm** (maquette de 150 mm,
  échelle ×0,127), **×0,3** et **Réel**. Le bouton « Taille » fait défiler ces trois échelles.
  Procédure : poser la maquette, lancer l'AR, viser le dessus de l'établi, toucher pour poser, choisir l'échelle
  de la maquette, puis ajuster rotation et décalages jusqu'à ce que l'hologramme recouvre la maquette.

### Gestes tactiles en AR (téléphone / tablette)

Une fois le moteur posé, l'écran devient une surface de manipulation :

| Geste | Effet |
|---|---|
| **Touche** sur une pièce | la sélectionne (fiche, étiquette et arêtes en jaune) ; touche dans le vide : ferme la fiche |
| **Glisser** à un doigt **sur une pièce** | l'attrape et la déplace avec le doigt (utile avec le mode hologramme) |
| **Glisser** à un doigt **dans le vide** | fait tourner le moteur |
| **Pincer** à deux doigts | agrandit / réduit |
| **Tourner** à deux doigts | fait tourner le moteur |
| **Glisser** à deux doigts | déplace le moteur sur la table |
| Bouton **Ranger** | remet toutes les pièces attrapées en place |

En mode hologramme, on attrape les pièces **à travers** le carter ; sinon le carter plein intercepte la touche
(passer le carter en « transparent » ou « masqué » donne le même résultat).

Limites : le calage est **manuel** (pas de suivi automatique de la maquette) ; il tient tant que la session AR
reste ouverte et se refait à chaque nouvelle pose. Un suivi automatique demanderait un marqueur ou une
reconnaissance d'objet (par exemple MindAR ou Vuforia). WebXR en AR n'existe pas sur iPhone : la page y fonctionne en 3D.

## Mode casque : visualiseur à smartphone (`ra.html`)

Pour un visualiseur où l'on glisse le téléphone (type EVO Next VR, Cardboard…). Sur la page de départ, touche **Mode casque**, mets le téléphone dans le visualiseur : l'écran se partage en deux vues (une par œil) et le gyroscope suit ta tête.

| Je veux… | Je fais… |
|---|---|
| Choisir une pièce | La regarder ~1,5 s (le point jaune du réticule grossit) |
| Lire sa fiche | Elle s'affiche en 3D au-dessus du moteur |
| Ouvrir le menu | Regarder vers le bas : Démarrer/Arrêter, Gaz −/+, Post-comb., Éclaté, Carter, Hologramme, Étiquettes, Isoler, Tourner, Plus près/loin, Recentrer, Quitter |
| Valider tout de suite | Appuyer sur le bouton du visualiseur (s'il en a un) ou Entrée |
| Recentrer la vue | Regarder « Recentrer » |

Sur ordinateur (sans gyroscope) : glisser à la souris ou flèches pour tourner la tête, clic ou Entrée pour valider.

Limites : pas de réalité augmentée (pas de caméra), pas de suivi des mains ni de manette ; pas de correction de distorsion des lentilles ; sur iPhone, l'écran ne se verrouille pas en paysage (verrouille-le à la main). Non testé sur un vrai EVO Next.

## Lancer

- **En ligne (iPhone / Android)** : la page doit être servie en **HTTPS** (GitHub Pages) pour que le téléphone
  autorise les capteurs d'orientation. Adresse prévue : `https://ilyas-benderrou.github.io/inducta-xr/`
- **Sur le PC** : dans ce dossier, `python -m http.server 8000`, puis ouvrir `http://localhost:8000`.
  (Double-cliquer sur `index.html` ne marche pas : le navigateur bloque le chargement des fichiers.)

## Deux modes d'affichage

| Mode | Pour qui | Comment on choisit |
|---|---|---|
| **Mode 3D (écran)** | PC, téléphone sans casque | glisser pour regarder · clic / toucher sur une pièce ou un bouton |
| **Mode casque** | téléphone dans un casque (iPhone compris, **sans WebXR**) | point blanc au centre : regard ≈ 1 s sur un bouton, ≈ 2 s sur une pièce, ou bouton de la manette / du casque |
| WebXR (Android Chrome, Quest) | si le navigateur le permet | bouton « Mode WebXR » (non testé) |

**Manette / clavier** : bouton principal ou Entrée = choisir · flèches / joystick = tourner la pièce ·
`+` / `−` = zoom · Échap = retour · `R` = recentrer · `O` = ouvrir/fermer · `L` = liste · `V` = mode casque.

**iPhone** : Safari ne permet pas le plein écran. Pour enlever les barres : Partager → « Sur l'écran d'accueil »,
puis ouvrir INDUCTA depuis l'icône.

## Parcours

1. Moteur monté → **Ouvrir le moteur** (vue éclatée animée, dans l'ordre de démontage).
2. Numéros au-dessus des pièces ; **Liste des pièces** pour les petites pièces (clavette, barrettes…).
3. Choisir une pièce → elle vient devant soi (rotation automatique lente).
4. ◀ ▲ ▼ ▶ tourner · − + zoom · fiche à gauche · dessin 2D à droite (**Agrandir le dessin**) ·
   **Animation** : champ tournant, courants induits + glissement, étoile / triangle, refroidissement.
5. **Retour** remet la pièce à sa place · **Fermer le moteur** le remonte.
6. **Entrefer** : zone pédagogique (modèle simplifié, épaisseur exagérée).

## Contenu

| Élément | Fichier |
|---|---|
| Page | `index.html`, `css/inducta.css`, `js/inducta.js` (scène, stéréo, interactions), `js/dessin-anim.js` (4 animations) |
| Modèle 3D | `modeles/moteur_inducta.glb` — 18 pièces + fixations, ≈ 88 000 triangles, Draco, 0,46 Mo |
| Fiches | `data/pieces.json` — `id, name, role, material, courseLink, drawing, source, validationStatus` + nœuds 3D et déplacements de la vue éclatée |
| Dessins 2D | `dessins/*.svg` (source) et `*.png` (texture) — 18 pièces + entrefer |
| Bibliothèques (hors ligne) | `lib/aframe-v1.6.0.min.js`, `lib/draco/` (décodeur Draco de three.js r164) |
| Régénération | `outils/` — voir `outils/LISEZMOI.md` |
| Ancien prototype | `v0_prototype/` (version du 25 nov. 2026, conservée telle quelle) |

## Les 18 pièces

01 Clavette · 02 Flasque avant · 03 Roulement avant · 04 Arbre moteur · 05 Circuit magnétique du rotor ·
06 Barres rotoriques · 07 Anneaux de court-circuit · 08 Circuit magnétique du stator · 09 Bobinage statorique ·
10 Carcasse · 11 Roulement arrière · 12 Flasque arrière · 13 Ventilateur · 14 Capot du ventilateur ·
15 Boîte à bornes · 16 Plaque à bornes · 17 Barrettes de couplage · 18 Plaque signalétique
\+ « Fixations et étanchéité » (vis, circlips, joint V-ring…) + zone **Entrefer**.

## Tests (30 nov. 2026)

| Fonction | Statut |
|---|---|
| Chargement, ouverture / fermeture, numéros, étiquette au survol | ✅ testé (Chrome PC, rendu logiciel) |
| Sélection à la souris, inspection, fiche, dessin, agrandir, animations, liste, entrefer, Échap | ✅ testé (Chrome PC) |
| Mode casque : rendu stéréo côte à côte, sélection par le regard (anneau de progression) | ✅ testé (Chrome PC, caméra orientée par script) |
| iPhone réel : autorisation des capteurs, suivi de la tête, paysage, confort, lisibilité | ⏳ **à tester par Ilyas** |
| Casque à téléphone + manette Bluetooth (mode clavier / souris / gamepad ?) | ⏳ **à tester par Ilyas** |
| Fluidité (images / seconde) sur téléphone | ⏳ **à tester par Ilyas** |
| WebXR (Android Chrome, Meta Quest) | ❌ non testé |

## Limites connues

- Pas de correction de la déformation des lentilles du casque (à ajouter si l'image est gênante).
- La manette d'un casque à téléphone peut envoyer des touches, des clics ou des événements « gamepad » :
  les trois sont gérés, mais le bon réglage dépend du modèle (à vérifier).
- L'entrefer réel (≈ 0,4 mm dans le modèle) est invisible à l'échelle : il est montré sur un modèle simplifié, agrandi.
- Les valeurs de la plaque signalétique sont celles du modèle 3D (moteur 4 kW typique), pas d'une plaque constructeur réelle.

## Mode classe (plusieurs utilisateurs)

Sur la page d'accueil, bloc « 👥 Classe » :

- **professeur** : « Créer une classe » donne un code à 4 chiffres ;
- **élèves** : entrer le code puis « Rejoindre » (ou ouvrir `…/F16-XR/?classe=1234`) ;
- le moteur des élèves suit le professeur (ouverture, fiche, simulation, cycle thermo, taille réelle) ;
  l'exercice, les pannes et le quiz restent individuels ;
- le professeur voit la liste des élèves, ce que chacun regarde, et les mains levées (✋) ;
- l'élève peut désactiver « Suivre le prof » pour explorer seul.

Liaison directe entre navigateurs (WebRTC via PeerJS, `js/classe.js`) : le serveur public de PeerJS sert seulement
à mettre les appareils en relation. Il faut Internet ; certains réseaux d'établissement bloquent WebRTC.
