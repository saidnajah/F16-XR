# -*- coding: utf-8 -*-
"""Dessins 2D pédagogiques INDUCTA (SVG). Coupes calculées sur le modèle 3D + schémas de cours."""
import json, math, html
S = json.load(open('sections.json'))
OUT = '../dessins/'
W, H = 1200, 800
INK = '#1d232b'; PAPER = '#fbf8f1'; BLUE = '#1f5d99'
PH = {'U': '#c0392b', 'V': '#2e8b57', 'W': '#2c5fb8'}
FONT = "DejaVu Sans, Arial, sans-serif"

def esc(t): return html.escape(t, quote=True)

def defs():
    d = ['<defs>']
    for i, (ang, gap, col) in enumerate([(45, 7, INK), (-45, 7, INK), (45, 4, INK), (-45, 11, INK), (0, 6, INK), (90, 6, INK)]):
        d.append(f'<pattern id="h{i}" patternUnits="userSpaceOnUse" width="{gap}" height="{gap}" patternTransform="rotate({ang})">'
                 f'<rect width="{gap}" height="{gap}" fill="{PAPER}"/><line x1="0" y1="0" x2="0" y2="{gap}" stroke="{col}" stroke-width="0.9"/></pattern>')
    d.append('</defs>')
    return ''.join(d)

def page(num, titre, sous_titre, corps, source, statut='PROVISOIRE — à valider par Pr. Najah'):
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{FONT}">', defs(),
         f'<rect width="{W}" height="{H}" fill="{PAPER}"/>',
         f'<rect x="14" y="14" width="{W-28}" height="{H-28}" fill="none" stroke="{INK}" stroke-width="2.5"/>',
         f'<text x="40" y="66" font-size="34" font-weight="bold" fill="{INK}">{esc(num)} — {esc(titre)}</text>',
         f'<text x="40" y="100" font-size="22" fill="#55606b">{esc(sous_titre)}</text>',
         f'<line x1="14" y1="118" x2="{W-14}" y2="118" stroke="{INK}" stroke-width="1.5"/>',
         corps,
         # cartouche
         f'<rect x="14" y="{H-84}" width="{W-28}" height="70" fill="#f1ece0" stroke="{INK}" stroke-width="1.5"/>',
         f'<line x1="720" y1="{H-84}" x2="720" y2="{H-14}" stroke="{INK}" stroke-width="1"/>',
         f'<text x="30" y="{H-56}" font-size="16" fill="{INK}"><tspan font-weight="bold">INDUCTA</tspan> · Phase « Comprendre » · Moteur asynchrone triphasé à cage</text>',
         f'<text x="30" y="{H-30}" font-size="13.5" fill="#55606b">{esc(source)}</text>',
         f'<text x="736" y="{H-56}" font-size="16" fill="#b03a2e" font-weight="bold">{esc(statut)}</text>',
         f'<text x="736" y="{H-30}" font-size="13" fill="#55606b">Schéma pédagogique · non à l\'échelle · aucune cote inventée</text>',
         '</svg>']
    return '\n'.join(s)

def bounds(objs):
    xs, ys = [], []
    for o in objs:
        for L in o['loops']:
            for u, v in L: xs.append(u); ys.append(v)
    return min(xs), max(xs), min(ys), max(ys)

