# Atelier de travail autour du moteur F-16 (décor de la scène INDUCTA).
# Lancer :  blender -b -P outils/atelier_f16.py -- <moteur_f16.blend facultatif>
# Produit : outils/atelier_f16.blend (à ouvrir dans Blender), ../modeles/atelier.glb (Draco), outils/atelier_apercu.png
# Repère Blender (Z en haut). La caméra de la page est à l'origine et regarde vers +Y ;
# le dessus de l'établi est à Z = 0,75, centré en (0 ; 1,55) comme dans index.html.
import bpy, bmesh, os, sys, math
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(ICI)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MOTEUR = argv[0] if argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = bpy.data.collections.new('Atelier'); sc.collection.children.link(col)

# ---------------------------------------------------------------- matériaux
def mat(nom, rgb, rough=0.7, metal=0.0, emit=0.0):
    m = bpy.data.materials.new('Atelier_' + nom)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*rgb, 1)
        b.inputs['Emission Strength'].default_value = emit
    return m
M = dict(
    beton=mat('beton', (0.30, 0.31, 0.32), 0.9),
    joint=mat('joint', (0.18, 0.18, 0.19), 0.9),
    jaune=mat('jaune', (0.85, 0.62, 0.05), 0.6),
    mur=mat('mur', (0.36, 0.39, 0.44), 0.85),
    plinthe=mat('plinthe', (0.12, 0.20, 0.32), 0.7),
    plafond=mat('plafond', (0.16, 0.17, 0.19), 0.9),
    neon=mat('neon', (1.0, 0.97, 0.9), 0.5, emit=4.0),
    acier=mat('acier', (0.42, 0.44, 0.47), 0.45, 0.8),
    bois=mat('bois', (0.42, 0.30, 0.18), 0.65),
    gris=mat('gris_fonce', (0.13, 0.14, 0.16), 0.6, 0.3),
    rouge=mat('rouge', (0.62, 0.06, 0.05), 0.4, 0.2),
    bleu=mat('bleu', (0.10, 0.25, 0.48), 0.5, 0.2),
    carton=mat('carton', (0.55, 0.40, 0.22), 0.9),
    peg=mat('panneau', (0.62, 0.60, 0.55), 0.8),
    outil=mat('outil', (0.70, 0.72, 0.75), 0.3, 1.0),
    manche=mat('manche', (0.75, 0.15, 0.10), 0.5),
    vert=mat('vert', (0.08, 0.40, 0.22), 0.6),
    vitre=mat('vitre', (0.55, 0.70, 0.85), 0.1, emit=0.6),
)

# ---------------------------------------------------------------- géométrie
def boite(nom, taille, centre, m, rz=0.0):
    me = bpy.data.meshes.new(nom); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * taille[0], v.co.y * taille[1], v.co.z * taille[2]))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nom, me); col.objects.link(o)
    o.location = centre; o.rotation_euler[2] = rz
    me.materials.append(m); return o

def cylindre(nom, r, h, centre, m, axe='Z', n=16):
    me = bpy.data.meshes.new(nom); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=h)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nom, me); col.objects.link(o); o.location = centre
    if axe == 'X': o.rotation_euler[1] = math.pi / 2
    if axe == 'Y': o.rotation_euler[0] = math.pi / 2
    me.materials.append(m); return o

def texte(nom, txt, centre, taille, m):
    cu = bpy.data.curves.new(nom, 'FONT'); cu.body = txt; cu.size = taille; cu.extrude = 0.01
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    t = bpy.data.objects.new(nom, cu); sc.collection.objects.link(t)
    t.location = centre; t.rotation_euler = (math.pi / 2, 0, 0)    # face à la caméra (vers -Y)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o = bpy.data.objects.new(nom, me); col.objects.link(o)
    o.matrix_world = t.matrix_world.copy(); me.materials.clear(); me.materials.append(m)
    bpy.data.objects.remove(t); return o

X0, X1, Y0, Y1, H = -6.0, 6.0, -4.0, 3.2, 4.0      # pièce de 12 m × 7,2 m, 4 m sous plafond

