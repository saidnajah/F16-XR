# Outils de génération (modèle VR, dessins, fiches)

Ces scripts refont **tout** à partir de `Desktop\inducta\moteur_eclate\moteur_eclate.py` (moteur B, 86 pièces).
Ils utilisent Blender comme module Python (`pip install bpy==5.1.2`, Python 3.13) — Blender n'a pas besoin d'être ouvert.
Lancer depuis ce dossier `outils/`, dans l'ordre :

| # | Commande | Rôle |
|---|---|---|
| 1 | `python run_build.py` | construit le moteur, note la position **montée** et **éclatée** de chaque objet → `objets.json`, `moteur_B_eclate.blend` |
| 2 | `python prep_export.py` | remet le moteur monté, sépare la cage (28 barres / 2 anneaux), regroupe les objets en 18 pièces + fixations, allège (480 k → 88 k triangles), matériaux simples → `moteur_B_vr.blend`, `eclate.json`, `groupes.json`, `moteur_B_monte_hd.blend` |
| 3 | `python export_glb.py draco` | exporte `../modeles/moteur_inducta.glb` (compression Draco) |
| 4 | `python sections.py` | calcule les coupes 2D (plans de coupe) sur le modèle complet → `sections.json` |
| 5 | `python make_drawings.py` | dessine les 19 planches SVG + PNG dans `../dessins/` (PNG : `rsvg-convert` nécessaire) |
| 6 | `python make_data.py` | écrit `../data/pieces.json` (fiches du plan ChatGPT + nœuds 3D + déplacements) |

Les fichiers intermédiaires (`*.blend`, `*.json` de travail) peuvent être supprimés après.
Pour corriger le texte d'une fiche : modifier `make_data.py` (ou directement `../data/pieces.json`).