def vue_coupe(objs, box, legende, axe=None, remplir=True, styles=None, epais=1.4, zoom=1.0):
    """box=(x,y,w,h). axe: 'h' (axe horizontal v=0), 'c' (centre croix)."""
    x0, y0, bw, bh = box
    u0, u1, v0, v1 = bounds(objs)
    if axe == 'c':
        m = max(abs(u0), abs(u1), abs(v0), abs(v1)); u0, u1, v0, v1 = -m, m, -m, m
    if axe == 'h':
        m = max(abs(v0), abs(v1)); v0, v1 = -m, m
    sc = min((bw - 40) / max(u1 - u0, 1e-6), (bh - 70) / max(v1 - v0, 1e-6)) * zoom
    cx = x0 + bw / 2 - sc * (u0 + u1) / 2; cy = y0 + (bh - 40) / 2 + sc * (v0 + v1) / 2
    P = lambda u, v: (cx + sc * u, cy - sc * v)
    out = [f'<g>']
    for i, o in enumerate(objs):
        st = (styles or {}).get(o['nom'], {})
        fill = st.get('fill', f'url(#h{i % 4})' if remplir else 'none')
        dpath, opath = [], []
        for L, cl in zip(o['loops'], o['closed']):
            pts = [P(u, v) for u, v in L]
            seg = 'M' + ' L'.join(f'{a:.1f},{b:.1f}' for a, b in pts)
            (dpath if cl else opath).append(seg + (' Z' if cl else ''))
        if dpath:
            out.append(f'<path d="{" ".join(dpath)}" fill="{fill}" fill-rule="evenodd" stroke="{st.get("stroke", INK)}" stroke-width="{st.get("w", epais)}" stroke-linejoin="round"/>')
        if opath:
            out.append(f'<path d="{" ".join(opath)}" fill="none" stroke="{st.get("stroke", INK)}" stroke-width="{st.get("w", epais)}"/>')
    if axe == 'h':
        a, b = P(u0, 0); c, _ = P(u1, 0)
        out.append(f'<line x1="{a-25:.1f}" y1="{b:.1f}" x2="{c+25:.1f}" y2="{b:.1f}" stroke="{BLUE}" stroke-width="1.2" stroke-dasharray="22 5 3 5"/>')
    if axe == 'c':
        a, b = P(0, 0); r = sc * max(u1, v1) + 22
        out.append(f'<line x1="{a-r:.1f}" y1="{b:.1f}" x2="{a+r:.1f}" y2="{b:.1f}" stroke="{BLUE}" stroke-width="1.2" stroke-dasharray="22 5 3 5"/>')
        out.append(f'<line x1="{a:.1f}" y1="{b-r:.1f}" x2="{a:.1f}" y2="{b+r:.1f}" stroke="{BLUE}" stroke-width="1.2" stroke-dasharray="22 5 3 5"/>')
    out.append(f'<text x="{x0 + bw/2:.0f}" y="{y0 + bh - 8:.0f}" font-size="20" text-anchor="middle" fill="{INK}" font-style="italic">{esc(legende)}</text>')
    out.append('</g>')
    return '\n'.join(out), P, sc

ZONE = (40, 132, 1120, 570)          # x, y, w, h utile
def deux(a, b, la, lb, axa=None, axb=None, ra=0.5, **kw):
    x, y, w, h = ZONE
    wa = w * ra
    s1, _, _ = vue_coupe(a, (x, y, wa, h), la, axa, **kw)
    s2, _, _ = vue_coupe(b, (x + wa, y, w - wa, h), lb, axb, **kw)
    return s1 + '\n' + s2 + f'\n<line x1="{x+wa:.0f}" y1="{y+10}" x2="{x+wa:.0f}" y2="{y+h-10}" stroke="#c9c1ae" stroke-width="1"/>'

SRC = 'Source : coupes calculées sur le modèle 3D INDUCTA (IEC 132M, 4 kW)'
SRC_C = 'Source : schéma de cours (lycée technique / BTS) dessiné pour INDUCTA'
D = {}
def save(fid, svg): open(OUT + fid + '.svg', 'w', encoding='utf-8').write(svg); D[fid] = True

