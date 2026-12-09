/* =====================================================================
   INDUCTA — Phase 1 « Comprendre » (prototype)
   Moteur asynchrone triphasé à cage : vue éclatée, sélection d'une pièce,
   inspection (rotation / zoom), fiche pédagogique + dessin 2D + animation.
   Deux affichages : mode 3D (écran) et mode casque (stéréo côte à côte,
   sans WebXR, pour iPhone / Android dans un casque à téléphone).
   ===================================================================== */
(function () {
  'use strict';
  const V3 = THREE.Vector3;
  const BLEU = '#1f5d99', ENCRE = '#1d232b';

  /* ------------------------------------------------------------------ */
  /* Réglages                                                            */
  /* ------------------------------------------------------------------ */
  const R = {
    fuseBouton: 1.1,          // s de regard pour activer un bouton
    fusePiece: 1.8,           // s de regard pour choisir une pièce
    repeatDelai: 0.35,        // s avant qu'un bouton « continu » (rotation, zoom) agisse
    dureeEclate: 3.2,         // s pour ouvrir / fermer le moteur
    tailleInspect: 0.34,      // m : taille de la pièce dans la zone d'inspection
    posInspect: new V3(0, 1.5, -0.78),
    vitRot: 1.6,              // rad/s
    autoRot: 0.35             // rad/s quand on ne touche à rien
  };

  /* ------------------------------------------------------------------ */
  /* Outils canvas                                                       */
  /* ------------------------------------------------------------------ */
  function wrap(g, text, maxW) {
    const out = [];
    String(text).split('\n').forEach(par => {
      let line = '';
      par.split(' ').forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function panneau(w, h, px, dessin) {
    const c = document.createElement('canvas');
    c.width = px; c.height = Math.round(px * h / w);
    const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    m.userData.redraw = function () {
      g.clearRect(0, 0, c.width, c.height);
      dessin.apply(null, [g, c.width, c.height].concat(Array.from(arguments)));
      tex.needsUpdate = true;
    };
    m.userData.canvas = c; m.userData.tex = tex;
    return m;
  }
  function bouton(texte, w, h, action, o) {
    o = o || {};
    const etat = { survol: false, progres: 0, desact: false, texte: texte };
    const m = panneau(w, h, Math.round(560 * w / 0.26), function (g, W, H) {
      const r = H * 0.28;
      rr(g, 4, 4, W - 8, H - 8, r);
      g.fillStyle = etat.desact ? 'rgba(60,66,74,0.85)' : (etat.survol ? (o.couleurSurvol || '#2f7fd0') : (etat.teinte ? etat.teinte : etat.accent ? '#c26f00' : (o.couleur || 'rgba(16,38,66,0.92)')));
      g.fill();
      g.lineWidth = etat.survol ? 8 : 5; g.strokeStyle = etat.survol ? '#ffffff' : '#4da3ff'; g.stroke();
      if (etat.progres > 0) {
        g.save(); rr(g, 4, 4, W - 8, H - 8, r); g.clip();
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(4, 4, (W - 8) * etat.progres, H - 8); g.restore();
      }
      const fs = o.fs || Math.round(H * 0.42);
      g.font = '600 ' + fs + 'px Arial, sans-serif';
      g.fillStyle = etat.desact ? '#9aa3ab' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const L = wrap(g, etat.texte, W - 30), lh = fs * 1.15;
      L.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * lh + 2));
    });
    m.userData.bouton = true; m.userData.action = action; m.userData.etat = etat;
    m.userData.continu = !!o.continu;
    m.userData.set = function (k, v) { if (etat[k] !== v) { etat[k] = v; m.userData.redraw(); } };
    m.userData.redraw();
    return m;
  }
  function visible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  // Stations du cycle (valeurs pédagogiques approximatives, plein gaz au sol)
  // p : bar, t : °C, v : m/s ; *pc : avec post-combustion
  const STATIONS = [
    { n: '0', nom: 'Air ambiant', id: 'F01', ph: 0, p: 1.01, t: 15, v: 0,
      txt: "L'air de l'atmosphère : 1 bar et 15 °C. C'est le point de départ du cycle." },
    { n: '2', nom: 'Entrée de la soufflante', id: 'F01', ph: 0, p: 0.98, t: 15, v: 160,
      txt: "Les aubes directrices guident l'air vers la soufflante. Il est aspiré et accélère, la pression ne monte pas encore." },
    { n: '21', nom: 'Sortie de la soufflante', id: 'F02', ph: 1, p: 3.8, t: 165, v: 170,
      txt: "Les 3 étages de la soufflante compriment l'air ≈ 3,8 fois. Une partie part dans la dérivation (flux froid)." },
    { n: '3', nom: 'Sortie du compresseur HP', id: 'F03', ph: 1, p: 32, t: 560, v: 120,
      txt: "Les 10 étages HP montent la pression à ≈ 32 bar. Comprimer l'air le chauffe : ≈ 560 °C sans flamme !" },
    { n: '4', nom: 'Sortie de la chambre', id: 'F04', ph: 2, p: 30.5, t: 1370, v: 90,
      txt: "Le carburant brûle : la température monte à ≈ 1 370 °C. La pression reste presque la même (combustion à pression constante)." },
    { n: '45', nom: 'Sortie de la turbine HP', id: 'F05', ph: 3, p: 8.5, t: 980, v: 250,
      txt: "Détente : les gaz poussent les aubes de la turbine HP, qui entraîne le compresseur HP. Pression et température baissent." },
    { n: '5', nom: 'Sortie de la turbine BP', id: 'F06', ph: 3, p: 3.6, t: 760, v: 300,
      txt: "La turbine BP récupère encore de l'énergie pour entraîner la soufflante." },
    { n: '7', nom: 'Canal de post-combustion', id: 'F08', ph: 3, p: 3.5, t: 560, v: 220, ppc: 3.3, tpc: 1900, vpc: 300,
      txt: "Le flux chaud se mélange au flux froid de la dérivation : ≈ 560 °C.",
      txtpc: "Post-combustion allumée : on brûle à nouveau du carburant, ≈ 1 900 °C ! Le moteur consomme beaucoup plus." },
    { n: '9', nom: 'Sortie de la tuyère', id: 'F09', ph: 4, p: 1.01, t: 330, v: 650, tpc: 1250, vpc: 1050,
      txt: "La tuyère transforme la pression en vitesse : les gaz sortent à ≈ 650 m/s. Pousser les gaz vers l'arrière pousse l'avion vers l'avant.",
      txtpc: "Avec la post-combustion, les gaz sortent à ≈ 1 050 m/s : la poussée passe de ≈ 79 à ≈ 129 kN." },
  ];
  const PHASES = [['Admission', '#6fa8dc'], ['Compression', '#4da3ff'], ['Combustion', '#ff6b3d'], ['Détente', '#f2b632'], ['Éjection', '#9bd27a']];

  const ETAPES = [
    { t: 'Admission', g: ['F01', 'F02'], x: ['x0', 'xFan'], txt: "L'air entre et la soufflante l'aspire. Une partie va dans le cœur (flux chaud), le reste passe par le canal de dérivation (flux froid, en bleu)." },
    { t: 'Compression', g: ['F03'], x: ['xFan', 'xC'], txt: "Le compresseur HP (10 étages) comprime l'air du cœur environ 32 fois : le flux se resserre et se réchauffe." },
    { t: 'Combustion', g: ['F04'], x: ['xC', 'xB'], txt: "Le carburant brûle avec l'air comprimé dans la chambre annulaire : les gaz dépassent 1 300 °C." },
    { t: 'Détente dans les turbines', g: ['F05', 'F06', 'F07'], x: ['xB', 'xT'], txt: "Les gaz chauds font tourner la turbine HP (qui entraîne le compresseur) puis la turbine BP (qui entraîne la soufflante) par deux arbres." },
    { t: 'Éjection dans la tuyère', g: ['F09'], x: ['xNz', 'xN'], txt: "Flux chaud et flux froid se mélangent et sont accélérés dans la tuyère : la réaction pousse l'avion (environ 79 kN)." },
    { t: 'Post-combustion', g: ['F08', 'F09'], x: ['xT', 'xN'], pc: true, txt: "Du carburant est réinjecté après la turbine : seconde combustion, la tuyère s'ouvre, la poussée monte à environ 129 kN." }
  ];
  const ease = l => (l < 0.5 ? 4 * l * l * l : 1 - Math.pow(-2 * l + 2, 3) / 2);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ------------------------------------------------------------------ */
  /* Reflets doux pour les métaux (environnement « atelier »)             */
  /* ------------------------------------------------------------------ */
  AFRAME.registerComponent('env-light', {
    init() {
      const make = () => {
        const r = this.el.renderer, s = new THREE.Scene(), b = new THREE.BoxGeometry(1, 1, 1);
        const room = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: 0x7d838c, side: THREE.BackSide }));
        room.scale.set(10, 6, 10); s.add(room);
        [[0, 2.9, 0, 6, 0.1, 6, 5], [4.9, 1.2, 0, 0.1, 2, 4, 3], [-4.9, 1.5, 0, 0.1, 2, 3, 2], [0, 1.5, -4.9, 4, 2, 0.1, 1.5]].forEach(a => {
          const m = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: new THREE.Color(a[6], a[6], a[6]) }));
          m.position.set(a[0], a[1], a[2]); m.scale.set(a[3], a[4], a[5]); s.add(m);
        });
        this.el.object3D.environment = new THREE.PMREMGenerator(r).fromScene(s, 0.04).texture;
      };
      if (this.el.renderer) make(); else this.el.addEventListener('renderstart', make);
    }
  });

  /* ------------------------------------------------------------------ */
  /* Mode casque : rendu stéréo côte à côte (sans WebXR)                  */
  /* ------------------------------------------------------------------ */
  AFRAME.registerSystem('stereo', {
    init() {
      this.actif = false;
      this.cam = new THREE.StereoCamera(); this.cam.aspect = 0.5; this.cam.eyeSep = 0.064;
      const sc = this.el;
      const hook = () => {
        const r = sc.renderer, orig = r.render.bind(r), self = this, taille = new THREE.Vector2();
        r.render = function (scene, camera) {
          if (!self.actif || r.xr.isPresenting || scene !== sc.object3D || r.getRenderTarget() !== null) return orig(scene, camera);
          scene.updateMatrixWorld();
          if (camera.parent === null) camera.updateMatrixWorld();
          self.cam.update(camera);
          r.getSize(taille);
          const w = taille.x / 2, h = taille.y;
          r.setScissorTest(true);
          r.setScissor(0, 0, w, h); r.setViewport(0, 0, w, h); orig(scene, self.cam.cameraL);
          r.setScissor(w, 0, w, h); r.setViewport(w, 0, w, h); orig(scene, self.cam.cameraR);
          r.setScissorTest(false); r.setViewport(0, 0, taille.x, taille.y);
        };
      };
      if (sc.renderer) hook(); else sc.addEventListener('renderstart', hook);
    }
  });

  /* ------------------------------------------------------------------ */
  /* Composant principal                                                 */
  /* ------------------------------------------------------------------ */
  AFRAME.registerComponent('inducta', {
    init() {
      window.INDUCTA = this;
      this.mode = 'souris';            // 'souris' (3D écran) ou 'regard' (casque, WebXR)
      this.etat = 'chargement';        // chargement | monte | eclate | inspect
      this.t = 0; this.cible = 0;      // 0 = monté, 1 = éclaté
      this.listeOuverte = false;
      this.survol = null; this.tSurvol = 0; this.verrou = null; this.frame = 0;
      this.pointeur = null; this.raycaster = new THREE.Raycaster();
      this.textures = {}; this.anim = null; this.grand = false;
      this.manette = { prec: [] };
      this.horloge = 0;
      const dataP = fetch('data/pieces.json', { cache: 'no-cache' }).then(r => r.json());
      const modeleP = new Promise((ok, ko) => {
        const m = document.querySelector('#moteur');
        m.addEventListener('model-loaded', () => ok(m));
        m.addEventListener('model-error', () => ko(new Error('modèle introuvable')));
      });
      const item = document.querySelector('#glb-moteur');
      if (item) item.addEventListener('progress', e => {
        const d = e.detail || {}; if (d.totalBytes) document.getElementById('pc').textContent = Math.round(100 * d.loadedBytes / d.totalBytes) + ' %';
      });
      Promise.all([dataP, modeleP]).then(([data, ent]) => this.demarrer(data, ent)).catch(err => {
        console.error(err);
        document.getElementById('chargement').textContent = 'Erreur de chargement : ' + err.message + ' (ouvrir la page via un serveur web, pas en double-cliquant le fichier).';
      });
      this.brancherHTML();
      this.brancherEntrees();
    },

    /* ---------------- construction ---------------- */
    demarrer(data, ent) {
      this.data = data; this.ent = ent;
      this.pieces = {}; data.pieces.forEach(p => (this.pieces[p.id] = p));
      this.racine = ent.getObject3D('mesh');            // scène glTF
      this.racineBase = this.racine.position.clone();
      this.decalage = new V3().fromArray(data.decalageEclate); this.decalage.y = 0;   // on garde le moteur posé sur l'établi
      this.groupes = {}; this.pickables = [];
      const ordre = [];
      data.pieces.forEach(p => {
        if (!p.nodes || !p.nodes.length) return;
        const obj = this.racine.getObjectByName(p.id);
        if (!obj) { console.warn('groupe absent du modèle :', p.id); return; }
        const gr = { id: p.id, obj, meshes: [], noeuds: [], max: 0 };
        p.nodes.forEach(n => {
          const o = this.racine.getObjectByName(n); if (!o) return;
          const d = new V3().fromArray(p.explode[n]);
          gr.noeuds.push({ o, base: o.position.clone(), d }); gr.max = Math.max(gr.max, d.length());
        });
        obj.traverse(m => {
          if (!m.isMesh) return;
          m.material = m.material.clone(); m.userData.gid = p.id;
          gr.meshes.push(m); this.pickables.push(m);
        });
        this.groupes[p.id] = gr; ordre.push(gr);
      });
      ordre.sort((a, b) => b.max - a.max).forEach((gr, i) => (gr.pas = i));
      // moteur F-16 : attelages BP / HP (propriété « spool » du modèle Blender) et flamme de post-combustion
      this.rotors = []; this.flammes = []; this.regime = 0; this.nRot = 0; this.ab = 0; this.angBP = 0; this.angHP = 0;
      this.racine.traverse(o => {
        if (o.userData.spool) this.rotors.push({ o, hp: o.userData.spool === 'HP' });
        if (o.userData.effet === 'flamme_pc') this.flammes.push({ o, k: o.name === 'flamme_pc' ? 1.2 : 1 });
        if (o.isMesh && /^F16_flamme/.test(o.material.name)) {
          o.material.blending = THREE.AdditiveBlending; o.material.depthWrite = false; o.material.transparent = true;
        }
      });
      this.nPas = ordre.length;
      this.construireUI();
      this.construireBadges();
      if (data.entrefer) this.construireEntrefer();
      this.etat = 'monte'; this.majUI();
      document.getElementById('chargement').textContent = 'Moteur chargé : ' + ordre.length + ' groupes de pièces (' + data.pieces.length + ' fiches).';
      ['b-3d', 'b-casque', 'b-xr'].forEach(id => (document.getElementById(id).disabled = false));
      if (navigator.xr && navigator.xr.isSessionSupported) {
        navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) document.getElementById('b-xr').hidden = false; }).catch(() => {});
      }
      if (/[?&]auto=1/.test(location.search)) this.lancer(/[?&]stereo=1/.test(location.search));
    },

    construireUI() {
      const sc = this.el.object3D, cam = document.querySelector('#cam').object3D;
      this.boutons = [];
      const ajout = (m, parent) => { (parent || sc).add(m); if (m.userData.bouton) this.boutons.push(m); return m; };

      // réticule (point de visée) + anneau de progression
      this.reticule = new THREE.Group(); this.reticule.position.set(0, 0, -0.8); cam.add(this.reticule);
      const matR = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
      const pt = new THREE.Mesh(new THREE.RingGeometry(0.0045, 0.0085, 24), matR); pt.renderOrder = 999;
      this.reticule.add(pt);
      this.anneau = new THREE.Mesh(new THREE.RingGeometry(0.011, 0.015, 32, 1, 0, 0.01),
        new THREE.MeshBasicMaterial({ color: 0x4da3ff, depthTest: false, transparent: true }));
      this.anneau.renderOrder = 999; this.anneau.rotation.z = Math.PI / 2; this.anneau.scale.x = -1; this.reticule.add(this.anneau);
      this.reticule.visible = false;

      // panneau d'information (en haut)
      this.info = ajout(panneau(1.55, 0.27, 1600, (g, W, H, titre, texte) => {
        rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.9)'; g.fill();
        g.lineWidth = 5; g.strokeStyle = '#4da3ff'; g.stroke();
        g.fillStyle = '#4da3ff'; g.font = 'bold 50px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(titre, W / 2, 70);
        g.fillStyle = '#ffffff'; g.font = '40px Arial, sans-serif';
        wrap(g, texte, W - 80).slice(0, 3).forEach((l, i) => g.fillText(l, W / 2, 140 + i * 50));
      }));
      this.info.position.set(0, 2.1, -1.8);

      // rangée principale (sous le moteur)
      this.rangee = new THREE.Group(); this.rangee.position.set(0, 0.95, -1.0); this.rangee.rotation.x = -0.42; sc.add(this.rangee);
      const defs = [['ouvrir', 'Ouvrir le moteur'], ['liste', 'Liste des pièces']];
      if (this.data.entrefer) defs.push(['entrefer', 'Entrefer']);
      if (this.rotors.length) defs.push(['regime', 'Démarrer le moteur'], ['simulation', 'Simulation']);
      if (this.data.exercice) defs.push(['exercice', 'Exercice : démonter']);
      if (this.data.pannes) defs.push(['panne', 'Pannes (boroscope)']);
      if (this.data.modele && /f16/.test(this.data.modele)) defs.push(['cycle', 'Cycle thermo'], ['echelle', 'Taille réelle']);
      if (window.speechSynthesis) defs.push(['voix', 'Instructeur vocal : NON']);
      defs.push(['centre', 'Recentrer'], ['quitter', 'Quitter le casque']);
      try { this.voix = localStorage.getItem('f16-voix') === '1'; } catch (e) { this.voix = false; }
      this.bPrincipaux = {};
      defs.forEach((d, i) => {
        const b = ajout(bouton(d[1], 0.26, 0.085, d[0], { fs: 58 }), this.rangee);
        b.position.set((i - (defs.length - 1) / 2) * 0.285, 0, 0); this.bPrincipaux[d[0]] = b;
      });

      // étiquette de survol
      this.etiquette = panneau(0.62, 0.085, 1100, (g, W, H, txt) => {
        rr(g, 3, 3, W - 6, H - 6, H * 0.3); g.fillStyle = 'rgba(12,22,40,0.92)'; g.fill();
        g.lineWidth = 5; g.strokeStyle = '#f2b632'; g.stroke();
        g.fillStyle = '#fff'; g.font = '600 54px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(txt, W / 2, H / 2 + 2);
      });
      this.etiquette.visible = false; this.etiquette.renderOrder = 10; this.etiquette.material.depthTest = false; sc.add(this.etiquette);

      // liste des pièces
      this.liste = new THREE.Group(); this.liste.position.set(0, 1.5, -1.0); this.liste.visible = false; sc.add(this.liste);
      const fond = panneau(1.34, 0.86, 1400, (g, W, H) => {
        rr(g, 4, 4, W - 8, H - 8, 34); g.fillStyle = 'rgba(10,18,30,0.94)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#4da3ff'; g.stroke();
        g.fillStyle = '#4da3ff'; g.font = 'bold 54px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('Liste des pièces', W / 2, 74);
      });
      fond.position.z = -0.01; this.liste.add(fond);
      const items = this.data.pieces;
      items.forEach((p, i) => {
        const col = i % 4, lig = Math.floor(i / 4);
        const b = ajout(bouton((p.num === '+' ? '+' : p.num) + ' · ' + p.name, 0.305, 0.095, 'piece:' + p.id, { fs: 46 }), this.liste);
        b.position.set((col - 1.5) * 0.318, 0.24 - lig * 0.108, 0);
      });
      const fermer = ajout(bouton('Fermer la liste', 0.3, 0.075, 'liste', { couleur: 'rgba(90,30,30,0.92)' }), this.liste);
      fermer.position.set(0, -0.37, 0);

      // ---- interface d'inspection ----
      this.ui = new THREE.Group(); this.ui.visible = false; sc.add(this.ui);
      this.pivot = new THREE.Group(); sc.add(this.pivot);
      const hFiche = this.data.pieces.some(p => p.industrie) ? 0.9 : 0.62;     // fiche plus haute s'il y a des détails industriels
      this.fiche = panneau(0.52, hFiche, 1024, (g, W, H, p) => this.dessinerFiche(g, W, H, p));
      this.fiche.position.set(-0.6, 1.5 + (hFiche - 0.62) / 2, -0.93); this.fiche.rotation.y = 0.5; this.ui.add(this.fiche);
      this.cadreDessin = new THREE.Mesh(new THREE.PlaneGeometry(0.645, 0.43), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      this.cadreDessin.position.set(0.62, 1.53, -0.93); this.cadreDessin.rotation.y = -0.5; this.ui.add(this.cadreDessin);
      this.posDessin = { p: this.cadreDessin.position.clone(), r: -0.5 };
      this.animCanvas = document.createElement('canvas'); this.animCanvas.width = 1200; this.animCanvas.height = 800;
      this.animTex = new THREE.CanvasTexture(this.animCanvas); this.animTex.colorSpace = THREE.SRGBColorSpace;
      this.videTex = (() => {
        const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d');
        g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, 600, 400); g.fillStyle = '#55606b'; g.font = '30px Arial'; g.textAlign = 'center';
        g.fillText('Pas de dessin pour ce groupe', 300, 200); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      })();

      this.rangeeI = new THREE.Group(); this.rangeeI.position.set(0, 1.2, -0.74); this.rangeeI.rotation.x = -0.5; this.ui.add(this.rangeeI);
      [['◀', 'rg'], ['▲', 'rh'], ['▼', 'rb'], ['▶', 'rd'], ['−', 'zm'], ['+', 'zp']].forEach((d, i) => {
        const b = ajout(bouton(d[0], 0.088, 0.072, d[1], { continu: true, fs: 50 }), this.rangeeI);
        b.position.set((i - 3.5) * 0.1, 0, 0);
      });
      this.bRetour = ajout(bouton('Retour', 0.2, 0.072, 'retour', { couleur: 'rgba(90,30,30,0.92)' }), this.rangeeI);
      this.bRetour.position.set(0.34, 0, 0);
      this.rangeeD = new THREE.Group(); this.rangeeD.position.set(0.6, 1.245, -0.85); this.rangeeD.rotation.set(-0.3, -0.5, 0, 'YXZ'); this.ui.add(this.rangeeD);
      this.bGrand = ajout(bouton('Agrandir le dessin', 0.29, 0.07, 'grand'), this.rangeeD); this.bGrand.position.set(-0.17, 0, 0);
      this.bAnim = ajout(bouton('Animation', 0.29, 0.07, 'anim'), this.rangeeD); this.bAnim.position.set(0.17, 0, 0);
      this.bVideo = ajout(bouton('▶ Vidéo de fonctionnement', 0.29, 0.07, 'video', { couleur: 'rgba(140,22,22,0.92)', couleurSurvol: '#d0392f' }), this.rangeeD);
      this.bFab = ajout(bouton('Fabrication (détails industriels)', 0.29, 0.07, 'fab', { couleur: 'rgba(20,80,50,0.92)', couleurSurvol: '#2e9b5f' }), this.rangeeD);
      this.bQuiz = ajout(bouton('Quiz : 3 questions', 0.29, 0.07, 'quiz', { couleur: 'rgba(75,42,122,0.94)', couleurSurvol: '#7a4fc0' }), this.rangeeD);
      this.quizCanvas = document.createElement('canvas'); this.quizCanvas.width = 1200; this.quizCanvas.height = 800;
      this.quizTex = new THREE.CanvasTexture(this.quizCanvas); this.quizTex.colorSpace = THREE.SRGBColorSpace; this.quizTex.anisotropy = 8;
      this.quizR = new THREE.Group(); this.quizR.visible = false; this.ui.add(this.quizR);
      this.bRep = [0, 1, 2].map(i => {
        const b = ajout(bouton('', 0.34, 0.11, 'qrep:' + i, { fs: 50 }), this.quizR);
        b.position.set((i - 1) * 0.36, 1.335, -0.845); return b;
      });
      this.bQsuiv = ajout(bouton('Question suivante', 0.3, 0.07, 'qsuiv', { couleur: 'rgba(75,42,122,0.94)' }), this.quizR); this.bQsuiv.position.set(-0.17, 1.2, -0.84);
      this.bQfin = ajout(bouton('Fermer le quiz', 0.3, 0.07, 'qfin', { couleur: 'rgba(90,30,30,0.92)' }), this.quizR); this.bQfin.position.set(0.17, 1.2, -0.84);
      this.scoresQuiz = {};
      this.fabCanvas = document.createElement('canvas'); this.fabCanvas.width = 1200; this.fabCanvas.height = 800;
      this.fabTex = new THREE.CanvasTexture(this.fabCanvas); this.fabTex.colorSpace = THREE.SRGBColorSpace; this.fabTex.anisotropy = 8;

      // ---- simulation du fonctionnement ----
      this.rangeeS = new THREE.Group(); this.rangeeS.position.set(0, 0.95, -1.0); this.rangeeS.rotation.x = -0.42; this.rangeeS.visible = false; sc.add(this.rangeeS);
      this.bSim = {};
      [['sim-prec', '◀ Étape'], ['sim-pause', 'Pause'], ['sim-suiv', 'Étape ▶'], ['sim-fin', 'Quitter la simulation']].forEach((d, i) => {
        const b = ajout(bouton(d[1], 0.26, 0.085, d[0], { fs: 58, couleur: d[0] === 'sim-fin' ? 'rgba(90,30,30,0.92)' : undefined }), this.rangeeS);
        b.position.set((i - 1.5) * 0.285, 0, 0); this.bSim[d[0]] = b;
      });
      this.jauges = panneau(0.46, 0.5, 900, (g, W, H, v) => this.dessinerJauges(g, W, H, v));
      this.jauges.position.set(1.0, 1.55, -1.4); this.jauges.rotation.y = -0.6; this.jauges.visible = false; sc.add(this.jauges);
      this.marqueSim = panneau(0.5, 0.12, 1000, (g, W, H, txt) => {
        rr(g, 3, 3, W - 6, H * 0.62, 26); g.fillStyle = 'rgba(12,22,40,0.94)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#f2b632'; g.stroke();
        g.fillStyle = '#fff'; g.font = '600 56px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H * 0.33);
        g.fillStyle = '#f2b632'; g.beginPath(); g.moveTo(W / 2 - 26, H * 0.66); g.lineTo(W / 2 + 26, H * 0.66); g.lineTo(W / 2, H - 4); g.closePath(); g.fill();
      });
      this.marqueSim.visible = false; this.marqueSim.material.depthTest = false; this.marqueSim.renderOrder = 12; sc.add(this.marqueSim);

      // ---- exercice de démontage / remontage ----
      this.rangeeE = new THREE.Group(); this.rangeeE.position.set(0, 0.95, -1.0); this.rangeeE.rotation.x = -0.42; this.rangeeE.visible = false; sc.add(this.rangeeE);
      [['ex-indice', 'Indice'], ['ex-reco', 'Recommencer'], ['ex-fin', "Quitter l'exercice"]].forEach((d, i) => {
        const b = ajout(bouton(d[1], 0.26, 0.085, d[0], { fs: 58, couleur: d[0] === 'ex-fin' ? 'rgba(90,30,30,0.92)' : undefined }), this.rangeeE);
        b.position.set((i - 1) * 0.285, 0, 0);
      });
      this.choixE = new THREE.Group(); this.choixE.position.set(0, 1.74, -1.3); this.choixE.visible = false; sc.add(this.choixE);
      this.bChoix = [0, 1, 2].map(i => {
        const b = ajout(bouton('', 0.4, 0.12, 'exc:', { fs: 66 }), this.choixE);
        b.position.set((i - 1) * 0.42, 0, 0); return b;
      });
      // ---- taille réelle ----
      this.rangeeT = new THREE.Group(); this.rangeeT.position.set(0, 0.95, -1.0); this.rangeeT.rotation.x = -0.42; this.rangeeT.visible = false; sc.add(this.rangeeT);
      this.bEch = {};
      [['ech-cotes', 'Cotes : OUI'], ['ech-fin', 'Revenir à la maquette']].forEach((d, i) => {
        const b = ajout(bouton(d[1], 0.3, 0.085, d[0], { fs: 58, couleur: d[0] === 'ech-fin' ? 'rgba(90,30,30,0.92)' : undefined }), this.rangeeT);
        b.position.set((i - 0.5) * 0.32, 0, 0); this.bEch[d[0]] = b;
      });
      this.compar = panneau(0.5, 0.56, 900, (g, W, H) => this.dessinerCompar(g, W, H));
      this.compar.position.set(1.2, 1.7, -1.35); this.compar.rotation.y = -0.6; this.compar.visible = false; sc.add(this.compar);
      // ---- cycle thermodynamique ----
      this.rangeeC = new THREE.Group(); this.rangeeC.position.set(0, 0.95, -1.0); this.rangeeC.rotation.x = -0.42; this.rangeeC.visible = false; sc.add(this.rangeeC);
      this.bCycle = {};
      [['cy-prec', '◀ Station'], ['cy-suiv', 'Station ▶'], ['cy-pc', 'Post-comb. : NON'], ['cy-fin', 'Quitter le cycle']].forEach((d, i) => {
        const b = ajout(bouton(d[1], 0.26, 0.085, d[0], { fs: 58, couleur: d[0] === 'cy-fin' ? 'rgba(90,30,30,0.92)' : undefined }), this.rangeeC);
        b.position.set((i - 1.5) * 0.285, 0, 0); this.bCycle[d[0]] = b;
      });
      this.diagC = panneau(0.78, 0.5, 1400, (g, W, H) => this.dessinerCycle(g, W, H));
      this.diagC.position.set(-0.98, 1.55, -1.25); this.diagC.rotation.y = 0.62; this.diagC.visible = false; sc.add(this.diagC);
      this.ficheC = panneau(0.46, 0.5, 900, (g, W, H) => this.dessinerStation(g, W, H));
      this.ficheC.position.set(1.0, 1.55, -1.4); this.ficheC.rotation.y = -0.6; this.ficheC.visible = false; sc.add(this.ficheC);
      // ---- scénarios de panne ----
      this.rangeeP = new THREE.Group(); this.rangeeP.position.set(0, 0.95, -1.0); this.rangeeP.rotation.x = -0.42; this.rangeeP.visible = false; sc.add(this.rangeeP);
      this.bPsuiv = ajout(bouton('Panne suivante', 0.3, 0.085, 'pa-suiv', { fs: 58 }), this.rangeeP); this.bPsuiv.position.set(-0.17, 0, 0);
      ajout(bouton('Quitter les pannes', 0.3, 0.085, 'pa-fin', { fs: 58, couleur: 'rgba(90,30,30,0.92)' }), this.rangeeP).position.set(0.17, 0, 0);
      this.choixP = new THREE.Group(); this.choixP.position.set(0, 1.14, -0.95); this.choixP.visible = false; sc.add(this.choixP);
      this.bChoixP = [0, 1, 2].map(i => { const b = ajout(bouton('', 0.4, 0.13, 'pac:', { fs: 46 }), this.choixP); b.position.set((i - 1) * 0.42, 0, 0); return b; });
      this.boro = panneau(0.5, 0.5, 800, (g, W, H) => this.dessinerBoro(g, W, H));
      this.boro.position.set(0, 1.5, -1.12); this.boro.visible = false; sc.add(this.boro);
      this.rapport = panneau(0.46, 0.5, 900, (g, W, H) => this.dessinerRapport(g, W, H));
      this.rapport.position.set(1.0, 1.55, -1.4); this.rapport.rotation.y = -0.6; this.rapport.visible = false; sc.add(this.rapport);
      this.score = panneau(0.46, 0.5, 900, (g, W, H) => this.dessinerScore(g, W, H));
      this.score.position.set(1.0, 1.55, -1.4); this.score.rotation.y = -0.6; this.score.visible = false; sc.add(this.score);
    },

    construireBadges() {
      // hauteur : le point le plus bas (monté ou éclaté) juste au-dessus de l'établi
      const bb = new THREE.Box3(); let ymin = 1e9;
      [0, 1].forEach(t => { this.appliquerEclate(t); this.el.object3D.updateMatrixWorld(true); bb.setFromObject(this.racine); ymin = Math.min(ymin, bb.min.y); });
      this.ent.object3D.position.y += 0.765 - ymin;
      // positions éclatées : on place tout à t = 1, on mesure, on revient à t = 0
      this.appliquerEclate(1);
      this.el.object3D.updateMatrixWorld(true);
      const box = new THREE.Box3(), c = new V3(), placees = [];
      this.badges = new THREE.Group(); this.racine.add(this.badges); this.badges.visible = false;
      Object.values(this.groupes).forEach(gr => {
        const p = this.pieces[gr.id];
        box.setFromObject(gr.obj); box.getCenter(c);
        c.y = box.max.y + 0.045;
        const loc = this.racine.worldToLocal(c.clone());
        for (let k = 0; k < 12; k++) {          // éviter les badges qui se chevauchent
          if (!placees.some(q => q.distanceTo(loc) < 0.055)) break;
          loc.y += 0.055;
        }
        placees.push(loc.clone());
        const b = panneau(0.06, 0.06, 160, (g, W, H, survol) => {
          g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 6, 0, 2 * Math.PI);
          g.fillStyle = survol ? '#f2b632' : 'rgba(16,38,66,0.95)'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ffffff'; g.stroke();
          g.fillStyle = survol ? '#11161d' : '#fff'; g.font = 'bold 70px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(p.num === '+' ? '+' : p.num, W / 2, H / 2 + 4);
        });
        b.userData.redraw(false);
        b.position.copy(loc); b.userData.badge = gr.id; b.renderOrder = 5;
        this.badges.add(b); gr.badge = b; this.pickables.push(b);
      });
      this.appliquerEclate(0);
    },

    construireEntrefer() {
      // modèle simplifié pour la zone « entrefer » (épaisseur exagérée)
      const g = new THREE.Group(), L = 0.14, phi = 1.5 * Math.PI;
      const anneau = (r0, r1, mat) => {
        const pts = [new THREE.Vector2(r0, -L / 2), new THREE.Vector2(r1, -L / 2), new THREE.Vector2(r1, L / 2), new THREE.Vector2(r0, L / 2), new THREE.Vector2(r0, -L / 2)];
        const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 64, 0, phi), mat); m.rotation.z = Math.PI / 2; return m;
      };
      g.add(anneau(0.072, 0.105, new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide })));
      g.add(anneau(0.02, 0.058, new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide })));
      g.add(anneau(0.058, 0.072, new THREE.MeshBasicMaterial({ color: 0x3fb7ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })));
      const lab = panneau(0.3, 0.06, 900, (c, W, H) => {
        rr(c, 3, 3, W - 6, H - 6, 30); c.fillStyle = 'rgba(12,22,40,0.92)'; c.fill();
        c.fillStyle = '#3fb7ff'; c.font = 'bold 58px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('entrefer (épaisseur exagérée)', W / 2, H / 2 + 3);
      });
      lab.userData.redraw(); lab.position.set(0, 0.15, 0); g.add(lab);
      g.visible = false; this.el.object3D.add(g); this.entrefer = g;
    },

    /* ---------------- dessin de la fiche ---------------- */
    dessinerFiche(g, W, H, p) {
      rr(g, 4, 4, W - 8, H - 8, 34); g.fillStyle = 'rgba(250,248,242,0.98)'; g.fill(); g.lineWidth = 6; g.strokeStyle = BLEU; g.stroke();
      g.save(); rr(g, 4, 4, W - 8, 150, 34); g.clip(); g.fillStyle = BLEU; g.fillRect(0, 0, W, 154); g.restore();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(92, 80, 52, 0, 2 * Math.PI); g.fill();
      g.fillStyle = BLEU; g.font = 'bold 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.num, 92, 82);
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = 'bold 50px Arial';
      const tl = wrap(g, p.name, W - 200); tl.slice(0, 2).forEach((l, i) => g.fillText(l, 168, tl.length > 1 ? 54 + i * 56 : 80));
      let y = 205;
      const bloc = (titre, txt, max) => {
        g.textBaseline = 'alphabetic'; g.fillStyle = BLEU; g.font = 'bold 40px Arial'; g.fillText(titre, 40, y); y += 50;
        g.fillStyle = ENCRE; g.font = '41px Arial';
        wrap(g, txt, W - 80).slice(0, max).forEach(l => { g.fillText(l, 40, y); y += 49; });
        y += 24;
      };
      bloc('Rôle', p.role, 5);
      bloc('Matériau', p.material, 2);
      bloc('Lien avec le cours', p.courseLink, 3);
      if (p.model) bloc('Dans le modèle 3D', p.model, 2);
      if (p.industrie) bloc('Détails industriels', p.industrie, 8);
      if (p.video) { g.fillStyle = '#8c1616'; g.font = 'bold 34px Arial'; g.fillText('▶ Vidéo de fonctionnement : bouton à droite', 40, y); }
      g.fillStyle = '#b03a2e'; g.font = 'bold 30px Arial'; g.textAlign = 'center';
      g.fillText('PROVISOIRE — à valider par Pr. Najah', W / 2, H - 34);
    },

    /* ---------------- HTML : accueil, mode casque ---------------- */
    brancherHTML() {
      const $ = id => document.getElementById(id);
      $('b-3d').onclick = () => this.lancer(false);
      $('b-casque').onclick = () => this.lancer(true);
      $('b-xr').onclick = () => { this.lancer(false); this.el.enterVR(); };
      $('h-casque').onclick = () => this.setStereo(true);
      $('h-centre').onclick = () => this.recentrer();
      $('sortie').onclick = () => this.setStereo(false);
      this.el.addEventListener('enter-vr', () => { if (this.el.is('vr-mode') && this.el.renderer.xr.isPresenting) { this.mode = 'regard'; this.majUI();
        const s = this.el.renderer.xr.getSession(); if (s) s.addEventListener('select', () => this.activer()); } });
      this.el.addEventListener('exit-vr', () => { if (!this.el.systems.stereo.actif) { this.mode = 'souris'; this.majUI(); } });
    },
    permissionCapteurs() {
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === 'function') {
        return D.requestPermission().then(r => { if (r === 'granted') this.el.emit('deviceorientationpermissiongranted'); return r; }).catch(() => 'erreur');
      }
      return Promise.resolve('inutile');
    },
    lancer(casque) {
      this.initSon();
      document.getElementById('accueil').style.display = 'none';
      document.body.classList.add('lance');
      const tactile = 'ontouchstart' in window;
      if (tactile && !casque) this.permissionCapteurs();
      if (casque) this.setStereo(true);
      else setTimeout(() => this.recentrer(), 300);
      this.majUI();
    },
    setStereo(on) {
      const st = this.el.systems.stereo;
      if (on) this.permissionCapteurs();
      st.actif = on; document.body.classList.toggle('stereo', on);
      this.mode = on ? 'regard' : 'souris';
      if (on) {
        try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => (this.wakeLock = l)).catch(() => {}); } catch (e) {}
        try { const d = document.documentElement; if (d.requestFullscreen) d.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
        setTimeout(() => this.recentrer(), 800);
      } else {
        if (this.wakeLock) { this.wakeLock.release().catch(() => {}); this.wakeLock = null; }
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      }
      this.majUI();
    },
    recentrer() {
      const cam = document.querySelector('#cam').object3D, rig = document.querySelector('#rig').object3D;
      rig.rotation.y = -cam.rotation.y;
    },

    /* ---------------- entrées : souris, toucher, clavier, manette ---------------- */
    brancherEntrees() {
      const sc = this.el;
      const pret = () => {
        const cv = sc.canvas; let down = null;
        cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; this.sourisEnfoncee = true; if (e.pointerType === 'mouse') { this.pointeur = this.ndc(e); this.majSurvol(); } });
        window.addEventListener('pointerup', () => { this.sourisEnfoncee = false; });
        cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.pointeur = this.ndc(e); });
        cv.addEventListener('pointerleave', () => { this.pointeur = null; });
        cv.addEventListener('pointerup', e => {
          if (!down) return; const bouge = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
          if (bouge > 10) return;
          if (this.mode === 'regard') { this.activer(); return; }       // bouton du casque = toucher l'écran
          this.pointeur = this.ndc(e); this.majSurvol(true); this.activer();
          if (e.pointerType !== 'mouse') this.pointeur = null;
        });
      };
      if (sc.canvas) pret(); else sc.addEventListener('renderstart', pret);
      window.addEventListener('keydown', e => {
        if (this.etat === 'chargement') return;
        const k = e.key;
        if (k === 'Enter' || k === ' ' || k === 'NumpadEnter') { this.activer(); e.preventDefault(); }
        else if (k === 'Escape' || k === 'Backspace') { this.retourOuFermer(); e.preventDefault(); }
        else if (k === 'r' || k === 'R') this.recentrer();
        else if (k === 'o' || k === 'O') this.action('ouvrir');
        else if (k === 'l' || k === 'L') this.action('liste');
        else if (k === 'v' || k === 'V') this.setStereo(!this.el.systems.stereo.actif);
        else if (k === '+' || k === '=') this.zoomPas(1.2);
        else if (k === '-' || k === '_') this.zoomPas(1 / 1.2);
        else if (k.startsWith('Arrow')) { this.touches = this.touches || {}; this.touches[k] = true; e.preventDefault(); }
      });
      window.addEventListener('keyup', e => { if (this.touches) this.touches[e.key] = false; });
    },
    ndc(e) {
      const r = this.el.canvas.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    },
    lireManette(dt) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let ax = 0, ay = 0;
      for (const p of pads) {
        if (!p || !p.connected) continue;
        const prec = this.manette.prec[p.index] || [];
        const b = i => p.buttons[i] && p.buttons[i].pressed, front = i => b(i) && !prec[i];
        if (front(0) || front(7) || front(5)) this.activer();
        if (front(1) || front(8)) this.retourOuFermer();
        if (front(3)) this.zoomPas(1.2);
        if (front(2)) this.zoomPas(1 / 1.2);
        if (front(9)) this.recentrer();
        const a0 = p.axes[0] || 0, a1 = p.axes[1] || 0;
        if (Math.abs(a0) > 0.3) ax += a0; if (Math.abs(a1) > 0.3) ay += a1;
        if (b(14)) ax -= 1; if (b(15)) ax += 1; if (b(12)) ay -= 1; if (b(13)) ay += 1;
        this.manette.prec[p.index] = p.buttons.map(x => x.pressed);
      }
      const T = this.touches || {};
      if (T.ArrowLeft) ax -= 1; if (T.ArrowRight) ax += 1; if (T.ArrowUp) ay -= 1; if (T.ArrowDown) ay += 1;
      if ((ax || ay) && this.insp) { this.insp.ry += ax * R.vitRot * dt; this.insp.rx += ay * R.vitRot * dt; this.insp.auto = 0; }
    },

    /* ---------------- survol / regard ---------------- */
    cibles() {
      const out = [];
      for (const b of this.boutons) if (!b.userData.etat.desact && visible(b)) out.push(b);
      if (this.etat === 'eclate' || this.etat === 'monte') {
        if (!this.listeOuverte && this.t === this.cible) {
          for (const m of this.pickables) if (visible(m)) out.push(m);
        }
      }
      if (this.etat === 'exercice') for (const m of this.pickables) if (!m.userData.badge && visible(m)) out.push(m);
      return out;
    },
    majSurvol(force) {
      const sc = this.el, cam = sc.renderer.xr.isPresenting ? sc.renderer.xr.getCamera() : sc.camera;
      if (!cam) return;
      let hit = null;
      if (this.mode === 'regard') this.raycaster.setFromCamera({ x: 0, y: 0 }, cam);
      else if (this.pointeur) this.raycaster.setFromCamera(this.pointeur, cam);
      else { this.setSurvol(null); return; }
      if (this.mode === 'regard' && sc.renderer.xr.isPresenting) {
        const m = cam.matrixWorld; this.raycaster.ray.origin.setFromMatrixPosition(m);
        this.raycaster.ray.direction.set(0, 0, -1).transformDirection(m);
      }
      const it = this.raycaster.intersectObjects(this.cibles(), false);
      if (it.length) {
        const o = it[0].object;
        hit = o.userData.bouton ? o : (o.userData.badge ? 'g:' + o.userData.badge : 'g:' + o.userData.gid);
      }
      this.setSurvol(hit);
    },
    setSurvol(h) {
      if (h === this.survol) return;
      const ancien = this.survol;
      if (ancien && typeof ancien === 'object') { ancien.userData.set('survol', false); ancien.userData.set('progres', 0); ancien.scale.setScalar(1); }
      if (typeof ancien === 'string') this.surligner(ancien.slice(2), false);
      this.survol = h; this.tSurvol = 0; this.verrou = null;
      if (h && typeof h === 'object') { h.userData.set('survol', true); h.scale.setScalar(1.06); }
      if (typeof h === 'string') this.surligner(h.slice(2), true);
      if (!h || typeof h !== 'string') this.etiquette.visible = false;
    },
    surligner(gid, on) {
      const gr = this.groupes[gid]; if (!gr) return;
      gr.meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(on ? 0x2a4f88 : 0x000000));
      if (gr.badge) gr.badge.userData.redraw(on);
      if (on) {
        const p = this.pieces[gid], box = new THREE.Box3().setFromObject(gr.obj), c = box.getCenter(new V3());
        this.etiquette.userData.redraw(p.num + ' · ' + p.name);
        this.etiquette.position.set(c.x, box.max.y + 0.11, c.z + 0.05);
        this.etiquette.visible = true;
      }
    },

    /* ---------------- actions ---------------- */
    activer() {
      const h = this.survol;
      if (!h) return;
      if (typeof h === 'object') this.action(h.userData.action);
      else if (this.etat === 'exercice') this.choixExercice(h.slice(2));
      else this.inspecter(h.slice(2));
      this.verrou = h;
    },
    action(a) {
      if (!a) return;
      if (this.etat === 'simulation' && !/^sim|^centre$|^quitter$|^voix$/.test(a)) return;     // pendant la simulation, seules ses commandes agissent
      if (this.etat === 'exercice' && !/^ex-|^exc:|^centre$|^quitter$|^voix$/.test(a)) return;
      if (this.etat === 'panne' && !/^pa-|^pac:|^centre$|^quitter$|^voix$/.test(a)) return;
      if (this.etat === 'echelle' && !/^ech-|^centre$|^quitter$|^voix$/.test(a)) return;
      if (this.etat === 'cycle' && !/^cy-|^centre$|^quitter$|^voix$/.test(a)) return;
      if (a === 'ouvrir') { if (this.etat === 'inspect') return; this.cible = this.cible ? 0 : 1; this.listeOuverte = false; }
      else if (a === 'liste') { if (this.etat === 'inspect') this.fermerInspection(); this.listeOuverte = !this.listeOuverte; }
      else if (a === 'entrefer') { this.listeOuverte = false; this.inspecter('E'); }
      else if (a === 'centre') this.recentrer();
      else if (a === 'regime') { this.initSon(); this.regime = (this.regime + 1) % 3; }
      else if (a === 'quitter') this.setStereo(false);
      else if (a.startsWith('piece:')) { this.listeOuverte = false; this.inspecter(a.slice(6)); }
      else if (a === 'retour') { if (this.quiz) this.fermerQuiz(); else if (this.grand) this.basculerGrand(); else this.fermerInspection(); }
      else if (a === 'grand') this.basculerGrand();
      else if (a === 'anim') this.basculerAnim();
      else if (a === 'video') this.ouvrirVideo();
      else if (a === 'fab') this.basculerFab();
      else if (a === 'quiz') this.ouvrirQuiz();
      else if (a.startsWith('qrep:')) this.repondreQuiz(+a.slice(5));
      else if (a === 'qsuiv') this.suivantQuiz();
      else if (a === 'qfin') this.fermerQuiz();
      else if (a === 'simulation') this.lancerSim();
      else if (a === 'sim-prec' && this.sim) this.etapeSim(this.sim.k - 1);
      else if (a === 'sim-suiv' && this.sim) this.etapeSim(this.sim.k + 1);
      else if (a === 'sim-pause' && this.sim) this.sim.pause = !this.sim.pause;
      else if (a === 'sim-fin') this.finSim();
      else if (a === 'exercice') this.lancerExercice();
      else if (a === 'ex-indice') this.indiceEx();
      else if (a.startsWith('exc:')) this.choixExercice(a.slice(4));
      else if (a === 'panne') this.lancerPanne();
      else if (a === 'cycle') this.lancerCycle();
      else if (a === 'voix') this.basculerVoix();
      else if (a === 'echelle') this.lancerEchelle();
      else if (a === 'ech-cotes') { this.ech.cotes = !this.ech.cotes; this.ech.mesures.visible = this.ech.cotes; this.majUI(); }
      else if (a === 'ech-fin') this.finEchelle();
      else if (a === 'cy-prec') this.stationCycle(this.cycle.k - 1);
      else if (a === 'cy-suiv') this.stationCycle(this.cycle.k + 1);
      else if (a === 'cy-pc') { this.cycle.pc = !this.cycle.pc; this.stationCycle(this.cycle.k); }
      else if (a === 'cy-fin') this.finCycle();
      else if (a.startsWith('pac:')) this.choixPanne(a.slice(4));
      else if (a === 'pa-suiv') this.scenarioPanne((this.panne ? this.panne.s : -1) + 1);
      else if (a === 'pa-fin') this.finPanne();
      else if (a === 'ex-reco') { this.finExercice(); this.lancerExercice(); }
      else if (a === 'ex-fin') this.finExercice();
      else if (a === 'rg' || a === 'rd' || a === 'rh' || a === 'rb') this.rotPas(a);
      else if (a === 'zp') this.zoomPas(1.2);
      else if (a === 'zm') this.zoomPas(1 / 1.2);
      this.majUI();
    },
    retourOuFermer() {
      if (this.etat === 'inspect') this.action('retour');
      else if (this.listeOuverte) this.action('liste');
    },
    rotPas(a) { if (!this.insp) return; const s = 0.45; this.insp.auto = 0;
      if (a === 'rg') this.insp.ry -= s; if (a === 'rd') this.insp.ry += s; if (a === 'rh') this.insp.rx -= s; if (a === 'rb') this.insp.rx += s; },
    zoomPas(f) { if (this.insp) this.insp.zoom = clamp(this.insp.zoom * f, 0.45, 3.2); },
    continu(a, dt) {
      if (!this.insp) return;
      const v = R.vitRot * dt; this.insp.auto = 0;
      if (a === 'rg') this.insp.ry -= v; if (a === 'rd') this.insp.ry += v; if (a === 'rh') this.insp.rx -= v; if (a === 'rb') this.insp.rx += v;
      if (a === 'zp') this.insp.zoom = clamp(this.insp.zoom * (1 + 0.8 * dt), 0.45, 3.2);
      if (a === 'zm') this.insp.zoom = clamp(this.insp.zoom / (1 + 0.8 * dt), 0.45, 3.2);
    },

    inspecter(id) {
      const p = this.pieces[id]; if (!p) return;
      if (this.etat === 'inspect') { if (this.insp && this.insp.id === id) return; this.fermerInspection(true); }
      if (!p.zone && (this.cible !== 1 || this.t !== 1)) { this.cible = 1; this.attente = id; this.majUI(); return; }
      this.setSurvol(null);
      const sc = this.el.object3D, box = new THREE.Box3(), c = new V3(), s = new V3();
      let obj;
      if (p.zone) {
        obj = this.entrefer; obj.visible = true; obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.scale.setScalar(1);
        c.set(0, 1.47, -1.2); box.setFromObject(obj); box.getSize(s); this.pivot.position.copy(c); this.pivot.add(obj);
      } else {
        obj = this.groupes[id].obj;
        sc.updateMatrixWorld(true);
        box.setFromObject(obj); box.getCenter(c); box.getSize(s);
        this.pivot.position.copy(c); this.pivot.quaternion.identity(); this.pivot.scale.setScalar(1); this.pivot.updateMatrixWorld(true);
        this.sauve = { obj, parent: obj.parent, pos: obj.position.clone(), quat: obj.quaternion.clone(), sca: obj.scale.clone() };
        this.pivot.attach(obj);
        this.surligner(id, false);
      }
      const dim = Math.max(s.x, s.y, s.z) || 0.1;
      this.insp = { id, obj, de: c.clone(), k: 0, sens: 1, s1: R.tailleInspect / dim, rx: 0.25, ry: -0.5, zoom: 1, auto: 1, zone: !!p.zone };
      this.pivot.quaternion.identity();
      this.etat = 'inspect';
      this.fiche.userData.redraw(p);
      this.grand = false; this.anim = null; this.fab = false; this.quiz = null; this.placerDessin(false);
      this.montrerDessin(p);
      this.majUI();
    },
    fermerInspection(immediat) {
      if (!this.insp) return;
      this.anim = null; this.fab = false; this.quiz = null; this.grand = false; this.placerDessin(false);
      if (immediat) { this.insp.k = 0; this.finInspection(); return; }
      this.insp.sens = -1;
    },
    finInspection() {
      const I = this.insp; if (!I) return;
      if (I.zone) { this.entrefer.visible = false; this.el.object3D.add(this.entrefer); }
      else {
        const S = this.sauve; S.parent.add(S.obj);
        S.obj.position.copy(S.pos); S.obj.quaternion.copy(S.quat); S.obj.scale.copy(S.sca);
      }
      this.insp = null; this.etat = this.cible ? 'eclate' : 'monte';
      this.majUI();
    },
    montrerDessin(p) {
      const mat = this.cadreDessin.material;
      if (!p.drawing) { mat.map = this.videTex; mat.needsUpdate = true; return; }
      if (this.textures[p.id]) { mat.map = this.textures[p.id]; mat.needsUpdate = true; return; }
      mat.map = this.videTex; mat.needsUpdate = true;
      new THREE.TextureLoader().load(p.drawing, t => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.textures[p.id] = t;
        if (this.insp && this.insp.id === p.id && !this.anim && !this.fab && !this.quiz) { mat.map = t; mat.needsUpdate = true; }
      });
    },
    basculerAnim() {
      if (!this.insp) return;
      const nom = window.INDUCTA_ANIM.pourPiece[this.insp.id]; if (!nom) return;
      this.fab = false; this.quiz = null;
      if (this.anim) { this.anim = null; this.montrerDessin(this.pieces[this.insp.id]); }
      else { this.anim = nom; this.tAnim = 0; this.cadreDessin.material.map = this.animTex; this.cadreDessin.material.needsUpdate = true; }
    },
    /* ---------------- quiz de la fiche ---------------- */
    ouvrirQuiz() {
      if (!this.insp) return;
      const p = this.pieces[this.insp.id]; if (!p.quiz || !p.quiz.length) return;
      if (this.quiz) { this.fermerQuiz(); return; }
      this.anim = null; this.fab = false;
      this.quiz = { id: p.id, i: 0, score: 0, rep: null, fini: false };
      this.questionQuiz();
      if (!this.grand) this.basculerGrand();
      this.bandeau('Quiz : lis la question et touche la bonne réponse.', 3500, 'ok');
    },
    questionQuiz() {
      const Z = this.quiz, Q = this.pieces[Z.id].quiz[Z.i];
      Z.rep = null; Z.perm = [0, 1, 2].slice(0, Q.choix.length);
      for (let i = Z.perm.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [Z.perm[i], Z.perm[j]] = [Z.perm[j], Z.perm[i]]; }
      this.bRep.forEach((b, j) => { b.userData.set('teinte', null); b.userData.set('texte', j < Z.perm.length ? Q.choix[Z.perm[j]] : ''); });
      this.dessinerQuiz();
      this.majUI();
    },
    repondreQuiz(j) {
      const Z = this.quiz; if (!Z || Z.rep !== null || Z.fini) return;
      const Q = this.pieces[Z.id].quiz[Z.i], bon = Z.perm[j] === Q.bonne;
      Z.rep = j; if (bon) Z.score++;
      this.bRep.forEach((b, k) => b.userData.set('teinte', Z.perm[k] === Q.bonne ? '#1d7a3a' : (k === j ? '#b3261e' : null)));
      this.bandeau(bon ? '✔ Bonne réponse ! ' + Q.explication : '✘ Pas tout à fait. Bonne réponse : « ' + Q.choix[Q.bonne] + ' ».', 4500, bon ? 'ok' : 'erreur');
      this.dessinerQuiz(); this.majUI();
    },
    suivantQuiz() {
      const Z = this.quiz; if (!Z) return;
      const n = this.pieces[Z.id].quiz.length;
      if (Z.fini) { Z.i = 0; Z.score = 0; Z.fini = false; this.questionQuiz(); return; }
      if (Z.rep === null) return;
      if (Z.i < n - 1) { Z.i++; this.questionQuiz(); return; }
      Z.fini = true; this.scoresQuiz[Z.id] = Math.max(this.scoresQuiz[Z.id] || 0, Z.score);
      this.bandeau('Score : ' + Z.score + ' / ' + n + (Z.score === n ? ' — parfait !' : ''), 4000, Z.score === n ? 'ok' : '');
      this.dessinerQuiz(); this.majUI();
    },
    fermerQuiz() {
      if (!this.quiz) return;
      this.quiz = null;
      if (this.insp) this.montrerDessin(this.pieces[this.insp.id]);
      if (this.grand) this.basculerGrand();
      this.majUI();
    },
    dessinerQuiz() {
      const Z = this.quiz, p = this.pieces[Z.id], n = p.quiz.length, Q = p.quiz[Z.i];
      const g = this.quizCanvas.getContext('2d'), W = 1200, H = 800;
      g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#4b2a7a'; g.fillRect(0, 0, W, 86);
      g.fillStyle = '#fff'; g.font = 'bold 34px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('Quiz · ' + p.num + ' ' + p.name, 28, 44);
      g.textAlign = 'right'; g.fillText(Z.fini ? 'Résultat' : 'Question ' + (Z.i + 1) + ' / ' + n, W - 28, 44);
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      if (Z.fini) {
        g.textAlign = 'center'; g.fillStyle = '#4b2a7a'; g.font = 'bold 120px Arial'; g.fillText(Z.score + ' / ' + n, W / 2, 300);
        g.fillStyle = ENCRE; g.font = '36px Arial';
        g.fillText(Z.score === n ? 'Parfait, tu maîtrises cette pièce !' : (Z.score >= n - 1 ? 'Bien ! Relis la fiche pour la dernière.' : 'Relis la fiche et recommence le quiz.'), W / 2, 390);
      } else {
        g.fillStyle = ENCRE; g.font = 'bold 42px Arial';
        let y = 160; wrap(g, Q.question, W - 80).slice(0, 3).forEach(l => { g.fillText(l, 40, y); y += 54; });
        if (Z.rep !== null) {
          const bon = Z.perm[Z.rep] === Q.bonne;
          y += 20; g.fillStyle = bon ? '#1d7a3a' : '#b3261e'; g.font = 'bold 38px Arial';
          g.fillText(bon ? '✔ Bonne réponse !' : '✘ Pas tout à fait.', 40, y); y += 48;
          g.fillStyle = ENCRE; g.font = '30px Arial';
          const t = (bon ? '' : 'Bonne réponse : « ' + Q.choix[Q.bonne] + ' ». ') + Q.explication;
          wrap(g, t, W - 80).slice(0, 4).forEach(l => { g.fillText(l, 40, y); y += 38; });
        } else { g.fillStyle = '#6b6f76'; g.font = 'italic 30px Arial'; g.fillText('Touche la bonne réponse ci-dessous.', 40, y + 30); }
      }
      this.quizTex.needsUpdate = true;
      const mat = this.cadreDessin.material; mat.map = this.quizTex; mat.needsUpdate = true;
    },

    /* ---------------- fiche de fabrication (gamme) ---------------- */
    basculerFab() {
      if (!this.insp) return;
      const p = this.pieces[this.insp.id]; if (!p.fabrication) return;
      const mat = this.cadreDessin.material;
      if (this.fab) { this.fab = false; this.montrerDessin(p); if (this.grand) this.basculerGrand(); return; }
      this.anim = null; this.quiz = null; this.fab = true;
      this.dessinerFab(this.fabCanvas.getContext('2d'), 1200, 800, p); this.fabTex.needsUpdate = true;
      mat.map = this.fabTex; mat.needsUpdate = true;
      if (!this.grand) this.basculerGrand();
    },
    dessinerFab(g, W, H, p) {
      const F = p.fabrication;
      g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#14503a'; g.fillRect(0, 0, W, 86);
      g.fillStyle = '#fff'; g.font = 'bold 36px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('Gamme de fabrication · ' + p.num + ' ' + p.name, 28, 44);
      g.textBaseline = 'alphabetic';
      let y = 136;
      g.fillStyle = '#14503a'; g.font = 'bold 28px Arial'; g.fillText('Étapes', 28, y); y += 40;
      F.etapes.forEach((e, i) => {
        g.fillStyle = '#14503a'; g.beginPath(); g.arc(46, y - 9, 17, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 20px Arial'; g.textAlign = 'center'; g.fillText(String(i + 1), 46, y - 2);
        g.textAlign = 'left'; g.fillStyle = ENCRE; g.font = '24px Arial';
        const L = wrap(g, e, 520); L.forEach(l => { g.fillText(l, 76, y); y += 30; }); y += 14;
      });
      let y2 = 136;
      const bloc = (titre, txt) => {
        g.fillStyle = '#14503a'; g.font = 'bold 26px Arial'; g.fillText(titre, 640, y2); y2 += 34;
        g.fillStyle = ENCRE; g.font = '23px Arial';
        wrap(g, txt, 530).forEach(l => { g.fillText(l, 640, y2); y2 += 29; }); y2 += 20;
      };
      g.strokeStyle = '#c9c2b2'; g.lineWidth = 2; g.beginPath(); g.moveTo(615, 110); g.lineTo(615, H - 70); g.stroke();
      bloc('Matière', F.matiere);
      bloc('Moyens de production', F.moyens);
      bloc('Tolérances / état de surface', F.tolerances);
      bloc('Contrôles qualité', F.controles);
      g.fillStyle = '#b03a2e'; g.font = 'bold 22px Arial'; g.textAlign = 'center';
      g.fillText('Gamme indicative à but pédagogique — PROVISOIRE, à valider', W / 2, H - 28);
    },

    /* ---------------- taille réelle ---------------- */
    lancerEchelle() {
      if (this.etat === 'inspect') this.fermerInspection(true);
      this.listeOuverte = false; this.setSurvol(null);
      this.cible = 0; this.t = 0; this.appliquerEclate(0);
      const o = this.ent.object3D, sc = this.el.object3D;
      const E = this.ech = { pos: o.position.clone(), sca: o.scale.clone(), cache: [], cotes: true };
      // on libère la place : établi, objets posés dessus et servante cachés
      const at = document.querySelector('#atelier'), atm = at && at.getObject3D('mesh');
      if (atm) atm.traverse(n => {
        if (n !== atm && n.visible && /^(etabli|bac|bidon|boite_vis|rouleau|servante|tiroir|poignee|roulette|caisse_outils)/.test(n.name)) { n.visible = false; E.cache.push(n); }
      });
      // moteur à l'échelle 1, posé au sol, contre le mur du fond
      o.scale.set(1, 1, 1); o.position.set(0, 0, -2.5); o.updateMatrixWorld(true);
      const box = new THREE.Box3();
      this.racine.traverse(m => { if (m.isMesh && m.visible && m.name && !m.userData.badge && !/flamme/.test(m.name) && !(m.material && /flamme/i.test(m.material.name))) box.expandByObject(m); });
      const c = box.getCenter(new V3());
      o.position.set(o.position.x - c.x, o.position.y - box.min.y, o.position.z - 2.5 - c.z + 0.02); o.updateMatrixWorld(true);
      box.translate(new V3(-c.x, -box.min.y, -2.5 - c.z + 0.02));
      const car = this.groupes.F10 ? new THREE.Box3().setFromObject(this.groupes.F10.obj) : box;
      // silhouette humaine 1,75 m, à gauche du moteur
      const mat = new THREE.MeshStandardMaterial({ color: 0x3d6fb6, roughness: 0.7 }), peau = new THREE.MeshStandardMaterial({ color: 0xd9a877, roughness: 0.8 });
      const h = new THREE.Group(), cap = (r, l, x, y, m) => { const k = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 12), m || mat); k.position.set(x, y, 0); h.add(k); return k; };
      cap(0.065, 0.72, -0.1, 0.43); cap(0.065, 0.72, 0.1, 0.43);              // jambes (0 → 0,86 m)
      cap(0.17, 0.42, 0, 1.17);                                                 // tronc (0,83 → 1,5 m)
      cap(0.05, 0.56, -0.25, 1.12); cap(0.05, 0.56, 0.25, 1.12);              // bras
      cap(0.055, 0.06, 0, 1.52, peau);                                          // cou
      const tete = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), peau); tete.position.set(0, 1.64, 0); tete.scale.set(1, 1.08, 1); h.add(tete);
      h.position.set(box.min.x - 0.75, 0, c.z - c.z + -2.5); sc.add(h); E.humain = h;
      // cotes : longueur, diamètre, taille de la personne
      const M = E.mesures = new THREE.Group(); sc.add(M);
      const lm = new THREE.LineBasicMaterial({ color: 0xf2b632, depthTest: false });
      const ligne = (a, b, tick) => {
        const pts = [a, b]; const d = tick || new V3(0, 0.06, 0);
        pts.push(a.clone().add(d), a.clone().sub(d), b.clone().add(d), b.clone().sub(d));
        const g = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]]);
        const l = new THREE.LineSegments(g, lm); l.renderOrder = 11; M.add(l);
      };
      const etiquette = (txt, pos) => {
        const e = panneau(0.95, 0.19, 900, (g, W, H) => {
          rr(g, 3, 3, W - 6, H - 6, H * 0.3); g.fillStyle = 'rgba(12,22,40,0.92)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#f2b632'; g.stroke();
          g.fillStyle = '#fff'; g.font = 'bold 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2 + 2);
        });
        e.userData.redraw(); e.position.copy(pos); e.material.depthTest = false; e.renderOrder = 12; M.add(e); return e;
      };
      const zf = box.max.z + 0.05, yh = box.max.y + 0.18;
      ligne(new V3(box.min.x, yh, zf), new V3(box.max.x, yh, zf));
      E.eL = etiquette('Longueur ≈ 4,85 m', new V3(0, yh + 0.2, zf));
      const xd = box.min.x - 0.12;
      ligne(new V3(xd, car.min.y, zf), new V3(xd, car.max.y, zf), new V3(0.06, 0, 0));
      E.eD = etiquette('Diamètre ≈ 1,18 m', new V3(xd + 0.35, car.min.y - 0.22, zf + 0.1));
      const xh = h.position.x - 0.35;
      ligne(new V3(xh, 0, -2.5), new V3(xh, 1.75, -2.5), new V3(0.06, 0, 0));
      E.eH = etiquette('Personne : 1,75 m', new V3(h.position.x, 2.05, -2.5));
      E.lab = [E.eL, E.eD, E.eH];
      // on recule de 2 m pour voir le moteur en entier ; les panneaux reculent avec nous
      const RECUL = 2.0, rig = document.querySelector('#rig').object3D;
      E.recul = [rig, this.info, this.rangeeT, this.compar].map(x => ({ x, z: x.position.z }));
      E.recul.forEach(r => (r.x.position.z += RECUL));
      this.etat = 'echelle'; this.regime = 0;
      this.compar.userData.redraw(); this.majUI();
      this.bandeau('Taille réelle : le moteur mesure 4,85 m. Tourne la tête pour le voir en entier.', 5000, 'ok');
    },
    finEchelle() {
      const E = this.ech; if (!E) return;
      const o = this.ent.object3D; o.position.copy(E.pos); o.scale.copy(E.sca);
      E.recul.forEach(r => (r.x.position.z = r.z));
      E.cache.forEach(n => (n.visible = true));
      const sc = this.el.object3D; sc.remove(E.humain); sc.remove(E.mesures);
      [E.humain, E.mesures].forEach(g => g.traverse(m => { if (m.geometry) m.geometry.dispose(); }));
      this.ech = null; this.etat = 'monte';
      const b = document.getElementById('bandeau'); if (b) b.hidden = true;
      this.majUI();
    },
    dessinerCompar(g, W, H) {
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.94)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#f2b632'; g.stroke();
      g.fillStyle = '#f2b632'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Pour comparer', W / 2, 60);
      const L = [
        ['Longueur', '4,85 m', 'presque une voiture (4,5 m)'],
        ['Diamètre', '1,18 m', "à la hauteur de la poitrine d'un adulte"],
        ['Masse', '1 740 kg', 'une voiture familiale (≈ 1,5 t)'],
        ['Poussée max.', '129 kN', 'de quoi soulever ≈ 13 tonnes'],
        ["Air aspiré", '≈ 110 kg/s', "l'air d'une salle de classe en ≈ 2 s"],
        ['Avion', 'F-16', '1 seul moteur pour un avion de 12 t'],
      ];
      g.textBaseline = 'alphabetic';
      L.forEach((l, i) => {
        const y = 150 + i * 152;
        g.textAlign = 'left'; g.fillStyle = '#cfe2ff'; g.font = '36px Arial'; g.fillText(l[0], 40, y);
        g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = 'bold 44px Arial'; g.fillText(l[1], W - 40, y);
        g.textAlign = 'left'; g.fillStyle = '#9fb3c8'; g.font = 'italic 31px Arial'; g.fillText('→ ' + l[2], 40, y + 48);
      });
    },

    /* ---------------- instructeur vocal ---------------- */
    basculerVoix() {
      const sy = window.speechSynthesis; if (!sy) return;
      this.voix = !this.voix;
      try { localStorage.setItem('f16-voix', this.voix ? '1' : '0'); } catch (e) {}
      sy.cancel(); this.dernierDit = null;
      if (this.voix) { this.parler('Instructeur vocal activé. Je lis les explications à voix haute.', true); this.bandeau('🔊 Instructeur vocal activé', 2500, 'ok'); }
      else this.bandeau('🔇 Instructeur vocal désactivé', 2500, '');
      this.majUI();
    },
    // texte écrit → texte à dire (symboles et abréviations lus correctement)
    pourVoix(t) {
      return String(t)
        .replace(/[◀▲▼▶✔✘🔎💡🔊🔇⚠«»]/g, ' ').replace(/\(\d+\/\d+\)/g, '')
        .replace(/(\d+)\s*\/\s*(\d+)/g, '$1 sur $2')
        .replace(/≈/g, 'environ ').replace(/°C/g, ' degrés').replace(/\bkN\b/g, 'kilonewtons')
        .replace(/\bm\/s\b/g, 'mètres par seconde')
        .replace(/\bHP\b/g, 'haute pression').replace(/\bBP\b/g, 'basse pression')
        .replace(/\bIGV\b/g, 'aubes directrices').replace(/\bPC\b/g, 'post-combustion')
        .replace(/·/g, ', ').replace(/\s+/g, ' ').trim();
    },
    parler(t, tout_de_suite) {
      const sy = window.speechSynthesis; if (!sy || !this.voix) return;
      clearTimeout(this.tVoix);
      const dire = () => {
        sy.cancel();
        const u = new SpeechSynthesisUtterance(this.pourVoix(t));
        u.lang = 'fr-FR'; u.rate = 1.0; u.pitch = 1.0;
        const v = sy.getVoices().filter(x => /^fr/i.test(x.lang));
        if (v.length) u.voice = v.find(x => /fr-FR/i.test(x.lang) && /Google|Amélie|Thomas|Denise|Julie/i.test(x.name)) || v.find(x => /fr-FR/i.test(x.lang)) || v[0];
        sy.speak(u);
      };
      if (tout_de_suite) dire(); else this.tVoix = setTimeout(dire, 450);
    },
    majVoix(titre, txt) {
      if (this.etat !== 'inspect') this.voixInsp = null;
      if (!this.voix) return;
      let cle = null, dire = null;
      if (this.etat === 'inspect' && this.insp && this.quiz) {
        const Z = this.quiz, P = this.pieces[Z.id], Q = P.quiz[Z.i];
        if (Z.fini) { cle = 'qz-fin:' + Z.id + Z.score; dire = 'Score : ' + Z.score + ' sur ' + P.quiz.length + '.'; }
        else if (Z.rep === null) { cle = 'qz:' + Z.id + Z.i; dire = 'Question ' + (Z.i + 1) + '. ' + Q.question + ' Réponses : ' + Z.perm.map(k => Q.choix[k]).join(' ; ') + '.'; }
        else { const bon = Z.perm[Z.rep] === Q.bonne; cle = 'qr:' + Z.id + Z.i;
          dire = (bon ? 'Bonne réponse. ' : 'Pas tout à fait. La bonne réponse est : ' + Q.choix[Q.bonne] + '. ') + Q.explication; }
      } else if (this.etat === 'inspect' && this.insp) {
        const P = this.pieces[this.insp.id];
        if (this.voixInsp === P.id) return;          // fiche déjà lue (par ex. au retour du quiz)
        this.voixInsp = P.id; cle = 'insp:' + P.id;
        dire = P.name + '. ' + (P.role || '');
      } else if (['simulation', 'exercice', 'panne', 'cycle', 'echelle'].includes(this.etat)) {
        cle = this.etat + ':' + titre + '|' + txt;
        dire = (titre !== this.voixTitre ? titre + '. ' : '') + txt;      // le titre n'est lu que s'il change
        if (cle !== this.dernierDit) this.voixTitre = titre;
      } else this.voixTitre = null;
      if (cle && cle !== this.dernierDit) { this.dernierDit = cle; this.parler(dire); }
    },

    /* ---------------- cycle thermodynamique (Brayton) ---------------- */
    lancerCycle() {
      if (this.etat === 'inspect') this.fermerInspection(true);
      this.listeOuverte = false; this.cible = 0; this.setSurvol(null);
      this.initSon(); this.etat = 'cycle';
      this.cycle = { k: 0, pc: false, t: 0 };
      if (this.groupes.F10) this.groupes.F10.obj.visible = false;      // carter caché : on voit l'intérieur
      this.stationCycle(0);
      this.bandeau('Cycle thermo : suis l\'air dans le moteur avec « Station ▶ ». Regarde la pression et la température changer.', 5000, 'ok');
    },
    stationCycle(k) {
      const C = this.cycle; if (!C) return;
      C.k = clamp(k, 0, STATIONS.length - 1); C.t = 0;
      this.eteindrePanne();
      this.regime = C.pc ? 2 : 1;
      const S = STATIONS[C.k], gr = this.groupes[S.id];
      if (gr) {
        this.el.object3D.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gr.obj), c = box.getCenter(new V3());
        this.marqueSim.userData.redraw('Station ' + S.n + ' · ' + S.nom);
        const loc = this.el.object3D.worldToLocal(new V3(c.x, box.max.y + 0.09, c.z));
        this.marqueSim.position.copy(loc); this.marqueSim.visible = true;
      }
      this.diagC.userData.redraw(); this.ficheC.userData.redraw(); this.majUI();
    },
    finCycle() {
      this.eteindrePanne(); this.cycle = null; this.regime = 0; this.etat = 'monte';
      if (this.groupes.F10) this.groupes.F10.obj.visible = true;
      this.marqueSim.visible = false;
      const b = document.getElementById('bandeau'); if (b) b.hidden = true;
      this.majUI();
    },
    valStation(S, pc) {
      return { p: pc && S.ppc !== undefined ? S.ppc : S.p, t: pc && S.tpc !== undefined ? S.tpc : S.t, v: pc && S.vpc !== undefined ? S.vpc : S.v };
    },
    dessinerCycle(g, W, H) {
      const C = this.cycle; if (!C) return;
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.94)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#4da3ff'; g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Cycle de Brayton : l\'air dans le moteur', W / 2, 52);
      const x0 = 130, x1 = W - 130, y0 = 120, y1 = H - 150, n = STATIONS.length, dx = (x1 - x0) / (n - 1);
      const X = i => x0 + i * dx, PMAX = 35, TMAX = 2000;
      const YP = p => y1 - (y1 - y0) * p / PMAX, YT = t => y1 - (y1 - y0) * t / TMAX;
      // bandes des phases
      let i0 = 0;
      for (let i = 1; i <= n; i++) if (i === n || STATIONS[i].ph !== STATIONS[i0].ph) {
        const ph = PHASES[STATIONS[i0].ph], xa = i0 === 0 ? x0 - dx / 2 : X(i0) - dx / 2, xb = i === n ? x1 + dx / 2 : X(i - 1) + dx / 2;
        g.fillStyle = ph[1] + '22'; g.fillRect(xa, y0 - 10, xb - xa, y1 - y0 + 10);
        g.fillStyle = ph[1]; g.font = 'bold 26px Arial'; g.fillText(ph[0], (xa + xb) / 2, y0 + 8);
        i0 = i;
      }
      // axes
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 - dx / 2, y1); g.lineTo(x1 + dx / 2, y1); g.stroke();
      g.font = '24px Arial'; g.textAlign = 'right'; g.fillStyle = '#7fbfff';
      [0, 10, 20, 30].forEach(v => g.fillText(v + ' bar', x0 - dx / 2 - 6, YP(v)));
      g.textAlign = 'left'; g.fillStyle = '#ffb07a';
      [0, 500, 1000, 1500, 2000].forEach(v => g.fillText(v + ' °C', x1 + dx / 2 + 6, YT(v)));
      // pression : barres bleues
      const V = STATIONS.map(S => this.valStation(S, C.pc));
      V.forEach((v, i) => {
        g.fillStyle = i === C.k ? '#7fbfff' : 'rgba(77,163,255,0.55)';
        g.fillRect(X(i) - dx * 0.22, YP(v.p), dx * 0.44, y1 - YP(v.p));
      });
      // température : courbe orange
      g.strokeStyle = '#ff8c32'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
      V.forEach((v, i) => (i ? g.lineTo(X(i), YT(v.t)) : g.moveTo(X(i), YT(v.t)))); g.stroke();
      V.forEach((v, i) => { g.fillStyle = i === C.k ? '#fff' : '#ff8c32'; g.beginPath(); g.arc(X(i), YT(v.t), i === C.k ? 14 : 9, 0, 2 * Math.PI); g.fill(); });
      // station courante
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(X(C.k), y0 + 24); g.lineTo(X(C.k), y1); g.stroke(); g.setLineDash([]);
      // étiquettes des stations
      g.textAlign = 'center';
      STATIONS.forEach((S, i) => {
        g.fillStyle = i === C.k ? '#fff' : '#9fb3c8'; g.font = (i === C.k ? 'bold ' : '') + '28px Arial';
        g.fillText(S.n, X(i), y1 + 30);
        g.font = '20px Arial'; g.fillText(this.pieces[S.id] ? this.pieces[S.id].num : '', X(i), y1 + 58);
      });
      // légende
      g.font = '28px Arial'; g.textAlign = 'left';
      g.fillStyle = '#4da3ff'; g.fillRect(x0 - 40, H - 62, 34, 24); g.fillStyle = '#fff'; g.fillText('Pression (bar)', x0 + 4, H - 50);
      g.strokeStyle = '#ff8c32'; g.lineWidth = 7; g.beginPath(); g.moveTo(x0 + 250, H - 50); g.lineTo(x0 + 290, H - 50); g.stroke();
      g.fillText('Température (°C)', x0 + 302, H - 50);
      g.fillStyle = '#9fb3c8'; g.font = 'italic 24px Arial'; g.textAlign = 'right';
      g.fillText('valeurs approximatives' + (C.pc ? ' · post-combustion' : ' · plein gaz sec'), W - 40, H - 50);
    },
    dessinerStation(g, W, H) {
      const C = this.cycle; if (!C) return;
      const S = STATIONS[C.k], v = this.valStation(S, C.pc), ph = PHASES[S.ph];
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.94)'; g.fill(); g.lineWidth = 6; g.strokeStyle = ph[1]; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = ph[1]; g.font = 'bold 40px Arial'; g.fillText(ph[0].toUpperCase(), W / 2, 58);
      g.fillStyle = '#fff'; g.font = 'bold 42px Arial'; g.fillText('Station ' + S.n, W / 2, 116);
      g.fillStyle = '#cfe2ff'; g.font = '32px Arial'; g.fillText(S.nom, W / 2, 162);
      const L = [['Pression', v.p.toFixed(v.p < 10 ? 2 : 1).replace('.', ',') + ' bar', '#7fbfff', v.p / 35],
                 ['Température', Math.round(v.t).toLocaleString('fr-FR') + ' °C', '#ff8c32', v.t / 2000],
                 ['Vitesse de l\'air', Math.round(v.v) + ' m/s', '#9bd27a', v.v / 1100]];
      L.forEach((l, i) => {
        const y = 250 + i * 150;
        g.textAlign = 'left'; g.fillStyle = '#cfe2ff'; g.font = '36px Arial'; g.fillText(l[0], 44, y);
        g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = 'bold 50px Arial'; g.fillText(l[1], W - 44, y);
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(44, y + 42, W - 88, 18);
        g.fillStyle = l[2]; g.fillRect(44, y + 42, (W - 88) * clamp(l[3], 0, 1), 18);
      });
      g.textAlign = 'center'; g.fillStyle = '#9fb3c8'; g.font = '28px Arial';
      g.fillText('Poussée du moteur : ≈ ' + (C.pc ? 129 : 79) + ' kN', W / 2, H - 70);
    },

    /* ---------------- scénarios de panne (boroscope) ---------------- */
    lancerPanne() {
      if (this.etat === 'inspect') this.fermerInspection(true);
      this.listeOuverte = false; this.cible = 0; this.setSurvol(null); this.regime = 0;
      this.etat = 'panne'; this.scoresPanne = [];
      this.scenarioPanne(0);
    },
    scenarioPanne(i) {
      const L = this.data.pannes; if (i >= L.length) return;
      this.eteindrePanne();
      this.panne = { s: i, etape: 'inspect', vue: null, ang: 0, inspections: 0, faux: 0, erreurs: 0,
        msg: 'Lis le rapport de vol à droite. Quelle pièce inspecter au boroscope ? Choisis un bouton.' };
      this.majChoixPanne(); this.rapport.userData.redraw(); this.majUI();
      this.bandeau('Panne ' + (i + 1) + ' : ' + L[i].titre + '. Choisis la pièce à inspecter.', 4500, '');
    },
    majChoixPanne() {
      const P = this.panne, S = this.data.pannes[P.s];
      let opts;
      if (P.etape === 'inspect') opts = S.suspects.map(id => ({ a: 'pac:i' + id, t: 'Inspecter : ' + this.pieces[id].name, bon: id === S.cause }));
      else if (P.etape === 'action') {
        opts = S.actions.map((x, k) => ({ a: 'pac:a' + k, t: x[0], bon: x[1] }));
        for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      } else opts = [];
      this.bChoixP.forEach((b, i) => {
        const o = opts[i]; b.visible = !!o; if (!o) return;
        b.userData.action = o.a; b.userData.bon = o.bon; b.userData.set('teinte', null); b.userData.set('accent', false); b.userData.set('texte', o.t);
      });
    },
    choixPanne(c) {
      const P = this.panne; if (!P || P.etape === 'fini') return;
      const S = this.data.pannes[P.s];
      if (c[0] === 'i' && P.etape === 'inspect') {
        const id = c.slice(1); P.inspections++;
        this.eteindrePanne(); P.vue = id;
        this.groupes[id] && this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0xff7a00));
        if (id === S.cause) {
          P.etape = 'action'; P.msg = 'Défaut trouvé : ' + S.constat + ' Que faut-il faire ?';
          this.bandeau('🔎 Défaut trouvé ! ' + S.constat, 5000, 'erreur');
          this.majChoixPanne();
        } else {
          P.faux++; P.msg = 'Boroscope sur « ' + this.pieces[id].name + ' » : rien d\'anormal. Inspecte une autre pièce.';
          this.bandeau('Rien d\'anormal sur « ' + this.pieces[id].name + ' ». Essaie une autre pièce.', 3500, '');
          this.bChoixP.forEach(b => { if (b.userData.action === 'pac:i' + id) b.userData.set('teinte', '#55606b'); });
          if (P.faux >= 2) this.bChoixP.forEach(b => b.userData.set('accent', !!b.userData.bon));
        }
      } else if (c[0] === 'a' && P.etape === 'action') {
        const k = +c.slice(1), bon = S.actions[k][1];
        if (!bon) {
          P.erreurs++; P.msg = 'Non : « ' + S.actions[k][0] + ' » ne répare pas ce défaut. Choisis une autre action.';
          this.bandeau('✘ Cette action ne répare pas le défaut.', 3500, 'erreur');
          this.bChoixP.forEach(b => { if (b.userData.action === 'pac:a' + k) b.userData.set('teinte', '#b3261e'); });
          if (P.erreurs >= 2) this.bChoixP.forEach(b => b.userData.set('accent', !!b.userData.bon));
        } else {
          P.etape = 'fini';
          const pts = Math.max(0, 5 - (P.inspections - 1) - P.erreurs);
          this.scoresPanne[P.s] = pts;
          const dernier = P.s === this.data.pannes.length - 1;
          const total = this.scoresPanne.reduce((a, b) => a + (b || 0), 0);
          P.msg = '✔ Bonne réparation. ' + S.explication + ' Points : ' + pts + '/5.' + (dernier ? ' Bilan : ' + total + '/' + 5 * this.data.pannes.length + '.' : ' Touche « Panne suivante ».');
          this.bandeau('✔ Panne réparée ! ' + pts + '/5 points.', 4000, 'ok');
        }
      }
      this.rapport.userData.redraw(); this.majUI();
    },
    eteindrePanne() {
      Object.values(this.groupes).forEach(gr => gr.meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x000000)));
    },
    finPanne() {
      this.eteindrePanne(); this.panne = null; this.etat = 'monte';
      const b = document.getElementById('bandeau'); if (b) b.hidden = true;
      this.majUI();
    },
    dessinerRapport(g, W, H) {
      const P = this.panne; if (!P) return;
      const S = this.data.pannes[P.s];
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(40,14,14,0.93)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#ff8a80'; g.stroke();
      g.fillStyle = '#ffb4a9'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Rapport de vol', W / 2, 60);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      let y = 140;
      S.symptomes.forEach(t => {
        g.fillStyle = '#ff8a80'; g.font = 'bold 40px Arial'; g.fillText('⚠', 36, y);
        g.fillStyle = '#fff'; g.font = '36px Arial';
        wrap(g, t, W - 130).forEach(l => { g.fillText(l, 94, y); y += 44; }); y += 18;
      });
      y = Math.max(y, H - 190);
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(36, y - 40); g.lineTo(W - 36, y - 40); g.stroke();
      g.fillStyle = '#cfe2ff'; g.font = '34px Arial';
      g.fillText('Inspections : ' + P.inspections + '   ·   erreurs : ' + P.erreurs, 36, y + 6);
      const tot = (this.scoresPanne || []).reduce((a, b) => a + (b || 0), 0);
      g.fillText('Points : ' + tot + ' / ' + 5 * this.data.pannes.length, 36, y + 60);
    },
    dessinerBoro(g, W, H) {
      const P = this.panne; if (!P || !P.vue) return;
      const S = this.data.pannes[P.s], id = P.vue, defaut = id === S.cause ? S.defaut : null;
      const VUES = { F01: 'aubes', F02: 'aubes', F03: 'aubes', F05: 'turbine', F06: 'turbine', F04: 'chemise', F08: 'chemise', F10: 'chemise', F07: 'roulement', F11: 'engrenages', F09: 'volets' };
      const type = VUES[id] || 'chemise', cx = W / 2, cy = H / 2, R0 = W * 0.46, a0 = P.ang;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save(); g.beginPath(); g.arc(cx, cy, R0, 0, 2 * Math.PI); g.clip();
      g.fillStyle = '#1b1d20'; g.fillRect(0, 0, W, H);
      let marque = null;
      if (type === 'aubes' || type === 'turbine') {
        const N = type === 'aubes' ? 22 : 30, c1 = type === 'aubes' ? '#c7ced6' : '#b49a7a', c2 = type === 'aubes' ? '#6c7682' : '#5e4a36';
        const r0 = R0 * 0.22, r1 = R0 * 1.1;
        g.fillStyle = c2; g.beginPath(); g.arc(cx, cy, r0, 0, 2 * Math.PI); g.fill();
        for (let i = 0; i < N; i++) {
          const a = a0 + i * 2 * Math.PI / N, w0 = 0.07, w1 = 0.11, tw = 0.12;
          const p = (r, da) => [cx + r * Math.cos(a + da), cy + r * Math.sin(a + da)];
          const pts = [p(r0, -w0), p(r1, -w1 + tw), p(r1, w1 * 0.4 + tw), p(r0, w0)];
          const gr = g.createLinearGradient(...p(r0, 0), ...p(r1, 0)); gr.addColorStop(0, c2); gr.addColorStop(0.6, c1); gr.addColorStop(1, c2);
          g.fillStyle = gr; g.beginPath(); g.moveTo(...pts[0]); pts.slice(1).forEach(q => g.lineTo(...q)); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.stroke();
          if (defaut === 'entaille' && i === 0) {          // aube entaillée et tordue
            g.fillStyle = '#1b1d20'; g.beginPath(); g.moveTo(...p(R0 * 0.85, -0.03)); g.lineTo(...p(R0 * 0.5, 0.0)); g.lineTo(...p(R0 * 0.62, 0.06));
            g.lineTo(...p(R0 * 0.55, 0.1)); g.lineTo(...p(R0 * 0.85, 0.16)); g.closePath(); g.fill();
            g.strokeStyle = '#e0a060'; g.lineWidth = 5; g.beginPath(); g.moveTo(...p(R0 * 0.85, -0.03)); g.lineTo(...p(R0 * 0.5, 0.0)); g.lineTo(...p(R0 * 0.62, 0.06)); g.lineTo(...p(R0 * 0.55, 0.1)); g.lineTo(...p(R0 * 0.85, 0.16)); g.stroke();
            marque = p(R0 * 0.62, 0.06);
          }
          if (defaut === 'brulure' && i < 3) {             // aubes brûlées, revêtement écaillé
            const gb = g.createLinearGradient(...p(R0 * 0.55, 0), ...p(r1, 0)); gb.addColorStop(0, 'rgba(90,40,10,0)'); gb.addColorStop(1, 'rgba(40,15,5,0.95)');
            g.fillStyle = gb; g.beginPath(); g.moveTo(...pts[0]); pts.slice(1).forEach(q => g.lineTo(...q)); g.closePath(); g.fill();
            g.fillStyle = '#e8e2d0'; [0.6, 0.7, 0.8].forEach(f => { const q = p(R0 * f, 0.03); g.beginPath(); g.arc(q[0], q[1], 7, 0, 2 * Math.PI); g.fill(); });
            if (i === 1) marque = p(R0 * 0.78, 0.05);
          }
        }
      } else if (type === 'chemise') {
        const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#8f8a80'); gr.addColorStop(1, '#4c4842'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const dx = (a0 * 40) % 40;
        g.fillStyle = '#26231f';
        for (let y = 40; y < H; y += 46) for (let x = -40 + dx; x < W + 40; x += 40) { g.beginPath(); g.arc(x + (y / 46 % 2) * 20, y, 6, 0, 2 * Math.PI); g.fill(); }
        if (defaut === 'brulure_chemise') {
          const x0 = cx - 60 + dx;
          const gb = g.createRadialGradient(x0, cy, 10, x0, cy, 170); gb.addColorStop(0, 'rgba(20,10,5,0.95)'); gb.addColorStop(0.6, 'rgba(90,40,10,0.6)'); gb.addColorStop(1, 'rgba(90,40,10,0)');
          g.fillStyle = gb; g.beginPath(); g.arc(x0, cy, 170, 0, 2 * Math.PI); g.fill();
          g.strokeStyle = '#0d0907'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0 - 120, cy - 30);
          [[-70, 10], [-30, -20], [10, 25], [50, -5], [100, 30]].forEach(q => g.lineTo(x0 + q[0], cy + q[1])); g.stroke();
          marque = [x0, cy];
        }
      } else if (type === 'roulement') {
        g.fillStyle = '#6d737a'; g.beginPath(); g.arc(cx, cy, R0 * 0.95, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#9aa1a8'; g.beginPath(); g.arc(cx, cy, R0 * 0.78, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#3a3e43'; g.beginPath(); g.arc(cx, cy, R0 * 0.45, 0, 2 * Math.PI); g.fill();
        for (let i = 0; i < 12; i++) {
          const a = a0 * 0.5 + i * Math.PI / 6, x = cx + R0 * 0.62 * Math.cos(a), y = cy + R0 * 0.62 * Math.sin(a);
          const gb = g.createRadialGradient(x - 10, y - 10, 2, x, y, 40); gb.addColorStop(0, '#f2f4f6'); gb.addColorStop(1, '#5d6268');
          g.fillStyle = gb; g.beginPath(); g.arc(x, y, 36, 0, 2 * Math.PI); g.fill();
        }
        if (defaut === 'ecaillage') {
          g.fillStyle = '#26221e';
          [[0, -0.86], [0.08, -0.88], [-0.07, -0.85], [0.03, -0.9], [0.13, -0.86], [-0.12, -0.89]].forEach(q => { g.beginPath(); g.arc(cx + q[0] * R0, cy + q[1] * R0, 9 + 5 * Math.abs(q[0] * 10 % 1), 0, 2 * Math.PI); g.fill(); });
          marque = [cx, cy - 0.87 * R0];
        }
      } else if (type === 'engrenages') {
        g.fillStyle = '#7d848c';
        for (let i = 0; i < 26; i++) { const a = a0 + i * 2 * Math.PI / 26; g.save(); g.translate(cx, cy); g.rotate(a); g.fillRect(R0 * 0.55, -14, R0 * 0.16, 28); g.restore(); }
        g.beginPath(); g.arc(cx, cy, R0 * 0.57, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#3a3e43'; g.beginPath(); g.arc(cx, cy, R0 * 0.2, 0, 2 * Math.PI); g.fill();
      } else {
        for (let i = 0; i < 16; i++) {
          const a = a0 * 0.3 + i * 2 * Math.PI / 16;
          g.fillStyle = i % 2 ? '#6b5d4e' : '#857464'; g.beginPath();
          g.moveTo(cx + R0 * 0.3 * Math.cos(a - 0.15), cy + R0 * 0.3 * Math.sin(a - 0.15)); g.lineTo(cx + R0 * 1.1 * Math.cos(a - 0.22), cy + R0 * 1.1 * Math.sin(a - 0.22));
          g.lineTo(cx + R0 * 1.1 * Math.cos(a + 0.22), cy + R0 * 1.1 * Math.sin(a + 0.22)); g.lineTo(cx + R0 * 0.3 * Math.cos(a + 0.15), cy + R0 * 0.3 * Math.sin(a + 0.15)); g.closePath(); g.fill();
        }
      }
      const v = g.createRadialGradient(cx, cy, R0 * 0.78, cx, cy, R0); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.8)');
      g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,230,170,0.08)'; g.fillRect(0, 0, W, H);
      if (marque) {
        g.strokeStyle = '#ff3b30'; g.lineWidth = 6; g.setLineDash([16, 10]); g.beginPath(); g.arc(marque[0], marque[1], 70, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#ff3b30'; g.font = 'bold 36px Arial'; g.textAlign = 'center'; g.fillText('DÉFAUT', marque[0], marque[1] - 84);
      }
      g.restore();
      g.strokeStyle = '#2d6b3a'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, R0, 0, 2 * Math.PI); g.stroke();
      g.strokeStyle = 'rgba(120,255,140,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 30, cy); g.lineTo(cx + 30, cy); g.moveTo(cx, cy - 30); g.lineTo(cx, cy + 30); g.stroke();
      g.fillStyle = '#7CFC9A'; g.font = 'bold 30px monospace'; g.textAlign = 'left'; g.fillText('BOROSCOPE', 16, 40);
      g.textAlign = 'right'; g.fillText(defaut ? 'DÉFAUT' : 'RAS', W - 16, 40);
      g.textAlign = 'center'; g.font = 'bold 28px Arial'; g.fillText(this.pieces[id].name, cx, H - 16);
    },

    /* ---------------- exercice de démontage / remontage ---------------- */
    lancerExercice() {
      if (this.etat === 'inspect') this.fermerInspection(true);
      this.listeOuverte = false; this.cible = 0; this.setSurvol(null); this.regime = 0;
      this.attenteEx = true;
      if (this.t === 0) this.demarrerExercice();
    },
    demarrerExercice() {
      this.attenteEx = false;
      const X = this.data.exercice, ordre = X.ordreDemontage.filter(id => this.groupes[id]);
      this.ex = { ordre, raisons: X.raisons, phase: 'demontage', k: 0, erreurs: 0, indices: 0, temps: 0, l: {}, cib: {}, flash: null,
        erreursEtape: 0, msg: 'Quelle pièce enlever EN PREMIER ? Choisis un des 3 boutons au-dessus du moteur (ou touche la pièce).' };
      ordre.forEach(id => { this.ex.l[id] = 0; this.ex.cib[id] = 0; });
      this.etat = 'exercice'; this.majChoix(); this.majUI(); this.score.userData.redraw();
      this.bandeau('Choisis la pièce à enlever en premier parmi les 3 boutons. Si tu te trompes 2 fois, la bonne réponse s\'allume.', 6000, 'ok');
    },
    choixExercice(id) {
      const E = this.ex; if (!E || E.phase === 'fini') return;
      const nom = gid => this.pieces[gid].num + ' · ' + this.pieces[gid].name;
      const attendu = E.phase === 'demontage' ? E.ordre[E.k] : E.ordre[E.ordre.length - 1 - E.k];
      if (!(id in E.l)) return;
      if (E.flash) { this.groupes[E.flash.id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x000000)); if (E.flash.marque) this.marqueSim.visible = false; E.flash = null; }
      if (E.phase === 'demontage' && E.cib[id] === 1) { E.msg = nom(id) + ' est déjà déposée.'; this.majUI(); return; }
      if (E.phase === 'remontage' && E.cib[id] === 0) { E.msg = nom(id) + ' est déjà remontée.'; this.majUI(); return; }
      if (id !== attendu) {
        E.erreurs++; E.erreursEtape++; E.flash = { id, t: 0.8, hex: 0x8a1c1c };
        E.msg = 'Pas encore « ' + this.pieces[id].name + ' ». ' + (E.phase === 'demontage' ? 'Une autre pièce la bloque. ' : 'Remonte d\'abord la pièce la plus intérieure. ') + 'Erreurs : ' + E.erreurs + '.';
      } else {
        E.cib[id] = E.phase === 'demontage' ? 1 : 0; E.flash = { id, t: 0.8, hex: 0x1d7a3a }; E.erreursEtape = 0;
        E.msg = '✔ ' + nom(id) + '. ' + (E.phase === 'demontage' ? E.raisons[id] : 'Bien remontée.');
        E.k++;
        if (E.k >= E.ordre.length) {
          if (E.phase === 'demontage') { E.phase = 'remontage'; E.k = 0; E.msg = 'Moteur entièrement démonté ! Remonte-le maintenant, dans l\'ordre inverse (la pièce la plus intérieure d\'abord).'; }
          else {
            E.phase = 'fini';
            const note = Math.max(0, 20 - E.erreurs - 2 * E.indices);
            E.note = note;
            E.msg = 'Bravo, moteur remonté en ' + Math.round(E.temps) + ' s avec ' + E.erreurs + ' erreur(s) et ' + E.indices + ' indice(s). Note : ' + note + '/20.';
          }
        }
      }
      this.bandeau(E.msg, E.phase === 'fini' ? 8000 : 3500, id !== attendu && E.phase !== 'fini' ? 'erreur' : 'ok');
      if (id !== attendu && E.erreursEtape >= 2) { this.indiceEx(true); return; }      // aide automatique (gratuite)
      this.majChoix(id === attendu);
      this.majUI(); this.score.userData.redraw();
    },
    bandeau(txt, ms, genre) {
      const b = document.getElementById('bandeau'); if (!b) return;
      b.textContent = txt; b.className = genre || ''; b.hidden = false;
      clearTimeout(this.tBandeau); this.tBandeau = setTimeout(() => (b.hidden = true), ms || 3500);
    },
    indiceEx(auto) {
      const E = this.ex; if (!E || E.phase === 'fini') return;
      const attendu = E.phase === 'demontage' ? E.ordre[E.k] : E.ordre[E.ordre.length - 1 - E.k];
      if (!auto) E.indices++;
      E.flash = { id: attendu, t: 4, hex: 0xff7a00, clignote: true, marque: true };
      E.msg = (auto ? 'Aide : c\'est' : 'Indice : c\'est') + ' « ' + this.pieces[attendu].name + ' » (bouton et pièce en orange).';
      this.bChoix.forEach(b => b.userData.set('accent', b.userData.action === 'exc:' + attendu));
      const box = new THREE.Box3().setFromObject(this.groupes[attendu].obj), c = box.getCenter(new V3());
      this.marqueSim.userData.redraw('Indice : ' + this.pieces[attendu].name);
      this.marqueSim.position.set(c.x, box.max.y + 0.09, c.z); this.marqueSim.visible = true;
      this.bandeau('💡 ' + E.msg, 4000);
      this.majUI(); this.score.userData.redraw();
    },
    majChoix(nouveau) {
      const E = this.ex; if (!E) return;
      if (E.phase === 'fini') { this.choixE.visible = false; return; }
      const attendu = E.phase === 'demontage' ? E.ordre[E.k] : E.ordre[E.ordre.length - 1 - E.k];
      // on garde les mêmes choix après une erreur ; on en tire de nouveaux après une bonne réponse
      if (nouveau === false && E.opts && E.opts.includes(attendu)) return;
      const reste = E.ordre.filter(id => id !== attendu && E.cib[id] === (E.phase === 'demontage' ? 0 : 1));
      for (let i = reste.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [reste[i], reste[j]] = [reste[j], reste[i]]; }
      const opts = [attendu].concat(reste.slice(0, 2));
      for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      E.opts = opts;
      this.bChoix.forEach((b, i) => {
        const id = opts[i]; b.visible = !!id;
        if (!id) return;
        b.userData.action = 'exc:' + id; b.userData.set('accent', false);
        b.userData.set('texte', this.pieces[id].num + ' · ' + this.pieces[id].name);
      });
      const n = opts.length; this.bChoix.forEach((b, i) => b.position.set((i - (n - 1) / 2) * 0.42, 0, 0));
    },
    majExercice(dt) {
      const E = this.ex;
      if (E.phase !== 'fini') { E.temps += dt; if (this.frame % 30 === 0) this.score.userData.redraw(); }
      for (const id of E.ordre) {
        const c = E.cib[id]; let l = E.l[id];
        if (l === c) continue;
        l = clamp(l + (c > l ? 1 : -1) * dt / 1.2, 0, 1); E.l[id] = l;
        const e = ease(l);
        for (const n of this.groupes[id].noeuds) n.o.position.set(n.base.x + n.d.x * e, n.base.y + n.d.y * e, n.base.z + n.d.z * e);
      }
      const emi = (id, hex) => this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(hex));
      if (E.flash) {
        const F = E.flash; F.t -= dt;
        emi(F.id, F.t <= 0 || (F.clignote && Math.floor(F.t * 2.5) % 2) ? 0x000000 : F.hex);
        if (F.marque && this.el.camera) { const pc = new V3(); this.el.camera.getWorldPosition(pc); this.marqueSim.lookAt(pc); }
        if (F.t <= 0) { if (F.marque) this.marqueSim.visible = false; E.flash = null; }
      }
    },
    finExercice() {
      this.attenteEx = false; if (!this.ex) return;
      this.ex.ordre.forEach(id => this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x000000)));
      this.ex = null; this.marqueSim.visible = false; this.appliquerEclate(0); this.etat = 'monte'; this.majUI();
      const b = document.getElementById('bandeau'); if (b) b.hidden = true;
    },
    dessinerScore(g, W, H) {
      const E = this.ex; if (!E) return;
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.92)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#4da3ff'; g.stroke();
      g.fillStyle = '#4da3ff'; g.font = 'bold 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Exercice', W / 2, 64);
      const n = E.ordre.length, fait = E.phase === 'fini' ? 2 * n : (E.phase === 'remontage' ? n : 0) + E.k;
      const lignes = [['Phase', E.phase === 'fini' ? 'terminé' : (E.phase === 'demontage' ? 'démontage' : 'remontage')],
        ['Pièces', fait + ' / ' + 2 * n], ['Erreurs', String(E.erreurs)], ['Indices', String(E.indices)], ['Temps', Math.round(E.temps) + ' s']];
      if (E.phase === 'fini') lignes.push(['Note', E.note + ' / 20']);
      lignes.forEach((l, i) => {
        const y = 150 + i * 105;
        g.textAlign = 'left'; g.fillStyle = '#cfe2ff'; g.font = '42px Arial'; g.fillText(l[0], 50, y);
        g.textAlign = 'right'; g.fillStyle = l[0] === 'Note' ? '#7CFC9A' : (l[0] === 'Erreurs' && E.erreurs ? '#ff8a80' : '#fff'); g.font = 'bold 46px Arial'; g.fillText(l[1], W - 50, y);
        if (l[0] === 'Pièces') { g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(50, y + 34, W - 100, 14); g.fillStyle = '#4da3ff'; g.fillRect(50, y + 34, (W - 100) * fait / (2 * n), 14); }
      });
    },

    /* ---------------- simulation du fonctionnement ---------------- */
    lancerSim() {
      if (!this.rotors.length) return;
      this.initSon();
      if (this.etat === 'inspect') this.fermerInspection(true);
      this.listeOuverte = false; this.cible = 0; this.setSurvol(null);
      this.attenteSim = true;
      if (this.t === 0) this.demarrerSim();
    },
    demarrerSim() {
      this.attenteSim = false;
      const sc = this.el.object3D; sc.updateMatrixWorld(true);
      const bx = id => (this.groupes[id] ? new THREE.Box3().setFromObject(this.groupes[id].obj) : null);
      const tout = new THREE.Box3().setFromObject(this.racine), c = tout.getCenter(new V3());
      if (bx('F02')) { const cf = bx('F02').getCenter(new V3()); c.y = cf.y; c.z = cf.z; }     // axe du moteur = centre de la soufflante
      const x0 = bx('F01') ? bx('F01').min.x : tout.min.x, xN = bx('F09') ? bx('F09').max.x : tout.max.x, L = xN - x0;
      const fin = (id, f) => (bx(id) ? bx(id).max.x : x0 + f * L);
      const S = this.sim = { k: 0, tEtape: 0, pause: false, c, x0, xN, L,
        xFan: fin('F02', 0.2), xC: fin('F03', 0.42), xB: fin('F04', 0.52), xT: Math.max(fin('F05', 0.58), fin('F06', 0.64)),
        xNz: bx('F09') ? bx('F09').min.x : x0 + 0.8 * L, xEnd: xN + 0.5 * L,
        R: bx('F02') ? (bx('F02').max.y - bx('F02').min.y) / 2 : 0.12, surl: [] };
      S.ya = tout.max.y;
      // coupe : on retire la moitié du moteur tournée vers l'utilisateur
      this.el.renderer.localClippingEnabled = true;
      S.plan = new THREE.Plane(new V3(0, 0, -1), c.z);
      S.mats = new Map();
      this.racine.traverse(m => {
        if (!m.isMesh) return;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => {
          if (S.mats.has(mt)) return; S.mats.set(mt, { cp: mt.clippingPlanes, side: mt.side });
          mt.clippingPlanes = [S.plan]; mt.side = THREE.DoubleSide; mt.needsUpdate = true;
        });
      });
      // particules du flux d'air
      const N = 1500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      S.p = []; for (let i = 0; i < N; i++) S.p.push(this.nouvelleParticule(S, true));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      S.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.022 * (L / 1.55), map: new THREE.CanvasTexture(cv), vertexColors: true,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      S.pts.frustumCulled = false; sc.add(S.pts);
      this.etat = 'simulation'; this.regime = 1;
      this.marqueSim.visible = true;
      this.etapeSim(0);
    },
    nouvelleParticule(S, partout) {
      return { x: partout ? S.x0 + Math.random() * (S.xEnd - S.x0) : S.x0 - Math.random() * 0.02, u: Math.sqrt(Math.random()),
        th: Math.PI + Math.random() * Math.PI, froid: Math.random() < 0.3, v: 0.85 + Math.random() * 0.3 };
    },
    majSim(dt) {
      const S = this.sim;
      if (!S.pause) { S.tEtape += dt; if (S.tEtape > 9) this.etapeSim(S.k + 1); }
      this.regime = ETAPES[S.k].pc ? 2 : 1;
      const n = this.nRot, ab = this.ab, R = S.R, K = S.L / 1.55;
      const X = [S.x0, S.xFan, S.xC, S.xB, S.xT, S.xNz, S.xN, S.xEnd];
      const lin = (vals, x) => {
        if (x <= X[0]) return vals[0];
        for (let i = 1; i < X.length; i++) if (x <= X[i]) { const f = (x - X[i - 1]) / Math.max(1e-6, X[i] - X[i - 1]); return vals[i - 1] + (vals[i] - vals[i - 1]) * f; }
        return vals[vals.length - 1];
      };
      const RC = [0.72, 0.62, 0.3, 0.36, 0.5, 0.55, 0.45, 0.95], VC = [0.55, 0.5, 0.3, 0.5, 0.8, 0.95, 1.5, 1.9];
      const CR = [0.35, 0.4, 0.9, 1.0, 1.0, 0.95, 0.9, 0.0], CG = [0.6, 0.65, 0.55, 0.55, 0.32, 0.32, 0.3, 0.0], CB = [1.0, 1.0, 0.7, 0.12, 0.08, 0.12, 0.12, 0.0];
      const pos = S.pts.geometry.attributes.position.array, col = S.pts.geometry.attributes.color.array;
      const lum = Math.min(1, n * 1.6) * 0.75, cy = S.c.y, cz = S.c.z;
      for (let i = 0; i < S.p.length; i++) {
        let q = S.p[i];
        const apres = q.x > S.xT, m = apres ? Math.min(1, (q.x - S.xT) / Math.max(1e-6, S.xNz - S.xT)) : 0;
        const v = (q.froid && !apres ? 0.5 : lin(VC, q.x)) * (apres ? 1 + 0.6 * ab : 1);
        q.x += v * K * q.v * n * dt;
        if (q.x > S.xEnd) q = S.p[i] = this.nouvelleParticule(S, false);
        const rc = lin(RC, q.x) * R;
        let rho;
        if (!q.froid) rho = q.u * rc;
        else {
          const rf = (q.x < S.xFan ? 0.62 + 0.2 * q.u : 0.68 + 0.16 * q.u) * R;
          rho = apres ? rf + (q.u * rc - rf) * m : rf;
        }
        if (q.x > S.xN) rho *= 1 + (q.x - S.xN) / S.L * 0.6;
        pos[3 * i] = q.x; pos[3 * i + 1] = cy + rho * Math.cos(q.th); pos[3 * i + 2] = cz + rho * Math.sin(q.th);
        let r = lin(CR, q.x), gg = lin(CG, q.x), b = lin(CB, q.x);
        if (q.x > S.xC && q.x < S.xB) { const f = Math.sin(Math.PI * (q.x - S.xC) / (S.xB - S.xC)); r = 1; gg += 0.3 * f; b += 0.15 * f; }
        if (apres && ab > 0.05) { r += (1 - r) * ab; gg += (0.8 - gg) * ab; b += (0.35 - b) * ab * 0.5; }
        if (q.froid && !apres) { r = 0.4; gg = 0.75; b = 1.0; }
        else if (q.froid) { r = 0.4 + (r - 0.4) * m; gg = 0.75 + (gg - 0.75) * m; b = 1 + (b - 1) * m; }
        if (q.x > S.xN) { const f = Math.max(0, 1 - (q.x - S.xN) / (S.xEnd - S.xN)); r *= f; gg *= f; b *= f; }
        col[3 * i] = r * lum; col[3 * i + 1] = gg * lum; col[3 * i + 2] = b * lum;
      }
      S.pts.geometry.attributes.position.needsUpdate = true; S.pts.geometry.attributes.color.needsUpdate = true;
      const cam = this.el.camera; if (cam) { const pc = new V3(); cam.getWorldPosition(pc); this.marqueSim.lookAt(pc); }
      if (this.frame % 6 === 0) this.jauges.userData.redraw({ n, ab });
    },
    etapeSim(k) {
      const S = this.sim; if (!S) return;
      S.surl.forEach(id => this.groupes[id] && this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x000000)));
      S.k = (k + ETAPES.length) % ETAPES.length; S.tEtape = 0;
      const E = ETAPES[S.k];
      S.surl = E.g.slice();
      S.surl.forEach(id => this.groupes[id] && this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x1f3f6f)));
      const xa = S[E.x[0]], xb = S[E.x[1]];
      this.marqueSim.userData.redraw((S.k + 1) + ' · ' + E.t);
      this.marqueSim.position.set((xa + xb) / 2, S.ya + 0.1, S.c.z);
      this.majUI();
    },
    finSim() {
      const S = this.sim; this.attenteSim = false; if (!S) return;
      S.surl.forEach(id => this.groupes[id] && this.groupes[id].meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(0x000000)));
      S.mats.forEach((v, mt) => { mt.clippingPlanes = v.cp || null; mt.side = v.side; mt.needsUpdate = true; });
      this.el.object3D.remove(S.pts); S.pts.geometry.dispose(); S.pts.material.dispose();
      this.marqueSim.visible = false; this.sim = null; this.regime = 0; this.etat = 'monte';
      this.majUI();
    },
    dessinerJauges(g, W, H, v) {
      const n = v.n, ab = v.ab;
      rr(g, 4, 4, W - 8, H - 8, 30); g.fillStyle = 'rgba(12,22,40,0.92)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#4da3ff'; g.stroke();
      g.fillStyle = '#4da3ff'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Paramètres moteur', W / 2, 62);
      const lignes = [
        ['N1 soufflante', Math.round(n * 100) + ' %', n],
        ['N2 corps HP', Math.round(Math.min(1, n * 1.04) * 100) + ' %', Math.min(1, n * 1.04)],
        ['Pression compresseur', (1 + 31 * n).toFixed(1) + ' bar', n],
        ['Temp. chambre', Math.round(15 + 1335 * Math.pow(n, 1.2)) + ' °C', Math.pow(n, 1.2)],
        ['Poussée', Math.round(79 * n * n + 50 * ab) + ' kN', (79 * n * n + 50 * ab) / 129],
        ['Post-combustion', ab > 0.5 ? 'ALLUMÉE' : 'éteinte', ab]];
      lignes.forEach((l, i) => {
        const y = 140 + i * 125;
        g.textAlign = 'left'; g.fillStyle = '#cfe2ff'; g.font = '38px Arial'; g.fillText(l[0], 40, y);
        g.textAlign = 'right'; g.fillStyle = i === 5 && ab > 0.5 ? '#ffb347' : '#fff'; g.font = 'bold 42px Arial'; g.fillText(l[1], W - 40, y);
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(40, y + 30, W - 80, 16);
        g.fillStyle = i >= 3 ? '#ff8c32' : '#4da3ff'; g.fillRect(40, y + 30, (W - 80) * clamp(l[2], 0, 1), 16);
      });
    },
    ouvrirVideo() {
      if (!this.insp) return;
      const p = this.pieces[this.insp.id]; if (!p.video) return;
      let w = null;
      try { w = window.open(p.video, '_blank'); if (w) w.opener = null; } catch (e) {}
      if (!w) {          // ouverture bloquée (ex. choix au regard) : on affiche un lien à toucher
        const l = document.getElementById('lien-video');
        l.href = p.video; l.textContent = '▶ Vidéo : ' + p.name + ' (YouTube)'; l.hidden = false;
        clearTimeout(this.tLien); this.tLien = setTimeout(() => (l.hidden = true), 10000);
      }
    },
    basculerGrand() { this.grand = !this.grand; this.placerDessin(this.grand); },
    placerDessin(grand) {
      const d = this.cadreDessin;
      if (grand) { d.position.set(0, 1.55, -0.86); d.rotation.set(0, 0, 0); d.scale.setScalar(1.7);
        this.rangeeD.position.set(0, 1.13, -0.78); this.rangeeD.rotation.set(-0.45, 0, 0, 'YXZ'); }
      else { d.position.copy(this.posDessin.p); d.rotation.set(0, this.posDessin.r, 0); d.scale.setScalar(1);
        this.rangeeD.position.set(0.6, 1.245, -0.85); this.rangeeD.rotation.set(-0.3, -0.5, 0, 'YXZ'); }
    },

    /* ---------------- interface : textes et visibilités ---------------- */
    majUI() {
      if (!this.info) return;
      const st = this.el.systems.stereo.actif, regard = this.mode === 'regard';
      const ouvert = this.cible === 1;
      this.bPrincipaux.ouvrir.userData.set('texte', ouvert ? 'Fermer le moteur' : 'Ouvrir le moteur');
      this.bPrincipaux.liste.userData.set('texte', this.listeOuverte ? 'Fermer la liste' : 'Liste des pièces');
      this.bPrincipaux.quitter.visible = st;
      if (this.bPrincipaux.regime) this.bPrincipaux.regime.userData.set('texte', ['Démarrer le moteur', 'Post-combustion', 'Arrêter le moteur'][this.regime]);
      if (this.bPrincipaux.voix) { this.bPrincipaux.voix.userData.set('texte', 'Instructeur vocal : ' + (this.voix ? 'OUI' : 'NON')); this.bPrincipaux.voix.userData.set('accent', !!this.voix); }
      this.rangee.visible = !['inspect', 'simulation', 'exercice', 'panne', 'cycle', 'echelle'].includes(this.etat);
      this.rangeeT.visible = this.compar.visible = this.etat === 'echelle';
      if (this.ech) this.bEch['ech-cotes'].userData.set('texte', 'Cotes : ' + (this.ech.cotes ? 'OUI' : 'NON'));
      this.rangeeC.visible = this.diagC.visible = this.ficheC.visible = this.etat === 'cycle';
      if (this.cycle) {
        this.bCycle['cy-pc'].userData.set('texte', 'Post-comb. : ' + (this.cycle.pc ? 'OUI' : 'NON'));
        this.bCycle['cy-pc'].userData.set('accent', this.cycle.pc);
        this.bCycle['cy-prec'].userData.set('desact', this.cycle.k === 0);
        this.bCycle['cy-suiv'].userData.set('desact', this.cycle.k === STATIONS.length - 1);
      }
      const enPanne = this.etat === 'panne' && !!this.panne;
      this.rangeeP.visible = this.rapport.visible = enPanne;
      this.choixP.visible = enPanne && this.panne.etape !== 'fini';
      this.boro.visible = enPanne && !!this.panne.vue;
      if (enPanne) { this.bPsuiv.visible = this.panne.etape === 'fini' && this.panne.s < this.data.pannes.length - 1;
        this.rangeeP.children.forEach(b => b !== this.bPsuiv && b.position.set(this.bPsuiv.visible ? 0.17 : 0, 0, 0)); }
      const visP = Object.values(this.bPrincipaux).filter(b => b.visible);
      const parLigne = visP.length > 4 ? Math.ceil(visP.length / 2) : visP.length;      // deux lignes s'il y a beaucoup de boutons
      visP.forEach((b, i) => {
        const lig = Math.floor(i / parLigne), nLig = lig === 0 ? parLigne : visP.length - parLigne, col = i - lig * parLigne;
        b.position.set((col - (nLig - 1) / 2) * 0.285, visP.length > parLigne ? 0.1 - lig * 0.1 : 0, 0);
      });
      this.rangeeE.visible = this.score.visible = this.etat === 'exercice';
      this.choixE.visible = this.etat === 'exercice' && !!this.ex && this.ex.phase !== 'fini';
      this.rangeeS.visible = this.jauges.visible = this.etat === 'simulation';
      if (this.sim) this.bSim['sim-pause'].userData.set('texte', this.sim.pause ? 'Lecture' : 'Pause');
      this.liste.visible = this.listeOuverte && this.etat !== 'inspect';
      this.ui.visible = this.etat === 'inspect';
      this.badges && (this.badges.visible = this.etat === 'eclate' && this.t === 1 && !this.listeOuverte);
      this.reticule.visible = regard;
      if (this.ui.visible && this.insp) {
        const a = window.INDUCTA_ANIM.pourPiece[this.insp.id];
        this.bAnim.visible = !!a;
        const pv = this.pieces[this.insp.id];
        this.bVideo.visible = !!pv.video;
        this.bFab.visible = !!pv.fabrication;
        this.bFab.userData.set('texte', this.fab ? "Voir l'image de la pièce" : 'Fabrication (détails industriels)');
        this.bQuiz.visible = !!(pv.quiz && pv.quiz.length);
        const sq = this.scoresQuiz[pv.id];
        this.bQuiz.userData.set('texte', 'Quiz : ' + (pv.quiz ? pv.quiz.length : 0) + ' questions' + (sq !== undefined ? ' (' + sq + '/' + pv.quiz.length + ')' : ''));
        this.quizR.visible = !!this.quiz; this.rangeeD.visible = !this.quiz;
        if (this.quiz) {
          const Z = this.quiz;
          this.bRep.forEach(b => (b.visible = !Z.fini));
          this.bQsuiv.visible = Z.rep !== null || Z.fini;
          this.bQsuiv.userData.set('texte', Z.fini ? 'Recommencer le quiz' : (Z.i < pv.quiz.length - 1 ? 'Question suivante' : 'Voir mon score'));
        }
        const rang = [this.bGrand, this.bFab, this.bVideo, this.bQuiz, this.bAnim].filter(b => b.visible);     // 2 boutons par ligne
        rang.forEach((b, i) => b.position.set(rang.length > 1 ? (i % 2 - 0.5) * 0.31 : 0, -Math.floor(i / 2) * 0.085, 0));
        this.bAnim.userData.set('texte', this.anim ? 'Voir le dessin 2D' : 'Animation : ' + (a ? window.INDUCTA_ANIM.titres[a] : ''));
        this.bGrand.userData.set('texte', this.grand ? 'Réduire le dessin' : 'Agrandir le dessin');
        this.bGrand.userData.set('desact', false);
        this.fiche.visible = !this.grand; this.pivot.visible = !this.grand; this.rangeeI.visible = !this.grand;
      }
      const choix = regard ? 'garde le regard dessus (ou appuie sur le bouton)' : 'clique ou touche';
      let titre = this.data.titre || 'INDUCTA — Comprendre le moteur asynchrone', txt;
      if (this.etat === 'chargement') txt = 'Chargement…';
      else if (this.etat === 'inspect' && this.insp) {
        const p = this.pieces[this.insp.id]; titre = p.num + ' · ' + p.name;
        txt = this.grand ? 'Dessin agrandi. « Réduire le dessin » pour revenir.' :
          '◀ ▲ ▼ ▶ tourner · − + zoom · « Retour » remet la pièce à sa place.';
      } else if (this.etat === 'echelle' && this.ech) {
        titre = 'Le moteur en taille réelle';
        txt = '4,85 m de long, 1,18 m de diamètre, 1 740 kg. Compare-le à une personne de 1,75 m (à gauche). Tourne la tête pour tout voir.';
      } else if (this.etat === 'cycle' && this.cycle) {
        const S = STATIONS[this.cycle.k];
        titre = 'Cycle thermo · station ' + S.n + ' (' + (this.cycle.k + 1) + '/' + STATIONS.length + ') : ' + S.nom;
        txt = (this.cycle.pc && S.txtpc) || S.txt;
      }
      else if (this.etat === 'panne' && this.panne) {
        const P = this.panne, S = this.data.pannes[P.s];
        titre = 'Panne ' + (P.s + 1) + '/' + this.data.pannes.length + ' : ' + S.titre;
        txt = P.msg;
      }
      else if (this.etat === 'exercice' && this.ex) {
        const E = this.ex, n = E.ordre.length;
        titre = 'Exercice · ' + (E.phase === 'fini' ? 'terminé' : (E.phase === 'demontage' ? 'démontage' : 'remontage') + ' · étape ' + Math.min(n, E.k + 1) + '/' + n);
        txt = E.msg;
      }
      else if (this.etat === 'simulation' && this.sim) {
        const E = ETAPES[this.sim.k]; titre = 'Simulation · étape ' + (this.sim.k + 1) + '/' + ETAPES.length + ' : ' + E.t;
        txt = E.txt + (this.sim.pause ? ' (en pause)' : '');
      }
      else if (this.listeOuverte) txt = 'Choisis une pièce dans la liste : ' + choix + '.';
      else if (this.t !== this.cible) txt = ouvert ? 'Ouverture du moteur…' : 'Fermeture du moteur…';
      else if (!ouvert) txt = 'Moteur monté. « Ouvrir le moteur » pour voir toutes ses pièces (' + choix + ').';
      else txt = 'Choisis une pièce ou un numéro : ' + choix + '. Petites pièces : « Liste des pièces ».';
      this.info.userData.redraw(titre, txt);
      this.majVoix(titre, txt);
    },

    /* ---------------- vue éclatée ---------------- */
    appliquerEclate(t) {
      const U = this.nPas - 1 + 4;
      for (const gr of Object.values(this.groupes)) {
        const l = ease(clamp((t * U - gr.pas) / 4, 0, 1));
        for (const n of gr.noeuds) n.o.position.set(n.base.x + n.d.x * l, n.base.y + n.d.y * l, n.base.z + n.d.z * l);
      }
      const e = ease(t);
      this.racine.position.set(this.racineBase.x + this.decalage.x * e, this.racineBase.y + this.decalage.y * e, this.racineBase.z + this.decalage.z * e);
    },

    /* ---------------- boucle ---------------- */
    tick(time, dtm) {
      if (this.etat === 'chargement' || !this.info) return;
      const dt = Math.min(dtm || 16, 60) / 1000; this.horloge += dt; this.frame++;
      // ouverture / fermeture
      if (this.t !== this.cible) {
        this.t = clamp(this.t + (this.cible > this.t ? 1 : -1) * dt / R.dureeEclate, 0, 1);
        this.appliquerEclate(this.t);
        if (this.t === this.cible) {
          if (this.etat === 'monte' || this.etat === 'eclate') this.etat = this.cible ? 'eclate' : 'monte';
          this.majUI();
          if (this.attente && this.t === 1) { const id = this.attente; this.attente = null; this.inspecter(id); }
        } else if (this.frame % 15 === 0) this.majUI();
        if (this.etat === 'monte' || this.etat === 'eclate') this.etat = this.cible ? 'eclate' : 'monte';
      }
      // badges et étiquette face à la caméra
      const cam = this.el.camera, pc = new V3();
      if (cam) {
        cam.getWorldPosition(pc);
        if (this.badges.visible) this.badges.children.forEach(b => b.lookAt(pc));
        if (this.etiquette.visible) this.etiquette.lookAt(pc);
      }
      // simulation : attendre que le moteur soit refermé, puis animer le flux d'air
      if (this.attenteSim && this.t === 0 && this.cible === 0) this.demarrerSim();
      if (this.sim) this.majSim(dt);
      if (this.attenteEx && this.t === 0 && this.cible === 0) this.demarrerExercice();
      if (this.ex) this.majExercice(dt);
      if (this.ech && this.el.camera) { const pc = new V3(); this.el.camera.getWorldPosition(pc); this.ech.lab.forEach(e => e.lookAt(pc)); }
      if (this.cycle) {
        const C = this.cycle; C.t += dt;
        const on = Math.floor(C.t * 2.5) % 2 === 0, gr = this.groupes[STATIONS[C.k].id];
        if (gr) gr.meshes.forEach(m => m.material.emissive && m.material.emissive.setHex(on ? 0xff7a00 : 0x552200));
        if (this.el.camera) { const pc = new V3(); this.el.camera.getWorldPosition(pc); this.marqueSim.lookAt(pc); }
      }
      if (this.panne && this.boro.visible && this.frame % 3 === 0) { this.panne.ang += 0.05; this.boro.userData.redraw(); }
      // moteur F-16 en marche : rotors, flamme, son
      if (this.rotors.length) this.majRegime(dt);
      // manette / clavier
      this.lireManette(dt);
      // survol (20 fois par seconde suffit)
      if (this.frame % 3 === 0) this.majSurvol();
      const h = this.survol;
      if (h) {
        this.tSurvol += dt;
        const estBouton = typeof h === 'object';
        if (estBouton && h.userData.continu && this.tSurvol > R.repeatDelai && (this.mode === 'regard' || this.sourisEnfoncee)) this.continu(h.userData.action, dt);
        if (this.mode === 'regard' && this.verrou !== h && !(estBouton && h.userData.continu)) {
          const f = estBouton ? R.fuseBouton : R.fusePiece, k = clamp(this.tSurvol / f, 0, 1);
          this.majAnneau(k);
          if (estBouton) h.userData.set('progres', Math.round(k * 20) / 20);
          if (k >= 1) { this.activer(); this.majAnneau(0); if (estBouton) h.userData.set('progres', 0); }
        } else this.majAnneau(0);
      } else this.majAnneau(0);
      // inspection
      const I = this.insp;
      if (I) {
        I.k = clamp(I.k + I.sens * dt / 0.7, 0, 1);
        const e = ease(I.k);
        this.pivot.position.lerpVectors(I.de, R.posInspect, e);
        if (I.auto && I.sens > 0) I.ry += R.autoRot * dt * Math.min(1, I.auto += dt * 0.2);
        const sc = 1 + (I.s1 * I.zoom - 1) * e;
        this.pivot.scale.setScalar(sc);
        this.pivot.rotation.set(I.rx * e, I.ry * e, 0, 'YXZ');
        if (I.sens < 0 && I.k === 0) this.finInspection();
      }
      // animation pédagogique
      if (this.anim && this.ui.visible) {
        this.tAnim += dt;
        if (this.frame % 2 === 0) {
          window.INDUCTA_ANIM.fonctions[this.anim](this.animCanvas.getContext('2d'), 1200, 800, this.tAnim);
          this.animTex.needsUpdate = true;
        }
      }
    },
    majRegime(dt) {
      const tN = this.regime ? 1 : 0, tAB = this.regime === 2 && this.nRot > 0.9 ? 1 : 0;
      this.nRot += (tN - this.nRot) * (1 - Math.exp(-dt * (this.regime ? 0.7 : 0.3)));
      this.ab += (tAB - this.ab) * (1 - Math.exp(-dt * 3));
      if (this.nRot < 0.001) this.nRot = 0;
      this.angBP -= this.nRot * 18 * dt; this.angHP -= this.nRot * 28 * dt;
      for (const r of this.rotors) r.o.rotation.x = r.hp ? this.angHP : this.angBP;
      const w = 1 + 0.05 * Math.sin(this.horloge * 37) * Math.sin(this.horloge * 23);
      for (const f of this.flammes) f.o.scale.set(Math.max(this.ab * w, 0.001), 0.001 + this.ab * f.k, 0.001 + this.ab * f.k);
      this.majSon();
    },
    /* son synthétique du moteur (Web Audio) : grondement + sifflement du compresseur + rugissement de la PC */
    initSon() {
      if (!this.rotors || !this.rotors.length) return;
      if (this.son) { this.son.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(), sr = ctx.sampleRate, maitre = ctx.createGain(); maitre.gain.value = 0.7; maitre.connect(ctx.destination);
      const bruit = brun => {
        const b = ctx.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); let der = 0;
        for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1; if (brun) { der = (der + 0.02 * x) / 1.02; d[i] = der * 3.5; } else d[i] = x; }
        const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s;
      };
      const pb = ctx.createBiquadFilter(); pb.type = 'lowpass';
      const grond = ctx.createGain(); grond.gain.value = 0; bruit(true).connect(pb).connect(grond).connect(maitre);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
      const rug = ctx.createGain(); rug.gain.value = 0; bruit(false).connect(bp).connect(rug).connect(maitre);
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.start();
      const fs = ctx.createBiquadFilter(); fs.type = 'bandpass'; fs.Q.value = 6;
      const siff = ctx.createGain(); siff.gain.value = 0; osc.connect(fs).connect(siff).connect(maitre);
      this.son = { ctx, pb, grond, rug, osc, fs, siff };
    },
    majSon() {
      const S = this.son; if (!S) return;
      const t = S.ctx.currentTime, k = 0.1, n = this.nRot, ab = this.ab;
      S.grond.gain.setTargetAtTime(n * 0.7 + ab * 0.5, t, k);
      S.pb.frequency.setTargetAtTime(150 + n * 900, t, k);
      S.rug.gain.setTargetAtTime(n * 0.08 + ab * 0.35, t, k);
      S.osc.frequency.setTargetAtTime(180 + n * 2400, t, k);
      S.fs.frequency.setTargetAtTime(180 + n * 2400, t, k);
      S.siff.gain.setTargetAtTime(n * n * 0.05, t, k);
    },
    majAnneau(k) {
      const q = Math.round(k * 30) / 30;
      if (q === this.kAnneau) return; this.kAnneau = q;
      this.anneau.visible = q > 0;
      if (q > 0) { this.anneau.geometry.dispose(); this.anneau.geometry = new THREE.RingGeometry(0.011, 0.015, 32, 1, 0, q * 2 * Math.PI); }
    }
  });
})();
