/* INDUCTA — animations pédagogiques dessinées sur canvas (1200 × 800).
   Elles restent explicatives (pas de TP). Chaque fonction dessine l'image au temps t (secondes). */
(function () {
  const PAPIER = '#fbf8f1', ENCRE = '#1d232b', BLEU = '#1f5d99', ROUGE = '#b03a2e';
  const PH = ['#c0392b', '#2e8b57', '#2c5fb8'], NOMS = ['U', 'V', 'W'];

  function cadre(g, w, h, titre, sous) {
    g.fillStyle = PAPIER; g.fillRect(0, 0, w, h);
    g.strokeStyle = ENCRE; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = ENCRE; g.font = 'bold 38px Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(titre, 34, 62);
    g.fillStyle = '#55606b'; g.font = '24px Arial, sans-serif'; g.fillText(sous, 34, 96);
    g.strokeStyle = ENCRE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(10, 112); g.lineTo(w - 10, 112); g.stroke();
  }
  function texte(g, t, x, y, taille, coul, align, gras) {
    g.fillStyle = coul || ENCRE; g.font = (gras ? 'bold ' : '') + (taille || 22) + 'px Arial, sans-serif';
    g.textAlign = align || 'center'; g.fillText(t, x, y);
  }
  function fleche(g, x0, y0, x1, y1, coul, ep) {
    const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 2) return;
    g.strokeStyle = coul; g.fillStyle = coul; g.lineWidth = ep || 5;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - 14 * Math.cos(a), y1 - 14 * Math.sin(a)); g.stroke();
    g.beginPath(); g.moveTo(x1, y1);
    g.lineTo(x1 - 22 * Math.cos(a - 0.4), y1 - 22 * Math.sin(a - 0.4));
    g.lineTo(x1 - 22 * Math.cos(a + 0.4), y1 - 22 * Math.sin(a + 0.4)); g.closePath(); g.fill();
  }
  function pied(g, w, h, t) {
    g.fillStyle = '#f1ece0'; g.fillRect(12, h - 62, w - 24, 50);
    texte(g, t, w / 2, h - 30, 20, '#55606b', 'center');
  }

  /* 1. Champ magnétique tournant (bobinage + stator) */
  function champ(g, w, h, t) {
    cadre(g, w, h, 'Champ magnétique tournant', 'Trois courants décalés de 120° dans trois enroulements → un champ qui tourne');
    const wt = t * 2 * Math.PI * 0.25;                 // ralenti : 0,25 tour par seconde à l'écran
    const cx = 330, cy = 440, R = 230;
    g.lineWidth = 46; g.strokeStyle = '#d9d4c6'; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    g.lineWidth = 2; g.strokeStyle = ENCRE; g.beginPath(); g.arc(cx, cy, R + 23, 0, 2 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx, cy, R - 23, 0, 2 * Math.PI); g.stroke();
    let bx = 0, by = 0;
    for (let k = 0; k < 3; k++) {
      const ang = -Math.PI / 2 + k * 2 * Math.PI / 3;  // axe de l'enroulement
      const i = Math.cos(wt - k * 2 * Math.PI / 3);
      const ux = Math.cos(ang), uy = Math.sin(ang);
      g.setLineDash([10, 8]); g.strokeStyle = PH[k]; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - ux * (R - 30), cy - uy * (R - 30)); g.lineTo(cx + ux * (R - 30), cy + uy * (R - 30)); g.stroke();
      g.setLineDash([]);
      g.fillStyle = PH[k]; g.beginPath(); g.arc(cx + ux * R, cy + uy * R, 20, 0, 2 * Math.PI); g.fill();
      texte(g, NOMS[k], cx + ux * R, cy + uy * R + 8, 22, '#fff', 'center', true);
      fleche(g, cx, cy, cx + ux * 120 * i, cy + uy * 120 * i, PH[k], 5);
      bx += ux * i; by += uy * i;
    }
    fleche(g, cx, cy, cx + bx * 120, cy + by * 120, ENCRE, 9);
    texte(g, 'B', cx + bx * 140, cy + by * 140 + 8, 30, ENCRE, 'center', true);
    // courbes des trois courants
    const gx = 640, gy = 300, gw = 500, gh = 200;
    g.strokeStyle = '#9aa3ab'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw, gy); g.stroke();
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = PH[k]; g.lineWidth = 4; g.beginPath();
      for (let x = 0; x <= gw; x += 4) {
        const a = (x / gw) * 4 * Math.PI, y = gy - Math.cos(a - k * 2 * Math.PI / 3) * gh / 2.3;
        x ? g.lineTo(gx + x, y) : g.moveTo(gx + x, y);
      }
      g.stroke();
      texte(g, 'i' + NOMS[k], gx + gw + 30, gy - 70 + k * 40, 24, PH[k], 'left', true);
    }
    const xc = gx + ((wt % (4 * Math.PI)) / (4 * Math.PI)) * gw;
    g.strokeStyle = ENCRE; g.lineWidth = 2; g.beginPath(); g.moveTo(xc, gy - 110); g.lineTo(xc, gy + 110); g.stroke();
    texte(g, 'Les courants changent…', 890, 450, 24, ENCRE, 'center', true);
    texte(g, '… la flèche B garde la même longueur et tourne.', 890, 486, 22, '#55606b', 'center');
    texte(g, 'Vitesse de synchronisme : ns = 60 f / p', 890, 560, 26, BLEU, 'center', true);
    texte(g, 'f = 50 Hz, p = 2 paires de pôles → ns = 1500 tr/min', 890, 598, 22, BLEU, 'center');
    texte(g, '(schéma simplifié : 1 paire de pôles, animation ralentie)', 890, 640, 19, '#55606b', 'center');
    pied(g, w, h, 'Animation pédagogique INDUCTA — provisoire, à valider par Pr. Najah');
  }

  /* 2. Courants induits dans la cage + glissement */
  function cage(g, w, h, t) {
    cadre(g, w, h, 'Courants induits et glissement', 'Le champ tourne plus vite que le rotor → des courants naissent dans les barres');
    const cx = 330, cy = 440, R = 220;
    const ws = 2 * Math.PI * 0.2, gaff = 0.3;          // glissement EXAGÉRÉ à l'écran (30 %)
    const as = ws * t, ar = ws * (1 - gaff) * t;
    // champ (pôles N / S)
    for (const [d, nom, c] of [[0, 'N', ROUGE], [Math.PI, 'S', BLEU]]) {
      const a = as + d;
      g.fillStyle = c; g.globalAlpha = 0.18; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R + 60, a - 0.7, a + 0.7); g.fill(); g.globalAlpha = 1;
      texte(g, nom, cx + Math.cos(a) * (R + 40), cy + Math.sin(a) * (R + 40) + 10, 30, c, 'center', true);
    }
    g.fillStyle = '#cfd3d8'; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = ENCRE; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#9aa3ab'; g.beginPath(); g.arc(cx, cy, 55, 0, 2 * Math.PI); g.fill();
    for (let k = 0; k < 28; k++) {
      const a = ar + k * 2 * Math.PI / 28, x = cx + Math.cos(a) * (R - 22), y = cy + Math.sin(a) * (R - 22);
      const i = Math.cos(a - as);                       // courant induit ~ position par rapport au champ
      g.fillStyle = '#d8c88f'; g.beginPath(); g.arc(x, y, 13, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = ENCRE; g.lineWidth = 1.5; g.stroke();
      if (Math.abs(i) > 0.25) {
        g.strokeStyle = i > 0 ? ROUGE : BLEU; g.fillStyle = g.strokeStyle; g.lineWidth = 3;
        if (i > 0) { g.beginPath(); g.arc(x, y, 4, 0, 2 * Math.PI); g.fill(); }
        else { g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
      }
    }
    // repères de vitesse
    fleche(g, cx, cy, cx + Math.cos(as) * 150, cy + Math.sin(as) * 150, ROUGE, 6);
    fleche(g, cx, cy, cx + Math.cos(ar) * 110, cy + Math.sin(ar) * 110, ENCRE, 8);
    texte(g, '⊙ / ⊗ : courant qui sort / entre dans la barre', 890, 250, 22, ENCRE, 'center');
    texte(g, 'Flèche rouge : champ tournant (ns)', 890, 300, 22, ROUGE, 'center', true);
    texte(g, 'Flèche noire : rotor (n), toujours un peu en retard', 890, 336, 22, ENCRE, 'center', true);
    texte(g, 'Courants induits + champ → forces → couple moteur', 890, 410, 24, BLEU, 'center', true);
    texte(g, 'Glissement : g = (ns − n) / ns', 890, 490, 26, ENCRE, 'center', true);
    texte(g, 'Plaque du modèle : n = 1440 tr/min, ns = 1500 tr/min', 890, 530, 21, '#55606b', 'center');
    texte(g, '→ g = 60 / 1500 = 4 %', 890, 566, 24, ENCRE, 'center', true);
    texte(g, '(à l\'écran, le retard est exagéré pour être visible)', 890, 620, 19, '#55606b', 'center');
    pied(g, w, h, 'Animation pédagogique INDUCTA — provisoire, à valider par Pr. Najah');
  }

  /* 3. Couplage étoile / triangle */
  function couplage(g, w, h, t) {
    const tri = Math.floor(t / 5) % 2 === 1;
    cadre(g, w, h, tri ? 'Couplage TRIANGLE (Δ)' : 'Couplage ÉTOILE (Y)', 'Réseau triphasé 400 V : quelle tension reçoit chaque enroulement ?');
    const L = [[200, 210], [200, 400], [200, 590]];
    g.lineWidth = 4;
    L.forEach((p, k) => { texte(g, 'L' + (k + 1), 120, p[1] + 9, 28, ENCRE, 'center', true);
      g.strokeStyle = ENCRE; g.beginPath(); g.moveTo(150, p[1]); g.lineTo(330, p[1]); g.stroke(); });
    texte(g, '400 V entre deux phases', 240, 670, 20, '#55606b', 'center');
    const ph = (t * 1.2) % 1;
    function enroul(x0, y0, x1, y1, k, label) {
      g.strokeStyle = PH[k]; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      g.fillStyle = '#fff'; g.strokeStyle = PH[k]; g.lineWidth = 3;
      g.beginPath(); g.ellipse(mx, my, 50, 22, Math.atan2(y1 - y0, x1 - x0), 0, 2 * Math.PI); g.fill(); g.stroke();
      texte(g, NOMS[k], mx, my + 8, 24, PH[k], 'center', true);
      g.fillStyle = '#f2b632'; g.beginPath(); g.arc(x0 + (x1 - x0) * ph, y0 + (y1 - y0) * ph, 7, 0, 2 * Math.PI); g.fill();
      texte(g, label, mx + 70, my - 26, 22, PH[k], 'left', true);
    }
    if (!tri) {
      const N = [560, 400];
      enroul(330, 210, N[0], N[1], 0, '230 V'); enroul(330, 400, N[0], N[1], 1, '230 V'); enroul(330, 590, N[0], N[1], 2, '230 V');
      g.fillStyle = ENCRE; g.beginPath(); g.arc(N[0], N[1], 9, 0, 2 * Math.PI); g.fill();
      texte(g, 'point neutre (barrette W2-U2-V2)', N[0] + 20, N[1] + 46, 19, '#55606b', 'left');
      texte(g, 'Chaque enroulement : 400 / √3 ≈ 230 V', 880, 300, 26, ENCRE, 'center', true);
    } else {
      const A = [330, 210], B = [330, 590], C = [620, 400];
      g.strokeStyle = ENCRE; g.lineWidth = 4; g.beginPath(); g.moveTo(330, 400); g.lineTo(620, 400); g.stroke();
      enroul(A[0], A[1], C[0], C[1], 0, '400 V'); enroul(C[0], C[1], B[0], B[1], 1, '400 V'); enroul(B[0], B[1], A[0], A[1], 2, '400 V');
      texte(g, 'Chaque enroulement : 400 V', 880, 300, 26, ENCRE, 'center', true);
    }
    texte(g, 'Plaque du modèle : Δ 400 V / Y 690 V', 880, 400, 24, BLEU, 'center', true);
    texte(g, '→ les enroulements supportent 400 V', 880, 440, 22, BLEU, 'center');
    texte(g, '→ sur un réseau 400 V : couplage TRIANGLE', 880, 480, 22, BLEU, 'center', true);
    texte(g, '(l\'image change toutes les 5 secondes)', 880, 560, 19, '#55606b', 'center');
    pied(g, w, h, 'Animation pédagogique INDUCTA — provisoire, à valider par Pr. Najah');
  }

  /* 4. Refroidissement (IC 411) */
  function air(g, w, h, t) {
    cadre(g, w, h, 'Refroidissement du moteur', 'Le ventilateur, entraîné par l\'arbre, souffle l\'air sur les ailettes');
    const x0 = 200, x1 = 820, yc = 420, H = 260;
    const grd = g.createLinearGradient(0, yc - H / 2, 0, yc + H / 2);
    grd.addColorStop(0, '#2e6aa5'); grd.addColorStop(1, '#1b4775');
    g.fillStyle = grd; g.fillRect(x0, yc - H / 2, x1 - x0, H);
    g.strokeStyle = '#0f2b47'; g.lineWidth = 3;
    for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(x0, yc + k * 28); g.lineTo(x1, yc + k * 28); g.stroke(); }
    g.fillStyle = '#9aa3ab'; g.fillRect(80, yc - 18, 125, 36);                      // bout d'arbre
    g.fillStyle = '#5b6570'; g.beginPath(); g.moveTo(x1, yc - H / 2 - 10); g.lineTo(1000, yc - H / 2 + 30);
    g.lineTo(1000, yc + H / 2 - 30); g.lineTo(x1, yc + H / 2 + 10); g.closePath(); g.fill();         // capot
    const a = t * 6;
    g.strokeStyle = '#e8e3d6'; g.lineWidth = 10;
    for (let k = 0; k < 6; k++) { const b = a + k * Math.PI / 3; g.beginPath(); g.moveTo(910, yc); g.lineTo(910 + Math.cos(b) * 20, yc + Math.sin(b) * 110); g.stroke(); }
    g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(910, yc, 18, 0, 2 * Math.PI); g.fill();
    for (let k = 0; k < 10; k++) {                                                     // filets d'air
      const p = ((t * 0.45 + k / 10) % 1), x = 1100 - p * 1000, y = (k % 2 ? yc - H / 2 - 28 : yc + H / 2 + 28) + Math.sin(p * 10) * 4;
      if (x > 1040) fleche(g, x + 40, yc + (k % 2 ? -60 : 60), x, yc + (k % 2 ? -60 : 60), '#2f9fd8', 5);
      else fleche(g, x + 70, y, x, y, '#2f9fd8', 5);
    }
    texte(g, 'air aspiré', 1110, 300, 22, '#2f9fd8', 'center', true);
    texte(g, 'air chaud évacué', 160, 260, 22, ROUGE, 'center', true);
    texte(g, 'Pertes (effet Joule, fer, frottements) → chaleur → la carcasse à ailettes l\'évacue', 600, 640, 22, ENCRE, 'center', true);
    texte(g, 'Plaque du modèle : IC 411 = moteur fermé, refroidi par son propre ventilateur sur l\'arbre', 600, 680, 20, '#55606b', 'center');
    pied(g, w, h, 'Animation pédagogique INDUCTA — provisoire, à valider par Pr. Najah');
  }

  window.INDUCTA_ANIM = {
    fonctions: { champ, cage, couplage, air },
    titres: { champ: 'Champ tournant', cage: 'Courants induits', couplage: 'Étoile / triangle', air: 'Refroidissement' },
    pourPiece: { P05: 'cage', P06: 'cage', P07: 'cage', P08: 'champ', P09: 'champ', E: 'champ',
                 P10: 'air', P13: 'air', P14: 'air', P16: 'couplage', P17: 'couplage', P18: 'couplage' }
  };
})();