# --- pièces mécaniques : coupes calculées ------------------------------------
LONG, TR, DES = 'Coupe longitudinale A–A (plan de l\'axe)', 'Coupe transversale B–B', 'Vue de dessus en coupe C–C'
save('P01', page('01', 'Clavette', 'Clavette parallèle — vue longitudinale et section', deux(S['P01']['long'], S['P01']['trans'], 'Vue longitudinale (coupe A–A)', 'Section B–B', ra=0.6), SRC))
save('P02', page('02', 'Flasque avant', 'Flasque côté accouplement : logement du roulement, nervures', deux(S['P02']['long'], S['P02']['trans'], LONG, TR, 'h', 'c'), SRC))
save('P03', page('03', 'Roulement avant (6308-2RS)', 'Roulement à une rangée de billes : bagues, billes, cage, joints', deux(S['P03']['long'], S['P03']['trans'], LONG + ' (demi-coupe)', TR + ' (billes)', 'h', 'c'), SRC))
save('P04', page('04', 'Arbre moteur', 'Arbre épaulé, portées de roulements, rainure de clavette', deux(S['P04']['long'], S['P04']['trans'], 'Vue en coupe longitudinale', 'Section au droit de la clavette', 'h', 'c', ra=0.7), SRC))
save('P05', page('05', 'Circuit magnétique du rotor', 'Paquet de tôles avec encoches (remplies par les barres de la cage)', deux(S['P05']['trans'], S['P05']['long'], TR + ' (encoches + barres)', LONG + ' (tôles + cage)', 'c', 'h'), SRC))
save('P08', page('08', 'Circuit magnétique du stator', 'Paquet de tôles : 36 encoches qui reçoivent le bobinage', deux(S['P08']['trans'], S['P08']['long'], TR + ' (36 encoches)', LONG, 'c', 'h'), SRC))
save('P10', page('10', 'Carcasse', 'Carcasse à ailettes de refroidissement, pattes de fixation (forme B3)', deux(S['P10']['trans'], S['P10']['long'], TR + ' (ailettes, pattes)', LONG, 'c', 'h'), SRC))
save('P11', page('11', 'Roulement arrière (6208-2RS)', 'Roulement à une rangée de billes, côté ventilateur', deux(S['P11']['long'], S['P11']['trans'], LONG + ' (demi-coupe)', TR + ' (billes)', 'h', 'c'), SRC))
save('P12', page('12', 'Flasque arrière', 'Flasque côté ventilateur : logement du roulement arrière', deux(S['P12']['long'], S['P12']['trans'], LONG, TR, 'h', 'c'), SRC))
save('P13', page('13', 'Ventilateur', 'Ventilateur radial monté en bout d\'arbre, côté opposé à l\'accouplement', deux(S['P13']['trans'], S['P13']['long'], 'Vue de face en coupe (pales)', LONG, 'c', 'h'), SRC))
save('P14', page('14', 'Capot du ventilateur', 'Capot en tôle perforée : protège les doigts et guide l\'air', deux(S['P14']['long'], S['P14']['trans'], LONG, 'Vue de face (grille d\'aspiration)', 'h', 'c'), SRC))
save('P15', page('15', 'Boîte à bornes', 'Boîte, joints et couvercle — protège les connexions électriques', deux(S['P15']['trans'], S['P15']['dessus'], 'Coupe transversale (boîte + couvercle)', 'Vue de dessus en coupe'), SRC))

# --- schémas de cours ---------------------------------------------------------
def T(x, y, t, s=20, a='middle', c=INK, b=False, it=False):
    return f'<text xml:space="preserve" x="{x}" y="{y}" font-size="{s}" text-anchor="{a}" fill="{c}"{" font-weight=\"bold\"" if b else ""}{" font-style=\"italic\"" if it else ""}>{esc(t)}</text>'

