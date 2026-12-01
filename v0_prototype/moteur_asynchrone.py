# -*- coding: utf-8 -*-
"""
INDUCTA - Moteur asynchrone triphase a cage d'ecureuil (type IEC 132M, 4 kW, 4 poles)
Version DETAILLEE - Blender 5.x
=======================================================================================
A LANCER DANS UN FICHIER NEUF (File > New > General) : le script vide la scene.
Scripting > Open > moteur_asynchrone.py > Run Script

Pieces creees (chaque piece = un objet nomme, avec nom + explication en francais) :
  Carcasse (ailettes, pattes percees, bossages), plaque signaletique gravee,
  stator (toles, 36 dents, 36 encoches avec isolant, cuivre et cales, chignons de
  bobines, ligatures, 6 fils de sortie avec cosses), rotor a cage (toles, barres
  inclinees, anneaux, ailettes, masselottes), arbre (rainure, gorges, centre),
  clavette, 2 roulements (bagues, 9 billes, cage rivetee), 3 circlips, rondelle
  ondulee, joint d'arbre, 2 flasques, 8 vis de flasque filetees, ventilateur,
  capot + 3 vis, boite a bornes (bornier, 6 goujons filetes, ecrous, rondelles,
  barrettes triangle, cosses, cable d'alimentation, 2 presse-etoupes, vis de terre),
  joint de couvercle, couvercle + 4 vis, anneau de levage.

Sorties (dossier Desktop\\inducta\\moteur) :
  moteur_asynchrone.glb     -> version LEGERE pour A-Frame / casque
  moteur_asynchrone_HD.glb  -> version avec chanfreins (rendu, video)
Animation : vue eclatee etape par etape + remontage (frames 1 -> 440).
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop", "inducta", "moteur")
GLB_LITE = os.path.join(OUT_DIR, "moteur_asynchrone.glb")
GLB_HD = os.path.join(OUT_DIR, "moteur_asynchrone_HD.glb")
TAU = 2 * math.pi
R = math.radians

# ============================================================ SCENE
sc = bpy.context.scene
for o in list(sc.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.curves):
    for d in list(coll):
        if d.users == 0:
            coll.remove(d)

def collection(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in sc.collection.children:
        sc.collection.children.link(c)
    return c
COL = collection("Moteur_Asynchrone")
COL_LAB = collection("Etiquettes_Video")
COL_STUDIO = collection("Studio")

# ============================================================ MATERIAUX PBR
def mat(name, rgb, metal, rough):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    m.diffuse_color = (*rgb, 1.0)
    m.metallic, m.roughness = metal, rough
    nt = m.node_tree
    if nt:
        b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b is None:
            b = nt.nodes.new("ShaderNodeBsdfPrincipled")
            out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) \
                or nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(b.outputs[0], out.inputs[0])
        b.inputs["Base Color"].default_value = (*rgb, 1.0)
        b.inputs["Metallic"].default_value = metal
        b.inputs["Roughness"].default_value = rough
    return m

BLEU   = mat("Peinture_Bleu_RAL5010", (0.03, 0.12, 0.33), 0.20, 0.45)
ACIER  = mat("Acier_Poli",            (0.66, 0.66, 0.68), 1.00, 0.22)
ACIERN = mat("Acier_Bruni",           (0.10, 0.10, 0.11), 1.00, 0.38)
ZINC   = mat("Acier_Zingue",          (0.72, 0.72, 0.69), 1.00, 0.33)
TOLE   = mat("Toles_Magnetiques",     (0.30, 0.31, 0.33), 0.85, 0.45)
CUIVRE = mat("Cuivre_Vernis",         (0.80, 0.36, 0.14), 1.00, 0.30)
ALU    = mat("Aluminium_Coule",       (0.78, 0.78, 0.80), 1.00, 0.42)
NOIR   = mat("Plastique_Noir",        (0.02, 0.02, 0.02), 0.00, 0.55)
CAOUT  = mat("Caoutchouc",            (0.015, 0.015, 0.015), 0.00, 0.85)
LAITON = mat("Laiton",                (0.78, 0.57, 0.22), 1.00, 0.28)
ISOL   = mat("Isolant_Bornier",       (0.86, 0.84, 0.78), 0.00, 0.60)
NOMEX  = mat("Isolant_Encoche",       (0.85, 0.74, 0.45), 0.00, 0.70)
CALE   = mat("Cale_Encoche",          (0.62, 0.48, 0.28), 0.00, 0.65)
CORDE  = mat("Ligature",              (0.92, 0.90, 0.82), 0.00, 0.80)
PLAQ   = mat("Plaque_Alu",            (0.82, 0.82, 0.84), 0.90, 0.25)
ENCRE  = mat("Encre_Plaque",          (0.02, 0.02, 0.03), 0.00, 0.50)
FIL_U  = mat("Fil_Marron",            (0.25, 0.10, 0.03), 0.00, 0.50)
FIL_V  = mat("Fil_Noir",              (0.03, 0.03, 0.03), 0.00, 0.50)
FIL_W  = mat("Fil_Gris",              (0.40, 0.40, 0.42), 0.00, 0.50)
FIL_T  = mat("Fil_Vert_Jaune",        (0.35, 0.60, 0.05), 0.00, 0.50)
GAINE  = mat("Gaine_Cable",           (0.18, 0.18, 0.20), 0.00, 0.60)
TXT    = mat("Texte_Etiquette",       (0.95, 0.95, 0.95), 0.00, 0.50)
SOL    = mat("Sol_Atelier",           (0.20, 0.21, 0.23), 0.00, 0.80)
PHASE = (FIL_U, FIL_V, FIL_W)

# ============================================================ OUTILS GEOMETRIE
class Part:
    """Accumule la geometrie d'une piece puis cree UN objet (leger pour le telephone)."""
    def __init__(s, name):
        s.name, s.v, s.f, s.m, s.sm, s.mats, s.M = name, [], [], [], [], [], None

    def add(s, verts, faces, material, smooth):
        if s.M is not None:
            verts = [tuple(s.M @ Vector(v)) for v in verts]
        if material not in s.mats:
            s.mats.append(material)
        k, o = s.mats.index(material), len(s.v)
        s.v += verts
        for f, sm in zip(faces, smooth):
            s.f.append([i + o for i in f]); s.m.append(k); s.sm.append(sm)

    def build(s):
        me = bpy.data.meshes.new(s.name + "_geo")
        me.from_pydata(s.v, [], s.f)
        me.update()
        for mt in s.mats:
            me.materials.append(mt)
        me.polygons.foreach_set("material_index", s.m)
        me.polygons.foreach_set("use_smooth", s.sm)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free(); me.update()
        ob = bpy.data.objects.new(s.name, me)
        COL.objects.link(ob)
        return ob

