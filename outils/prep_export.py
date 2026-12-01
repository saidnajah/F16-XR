import os
import bpy, bmesh, json, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('moteur_B_eclate.blend'))
ROWS = {r['name']: r for r in json.load(open('objets.json'))}

# --- 1. groupes pédagogiques ------------------------------------------------
G = {
 'P01': ['Clavette'],
 'P02': ['Flasque côté accouplement'],
 'P03': [n for n in ROWS if n.startswith('6308')],
 'P04': ['Arbre'],
 'P05': ['Rotor – paquet de tôles'],
 'P06': [],   # barres (découpe de la cage)
 'P07': ["Masselottes d'équilibrage"],  # + anneaux
 'P08': ['Stator – paquet de tôles', 'Cordons de soudure du paquet'],
 'P09': ["Isolants d'encoche (36)", "Cales d'encoche (36)", 'Conducteurs en encoche', 'Séparateurs de couches (36)',
         'Têtes de bobines', 'Séparateurs de phases', 'Cordelettes de frettage', 'Fils de sortie (6)',
         'Gaines de sortie', 'Manchons repères', 'Repères imprimés U1…W2', 'Cosses serties (6)'],
 'P10': ['Carcasse', 'Anneau de levage M10', 'Bouchons de purge (2)'],
 'P11': [n for n in ROWS if n.startswith('6208')],
 'P12': ['Flasque côté ventilateur'],
 'P13': ['Ventilateur', 'Vis de serrage du ventilateur'],
 'P14': ['Capot de ventilateur', 'Vis du capot 1', 'Vis du capot 2', 'Vis du capot 3'],
 'P15': ['Boîte à bornes', "Joint d'embase", 'Joint de couvercle', 'Couvercle de boîte à bornes', 'Presse-étoupe M25',
         'Garniture du presse-étoupe', 'Bouchon obturateur M25', "Câble d'alimentation 4G2,5", 'Conducteur brun (L1)',
         'Conducteur noir (L2)', 'Conducteur gris (L3)', 'Conducteur vert-jaune (PE)', 'Cosses du câble (4)',
         'Vis de fixation de la boîte (4)', 'Vis du couvercle (4)'],
 'P16': ['Plaque à bornes', 'Goujons de bornes en laiton (6)', 'Rondelles de bornes (6)', 'Écrous de bornes (6)', 'Vis de terre (PE)'],
 'P17': ['Barrettes de couplage (triangle)'],
 'P18': ['Plaque signalétique', 'Rivets de plaque (4)'],
}
used = set(n for v in G.values() for n in v) | {"Cage d'écureuil (barres + anneaux)"}
G['PV'] = [n for n in ROWS if n not in used]
print('PV :', G['PV'])

# --- 2. remettre en position MONTÉE, appliquer les modificateurs ------------
for n, r in ROWS.items():
    o = bpy.data.objects[n]
    assert o.parent is None
    o.location = Vector(r['asm']) + (o.location - o.matrix_world.translation)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
for n in ROWS:
    o = bpy.data.objects[n]
    if o.modifiers:
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        o.modifiers.clear(); o.data = me

# --- 3. découper la cage : barres / anneaux ---------------------------------
cage = bpy.data.objects["Cage d'écureuil (barres + anneaux)"]
bm = bmesh.new(); bm.from_mesh(cage.data)
bm.verts.ensure_lookup_table()
comp = {}; cid = 0
for v in bm.verts:
    if v in comp: continue
    st = [v]; comp[v] = cid
    while st:
        x = st.pop()
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in comp: comp[y] = cid; st.append(y)
    cid += 1
ext = {}
for v, c in comp.items():
    a = ext.setdefault(c, [1e9, -1e9]); a[0] = min(a[0], v.co.x); a[1] = max(a[1], v.co.x)
barres = {c for c, (a, b) in ext.items() if b - a > 0.10}
print('cage : %d parties, %d barres' % (cid, len(barres)))
def extraire(garder, nom):
    me = cage.data.copy()
    b2 = bmesh.new(); b2.from_mesh(me); b2.verts.ensure_lookup_table()
    suppr = [b2.verts[v.index] for v, c in comp.items() if (c in barres) != garder]
    bmesh.ops.delete(b2, geom=suppr, context='VERTS'); b2.to_mesh(me); b2.free()
    ob = bpy.data.objects.new(nom, me); ob.matrix_world = cage.matrix_world.copy()
    cage.users_collection[0].objects.link(ob); return ob
ob_b = extraire(True, 'Barres rotoriques'); ob_a = extraire(False, 'Anneaux de court-circuit')
bm.free()
bpy.data.objects.remove(cage)
G['P06'].append('Barres rotoriques'); G['P07'].insert(0, 'Anneaux de court-circuit')
cd = ROWS["Cage d'écureuil (barres + anneaux)"]
ROWS['Barres rotoriques'] = dict(cd, name='Barres rotoriques', nom='Barres rotoriques (aluminium injecté)')
ROWS['Anneaux de court-circuit'] = dict(cd, name='Anneaux de court-circuit', nom='Anneaux de court-circuit + ailettes')
del ROWS["Cage d'écureuil (barres + anneaux)"]

bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('moteur_B_monte_hd.blend'), copy=True)
json.dump({'G':G}, open('groupes.json','w'), ensure_ascii=False)
# --- 4. décimation ------------------------------------------------------------
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
avant = sum(tris(bpy.data.objects[n]) for n in ROWS)
VIS = set(G['PV']) | {'Vis de serrage du ventilateur','Vis du capot 1','Vis du capot 2','Vis du capot 3',
       'Vis de fixation de la boîte (4)','Vis du couvercle (4)','Goujons de bornes en laiton (6)',
       'Écrous de bornes (6)','Rondelles de bornes (6)','Vis de terre (PE)'}