# sol en béton, joints de dilatation tous les 2 m, marquage jaune de la zone de travail
boite('sol', (X1 - X0, Y1 - Y0, 0.02), (0, (Y0 + Y1) / 2, -0.01), M['beton'])
for x in range(-4, 5, 2): boite(f'joint_x{x}', (0.02, Y1 - Y0, 0.004), (x, (Y0 + Y1) / 2, 0.001), M['joint'])
for y in (-2, 0, 2): boite(f'joint_y{y}', (X1 - X0, 0.02, 0.004), (0, y, 0.001), M['joint'])
zx0, zx1, zy0, zy1, e = -2.1, 2.1, 0.55, 2.75, 0.08
for i, (sz, c) in enumerate([((zx1 - zx0, e, 0.006), (0, zy0, 0.003)), ((zx1 - zx0, e, 0.006), (0, zy1, 0.003)),
                             ((e, zy1 - zy0, 0.006), (zx0, (zy0 + zy1) / 2, 0.003)), ((e, zy1 - zy0, 0.006), (zx1, (zy0 + zy1) / 2, 0.003))]):
    boite(f'marquage{i}', sz, c, M['jaune'])

# murs, plinthes, plafond, néons
boite('mur_fond', (X1 - X0, 0.1, H), (0, Y1 + 0.05, H / 2), M['mur'])
boite('mur_avant', (X1 - X0, 0.1, H), (0, Y0 - 0.05, H / 2), M['mur'])
boite('mur_gauche', (0.1, Y1 - Y0, H), (X0 - 0.05, (Y0 + Y1) / 2, H / 2), M['mur'])
boite('mur_droit', (0.1, Y1 - Y0, H), (X1 + 0.05, (Y0 + Y1) / 2, H / 2), M['mur'])
boite('plinthe_fond', (X1 - X0, 0.02, 0.9), (0, Y1 - 0.01, 0.45), M['plinthe'])
boite('plinthe_avant', (X1 - X0, 0.02, 0.9), (0, Y0 + 0.01, 0.45), M['plinthe'])
boite('plinthe_gauche', (0.02, Y1 - Y0, 0.9), (X0 + 0.01, (Y0 + Y1) / 2, 0.45), M['plinthe'])
boite('plinthe_droit', (0.02, Y1 - Y0, 0.9), (X1 - 0.01, (Y0 + Y1) / 2, 0.45), M['plinthe'])
boite('plafond', (X1 - X0, Y1 - Y0, 0.1), (0, (Y0 + Y1) / 2, H + 0.05), M['plafond'])
for i, x in enumerate((-3.5, 0, 3.5)):
    for j, y in enumerate((-1.5, 1.5)):
        boite(f'neon_{i}{j}', (1.4, 0.25, 0.04), (x, y, H - 0.02), M['neon'])
# poutres métalliques au plafond
for x in (-4.5, -1.5, 1.5, 4.5): boite(f'poutre{x}', (0.18, Y1 - Y0, 0.3), (x, (Y0 + Y1) / 2, H - 0.15), M['gris'])

# établi (mêmes cotes que l'ancien : 3,0 × 1,0 m, dessus à 0,75 m)
EY = 1.55
boite('etabli_plateau', (3.0, 1.0, 0.04), (0, EY, 0.73), M['bois'])
boite('etabli_ceinture', (2.9, 0.04, 0.12), (0, EY - 0.46, 0.65), M['bleu'])
for sx in (-1, 1):
    for sy in (-1, 1):
        boite(f'etabli_pied{sx}{sy}', (0.06, 0.06, 0.71), (sx * 1.42, EY + sy * 0.42, 0.355), M['bleu'])
boite('etabli_tablette', (2.9, 0.9, 0.03), (0, EY, 0.18), M['acier'])
for i, x in enumerate((-1.0, -0.6, 0.9)):
    boite(f'bac{i}', (0.35, 0.5, 0.2), (x, EY, 0.295), [M['rouge'], M['bleu'], M['vert']][i])

# panneau à outils sur le mur du fond
PY = Y1 - 0.03
boite('panneau_outils', (3.2, 0.03, 1.3), (0, PY, 1.65), M['peg'])
boite('panneau_cadre_haut', (3.3, 0.05, 0.05), (0, PY - 0.01, 2.32), M['gris'])
boite('panneau_cadre_bas', (3.3, 0.05, 0.05), (0, PY - 0.01, 0.98), M['gris'])
for k in range(6):          # clés plates de tailles croissantes
    L = 0.18 + 0.035 * k; x = -1.35 + 0.11 * k
    boite(f'cle{k}', (0.025, 0.012, L), (x, PY - 0.03, 1.95), M['outil'])
    boite(f'cle{k}_tete', (0.06, 0.012, 0.035), (x, PY - 0.03, 1.95 + L / 2), M['outil'])