def cyl(p, r1, r0, x0, x1, m, n=48, axis='X', c=(0, 0, 0), a0=0.0, smooth=True):
    """Cylindre plein (r0=0) ou tube, de x0 a x1 le long de l'axe donne."""
    def P(x, r, a):
        u, w = r * math.cos(a), r * math.sin(a)
        if axis == 'X': return (c[0] + x, c[1] + u, c[2] + w)
        if axis == 'Y': return (c[0] + u, c[1] + x, c[2] + w)
        return (c[0] + u, c[1] + w, c[2] + x)
    A = [a0 + TAU * i / n for i in range(n)]
    V = [P(x0, r1, a) for a in A] + [P(x1, r1, a) for a in A]
    F, S = [], []
    for i in range(n):
        j = (i + 1) % n
        F.append([i, j, n + j, n + i]); S.append(smooth)
    if r0 > 0:
        V += [P(x0, r0, a) for a in A] + [P(x1, r0, a) for a in A]
        b = 2 * n
        for i in range(n):
            j = (i + 1) % n
            F.append([b + i, b + n + i, b + n + j, b + j]); S.append(smooth)
            F.append([i, b + i, b + j, j]); S.append(False)
            F.append([n + i, n + j, b + n + j, b + n + i]); S.append(False)
    else:
        F.append(list(range(n))[::-1]); F.append(list(range(n, 2 * n))); S += [False, False]
    p.add(V, F, m, S)

def rx(v, a):
    c, s = math.cos(a), math.sin(a)
    return (v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c)

BOXF = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
def box(p, c, s, m, a=0.0):
    V = []
    for dx in (-.5, .5):
        for dy in (-.5, .5):
            for dz in (-.5, .5):
                V.append(rx((c[0] + dx * s[0], c[1] + dy * s[1], c[2] + dz * s[2]), a))
    p.add(V, BOXF, m, [False] * 6)

def radial(p, x0, x1, r0, r1, t, a, m):
    """Lame radiale (ailette, dent, pale, nervure) a l'angle a autour de l'axe X."""
    box(p, ((x0 + x1) / 2, 0, (r0 + r1) / 2), (x1 - x0, t, r1 - r0), m, a - math.pi / 2)

def ring_faces(n, closed=True):
    F = []
    for i in range(n if closed else n - 1):
        b, c = 4 * i, 4 * ((i + 1) % n)
        F += [[b, c, c + 1, b + 1], [b + 2, b + 3, c + 3, c + 2], [b, b + 2, c + 2, c], [b + 1, c + 1, c + 3, b + 3]]
    return F

def arc(p, r1, r0, x0, x1, a0, a1, m, n=40):
    """Secteur d'anneau ouvert (circlip)."""
    V = []
    for i in range(n):
        a = a0 + (a1 - a0) * i / (n - 1)
        for x, r in ((x0, r1), (x1, r1), (x0, r0), (x1, r0)):
            V.append((x, r * math.cos(a), r * math.sin(a)))
    F = ring_faces(n, closed=False)
    F += [[0, 1, 3, 2], [4 * (n - 1), 4 * (n - 1) + 2, 4 * (n - 1) + 3, 4 * (n - 1) + 1]]
    p.add(V, F, m, [False] * len(F))

def wave(p, r1, r0, xc, t, amp, waves, m, n=96):
    """Rondelle ondulee."""
    V = []
    for i in range(n):
        a = TAU * i / n; dx = amp * math.sin(waves * a)
        for x, r in ((xc + dx - t / 2, r1), (xc + dx + t / 2, r1), (xc + dx - t / 2, r0), (xc + dx + t / 2, r0)):
            V.append((x, r * math.cos(a), r * math.sin(a)))
    F = ring_faces(n)
    p.add(V, F, m, [True] * len(F))

def slab_hole(p, c, side, t, rh, m, n=32):
    """Plaque carree percee (axe Z) : pattes de fixation."""
    V = []
    for i in range(n):
        a = TAU * i / n; ca, sa = math.cos(a), math.sin(a)
        k = (side / 2) / max(abs(ca), abs(sa))
        for (ox, oy) in ((ca * k, sa * k), (rh * ca, rh * sa)):
            for z in (c[2] - t / 2, c[2] + t / 2):
                V.append((c[0] + ox, c[1] + oy, z))
    F = ring_faces(n)
    p.add(V, F, m, [False] * len(F))

def torus(p, Rr, r, x, m, nM=48, nm=10, bumps=0, amp=0.0):
    V, F = [], []
    for i in range(nM):
        a = TAU * i / nM
        k = 1 + amp * math.cos(bumps * a) if bumps else 1
        for j in range(nm):
            b = TAU * j / nm
            rr, xx = Rr + r * k * math.cos(b), x + r * k * math.sin(b)
            V.append((xx, rr * math.cos(a), rr * math.sin(a)))
    for i in range(nM):
        for j in range(nm):
            i2, j2 = (i + 1) % nM, (j + 1) % nm
            F.append([i * nm + j, i2 * nm + j, i2 * nm + j2, i * nm + j2])
    p.add(V, F, m, [True] * len(F))