for n in ROWS:
    o = bpy.data.objects[n]; t = tris(o)
    cible = (250 + 0.06 * t) if n in VIS else (600 + 0.11 * t)
    if n in ('Capot de ventilateur',): cible = 4500
    if n in ('Têtes de bobines',): cible = 5000
    if t > cible * 1.15:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('Dec', 'DECIMATE'); md.ratio = cible / t; md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, depsgraph=dg); o.modifiers.clear(); o.data = me
apres = sum(tris(bpy.data.objects[n]) for n in ROWS)
print('triangles : %d -> %d' % (avant, apres)); print(sorted(((tris(bpy.data.objects[n]),n) for n in ROWS), reverse=True)[:12])

# --- 5. matériaux simples (PBR exportable) ------------------------------------
def srgb2lin(c): return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
FIX = {'Cuivre verni': (srgb2lin((0.80, 0.45, 0.22)), 1.0, 0.35),
       'Tôles magnétiques': (srgb2lin((0.55, 0.57, 0.60)), 0.8, 0.45),
       'Peinture RAL 5010': (srgb2lin((0.055, 0.32, 0.55)), 0.0, 0.45),
       'Peinture RAL 5010 – arêtes usées': (srgb2lin((0.13, 0.38, 0.60)), 0.2, 0.45),
       "Cale d'encoche (verre-époxy)": (srgb2lin((0.75, 0.70, 0.45)), 0.0, 0.7),
       'Gaine fibre de verre': (srgb2lin((0.85, 0.80, 0.65)), 0.0, 0.8),
       'Isolant vert-jaune': (srgb2lin((0.35, 0.65, 0.10)), 0.0, 0.45),
       'Papier isolant': (srgb2lin((0.86, 0.80, 0.63)), 0.0, 0.8)}
for m in bpy.data.materials:
    if not m.node_tree: continue
    b = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']
    if not b: continue
    b = b[0]
    if m.name in FIX: col, met, rug = FIX[m.name]
    else:
        col = tuple(b.inputs['Base Color'].default_value[:3]); met = b.inputs['Metallic'].default_value
        rug = b.inputs['Roughness'].default_value
        col = tuple(max(x, 0.012) for x in col)
    met = min(met, 0.75)   # sans carte d'environnement forte, 1.0 rend trop sombre
    nt = m.node_tree; nt.nodes.clear()
    p = nt.nodes.new('ShaderNodeBsdfPrincipled'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Metallic'].default_value = met
    p.inputs['Roughness'].default_value = rug
    nt.links.new(p.outputs['BSDF'], out.inputs['Surface'])

# --- 6. renommer + hiérarchie : racine / groupes / maillages --------------
C = bpy.context.scene.collection
racine = bpy.data.objects.new('INDUCTA_moteur', None); C.objects.link(racine)
def b2g(v): return [v[0], v[2], -v[1]]       # Blender Z-up -> glTF Y-up
data = {'source': 'moteur_eclate/moteur_eclate.py (IEC 132M, 4 kW) — export INDUCTA', 'groupes': {}}
mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3); mne = Vector((1e9,)*3); mxe = Vector((-1e9,)*3)
for gid, noms in G.items():
    e = bpy.data.objects.new(gid, None); C.objects.link(e); e.parent = racine
    lst = []
    for k, n in enumerate(noms):
        o = bpy.data.objects[n]; r = ROWS[n]
        d = Vector(r['exp']) - Vector(r['asm'])
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            for i in range(3):
                mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
                mne[i] = min(mne[i], w[i] + d[i]); mxe[i] = max(mxe[i], w[i] + d[i])
        mw = o.matrix_world.copy(); o.parent = e; o.matrix_world = mw
        nid = '%s_%02d' % (gid, k); o.name = nid; o.data.name = nid
        for coll in list(o.users_collection):
            if coll != C: coll.objects.unlink(o)
        if C not in o.users_collection: C.objects.link(o)
        lst.append({'id': nid, 'nom': r['nom'] or n, 'objet_blender': n, 'eclate': [round(x, 5) for x in b2g(d)]})
    data['groupes'][gid] = lst
cen = (mn + mx) / 2; cene = (mne + mxe) / 2
racine.location = -cen
data['centre_monte'] = [round(x, 5) for x in b2g(cen)]
data['decalage_eclate'] = [round(x, 5) for x in b2g(-(cene - cen))]
data['taille_monte'] = [round(x, 4) for x in b2g(mx - mn)]
data['taille_eclate'] = [round(x, 4) for x in b2g(mxe - mne)]
# entrefer (rayons mesurés sur le modèle)
data['entrefer'] = {'r_rotor_m': 0.0676, 'r_alesage_stator_m': 0.068, 'longueur_m': 0.14,
                    'centre': [round(x, 5) for x in b2g(Vector((0, 0, 0)) - cen)]}
for o in list(bpy.data.objects):
    if o.type not in ('MESH', 'EMPTY'): bpy.data.objects.remove(o)
for coll in list(bpy.data.collections):
    bpy.data.collections.remove(coll)
json.dump(data, open('eclate.json', 'w'), ensure_ascii=False, indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('moteur_B_vr.blend'))
print('centre', data['centre_monte'], 'decalage', data['decalage_eclate'], 'taille', data['taille_monte'], data['taille_eclate'])