def cage(cx, cy, L=360, R=95, n=14, ry=34):
    """Cage d'écureuil en perspective (axe horizontal)."""
    s = []
    xl, xr = cx - L / 2, cx + L / 2
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        y = cy - R * math.cos(a); z = math.sin(a)
        pts.append((y, z))
    for (y, z) in pts:   # barres arrière en pointillés
        if z < 0: s.append(f'<line x1="{xl+ry*z:.1f}" y1="{y:.1f}" x2="{xr+ry*z:.1f}" y2="{y:.1f}" stroke="#7a8590" stroke-width="5" stroke-dasharray="7 6"/>')
    for x in (xl, xr):
        s.append(f'<ellipse cx="{x}" cy="{cy}" rx="{ry}" ry="{R}" fill="none" stroke="#8c7a3c" stroke-width="16" opacity="0.9"/>')
        s.append(f'<ellipse cx="{x}" cy="{cy}" rx="{ry}" ry="{R}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
    for (y, z) in pts:
        if z >= 0: s.append(f'<line x1="{xl+ry*z:.1f}" y1="{y:.1f}" x2="{xr+ry*z:.1f}" y2="{y:.1f}" stroke="#b9a35a" stroke-width="9"/><line x1="{xl+ry*z:.1f}" y1="{y:.1f}" x2="{xr+ry*z:.1f}" y2="{y:.1f}" stroke="{INK}" stroke-width="1"/>')
    return '\n'.join(s)

def p06():
    x, y, w, h = ZONE
    s, P, sc = vue_coupe(S['P06']['trans'], (x + 600, y, 520, h), 'Coupe transversale du rotor (28 barres)', 'c',
                         styles={'Barres rotoriques': {'fill': '#b9a35a'}})
    c = cage(330, 380)
    c += T(330, 560, 'Barres (aluminium injecté)', 20, b=True) + T(330, 588, 'reliées aux deux anneaux → « cage d\'écureuil »', 18)
    c += T(330, 205, 'Le rotor sans les tôles :', 20, it=True)
    return page('06', 'Barres rotoriques', 'Barres conductrices logées dans les encoches du rotor', c + s, 'Source : coupe du modèle 3D INDUCTA + schéma de cours')
save('P06', p06())

def p07():
    x, y, w, h = ZONE
    s, P, sc = vue_coupe(S['P07']['long'], (x + 560, y, 560, h), 'Coupe longitudinale du rotor', 'h',
                         styles={'Anneaux de court-circuit': {'fill': '#b9a35a'}, 'Barres rotoriques': {'fill': '#d8c88f'}})
    c = cage(320, 360, L=330)
    c += f'<circle cx="155" cy="360" r="128" fill="none" stroke="#b03a2e" stroke-width="2.5" stroke-dasharray="8 5"/>'
    c += f'<circle cx="485" cy="360" r="128" fill="none" stroke="#b03a2e" stroke-width="2.5" stroke-dasharray="8 5"/>'
    c += T(320, 560, 'Anneaux de court-circuit (cerclés en rouge)', 20, b=True) + T(320, 588, 'ils ferment le circuit des barres aux deux bouts', 18)
    return page('07', 'Anneaux de court-circuit', 'Ils relient toutes les barres → circuit électrique fermé', c + s, 'Source : coupe du modèle 3D INDUCTA + schéma de cours')
save('P07', p07())

def bobine(x, y, nom, col, a=0):
    s = [f'<g transform="rotate({a} {x} {y})">']
    for k in range(5):
        s.append(f'<ellipse cx="{x - 40 + 20*k}" cy="{y}" rx="12" ry="34" fill="none" stroke="{col}" stroke-width="4"/>')
    s.append(f'<line x1="{x-110}" y1="{y}" x2="{x-52}" y2="{y}" stroke="{col}" stroke-width="3"/><line x1="{x+52}" y1="{y}" x2="{x+110}" y2="{y}" stroke="{col}" stroke-width="3"/>')
    s.append('</g>')
    return ''.join(s)

def p09():
    x, y, w, h = ZONE
    st = {o['nom']: {'fill': '#e6e1d4'} for o in S['P09']['trans']}
    st['Conducteurs en encoche'] = {'fill': '#c87533', 'w': 0.6}
    st['Stator – paquet de tôles'] = {'fill': 'url(#h2)'}
    s, P, sc = vue_coupe(S['P09']['trans'], (x + 600, y, 520, h), 'Coupe : conducteurs en cuivre dans les encoches', 'c', styles=st, epais=0.8)
    c = []
    cx, cy, R = 320, 400, 150
    for i, (ph, col) in enumerate(PH.items()):
        a = -90 + 120 * i
        r = math.radians(a)
        bx, by = cx + R * math.cos(r), cy + R * math.sin(r)
        c.append(bobine(bx, by, ph, col, a + 90))
        lx, ly = cx + (R + 120) * math.cos(r), cy + (R + 120) * math.sin(r)
        c.append(T(lx, ly + 8, f'{ph}1 — {ph}2', 22, c=col, b=True))
    c.append(T(cx, cy - 6, 'Champ', 20, it=True) + T(cx, cy + 20, 'tournant', 20, it=True))
    c.append(f'<path d="M{cx+60},{cy-60} A85,85 0 0 1 {cx+60},{cy+60}" fill="none" stroke="{BLUE}" stroke-width="3" marker-end="url(#fl)"/>')
    c.append(T(cx, 668, '3 enroulements décalés de 120° alimentés en triphasé', 19, b=True))
    return page('09', 'Bobinage statorique', 'Trois enroulements (U, V, W) → champ magnétique tournant',
                '<defs><marker id="fl" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="' + BLUE + '"/></marker></defs>' + ''.join(c) + s,
                'Source : schéma de cours + coupe du modèle 3D INDUCTA')
save('P09', p09())

def borne(x, y, nom, r=30, fill='#e8d9a8'):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{INK}" stroke-width="2"/><circle cx="{x}" cy="{y}" r="9" fill="{INK}"/>' + T(x, y - r - 12, nom, 22, b=True)

def plaque_bornes(x0, y0, dx=150, dy=170):
    """x0,y0 = borne W2 (en haut à gauche). Ligne haute W2 U2 V2, ligne basse U1 V1 W1."""
    s = [f'<rect x="{x0-70}" y="{y0-95}" width="{2*dx+140}" height="{dy+170}" rx="14" fill="#2b2f35" opacity="0.08" stroke="{INK}" stroke-width="1.5"/>']
    haut = [('W2', 'W'), ('U2', 'U'), ('V2', 'V')]; bas = [('U1', 'U'), ('V1', 'V'), ('W1', 'W')]
    pos = {}
    for i, (n, p) in enumerate(haut): pos[n] = (x0 + i * dx, y0)
    for i, (n, p) in enumerate(bas): pos[n] = (x0 + i * dx, y0 + dy)
    return s, pos

def p16():
    x, y, w, h = ZONE
    s, P, sc = vue_coupe(S['P16']['dessus'], (x + 640, y, 480, h), 'Coupe horizontale du modèle 3D', None,
                         styles={'Goujons de bornes en laiton (6)': {'fill': '#c9a24a'}})
    fond, pos = plaque_bornes(170, 260)
    c = fond
    # enroulements (sous la plaque) : U1→U2 etc. reliés en diagonale (repérage normalisé)
    for ph in 'UVW':
        (a, b), (cx2, cy2) = pos[ph + '1'], pos[ph + '2']
        c.append(f'<path d="M{a},{b} L{cx2},{cy2}" stroke="{PH[ph]}" stroke-width="5" stroke-dasharray="12 7" opacity="0.85"/>')
    for n, (a, b) in pos.items(): c.append(borne(a, b, n))
    c.append(T(320, 560, 'Pointillés : enroulement de chaque phase (U, V, W)', 18, it=True))
    c.append(T(320, 590, 'Rangée du haut décalée (W2 U2 V2) → couplage par barrettes', 18, it=True))
    return page('16', 'Plaque à bornes', 'Les 6 bornes : début (1) et fin (2) de chaque enroulement', ''.join(c) + s, 'Source : schéma de cours + coupe du modèle 3D INDUCTA')
save('P16', p16())

def p17():
    c = []
    for k, (titre, typ) in enumerate([('Couplage ÉTOILE (Y)', 'Y'), ('Couplage TRIANGLE (Δ)', 'D')]):
        ox = 110 + k * 560
        fond, pos = plaque_bornes(ox + 70, 300, dx=140, dy=160)
        c += fond
        for ph in 'UVW':
            (a, b), (cx2, cy2) = pos[ph + '1'], pos[ph + '2']
            c.append(f'<path d="M{a},{b} L{cx2},{cy2}" stroke="{PH[ph]}" stroke-width="4" stroke-dasharray="10 7" opacity="0.6"/>')
        if typ == 'Y':
            (a, b), (e, f) = pos['W2'], pos['V2']
            c.append(f'<rect x="{a-12}" y="{b-14}" width="{e-a+24}" height="28" rx="10" fill="#c9a24a" stroke="{INK}" stroke-width="2"/>')
        else:
            for t, d in (('W2', 'U1'), ('U2', 'V1'), ('V2', 'W1')):
                (a, b), (e, f) = pos[t], pos[d]
                c.append(f'<rect x="{a-13}" y="{b-10}" width="26" height="{f-b+20}" rx="10" fill="#c9a24a" stroke="{INK}" stroke-width="2"/>')
        for n, (a, b) in pos.items(): c.append(borne(a, b, n, r=26))
        for i, L in enumerate(('L1', 'L2', 'L3')):
            a, b = pos[('U1', 'V1', 'W1')[i]]
            c.append(f'<line x1="{a}" y1="{b+26}" x2="{a}" y2="{b+110}" stroke="{INK}" stroke-width="3"/>' + T(a, b + 135, L, 22, b=True))
        c.append(T(ox + 210, 200, titre, 26, b=True))
    c.append(T(600, 655, 'Barrettes en laiton (jaune). Le couplage dépend de la tension du réseau et de la plaque signalétique.', 18, it=True))
    c.append(T(600, 682, 'Exemple du modèle 3D : plaque Δ 400 V / Y 690 V → sur un réseau 400 V, couplage TRIANGLE.', 18, it=True))
    return page('17', 'Barrettes de couplage', 'Positions des barrettes pour les couplages étoile et triangle', ''.join(c), SRC_C)
save('P17', p17())

def p18():
    c = [f'<rect x="110" y="150" width="700" height="440" rx="18" fill="#dfe3e6" stroke="{INK}" stroke-width="2.5"/>']
    for (a, b) in ((140, 180), (780, 180), (140, 560), (780, 560)):
        c.append(f'<circle cx="{a}" cy="{b}" r="9" fill="#9aa3ab" stroke="{INK}"/>')
    L = [(600, 215, 'MOTEUR ASYNCHRONE TRIPHASÉ  ·  Mot. 3~  ·  IEC 60034-1', 17, True),
         (600, 262, 'Type IA 132 M4        N° 2611-0132        45 kg', 22, False),
         (600, 318, '4 kW      S1      IP55      Cl. F      IC 411', 26, True),
         (600, 376, 'Δ 400 V   8,2 A        Y 690 V   4,7 A', 30, True),
         (600, 430, '50 Hz        1440 tr/min        cos φ 0,82', 26, False),
         (600, 484, 'Roul. AV 6308-2RS        AR 6208-2RS', 20, False),
         (600, 530, 'T.amb 40 °C        Alt. 1000 m', 20, False)]
    for (a, b, t, s, bb) in L: c.append(T(a - 140, b, t, s, b=bb))
    notes = [(820, 318, '← puissance UTILE (mécanique)'), (820, 376, '← tension / courant selon le couplage'),
             (820, 430, '← vitesse < 1500 tr/min (glissement)')]
    for (a, b, t) in notes: c.append(T(a, b - 6, t, 16, a='start', c='#b03a2e', b=True))
    c.append(T(600, 640, 'Reproduction de la plaque gravée sur le modèle 3D INDUCTA (valeurs typiques d\'un moteur 4 kW, à vérifier).', 17, it=True))
    return page('18', 'Plaque signalétique', 'Lecture des caractéristiques nominales', ''.join(c), 'Source : plaque du modèle 3D INDUCTA (pas une plaque constructeur réelle)')
save('P18', p18())

def entrefer():
    x, y, w, h = ZONE
    st = {'Stator – paquet de tôles': {'fill': 'url(#h0)'}, 'Rotor – paquet de tôles': {'fill': 'url(#h1)'}, 'Barres rotoriques': {'fill': '#b9a35a'}}
    s, P, sc = vue_coupe(S['E']['trans'], (x, y, 560, h), 'Coupe transversale stator + rotor', 'c', styles=st, epais=1.0)
    cx, cy = P(0, 0); rr = 0.0676 * sc
    s += f'<circle cx="{cx:.1f}" cy="{cy - rr:.1f}" r="34" fill="none" stroke="#b03a2e" stroke-width="3"/>'
    s += f'<line x1="{cx+30:.1f}" y1="{cy-rr-18:.1f}" x2="700" y2="250" stroke="#b03a2e" stroke-width="2"/>'
    z = ['<g>', f'<circle cx="860" cy="390" r="230" fill="{PAPER}" stroke="#b03a2e" stroke-width="3"/>',
         '<clipPath id="zc"><circle cx="860" cy="390" r="228"/></clipPath><g clip-path="url(#zc)">',
         f'<rect x="600" y="140" width="520" height="210" fill="url(#h0)" stroke="{INK}" stroke-width="2"/>',
         f'<rect x="600" y="390" width="520" height="260" fill="url(#h1)" stroke="{INK}" stroke-width="2"/>',
         f'<rect x="600" y="350" width="520" height="40" fill="#dff1fb"/>', '</g>',
         T(860, 260, 'STATOR (fixe)', 24, b=True), T(860, 470, 'ROTOR (tourne)', 24, b=True),
         T(860, 378, 'ENTREFER (air)', 22, c=BLUE, b=True),
         T(860, 650, 'Dans le modèle 3D : rayon rotor 67,6 mm, alésage stator 68,0 mm', 17),
         T(860, 676, '→ entrefer ≈ 0,4 mm (agrandi ici pour être visible)', 17, it=True), '</g>']
    return page('E', 'Entrefer', 'Le petit espace d\'air entre le stator et le rotor', s + ''.join(z), 'Source : rayons mesurés sur le modèle 3D INDUCTA + schéma explicatif')
save('E', entrefer())
print(sorted(D))

# conversion PNG (textures pour la VR) — nécessite rsvg-convert (librsvg)
import subprocess, shutil
if shutil.which('rsvg-convert'):
    for fid in D:
        subprocess.run(['rsvg-convert', '-w', '1200', '-h', '800', OUT + fid + '.svg', '-o', OUT + fid + '.png'], check=True)
else:
    print('rsvg-convert absent : convertir les SVG en PNG 1200 × 800 avec un autre outil (Inkscape…)')