def sphere(p, c, r, m, nu=12, nv=8):
    V = [(c[0], c[1], c[2] - r)]
    for j in range(1, nv):
        t = math.pi * j / nv - math.pi / 2
        for i in range(nu):
            a = TAU * i / nu
            V.append((c[0] + r * math.cos(t) * math.cos(a), c[1] + r * math.cos(t) * math.sin(a), c[2] + r * math.sin(t)))
    V.append((c[0], c[1], c[2] + r)); top = len(V) - 1
    F = [[0, 1 + (i + 1) % nu, 1 + i] for i in range(nu)]
    for j in range(nv - 2):
        a, b = 1 + j * nu, 1 + (j + 1) * nu
        for i in range(nu):
            i2 = (i + 1) % nu
            F.append([a + i, a + i2, b + i2, b + i])
    last = 1 + (nv - 2) * nu
    F += [[last + i, last + (i + 1) % nu, top] for i in range(nu)]
    p.add(V, F, m, [True] * len(F))

def sweep(p, pts, r, m, nseg=6, closed=False):
    """Tube qui suit un chemin (fils, bobines, ligatures, filetages)."""
    P = [Vector(q) for q in pts]; n = len(P)
    T = []
    for i in range(n):
        if closed:
            t = P[(i + 1) % n] - P[i - 1]
        else:
            t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]
        T.append(t.normalized())
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    N = T[0].cross(ref).normalized()
    V, F = [], []
    for i in range(n):
        if i > 0:
            N = N - T[i] * N.dot(T[i])
            if N.length < 1e-9:
                N = T[i].orthogonal()
            N.normalize()
        B = T[i].cross(N)
        for j in range(nseg):
            a = TAU * j / nseg
            V.append(tuple(P[i] + (N * math.cos(a) + B * math.sin(a)) * r))
    for i in range(n if closed else n - 1):
        i2 = (i + 1) % n
        for j in range(nseg):
            j2 = (j + 1) % nseg
            F.append([i * nseg + j, i2 * nseg + j, i2 * nseg + j2, i * nseg + j2])
    if not closed:
        F.append(list(range(nseg))[::-1]); F.append([(n - 1) * nseg + j for j in range(nseg)])
    p.add(V, F, m, [True] * len(F))

def thread(p, r, z0, z1, pitch, m):
    """Filetage helicoidal le long de l'axe Z local."""
    turns = (z1 - z0) / pitch
    k = max(2, int(turns * 6))
    pts = [(r * math.cos(TAU * turns * i / k), r * math.sin(TAU * turns * i / k), z0 + (z1 - z0) * i / k) for i in range(k + 1)]
    sweep(p, pts, pitch * 0.28, m, 4)

def frame(pos, direction=(0, 0, 1)):
    """Matrice : origine pos, axe Z local -> direction."""
    q = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    return Matrix.Translation(Vector(pos)) @ q.to_matrix().to_4x4()

# ============================================================ PIECES + INFOS
objs, META = {}, {}
def make(name, step, off, nom, info, lp=None, spin=0):
    META[name] = dict(step=step, off=[float(v) for v in off], nom=nom, info=info, lp=lp, spin=spin)
    return Part(name)

def done(p):
    ob = p.build(); objs[p.name] = ob; d = META[p.name]
    ob["nom"], ob["info"], ob["step"], ob["spin"] = d["nom"], d["info"], int(d["step"]), int(d["spin"])
    ob["off"] = d["off"]
    if d["lp"]:
        ob["lp"] = [float(v) for v in d["lp"]]
    return ob

def bevel(ob, w=.0012):
    md = ob.modifiers.new("Chanfrein", 'BEVEL')
    md.width, md.segments = w, 2
    md.limit_method = 'ANGLE'; md.angle_limit = R(35)

def vis(name, pos, direction, L, d, step, off, nom, info, lp=None, head='hex', washer=True, m=ZINC, spin=0):
    """Vis complete : rondelle + tete (hex / CHC / cylindrique) + tige filetee."""
    p = make(name, step, off, nom, info, lp, spin)
    p.M = frame(pos, direction)
    z = 0.0
    if washer:
        cyl(p, d * 1.05, d * 0.55, 0, d * 0.2, m, 24, 'Z'); z = d * 0.2
    if head == 'hex':
        k = d * 0.68
        cyl(p, d * 0.92, 0, z, z + k, m, 6, 'Z', a0=math.pi / 6, smooth=False)
        cyl(p, d * 0.80, 0, z + k, z + k + d * 0.06, m, 24, 'Z')
    elif head == 'chc':
        cyl(p, d * 0.80, 0, z, z + d, m, 24, 'Z')
        cyl(p, d * 0.38, 0, z + d, z + d + 0.0003, ACIERN, 6, 'Z', smooth=False)
    else:
        cyl(p, d * 0.90, 0, z, z + d * 0.55, m, 24, 'Z')
        box(p, (0, 0, z + d * 0.55), (d * 1.5, d * 0.22, d * 0.12), ACIERN)
    pitch = d * 0.155
    cyl(p, d * 0.40, 0, -L, 0, m, 12, 'Z')
    thread(p, d * 0.44, -L + pitch, -pitch * 0.5, pitch, m)
    p.M = None
    return done(p)

# ------------------------------------------------------------------ 1) CARCASSE
p = make("Carcasse", -1, (0, 0, 0), "Carcasse",
         "Carcasse : elle porte le stator, protège l'intérieur et évacue la chaleur grâce aux ailettes. Les pattes servent à fixer le moteur au sol.",
         lp=(-.20, -.24, .09))
cyl(p, .150, .128, -.13, .13, BLEU, 72)
cyl(p, .152, .150, -.13, -.122, BLEU, 72)                 # bourrelets d'extremite
cyl(p, .152, .150, .122, .13, BLEU, 72)
for k in range(28):
    a = TAU * k / 28; s = math.sin(a)
    if s < -0.80 or s > 0.92 or k == 14:              # pattes, boite a bornes, plaque
        continue
    radial(p, -.118, .118, .148, .174, .006, a, BLEU)