for k in range(5):          # tournevis
    x = -0.55 + 0.1 * k
    cylindre(f'tournevis{k}_manche', 0.016, 0.11, (x, PY - 0.04, 2.05), M['manche'] if k % 2 else M['jaune'], n=10)
    cylindre(f'tournevis{k}_tige', 0.004, 0.16, (x, PY - 0.04, 1.915), M['outil'], n=6)
boite('marteau_manche', (0.03, 0.02, 0.32), (0.15, PY - 0.03, 1.85), M['bois'])
boite('marteau_tete', (0.14, 0.04, 0.045), (0.15, PY - 0.035, 2.02), M['gris'])
boite('cle_dyna', (0.03, 0.02, 0.55), (0.45, PY - 0.03, 1.8), M['outil'])
boite('cle_dyna_tete', (0.05, 0.03, 0.06), (0.45, PY - 0.035, 2.08), M['gris'])
for k in range(3):          # pinces
    boite(f'pince{k}', (0.05, 0.015, 0.2), (0.75 + 0.12 * k, PY - 0.03, 1.9), M['manche'] if k == 1 else M['bleu'])
cylindre('rouleau_scotch', 0.07, 0.04, (1.2, PY - 0.04, 1.95), M['jaune'], axe='Y', n=16)
cylindre('rouleau_fil', 0.09, 0.05, (1.4, PY - 0.04, 1.6), M['rouge'], axe='Y', n=16)
for k in range(4):          # petites boîtes de visserie
    boite(f'boite_vis{k}', (0.16, 0.1, 0.1), (-1.2 + 0.2 * k, PY - 0.06, 1.25), M['bleu'] if k % 2 else M['jaune'])
texte('enseigne', 'ATELIER MOTEURS · F-16', (0, Y1 - 0.04, 2.95), 0.32, M['plinthe'])
boite('enseigne_bande', (5.2, 0.02, 0.06), (0, Y1 - 0.02, 2.68), M['jaune'])

# servante d'atelier (caisse à outils roulante) à gauche
SX, SY = -3.2, 2.55
boite('servante', (1.1, 0.55, 0.85), (SX, SY, 0.5), M['rouge'])
boite('servante_dessus', (1.14, 0.58, 0.03), (SX, SY, 0.94), M['gris'])
for k in range(5):
    z = 0.2 + 0.15 * k
    boite(f'tiroir{k}', (1.02, 0.01, 0.005), (SX, SY - 0.28, z + 0.07), M['gris'])
    boite(f'poignee{k}', (0.5, 0.02, 0.015), (SX, SY - 0.29, z), M['acier'])
for sx in (-1, 1):
    for sy in (-1, 1):
        cylindre(f'roulette{sx}{sy}', 0.04, 0.03, (SX + sx * 0.48, SY + sy * 0.22, 0.04), M['gris'], axe='X', n=10)
boite('caisse_outils', (0.45, 0.22, 0.18), (SX + 0.2, SY, 1.04), M['bleu'])

# extincteur et panneau d'issue
cylindre('extincteur', 0.08, 0.55, (X0 + 0.25, 2.6, 0.62), M['rouge'], n=14)
cylindre('extincteur_tete', 0.03, 0.08, (X0 + 0.25, 2.6, 0.94), M['gris'], n=8)
boite('support_ext', (0.02, 0.25, 0.25), (X0 + 0.11, 2.6, 0.62), M['gris'])

# porte de hangar sectionnelle (mur gauche)
for k in range(8):
    boite(f'porte_lame{k}', (0.04, 3.4, 0.38), (X0 + 0.03, -0.6, 0.2 + 0.4 * k), M['acier'])
boite('porte_cadre', (0.06, 3.7, 0.12), (X0 + 0.04, -0.6, 3.36), M['jaune'])

# étagères de pièces détachées (mur droit)
EX = X1 - 0.35
for j, y in enumerate((-2.2, -0.6, 1.0)):
    for sx in (-1, 1):
        for sy in (-1, 1):
            boite(f'etag{j}_montant{sx}{sy}', (0.04, 0.04, 2.2), (EX + sx * 0.25, y + sy * 0.7, 1.1), M['bleu'])
    for k, z in enumerate((0.15, 0.75, 1.35, 1.95)):
        boite(f'etag{j}_niveau{k}', (0.55, 1.45, 0.025), (EX, y, z), M['acier'])
        for b in range(3):
            if (j + k + b) % 3 == 2: continue
            h = 0.22 + 0.06 * ((j + k + b) % 3)
            boite(f'etag{j}_{k}_carton{b}', (0.42, 0.38, h), (EX, y - 0.45 + 0.45 * b, z + h / 2 + 0.013),
                  M['carton'] if (k + b) % 2 else M['bleu'])

