import os
import bpy, bmesh, json
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('moteur_B_monte_hd.blend'))
G = json.load(open('groupes.json'))['G']

def bbox(names):
    mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
    for n in names:
        o = bpy.data.objects[n]
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            for i in range(3): mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
    return mn, mx

def section(name, co, no):
    o = bpy.data.objects[name]
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    res = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-7, plane_co=co, plane_no=no)
    cut = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    adj = {}
    for e in cut:
        a, b = e.verts
        adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    used = set(); loops = []
    def key(a, b): return (min(a.index, b.index), max(a.index, b.index))
    bm.verts.index_update()
    for e in cut:
        a, b = e.verts
        if key(a, b) in used: continue
        used.add(key(a, b)); chain = [a, b]
        # avancer
        while True:
            last = chain[-1]; nxt = None
            for c in adj.get(last, []):
                if key(last, c) not in used: nxt = c; break
            if nxt is None: break
            used.add(key(last, nxt)); chain.append(nxt)
            if nxt is chain[0]: break
        closed = chain[-1] is chain[0]
        if not closed:   # reculer
            while True:
                first = chain[0]; nxt = None
                for c in adj.get(first, []):
                    if key(first, c) not in used: nxt = c; break
                if nxt is None: break
                used.add(key(first, nxt)); chain.insert(0, nxt)
        loops.append(([tuple(v.co) for v in chain], chain[-1] is chain[0]))
    bm.free()
    return loops

PROJ = {'long': (lambda p: (p[0], p[2])), 'trans': (lambda p: (p[1], p[2])), 'dessus': (lambda p: (p[0], -p[1]))}
NORM = {'long': (0, 1, 0), 'trans': (1, 0, 0), 'dessus': (0, 0, 1)}

def vue(names, kind, at=None):
    mn, mx = bbox(names)
    c = (mn + mx) / 2
    if kind == 'long': co = Vector((c.x, 0.0, 0.0)) if at is None else Vector((0, at, 0))
    elif kind == 'trans': co = Vector((c.x if at is None else at, 0, 0))
    else: co = Vector((0, 0, c.z if at is None else at))
    out = []
    for n in names:
        L = section(n, co, Vector(NORM[kind]))
        if not L: continue
        out.append({'nom': n, 'loops': [[[round(x, 6) for x in PROJ[kind](p)] for p in pts] for pts, cl in L],
                    'closed': [cl for pts, cl in L]})
    return out

S = {}
def add(gid, views): S[gid] = views
g = G
add('P01', {'long': vue(g['P01'], 'long'), 'trans': vue(g['P01'], 'trans')})
add('P02', {'long': vue(g['P02'], 'long'), 'trans': vue(g['P02'], 'trans')})
add('P03', {'long': vue(g['P03'], 'long'), 'trans': vue(g['P03'], 'trans')})
cmn, cmx = bbox(g['P01'])
add('P04', {'long': vue(g['P04'], 'long'), 'trans': vue(g['P04'] + g['P01'], 'trans', at=(cmn.x + cmx.x) / 2)})
add('P05', {'trans': vue(g['P05'] + g['P06'], 'trans', at=0.0), 'long': vue(g['P05'] + g['P06'] + g['P07'], 'long')})
add('P06', {'trans': vue(g['P05'] + g['P06'], 'trans', at=0.0)})
add('P07', {'long': vue(g['P05'] + g['P06'] + g['P07'], 'long')})
smn, smx = bbox(g['P08'])
add('P08', {'trans': vue(g['P08'], 'trans'), 'long': vue(g['P08'], 'long')})
add('P09', {'trans': vue(g['P08'] + g['P09'][:5], 'trans', at=(smn.x + smx.x) / 2)})
add('P10', {'trans': vue(g['P10'], 'trans'), 'long': vue(g['P10'], 'long')})
add('P11', {'long': vue(g['P11'], 'long'), 'trans': vue(g['P11'], 'trans')})
add('P12', {'long': vue(g['P12'], 'long'), 'trans': vue(g['P12'], 'trans')})
vmn, vmx = bbox(['Ventilateur'])
add('P13', {'trans': vue(['Ventilateur'], 'trans', at=vmn.x + 0.35 * (vmx.x - vmn.x)), 'long': vue(['Ventilateur'], 'long')})
kmn, kmx = bbox(['Capot de ventilateur'])
add('P14', {'long': vue(['Capot de ventilateur'], 'long'), 'trans': vue(['Capot de ventilateur'], 'trans', at=kmx.x - 0.0012)})
bmn, bmx = bbox(['Boîte à bornes'])
add('P15', {'trans': vue(['Boîte à bornes', 'Couvercle de boîte à bornes', "Joint d'embase", 'Joint de couvercle'], 'trans'),
            'dessus': vue(['Boîte à bornes'], 'dessus', at=bmn.z + 0.5 * (bmx.z - bmn.z))})
pmn, pmx = bbox(['Plaque à bornes'])
add('P16', {'dessus': vue(['Plaque à bornes', 'Goujons de bornes en laiton (6)'], 'dessus', at=pmn.z + 0.5 * (pmx.z - pmn.z))})
add('E', {'trans': vue(g['P05'] + g['P08'], 'trans', at=(smn.x + smx.x) / 2)})
json.dump(S, open('sections.json', 'w'))
for k, v in S.items():
    print(k, {vk: (len(vv), sum(len(o['loops']) for o in vv)) for vk, vv in v.items()})