for x in (-.075, .075):                                   # pattes B3 percees
    box(p, (x, 0, -.172), (.07, .16, .016), BLEU)
    for y in (-.115, .115):
        slab_hole(p, (x, y, -.172), .07, .016, .0055, BLEU)
    for y in (-.06, .06):
        box(p, (x, y, -.147), (.06, .05, .034), BLEU)
box(p, (0, 0, .144), (.13, .13, .022), BLEU)              # socle boite a bornes
cyl(p, .014, 0, .148, .158, BLEU, 24, 'Z', (.10, 0, 0))   # bossage anneau de levage
cyl(p, .009, 0, -.153, -.147, BLEU, 6, 'Y', (.09, 0, -.10), smooth=False)  # bouchon de vidange
done(p); bevel(objs["Carcasse"])

# ------------------------------------------------------------------ 2) PLAQUE SIGNALETIQUE
p = make("Plaque_Signaletique", -1, (0, 0, 0), "Plaque signalétique",
         "Plaque signalétique : puissance, tensions (Δ 400 V / Y 690 V), courant, vitesse et cos φ. On la lit AVANT de choisir le couplage étoile ou triangle.",
         lp=(0, -.24, -.08))
box(p, (0, -.1515, 0), (.10, .003, .062), PLAQ)
box(p, (0, -.1531, .0255), (.098, .0004, .009), BLEU)
for x in (-.046, .046):
    for z in (-.027, .027):
        cyl(p, .0028, 0, -.1545, -.1525, ACIER, 10, 'Y', (x, 0, z))
done(p)

# ------------------------------------------------------------------ 3) STATOR
p = make("Stator", -1, (0, 0, 0), "Stator (tôles + bobinage)",
         "Stator : paquet de tôles avec 36 encoches. Dans chaque encoche : isolant, cuivre et cale. Les 3 bobinages décalés de 120° créent le champ magnétique tournant.",
         lp=(.20, -.24, .09))
NL, L0, L1, NS = 16, -.095, .095, 36
pitch = (L1 - L0) / NL
for i in range(NL):
    x0 = L0 + i * pitch; x1 = x0 + pitch - .0005
    cyl(p, .128, .108, x0, x1, TOLE, 72)                  # culasse
    for k in range(NS):
        a = TAU * k / NS
        radial(p, x0, x1, .0776, .1085, .0062, a, TOLE)   # dent
        radial(p, x0, x1, .0735, .0778, .0105, a, TOLE)   # bec de dent
for s in (-1, 1):
    xa, xb = sorted((s * .095, s * .099))
    cyl(p, .127, .100, xa, xb, ACIERN, 72)                # plaque de serrage
for k in range(NS):                                       # contenu des encoches
    a = TAU * k / NS + TAU / (2 * NS)
    radial(p, -.100, .100, .0792, .1078, .0085, a, NOMEX)
    radial(p, -.101, .101, .0802, .1068, .0070, a, CUIVRE)
    radial(p, -.097, .097, .0778, .0796, .0064, a, CALE)
SPAN = 8                                                  # chignons : vraies tetes de bobines
for s in (-1, 1):
    for k in range(NS):
        a0 = TAU * k / NS + TAU / (2 * NS); a1 = a0 + TAU * SPAN / NS
        lay = .0035 * (k % 2)
        pts = [(s * .090, .093 * math.cos(a0), .093 * math.sin(a0))]
        for j in range(15):
            u = j / 14; a = a0 + (a1 - a0) * u; bump = math.sin(math.pi * u)
            r = .093 + lay + .012 * bump
            pts.append((s * (.096 + .030 * bump ** 0.7), r * math.cos(a), r * math.sin(a)))
        pts.append((s * .090, .093 * math.cos(a1), .093 * math.sin(a1)))
        sweep(p, pts, .0042, CUIVRE, 6)
    for k in range(12):                                   # ligatures
        a = TAU * k / 12 + .1
        pts = [(s * (.112 + .019 * math.cos(t)), (.100 + .019 * math.sin(t)) * math.cos(a),
                (.100 + .019 * math.sin(t)) * math.sin(a)) for t in [TAU * i / 20 for i in range(20)]]
        sweep(p, pts, .0011, CORDE, 4, closed=True)
STUDS = [(x, y) for y in (-.018, .018) for x in (-.03, 0, .03)]   # U1 V1 W1 / W2 U2 V2
for idx, (xs, ys) in enumerate(STUDS):                    # 6 fils de sortie + cosses
    sg = 1 if ys > 0 else -1
    yw = ys * 2.2
    pts = [(.115, xs * .8 + ys * .5, .108), (.10, xs * .8 + ys * .6, .128), (.045, xs * .9 + ys * .8, .150),
           (xs, yw, .160), (xs, yw, .1785), (xs, ys + sg * .014, .1785)]
    ph = PHASE[idx % 3] if idx < 3 else PHASE[(idx + 1) % 3]
    sweep(p, pts, .0026, ph, 8)
    cyl(p, .0062, .0034, .1778, .1792, CUIVRE, 16, 'Z', (xs, ys, 0))
    cyl(p, .0025, .0, *sorted((ys + sg * .005, ys + sg * .014)), CUIVRE, 10, 'Y', (xs, 0, .1785))
    cyl(p, .0034, .0027, .163, .171, ISOL, 10, 'Z', (xs, yw, 0))          # repere de fil (manchon)
done(p)

# ------------------------------------------------------------------ 4) ROTOR
p = make("Rotor", 7, (.45, 0, 0), "Rotor à cage d'écureuil",
         "Rotor à cage : tôles + barres en aluminium inclinées, reliées par 2 anneaux de court-circuit. Le champ tournant y induit des courants : il tourne un peu moins vite que le champ (glissement).",
         lp=(.45, 0, .27), spin=1)
NL = 20; pitch = .19 / NL
for i in range(NL):
    cyl(p, .072, .026, -.095 + i * pitch, -.095 + (i + 1) * pitch - .0005, TOLE, 48)