# caisse de transport du moteur et chariot (à droite de l'établi)
boite('caisse_bois', (1.3, 0.9, 0.8), (3.4, 2.4, 0.4), M['bois'])
for z in (0.1, 0.7):
    boite(f'caisse_cercle{z}', (1.32, 0.92, 0.05), (3.4, 2.4, z), M['gris'])
texte('caisse_marque', 'F100-PW-229', (3.4, 2.4 - 0.46, 0.42), 0.14, M['plinthe'])
CX, CY = 3.7, 0.5
boite('chariot_plateau', (0.9, 0.6, 0.04), (CX, CY, 0.32), M['jaune'])
boite('chariot_poignee', (0.04, 0.6, 0.5), (CX - 0.47, CY, 0.57), M['gris'])
for sx in (-1, 1):
    for sy in (-1, 1):
        cylindre(f'chariot_roue{sx}{sy}', 0.07, 0.04, (CX + sx * 0.35, CY + sy * 0.24, 0.08), M['gris'], axe='Y', n=12)
cylindre('bidon_huile1', 0.12, 0.38, (CX - 0.15, CY - 0.05, 0.53), M['vert'], n=14)
cylindre('bidon_huile2', 0.12, 0.38, (CX + 0.15, CY + 0.05, 0.53), M['bleu'], n=14)

# mur avant : fenêtres hautes et porte
for k in range(4):
    boite(f'fenetre{k}', (1.6, 0.02, 0.8), (-4.2 + 2.8 * k, Y0 + 0.02, 2.9), M['vitre'])
boite('porte_avant', (1.0, 0.04, 2.1), (4.4, Y0 + 0.03, 1.05), M['bleu'])

# lissage plat pour un rendu net
for o in col.objects:
    if o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = False

# ---------------------------------------------------------------- export GLB (décor seul)
bpy.ops.object.select_all(action='DESELECT')
for o in col.objects: o.select_set(True)
glb = os.path.join(PROJ, 'modeles', 'atelier.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
    export_cameras=False, export_lights=False, export_animations=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
for o in col.objects: o.data.calc_loop_triangles()
ntri = sum(len(o.data.loop_triangles) for o in col.objects)

# ---------------------------------------------------------------- moteur F-16 sur l'établi (aperçu Blender seulement)
if MOTEUR and os.path.exists(MOTEUR):
    with bpy.data.libraries.load(MOTEUR, link=False) as (src, dst):
        dst.collections = [c for c in src.collections if c == 'F16_Engine']
    mc = dst.collections[0]
    inst = bpy.data.objects.new('Moteur_F16', None); inst.instance_type = 'COLLECTION'; inst.instance_collection = mc
    sc.collection.objects.link(inst)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in mc.all_objects if o.type == 'MESH' for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    k = 0.32
    inst.scale = (k, k, k)
    c = (lo + hi) / 2
    inst.location = (-c.x * k, EY - c.y * k, 0.765 - lo.z * k)

# ---------------------------------------------------------------- lumière, caméra, aperçu
w = bpy.data.worlds.new('Monde'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.055, 0.06, 1)
for i, (x, y) in enumerate(((-3.5, 1.5), (0, 1.5), (3.5, 1.5), (0, -1.5))):
    L = bpy.data.lights.new(f'Neon{i}', 'AREA'); L.energy = 400; L.size = 1.4; L.size_y = 0.3; L.shape = 'RECTANGLE'
    lo_ = bpy.data.objects.new(f'Neon{i}', L); sc.collection.objects.link(lo_); lo_.location = (x, y, H - 0.1)
cd = bpy.data.cameras.new('Camera'); cd.lens = 18
cam = bpy.data.objects.new('Camera', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -2.2, 1.75)
cam.rotation_euler = (Vector((0, 2.0, 1.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.eevee.taa_render_samples = 24
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.view_settings.view_transform = 'AgX'
sc.render.filepath = os.path.join(ICI, 'atelier_apercu.png')
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'atelier_f16.blend'))
print('ATELIER_OK', round(os.path.getsize(glb) / 1e6, 3), 'Mo', len(col.objects), 'objets', ntri, 'triangles')
