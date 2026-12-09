/* =====================================================================
   Mode classe : plusieurs utilisateurs en même temps
   - le professeur crée une classe (code à 4 chiffres) ;
   - les élèves la rejoignent avec ce code : leur moteur suit ce que
     fait le professeur (ouverture, fiche, simulation, cycle, taille réelle) ;
   - le professeur voit la liste des élèves, ce qu'ils regardent,
     et les mains levées.
   Liaison directe entre navigateurs (WebRTC, bibliothèque PeerJS) ;
   le serveur public de PeerJS sert seulement à se trouver.
   ===================================================================== */
(function () {
  'use strict';
  const PEERJS = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIXE = 'f16xr-classe-';
  const $ = id => document.getElementById(id);
  const C = { role: null, code: null, peer: null, conns: [], eleves: {}, suivre: true, dernier: null, tSnap: null };
  window.CLASSE = C;

  /* ---------- outils ---------- */
  function chargerPeer() {
    if (window.Peer) return Promise.resolve();
    return new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = PEERJS; s.onload = ok;
      s.onerror = () => ko(new Error('bibliothèque de connexion introuvable (Internet ?)'));
      document.head.appendChild(s);
    });
  }
  function statut(txt, genre) { const e = $('classe-statut'); if (e) { e.textContent = txt; e.className = genre || ''; } }
  function nom() {
    const v = ($('classe-nom').value || '').trim().slice(0, 20);
    try { localStorage.setItem('f16-prenom', v); } catch (e) {}
    return v;
  }
  function bandeau(txt, ms, genre) { const I = window.INDUCTA; if (I && I.bandeau) I.bandeau(txt, ms, genre); }

  /* ---------- état du moteur (envoyé par le prof) ---------- */
  function photo() {
    const I = window.INDUCTA; if (!I || !I.data) return null;
    let m = 'libre';
    if (I.etat === 'inspect' && I.insp) m = 'inspect';
    else if (I.etat === 'simulation' || I.attenteSim) m = 'simulation';
    else if (I.etat === 'cycle') m = 'cycle';
    else if (I.etat === 'echelle') m = 'echelle';
    else if (I.etat === 'exercice' || I.etat === 'panne') m = 'perso';
    else if (I.etat === 'chargement') return null;
    return { m, cible: I.cible, regime: I.regime, insp: I.insp ? I.insp.id : null, grand: !!I.grand, fab: !!I.fab, anim: !!I.anim,
      simK: I.sim ? I.sim.k : null, pause: I.sim ? !!I.sim.pause : false,
      cyK: I.cycle ? I.cycle.k : null, pc: I.cycle ? !!I.cycle.pc : false, cotes: I.ech ? !!I.ech.cotes : true };
  }
  // ce que regarde un élève (envoyé au prof)
  function resume() {
    const I = window.INDUCTA; if (!I || !I.data) return '…';
    if (I.etat === 'inspect' && I.insp) { const p = I.pieces[I.insp.id]; return 'fiche ' + p.num + ' ' + p.name + (I.quiz ? ' (quiz)' : ''); }
    return ({ monte: 'moteur', eclate: 'moteur ouvert', simulation: 'simulation', cycle: 'cycle thermo', echelle: 'taille réelle',
      exercice: 'exercice de démontage', panne: 'pannes (boroscope)' })[I.etat] || I.etat;
  }

  /* ---------- application chez l'élève ---------- */
  function sortir(I) {
    if (I.etat === 'inspect') I.fermerInspection(true);
    else if (I.etat === 'simulation' || I.attenteSim) I.finSim();
    else if (I.etat === 'cycle') I.finCycle();
    else if (I.etat === 'echelle') I.finEchelle();
    else if (I.etat === 'exercice') I.finExercice();
    else if (I.etat === 'panne') I.finPanne();
  }
  function appliquer(s) {
    const I = window.INDUCTA; if (!I || !I.data || !s || s.m === 'perso' || I.etat === 'chargement') return;
    C.applique = true;
    try {
      const mode = (I.etat === 'inspect' && I.insp) ? 'inspect' : (I.etat === 'simulation' || I.attenteSim) ? 'simulation'
        : (I.etat === 'cycle' || I.etat === 'echelle' || I.etat === 'exercice' || I.etat === 'panne') ? I.etat : 'libre';
      if (mode !== s.m) {
        sortir(I);
        if (s.m === 'simulation') I.lancerSim();
        else if (s.m === 'cycle') I.lancerCycle();
        else if (s.m === 'echelle') I.lancerEchelle();
        else if (s.m === 'inspect' && s.insp) I.inspecter(s.insp);
      }
      if (s.m === 'libre') { I.listeOuverte = false; I.cible = s.cible; I.regime = s.regime; }
      else if (s.m === 'inspect' && I.etat === 'inspect' && I.insp) {
        if (I.insp.id !== s.insp) I.inspecter(s.insp);
        else {
          if (I.quiz) I.fermerQuiz();
          if (!!I.grand !== s.grand) I.basculerGrand();
          if (!!I.fab !== s.fab) I.basculerFab();
          if (!!I.anim !== s.anim) I.basculerAnim();
        }
        I.regime = s.regime;
      } else if (s.m === 'simulation' && I.sim) {
        if (s.simK !== null && I.sim.k !== s.simK) I.etapeSim(s.simK);
        I.sim.pause = s.pause;
      } else if (s.m === 'cycle' && I.cycle) {
        if (I.cycle.k !== s.cyK || I.cycle.pc !== s.pc) { I.cycle.pc = s.pc; I.stationCycle(s.cyK); }
      } else if (s.m === 'echelle' && I.ech) {
        if (I.ech.cotes !== s.cotes) { I.ech.cotes = s.cotes; I.ech.mesures.visible = s.cotes; }
      }
      I.majUI();
    } catch (e) { console.warn('classe : synchronisation', e); }
    C.applique = false;
  }

  /* ---------- branchement sur l'appli (le prof diffuse après chaque action) ---------- */
  function brancher() {
    const I = window.INDUCTA;
    if (!I || !I.action || I.__classe) return;
    I.__classe = true;
    ['action', 'inspecter'].forEach(f => {
      const orig = I[f].bind(I);
      I[f] = function () { const r = orig.apply(null, arguments); if (C.role === 'prof' && !C.applique) planifier(); return r; };
    });
  }
  function planifier() { clearTimeout(C.tSnap); C.tSnap = setTimeout(diffuser, 120); }
  function diffuser() {
    if (C.role !== 'prof') return;
    const s = photo(); if (!s) return;
    C.dernier = s;
    C.conns.forEach(c => { if (c.open) c.send({ t: 'snap', s }); });
  }

  /* ---------- professeur ---------- */
  async function creer() {
    if (C.role) return;
    statut('Connexion…');
    try { await chargerPeer(); } catch (e) { statut('Impossible : ' + e.message, 'erreur'); return; }
    const essai = n => {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const peer = new Peer(PREFIXE + code);
      peer.on('open', () => {
        C.role = 'prof'; C.code = code; C.peer = peer; brancher(); nom();
        statut('Classe créée. Donne ce code aux élèves : ' + code, 'ok');
        $('classe-code-prof').textContent = code; $('classe-prof').hidden = false; $('classe-choix').hidden = true;
        majBarre();
        C.tPeriode = setInterval(diffuser, 2000);      // rattrape les élèves qui arrivent en retard
      });
      peer.on('connection', conn => {
        conn.on('open', () => { C.conns.push(conn); conn.send({ t: 'bienvenue', code: C.code }); if (C.dernier || photo()) conn.send({ t: 'snap', s: photo() }); });
        conn.on('data', m => recuProf(conn, m));
        conn.on('close', () => { C.conns = C.conns.filter(c => c !== conn); const e = C.eleves[conn.peer]; delete C.eleves[conn.peer]; if (e) bandeau(e.nom + ' a quitté la classe', 2500); majBarre(); });
      });
      peer.on('error', err => {
        if (err.type === 'unavailable-id' && n < 4) { peer.destroy(); essai(n + 1); return; }
        statut('Erreur de connexion : ' + (err.type || err.message), 'erreur');
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    };
    essai(0);
  }
  function recuProf(conn, m) {
    if (!m || !m.t) return;
    const e = C.eleves[conn.peer] || (C.eleves[conn.peer] = { nom: 'Élève', vue: '…', main: false });
    if (m.t === 'bonjour') { e.nom = m.nom || 'Élève'; bandeau('👋 ' + e.nom + ' a rejoint la classe', 3000, 'ok'); }
    else if (m.t === 'vue') e.vue = m.vue;
    else if (m.t === 'main') { e.main = !!m.leve; if (e.main) bandeau('✋ ' + e.nom + ' lève la main', 5000, ''); }
    majBarre();
  }

  /* ---------- élève ---------- */
  async function rejoindre() {
    if (C.role) return;
    const code = ($('classe-code').value || '').replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) { statut('Le code a 4 chiffres.', 'erreur'); return; }
    statut('Connexion à la classe ' + code + '…');
    try { await chargerPeer(); } catch (e) { statut('Impossible : ' + e.message, 'erreur'); return; }
    const peer = new Peer();
    peer.on('open', () => {
      const conn = peer.connect(PREFIXE + code, { reliable: true });
      const delai = setTimeout(() => { if (!conn.open) statut('Pas de réponse : vérifie le code (le prof doit avoir créé la classe).', 'erreur'); }, 9000);
      conn.on('open', () => {
        clearTimeout(delai);
        C.role = 'eleve'; C.code = code; C.peer = peer; C.conn = conn; brancher();
        conn.send({ t: 'bonjour', nom: nom() || 'Élève' });
        statut('Connecté à la classe ' + code + '. Lance le mode 3D ou casque : ton moteur suivra le professeur.', 'ok');
        $('classe-choix').hidden = true; majBarre();
        C.tVue = setInterval(() => { if (conn.open) conn.send({ t: 'vue', vue: resume() }); }, 3000);
      });
      conn.on('data', m => {
        if (!m || !m.t) return;
        if (m.t === 'snap') { C.dernier = m.s; if (C.suivre) appliquer(m.s); }
      });
      conn.on('close', () => { statut('Déconnecté de la classe.', 'erreur'); C.role = null; clearInterval(C.tVue); majBarre(); $('classe-choix').hidden = false; bandeau('Déconnecté de la classe', 3000, 'erreur'); });
    });
    peer.on('error', err => {
      statut(err.type === 'peer-unavailable' ? 'Classe ' + code + ' introuvable : vérifie le code.' : 'Erreur de connexion : ' + (err.type || err.message), 'erreur');
    });
  }
  function leverMain() {
    if (C.role !== 'eleve' || !C.conn || !C.conn.open) return;
    C.main = !C.main; C.conn.send({ t: 'main', leve: C.main });
    bandeau(C.main ? '✋ Main levée : le professeur est prévenu' : 'Main baissée', 2500, C.main ? 'ok' : '');
    majBarre();
  }

  /* ---------- barre d'état (en haut à gauche) ---------- */
  function majBarre() {
    const b = $('classe-barre'); if (!b) return;
    if (!C.role) { b.hidden = true; return; }
    b.hidden = false;
    if (C.role === 'prof') {
      const L = Object.values(C.eleves);
      $('classe-titre').textContent = '👨‍🏫 Classe ' + C.code + ' · ' + L.length + ' élève' + (L.length > 1 ? 's' : '') + (L.some(e => e.main) ? ' · ✋' : '');
      $('classe-liste').innerHTML = L.length ? L.map(e => '<li>' + (e.main ? '✋ ' : '') + '<b>' + esc(e.nom) + '</b> — ' + esc(e.vue) + '</li>').join('')
        : '<li>En attente des élèves… (code ' + C.code + ')</li>';
      $('classe-suivre').hidden = $('classe-main').hidden = true;
      const ul = $('classe-prof-liste'); if (ul) ul.innerHTML = $('classe-liste').innerHTML;
    } else {
      $('classe-titre').textContent = '👥 Classe ' + C.code;
      $('classe-liste').innerHTML = '';
      $('classe-suivre').hidden = $('classe-main').hidden = false;
      $('classe-suivre').textContent = 'Suivre le prof : ' + (C.suivre ? 'OUI' : 'NON');
      $('classe-suivre').classList.toggle('on', C.suivre);
      $('classe-main').textContent = C.main ? '✋ Baisser la main' : '✋ Lever la main';
      $('classe-main').classList.toggle('on', !!C.main);
    }
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

  /* ---------- démarrage ---------- */
  function init() {
    try { const p = localStorage.getItem('f16-prenom'); if (p) $('classe-nom').value = p; } catch (e) {}
    $('classe-creer').onclick = creer;
    $('classe-rejoindre').onclick = rejoindre;
    $('classe-code').addEventListener('keydown', e => { if (e.key === 'Enter') rejoindre(); });
    $('classe-suivre').onclick = () => { C.suivre = !C.suivre; if (C.suivre && C.dernier) appliquer(C.dernier); majBarre(); };
    $('classe-main').onclick = leverMain;
    $('classe-titre').onclick = () => { if (C.role === 'prof') $('classe-liste').hidden = !$('classe-liste').hidden; };
    // lien direct : ...?classe=1234 remplit le code
    const q = new URLSearchParams(location.search).get('classe');
    if (q) { $('classe-code').value = q; const d = $('classe'); if (d) d.open = true; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