for k in range(28):                                       # barres inclinees (encoches inclinees)
    ak = TAU * k / 28
    pts = [(-.095 + .19 * j / 6, .0698 * math.cos(ak + .17 * (j / 6 - .5)), .0698 * math.sin(ak + .17 * (j / 6 - .5))) for j in range(7)]
    sweep(p, pts, .0033, ALU, 4)
for s in (-1, 1):
    cyl(p, .072, .048, *sorted((s * .095, s * .113)), ALU, 48)
    xa, xb = sorted((s * .113, s * .125))
    for k in range(10):
        radial(p, xa, xb, .050, .070, .004, TAU * k / 10, ALU)      # ailettes
    for k in range(4):
        a = TAU * k / 4 + TAU / 20
        cyl(p, .0028, 0, xa, xb, ALU, 10, 'X', (0, .061 * math.cos(a), .061 * math.sin(a)))          # goujon d'equilibrage
        cyl(p, .0050, .0028, *sorted((s * .113, s * .1155)), ACIER, 12, 'X', (0, .061 * math.cos(a), .061 * math.sin(a)))  # masselotte
done(p)

# ------------------------------------------------------------------ 5) ARBRE
p = make("Arbre", 7, (.45, 0, 0), "Arbre",
         "Arbre en acier : il transmet le couple. Il porte le rotor, les roulements, le ventilateur et, en bout, la clavette d'accouplement.",
         lp=(.60, -.05, -.10), spin=1)
cyl(p, .019, 0, -.235, -.17, ACIER, 32)
cyl(p, .025, 0, -.17, .17, ACIER, 32)
cyl(p, .019, 0, .17, .275, ACIER, 32)
cyl(p, .017, 0, .275, .279, ACIER, 32)                    # chanfrein
cyl(p, .004, 0, .279, .2794, ACIERN, 12)                  # centre de pointe
cyl(p, .0039, 0, -.2394, -.235, ACIERN, 12)
box(p, (.225, 0, .0177), (.058, .0066, .0028), ACIERN)    # rainure de clavette
for x in (.1605, -.1605):
    cyl(p, .0252, .0, x - .0007, x + .0007, ACIERN, 32)   # gorges de circlip
cyl(p, .0192, 0, -.2222, -.2208, ACIERN, 32)
done(p)

p = make("Clavette", 8, (.45, 0, .06), "Clavette",
         "Clavette : petite pièce en acier qui bloque la poulie ou l'accouplement sur l'arbre pour transmettre le couple.",
         lp=(.675, 0, .37), spin=1)
box(p, (.225, 0, .0205), (.050, .0064, .0064), ACIER)
for x in (.200, .250):
    cyl(p, .0032, 0, .0173, .0237, ACIER, 12, 'Z', (x, 0, 0))
done(p)

# ------------------------------------------------------------------ 6) ROULEMENTS
def roulement(name, xc, step, off, nom, lp):
    p = make(name, step, off, nom,
             "Roulement à billes (bague extérieure, bague intérieure, 9 billes, cage rivetée) : il guide l'arbre en rotation avec très peu de frottement.",
             lp)
    w = .008
    cyl(p, .045, .0385, xc - w, xc + w, ACIER, 48)
    cyl(p, .032, .025, xc - w, xc + w, ACIER, 48)
    for e in (-1, 1):                                     # epaulements des chemins de roulement
        cyl(p, .0385, .0372, *sorted((xc + e * w, xc + e * (w - .002))), ACIER, 48)
        cyl(p, .0335, .032, *sorted((xc + e * w, xc + e * (w - .002))), ACIER, 48)
    for e in (-1, 1):                                     # cage en 2 demi-cages
        cyl(p, .0368, .0332, *sorted((xc + e * .0015, xc + e * .0035)), LAITON, 48)
    for k in range(9):
        a = TAU * k / 9
        sphere(p, (xc, .035 * math.cos(a), .035 * math.sin(a)), .0047, ACIER)
        b = a + TAU / 18
        cyl(p, .0011, 0, xc - .004, xc + .004, LAITON, 8, 'X', (0, .035 * math.cos(b), .035 * math.sin(b)))  # rivets
    return done(p)
roulement("Roulement_Avant", .15, 8, (.65, 0, 0), "Roulement avant", (.80, 0, .47))
roulement("Roulement_Arriere", -.15, 8, (-.30, 0, 0), "Roulement arrière", (-.45, 0, .37))

def circlip(name, xc, ri, ro, step, off, nom, lp, spin=1):
    p = make(name, step, off, nom,
             "Circlip (anneau élastique) : il se clipse dans une gorge de l'arbre et empêche le roulement ou le ventilateur de glisser. On le pose avec une pince à circlips.",
             lp, spin)
    t = .0012
    arc(p, ro, ri, xc - t / 2, xc + t / 2, R(105), R(435), ACIERN)
    for ang in (108, 72):
        radial(p, xc - t / 2, xc + t / 2, ro - .001, ro + .006, .0065, R(ang), ACIERN)
        a = R(ang); rr = ro + .003
        cyl(p, .0011, 0, xc - t, xc + t, ACIER, 10, 'X', (0, rr * math.cos(a), rr * math.sin(a)))
    return done(p)
circlip("Circlip_Avant", .1605, .0245, .029, 8, (.70, 0, 0), "Circlip avant", (.86, 0, .27))
circlip("Circlip_Arriere", -.1605, .0245, .029, 8, (-.37, 0, 0), "Circlip arrière", (-.53, 0, .27))
circlip("Circlip_Ventilateur", -.2215, .0187, .0225, 2, (-.66, 0, 0), "Circlip du ventilateur", (-.88, 0, .47))

p = make("Rondelle_Ondulee", 6, (-.42, 0, 0), "Rondelle ondulée",
         "Rondelle ondulée (rondelle de précharge) : elle pousse légèrement le roulement arrière pour supprimer le jeu et le bruit.",
         lp=(-.58, 0, .47))
wave(p, .0445, .0385, -.1612, .0005, .0007, 3, ACIER)
done(p)

p = make("Joint_Arbre", 4, (.755, 0, 0), "Joint d'arbre (V-ring)",
         "Joint d'arbre en caoutchouc : il empêche la poussière et l'eau d'entrer par le passage de l'arbre (indice IP55).",
         lp=(.93, 0, .37), spin=1)
cyl(p, .0335, .025, .1715, .1745, CAOUT, 40)
cyl(p, .0345, .030, .1745, .1765, CAOUT, 40)
done(p)

# ------------------------------------------------------------------ 7) FLASQUES
def flasque(name, s, step, off, nom, lp):
    p = make(name, step, off, nom,
             "Flasque (palier) en fonte : il ferme la carcasse, centre le rotor grâce à son emboîtement et porte le roulement. Fixé par 4 vis.",
             lp)
    X = lambda a, b: tuple(sorted((s * a, s * b)))
    cyl(p, .150, .058, *X(.13, .145), BLEU, 72)
    cyl(p, .128, .118, *X(.118, .13), BLEU, 72)           # emboitement (centrage)
    cyl(p, .060, .045, *X(.125, .166), BLEU, 48)          # logement de roulement
    cyl(p, .046, .027, *X(.166, .171), BLEU, 48)          # chapeau
    xa, xb = X(.145, .153)
    for k in range(6):
        radial(p, xa, xb, .06, .138, .008, TAU * k / 6 + math.pi / 6, BLEU)
    for k in range(4):                                     # bossages de vis
        a = TAU * k / 4 + math.pi / 4
        cyl(p, .011, 0, *X(.145, .150), BLEU, 20, 'X', (0, .141 * math.cos(a), .141 * math.sin(a)))
    for k in range(2):                                     # trous de purge
        a = R(250 + 40 * k)
        cyl(p, .004, 0, *X(.1449, .1452), ACIERN, 12, 'X', (0, .10 * math.cos(a), .10 * math.sin(a)))
    if s < 0:
        for ang in (90, 210, 330):                         # pattes de fixation du capot
            radial(p, -.156, -.144, .146, .1543, .014, R(ang), BLEU)
    ob = done(p); bevel(ob, .001)
flasque("Flasque_Avant", 1, 5, (.90, 0, 0), "Flasque avant", (1.04, 0, .47))
flasque("Flasque_Arriere", -1, 5, (-.56, 0, 0), "Flasque arrière", (-.70, 0, .37))

for s, nm, off, lp in ((1, "Avant", .87, (1.17, 0, .27)), (-1, "Arriere", -.66, (-.81, 0, .27))):
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        vis("Vis_Flasque_%s_%d" % (nm, k + 1), (s * .150, .141 * math.cos(a), .141 * math.sin(a)), (s, 0, 0),
            .030, .008, 4, (off, 0, 0), "Vis du flasque %s (M8)" % nm.lower().replace("arriere", "arrière"),
            "Vis H M8 + rondelle : elles serrent le flasque sur la carcasse. On les desserre en croix.",
            lp if k == 0 else None)

# ------------------------------------------------------------------ 8) VENTILATEUR
p = make("Ventilateur", 3, (-.77, 0, 0), "Ventilateur",
         "Ventilateur à pales radiales calé sur l'arbre : il souffle l'air le long des ailettes, dans les deux sens de rotation.",
         lp=(-.97, 0, .37), spin=1)
cyl(p, .032, .019, -.218, -.185, NOIR, 32)
cyl(p, .130, .032, -.218, -.2145, NOIR, 72)
cyl(p, .036, .032, -.185, -.183, NOIR, 32)
for k in range(10):
    radial(p, -.2145, -.188, .034, .130, .0042, TAU * k / 10, NOIR)
    radial(p, -.2145, -.205, .034, .085, .0030, TAU * k / 10 + TAU / 20, NOIR)   # nervures
done(p)

# ------------------------------------------------------------------ 9) CAPOT DE VENTILATEUR
p = make("Capot_Ventilateur", 1, (-.92, 0, 0), "Capot de ventilateur",
         "Capot grillagé en tôle : il protège les doigts du ventilateur et guide l'air. Interdit de faire tourner le moteur sans lui !",
         lp=(-1.12, 0, .27))
cyl(p, .158, .1545, -.268, -.135, BLEU, 72)
torus(p, .156, .004, -.268, BLEU, 72, 8)
torus(p, .1565, .0025, -.200, BLEU, 72, 6)                # nervure de rigidite
for i in range(8):
    torus(p, .03 + .016 * i, .0022, -.268, BLEU, 32, 5)
for k in range(8):
    radial(p, -.270, -.266, .02, .154, .005, TAU * k / 8, BLEU)
cyl(p, .024, 0, -.271, -.265, BLEU, 24)
done(p)
for k, ang in enumerate((90, 210, 330)):
    a = R(ang)
    vis("Vis_Capot_%d" % (k + 1), (-.150, .1585 * math.cos(a), .1585 * math.sin(a)), (0, math.cos(a), math.sin(a)),
        .012, .005, 0, (-.92, .06 * math.cos(a), .06 * math.sin(a)), "Vis du capot (M5)",
        "Vis à tête cylindrique M5 : elles fixent le capot sur le flasque arrière.", None, head='cyl', washer=False)

# ------------------------------------------------------------------ 10) BOITE A BORNES
p = make("Boite_a_Bornes", 6, (0, 0, .15), "Boîte à bornes",
         "Boîte à bornes : bornier isolant, 6 goujons (U1 V1 W1 / W2 U2 V2), barrettes en laiton (ici couplage TRIANGLE), câble d'alimentation et presse-étoupes. Toujours couper le courant avant d'ouvrir !",
         lp=(-.20, 0, .34))
z0, H, W, t = .155, .05, .13, .006
box(p, (0, 0, z0 + t / 2), (W, W, t), BLEU)
for sg in (-1, 1):
    box(p, (sg * (W / 2 - t / 2), 0, z0 + t + (H - t) / 2), (t, W, H - t), BLEU)
    box(p, (0, sg * (W / 2 - t / 2), z0 + t + (H - t) / 2), (W - 2 * t, t, H - t), BLEU)
    box(p, (sg * .070, 0, .206), (.010, .150, .002), BLEU)        # rebord (portee de joint)
    box(p, (0, sg * .070, .206), (.130, .010, .002), BLEU)
for x in (-.052, .052):                                           # vis de fixation au fond
    for y in (-.052, .052):
        cyl(p, .0045, 0, .161, .1645, ZINC, 6, 'Z', (x, y, 0), smooth=False)
box(p, (0, 0, .167), (.095, .065, .012), ISOL)                    # bornier
for x in (-.015, .015):
    box(p, (x, 0, .176), (.003, .060, .006), ISOL)                # cloisons isolantes
for (x, y) in STUDS:                                              # goujons + ecrous + rondelles
    cyl(p, .0026, 0, .173, .199, LAITON, 12, 'Z', (x, y, 0))
    p.M = Matrix.Translation((x, y, 0)); thread(p, .0028, .1735, .1985, .001, LAITON); p.M = None
    cyl(p, .0058, 0, .173, .1775, LAITON, 6, 'Z', (x, y, 0), smooth=False)     # ecrou de blocage
    cyl(p, .0060, .0031, .1792, .1806, LAITON, 16, 'Z', (x, y, 0))            # rondelle
    cyl(p, .0060, .0031, .1836, .1850, LAITON, 16, 'Z', (x, y, 0))            # rondelle
    cyl(p, .0058, .0028, .1850, .1898, LAITON, 6, 'Z', (x, y, 0), smooth=False)  # ecrou de serrage
for x in (-.03, 0, .03):                                          # barrettes : couplage triangle
    box(p, (x, 0, .1821), (.010, .048, .003), LAITON)
for i, x in enumerate((-.03, 0, .03)):                            # conducteurs du reseau L1 L2 L3
    pts = [(x * .6 - .012, .058, .183), (x * .8, .035, .196), (x, -.004, .1935), (x, -.018 + .014, .1912)]
    sweep(p, pts, .0026, PHASE[i], 8)
    cyl(p, .0062, .0034, .1904, .1918, CUIVRE, 16, 'Z', (x, -.018, 0))
for xg, plug in ((-.03, False), (.03, True)):                      # 2 presse-etoupes M25
    cyl(p, .013, .0, .065, .072, NOIR, 6, 'Y', (xg, 0, .183), smooth=False)
    cyl(p, .0105, .0, .072, .082, NOIR, 24, 'Y', (xg, 0, .183))
    cyl(p, .0115, .0, .082, .090, NOIR, 6 if plug else 24, 'Y', (xg, 0, .183), smooth=plug is False)
    if not plug:
        pts = [(xg, .055, .183), (xg, .092, .183), (xg, .125, .183), (xg, .150, .166), (xg, .162, .135), (xg, .166, .085)]
        sweep(p, pts, .0075, GAINE, 16)
cyl(p, .0022, 0, .161, .170, ZINC, 10, 'Z', (-.050, -.050, 0))    # borne de terre
cyl(p, .0050, .0024, .161, .1625, ZINC, 16, 'Z', (-.050, -.050, 0))
cyl(p, .0045, 0, .1625, .1655, ZINC, 6, 'Z', (-.050, -.050, 0), smooth=False)
sweep(p, [(-.050, -.044, .1615), (-.050, -.030, .1635), (-.035, -.030, .170), (-.030, .050, .183)], .0022, FIL_T, 8)
done(p)

p = make("Joint_Couvercle", 2, (0, 0, .27), "Joint de couvercle",
         "Joint en caoutchouc : il rend la boîte étanche à l'eau et à la poussière.",
         lp=(.20, 0, .48))
for sg in (-1, 1):
    box(p, (sg * .068, 0, .208), (.006, .142, .002), CAOUT)
    box(p, (0, sg * .068, .208), (.130, .006, .002), CAOUT)
done(p)

p = make("Couvercle_Bornes", 1, (0, 0, .36), "Couvercle de la boîte",
         "Couvercle de la boîte à bornes, fixé par 4 vis CHC.",
         lp=(-.20, 0, .58))
box(p, (0, 0, .2145), (.154, .154, .011), BLEU)
box(p, (0, 0, .222), (.118, .118, .004), BLEU)
for sg in (-1, 1):
    box(p, (sg * .0762, 0, .2055), (.0016, .154, .007), BLEU)
    box(p, (0, sg * .0762, .2055), (.1508, .0016, .007), BLEU)
done(p)
for k, (x, y) in enumerate(((-.069, -.069), (.069, -.069), (.069, .069), (-.069, .069))):
    vis("Vis_Couvercle_%d" % (k + 1), (x, y, .220), (0, 0, 1), .018, .005, 0, (0, 0, .46),
        "Vis du couvercle (M5)", "Vis CHC M5 (clé Allen) : elles ferment la boîte à bornes.",
        (.20, 0, .68) if k == 0 else None, head='chc')

# ------------------------------------------------------------------ 11) ANNEAU DE LEVAGE
p = make("Anneau_Levage", 6, (0, 0, .25), "Anneau de levage",
         "Anneau de levage : on y accroche l'élingue pour soulever le moteur. Ne jamais soulever par l'arbre ou le capot !",
         lp=(.22, 0, .38))
cyl(p, .012, .0, .158, .164, ACIER, 24, 'Z', (.10, 0, 0))
p.M = Matrix.Translation((.10, 0, .182)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
torus(p, .0135, .0042, 0, ACIER, 32, 10)
p.M = Matrix.Translation((.10, 0, 0))
cyl(p, .0042, 0, .138, .158, ACIER, 12, 'Z')
thread(p, .0047, .139, .157, .0015, ACIER)
p.M = None
done(p)

# ------------------------------------------------------------------ TEXTE GRAVE SUR LA PLAQUE
try:
    cu = bpy.data.curves.new("Plaque_Texte_txt", 'FONT')
    cu.body = ("MOTEUR ASYNCHRONE TRIPHASÉ   IEC 60034\n"
               "Type 132M-4   N° INDUCTA-2026   IE3\n"
               "4 kW   50 Hz   IP55   Cl. F   S1\n"
               "Δ 400 V  8,2 A   |   Y 690 V  4,7 A\n"
               "1440 tr/min    cos φ 0,82    36 kg\n"
               "ENS Fès - Projet INDUCTA")
    cu.size, cu.align_x, cu.align_y, cu.space_line = .0045, 'CENTER', 'CENTER', 1.15
    tob = bpy.data.objects.new("tmp_txt", cu); sc.collection.objects.link(tob)
    dg = bpy.context.evaluated_depsgraph_get()
    tme = bpy.data.meshes.new_from_object(tob.evaluated_get(dg))
    bpy.data.objects.remove(tob, do_unlink=True)
    tme.transform(Matrix.Translation((0, -.1532, -.004)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    tme.materials.append(ENCRE)
    tx = bpy.data.objects.new("Plaque_Texte", tme); COL.objects.link(tx)
    tx.parent = objs["Plaque_Signaletique"]
except Exception as ex:
    print("Texte de plaque non cree :", ex)

# ============================================================ ANIMATION : DEMONTAGE / REMONTAGE
STEP_F, MOVE_F, START, HOLD = 18, 24, 20, 260
nsteps = max(d["step"] for d in META.values()) + 1
for name, ob in objs.items():
    d = META[name]
    if d["step"] < 0:
        continue
    off = Vector(d["off"]); k = d["step"]
    f_out = START + k * STEP_F
    f_in = HOLD + (nsteps - 1 - k) * STEP_F
    for f, loc in ((1, Vector()), (f_out, Vector()), (f_out + MOVE_F, off), (f_in, off), (f_in + MOVE_F, Vector())):
        ob.location = loc
        ob.keyframe_insert("location", frame=f)
F_END = HOLD + nsteps * STEP_F + MOVE_F + 10
sc.frame_start, sc.frame_end = 1, F_END
sc.render.fps = 30
sc.frame_set(1)

# ============================================================ STUDIO (non exporte)
cam_data = bpy.data.cameras.new("Camera"); cam_data.lens = 38
cam = bpy.data.objects.new("Camera", cam_data); COL_STUDIO.objects.link(cam)
cam.location = (0.15, -3.1, 1.15)
cam.rotation_euler = (Vector((0, 0, 0.12)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam
for nm, loc, en in (("Lumiere_Cle", (1.2, -1.8, 1.8), 450), ("Lumiere_Contre", (-1.8, 1.2, 1.4), 200), ("Lumiere_Dessus", (0, 0, 2.5), 250)):
    ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = en
    try: ld.size = 1.5
    except Exception: pass
    lo = bpy.data.objects.new(nm, ld); lo.location = loc
    lo.rotation_euler = (Vector() - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    COL_STUDIO.objects.link(lo)
sp = Part("Sol"); box(sp, (0, 0, -.185), (6, 6, .01), SOL)
sme = bpy.data.meshes.new("Sol_geo"); sme.from_pydata(sp.v, [], sp.f); sme.materials.append(SOL)
sol = bpy.data.objects.new("Sol", sme); COL_STUDIO.objects.link(sol)
try:
    w = sc.world or bpy.data.worlds.new("World"); sc.world = w
    w.color = (0.10, 0.11, 0.12)
    bg = w.node_tree.nodes.get("Background") if w.node_tree else None
    if bg: bg.inputs[0].default_value = (0.10, 0.11, 0.12, 1)
except Exception:
    pass
for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = e; break
    except Exception:
        pass

# Etiquettes pour la video (visibles quand le moteur est eclate)
f_show, f_hide = START + (nsteps - 1) * STEP_F + MOVE_F + 4, HOLD - 4
for name, d in META.items():
    if not d["lp"]:
        continue
    cu = bpy.data.curves.new("Lab_" + name, 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y = d["nom"], .026, 'CENTER', 'CENTER'
    lo = bpy.data.objects.new("Etiquette_" + name, cu); COL_LAB.objects.link(lo)
    lo.data.materials.append(TXT)
    lo.location = Vector(d["lp"])
    c = lo.constraints.new('TRACK_TO'); c.target = cam; c.track_axis = 'TRACK_Z'; c.up_axis = 'UP_Y'
    for f, hide in ((1, True), (f_show - 1, True), (f_show, False), (f_hide, False), (f_hide + 1, True)):
        lo.hide_render = hide; lo.hide_viewport = hide
        lo.keyframe_insert("hide_render", frame=f); lo.keyframe_insert("hide_viewport", frame=f)
sc.frame_set(1)

# ============================================================ EXPORT GLB (leger + HD)
os.makedirs(OUT_DIR, exist_ok=True)
vl = bpy.context.view_layer
for o in vl.objects:
    o.select_set(False)
for o in COL.objects:
    o.select_set(True)
common = dict(export_format='GLB', use_selection=True, export_animations=False,
              export_cameras=False, export_lights=False, export_yup=True, export_extras=True)
msgs = []
for path, apply in ((GLB_LITE, False), (GLB_HD, True)):
    try:
        extra = dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7) if path == GLB_LITE else {}
        bpy.ops.export_scene.gltf(filepath=path, export_apply=apply, **common, **extra)
        msgs.append("OK  " + path)
    except Exception as ex:
        msgs.append("ERREUR export %s : %s" % (path, ex))

nv = sum(len(o.data.vertices) for o in COL.objects if o.type == 'MESH')
print("=" * 70)
print("INDUCTA moteur detaille : %d pieces, %d sommets (version legere)" % (len(objs), nv))
for m_ in msgs:
    print(m_)
print("Animation demontage/remontage : Espace dans le viewport (frames 1-%d)" % F_END)
print("=" * 70)
