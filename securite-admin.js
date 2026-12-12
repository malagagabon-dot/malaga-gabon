/* MALAGA — securite-admin.js : détection d'activités suspectes + onglet admin « Sécurité »
   Détection calculée côté admin à partir de "visites" (7 derniers jours).
   Décisions stockées dans "securiteDecisions" ; blocages dans "appareilsBloques" et "comptesBloques".
   Seuils réglables dans SEUILS. */
(function () {
  'use strict';
  var SEUILS = { brute: 3, bruteEleve: 6, multiComptes: 3, multiEleve: 5, geoPays: 2, botPages: 25, botSecondes: 60, rafale: 15, rafaleMinutes: 10, adminAnon: 5 };
  var VIS = [], ALERTES = [], DEC = {}, BLOQ_APP = {}, BLOQ_CPT = {}, FILTRE = 'ouvertes', OUVERT = null;
  var ADMIN_UID = null, demarre = false, premier = true, VUS = {}, NOMS = {};

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(c) { c = String(c || '').toLowerCase().replace(/\.html$/, '').replace(/^\/+/, ''); return (!c || c === 'accueil') ? 'index' : c; }
  function jour(t) { return t.toLocaleDateString('fr-CA'); }
  function quand(t) { return t.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function getDb() { if (window.dbAdmin) return window.dbAdmin; try { if (window.firebase && firebase.firestore) return firebase.firestore(); } catch (e) {} return null; }
  function ts() { try { return firebase.firestore.FieldValue.serverTimestamp(); } catch (e) { return new Date(); } }
  var CARD = 'border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:12px 14px;background:rgba(127,127,127,.07);';
  var NIV = { 3: ['🔴 Élevé', '#c0392b'], 2: ['🟠 Moyen', '#d68910'], 1: ['🟡 Faible', '#b7950b'] };
  var STAT = { ouverte: '⏳ À examiner', accepte: '✅ Acceptée', corrige: '🛠️ Corrigée', bloque: '🚫 Bloquée' };

  /* ───────────── Détection ───────────── */
  function calculer() {
    var now = Date.now(), L = [], sv = {}, si = {};
    VIS.forEach(function (o) {
      if (o.type === 'engagement' && o.j && o.j.v) sv[o.session] = o.j.v;
      var x = si[o.session] || (si[o.session] = { pays: '', ville: '', app: '', uid: null });
      if (o.pays && !x.pays) x.pays = o.pays; if (o.ville && !x.ville) x.ville = o.ville;
      if (o.app && !x.app) x.app = o.app; if (o.uid && !x.uid) x.uid = o.uid;
    });
    function mk(type, id, cle, niv, titre, detail, t, c) {
      c = c || {}; var x = si[c.session] || {};
      L.push({ id: id, cle: cle, type: type, niv: niv, titre: titre, detail: detail, t: t, vid: c.vid || sv[c.session] || null, uid: c.uid || null, uids: c.uids || [],
        pays: x.pays || '', ville: x.ville || '', app: x.app || '', docIds: c.docIds || [], session: c.session || null });
    }

    /* 1. Tentatives de connexion répétées en erreur (force brute) */
    var br = {};
    VIS.forEach(function (o) {
      if (o.type !== 'engagement' || !/connexion|reinitialiser/.test(o.cible) || now - o.t > 864e5) return;
      var err = ((o.j && o.j.e) || []).filter(function (e) { return String(e).indexOf('erreur') === 0; });
      if (!err.length) return;
      var k = sv[o.session] || o.session, b = br[k] || (br[k] = { n: 0, codes: {}, ids: [], t: o.t, s: o.session });
      b.n += err.length; b.ids.push(o.id); err.forEach(function (e) { b.codes[e] = 1; }); if (o.t > b.t) { b.t = o.t; b.s = o.session; }
    });
    Object.keys(br).forEach(function (k) {
      var b = br[k]; if (b.n < SEUILS.brute) return;
      mk('brute', 'brute|' + k + '|' + jour(b.t), 'brute|' + k, b.n >= SEUILS.bruteEleve ? 3 : 2, 'Tentatives de connexion répétées en erreur',
        b.n + ' erreur(s) de connexion/inscription en 24 h depuis le même appareil. Codes : ' + Object.keys(b.codes).slice(0, 4).join(', '), b.t, { session: b.s, docIds: b.ids });
    });

    /* 2. Un même appareil utilise plusieurs comptes */
    var mv = {};
    VIS.forEach(function (o) {
      if (o.type !== 'engagement' || !o.uid || !o.j || !o.j.v) return;
      var m = mv[o.j.v] || (mv[o.j.v] = { u: {}, ids: [], t: o.t, s: o.session }); m.u[o.uid] = 1; m.ids.push(o.id); if (o.t > m.t) { m.t = o.t; m.s = o.session; }
    });
    Object.keys(mv).forEach(function (v) {
      var us = Object.keys(mv[v].u); if (us.length < SEUILS.multiComptes) return;
      mk('multi', 'multi|' + v, 'multi|' + v, us.length >= SEUILS.multiEleve ? 3 : 2, 'Un même appareil utilise plusieurs comptes',
        us.length + ' comptes différents depuis le même appareil en 7 jours (compte partagé, création de faux comptes ou vol de comptes).', mv[v].t, { session: mv[v].s, vid: v, uids: us, docIds: mv[v].ids });
    });

    /* 3. Compte vu depuis plusieurs pays le même jour */
    var g = {};
    VIS.forEach(function (o) {
      if (o.type !== 'page' || !o.uid) return;
      var k = o.uid + '|' + jour(o.t), x = g[k] || (g[k] = { p: {}, ids: [], t: o.t, s: o.session, uid: o.uid });
      if (o.pays) x.p[o.pays] = 1; x.ids.push(o.id); if (o.t > x.t) { x.t = o.t; x.s = o.session; }
    });
    Object.keys(g).forEach(function (k) {
      var x = g[k], ps = Object.keys(x.p); if (ps.length < SEUILS.geoPays) return;
      mk('geo', 'geo|' + k, 'geo|' + x.uid, 3, 'Compte utilisé depuis plusieurs pays', 'Même compte vu depuis ' + ps.length + ' pays le même jour : ' + ps.join(', ') + ' (possible vol de compte).', x.t, { session: x.s, uid: x.uid, docIds: x.ids });
    });

    /* 4. Accès à la page admin */
    var ad = {}, anon = {};
    VIS.forEach(function (o) {
      if (o.type !== 'page' || o.cible !== 'admin') return;
      if (o.uid) {
        if (!ADMIN_UID || o.uid === ADMIN_UID) return;
        var k = o.uid + '|' + jour(o.t), a = ad[k] || (ad[k] = { ids: [], t: o.t, s: o.session, uid: o.uid }); a.ids.push(o.id); if (o.t > a.t) a.t = o.t;
      } else { var d = jour(o.t), z = anon[d] || (anon[d] = { s: {}, ids: [], t: o.t }); z.s[o.session] = 1; z.ids.push(o.id); if (o.t > z.t) z.t = o.t; }
    });
    Object.keys(ad).forEach(function (k) { var a = ad[k]; mk('adm', 'adm|' + k, 'adm|' + a.uid, 3, 'Compte non administrateur sur la page admin', 'Un compte membre a ouvert la page d\'administration (tentative d\'accès non autorisé).', a.t, { session: a.s, uid: a.uid, docIds: a.ids }); });
    Object.keys(anon).forEach(function (d) { var z = anon[d], n = Object.keys(z.s).length; if (n >= SEUILS.adminAnon) mk('admanon', 'admanon|' + d, 'admanon', 1, 'Visites anonymes sur la page admin', n + ' visiteurs non connectés ont ouvert la page admin le ' + d + '.', z.t, { docIds: z.ids }); });

    /* 5. Navigation automatisée (robot) */
    var ps = {};
    VIS.forEach(function (o) { if (o.type === 'page') (ps[o.session] = ps[o.session] || []).push(o); });
    Object.keys(ps).forEach(function (s) {
      var a = ps[s]; if (a.length < SEUILS.botPages) return;
      var best = 0, i = 0; for (var j = 0; j < a.length; j++) { while (a[j].t - a[i].t > SEUILS.botSecondes * 1000) i++; if (j - i + 1 > best) best = j - i + 1; }
      if (best >= SEUILS.botPages) mk('bot', 'bot|' + s, 'bot|' + (sv[s] || s), 3, 'Navigation automatisée probable', best + ' pages ouvertes en ' + SEUILS.botSecondes + ' s (rythme non humain).', a[a.length - 1].t, { session: s, docIds: a.map(function (o) { return o.id; }) });
    });

    /* 6. Afflux anormal de visiteurs anonymes */
    var first = [];
    Object.keys(ps).forEach(function (s) { if (!(si[s] && si[s].uid)) first.push({ t: ps[s][0].t, s: s, ids: ps[s].map(function (o) { return o.id; }) }); });
    first.sort(function (a, b) { return a.t - b.t; });
    var vusJ = {}, w = 0;
    for (var e = 0; e < first.length; e++) {
      while (first[e].t - first[w].t > SEUILS.rafaleMinutes * 60000) w++;
      var n = e - w + 1, dj = jour(first[e].t);
      if (n >= SEUILS.rafale && !vusJ[dj]) {
        vusJ[dj] = 1; var ids = []; for (var q = w; q <= e; q++) ids = ids.concat(first[q].ids);
        mk('rafale', 'rafale|' + dj + '-' + first[w].t.getHours(), 'rafale', 2, 'Afflux anormal de visiteurs anonymes', n + ' nouveaux visiteurs anonymes en ' + SEUILS.rafaleMinutes + ' min (campagne légitime ou attaque).', first[e].t, { session: first[e].s, docIds: ids });
      }
    }

    ALERTES = L.map(function (a) {
      var d = DEC[a.id], ok = DEC['ok|' + a.cle];
      a.statut = d ? d.statut : (ok ? 'accepte' : 'ouverte'); return a;
    }).filter(function (a) { return a.statut !== 'supprime'; }).sort(function (a, b) { return (b.niv - a.niv) || (b.t - a.t); });

    var ouv = ALERTES.filter(function (a) { return a.statut === 'ouverte'; });
    window.secuNbOuvertes = ouv.length;
    if (!premier) ouv.forEach(function (a) { if (!VUS[a.id] && a.niv >= 2) toast('🛡️ Alerte de sécurité : ' + a.titre); });
    ouv.forEach(function (a) { VUS[a.id] = 1; }); premier = false;
    try { if (window.rendreAlertesAdmin) window.rendreAlertesAdmin(); } catch (e2) {}
    var bd = document.getElementById('badgeSecu'); if (bd) bd.textContent = ouv.length;
    rendre();
  }

  function toast(msg) {
    try {
      var t = document.createElement('div'); t.textContent = msg;
      t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#c0392b;color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:700;z-index:99999;box-shadow:0 4px 14px rgba(0,0,0,.35);max-width:90vw';
      document.body.appendChild(t); setTimeout(function () { t.remove(); }, 7000);
      if (window.Notification && Notification.permission === 'granted') new Notification('MALAGA — Sécurité', { body: msg });
    } catch (e) {}
  }

  /* ───────────── Actions ───────────── */
  function decider(a, statut) {
    var id = statut === 'accepte' ? 'ok|' + a.cle : a.id;
    return getDb().collection('securiteDecisions').doc(id).set({ statut: statut, alerteId: a.id, type: a.type, cle: a.cle, date: ts(), par: ADMIN_UID || null });
  }
  function cible(a) { return { vid: a.vid || null, uid: (a.type === 'geo' || a.type === 'adm') ? a.uid : null }; }
  function agir(a, act) {
    var d = getDb(); if (!d) return;
    var p;
    if (act === 'accepte' || act === 'corrige') p = decider(a, act);
    else if (act === 'bloquer') {
      var c = cible(a), ops = [];
      if (c.vid) ops.push(d.collection('appareilsBloques').doc(c.vid).set({ motif: a.titre, alerteId: a.id, date: ts() }));
      if (c.uid) ops.push(d.collection('comptesBloques').doc(c.uid).set({ motif: a.titre, alerteId: a.id, date: ts() }));
      if (!ops.length) { alert('Aucun appareil ni compte identifiable à bloquer pour cette alerte.'); return; }
      p = Promise.all(ops).then(function () { return decider(a, 'bloque'); });
    } else if (act === 'supprimer') {
      if (!confirm('Supprimer cette alerte et les ' + a.docIds.length + ' trace(s) de visite associées ? Action définitive.')) return;
      var ids = a.docIds.slice(), chain = Promise.resolve();
      for (var i = 0; i < ids.length; i += 400) (function (part) {
        chain = chain.then(function () { var b = d.batch(); part.forEach(function (id) { b.delete(d.collection('visites').doc(id)); }); return b.commit(); });
      })(ids.slice(i, i + 400));
      p = chain.then(function () { return decider(a, 'supprime'); });
    } else if (act === 'rouvrir') {
      p = Promise.all([d.collection('securiteDecisions').doc(a.id).delete(), d.collection('securiteDecisions').doc('ok|' + a.cle).delete()]);
    }
    if (p) p.then(function () { OUVERT = null; }).catch(function (e) { alert('Erreur : ' + (e && e.message ? e.message : e)); });
  }
  function debloquer(coll, id) {
    if (!confirm('Débloquer ' + id + ' ?')) return;
    getDb().collection(coll).doc(id).delete().catch(function (e) { alert('Erreur : ' + e.message); });
  }
  function nomMembre(uid, cb) {
    if (NOMS[uid]) return cb(NOMS[uid]);
    getDb().collection('users').doc(uid).get().then(function (s) {
      var u = s.exists ? s.data() : {}; NOMS[uid] = (u.nom || u.displayName || u.pseudo || [u.prenom, u.nomFamille].filter(Boolean).join(' ') || u.email || 'Membre') + (u.email ? ' · ' + u.email : ''); cb(NOMS[uid]);
    }).catch(function () { cb('Membre'); });
  }

  /* ───────────── Affichage ───────────── */
  function detailHtml(a) {
    var c = cible(a), evs = VIS.filter(function (o) { return a.docIds.indexOf(o.id) >= 0; }).sort(function (x, y) { return x.t - y.t; }).slice(-15);
    var h = '<div style="padding:10px 4px"><div style="font-size:13px;line-height:1.5"><b>' + esc(a.titre) + '</b><br>' + esc(a.detail) + '</div>' +
      '<div style="font-size:12px;opacity:.8;margin:8px 0;line-height:1.6">📱 ' + esc(a.app || '—') + '<br>📍 ' + esc([a.ville, a.pays].filter(Boolean).join(', ') || '—') +
      '<br>🆔 Appareil : <code>' + esc(a.vid || 'non identifié') + '</code>' +
      (a.uid ? '<br>👤 Compte : <span id="secuNom-' + esc(a.id) + '">…</span>' : '') + (a.uids.length ? '<br>👥 ' + a.uids.length + ' comptes liés' : '') + '</div>';
    if (evs.length) h += '<div style="font-size:12px;opacity:.85;margin-bottom:8px"><b>Chronologie</b><br>' + evs.map(function (o) { return esc(quand(o.t)) + ' · ' + esc(o.type === 'page' ? 'page ' + o.cible : 'mesure ' + o.cible); }).join('<br>') + '</div>';
    var bt = 'padding:7px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer;font-weight:700;font-size:12px;margin:3px 4px 3px 0;';
    if (a.statut === 'ouverte') {
      h += '<button style="' + bt + '" data-act="accepte" data-id="' + esc(a.id) + '">✅ Accepter</button><button style="' + bt + '" data-act="corrige" data-id="' + esc(a.id) + '">🛠️ Corrigé</button>' +
        '<button style="' + bt + ((c.vid || c.uid) ? 'border-color:#c0392b;color:#c0392b;' : 'opacity:.4;') + '" data-act="bloquer" data-id="' + esc(a.id) + '">🚫 Bloquer</button><button style="' + bt + '" data-act="supprimer" data-id="' + esc(a.id) + '">🗑️ Supprimer</button>' +
        '<div style="font-size:11px;opacity:.65;margin-top:6px">Accepter = ne plus signaler ce motif pour cet appareil/compte. Bloquer = l\'appareil et/ou le compte ne peut plus utiliser le site.</div>';
    } else h += '<button style="' + bt + '" data-act="rouvrir" data-id="' + esc(a.id) + '">↩️ Rouvrir</button>';
    return h + '</div>';
  }

  function rendre() {
    var box = document.getElementById('secuBody'); if (!box) return;
    var ouv = ALERTES.filter(function (a) { return a.statut === 'ouverte'; });
    var liste = ALERTES.filter(function (a) { return FILTRE === 'toutes' || (FILTRE === 'ouvertes' ? a.statut === 'ouverte' : a.statut !== 'ouverte'); });
    function cnt(n) { return ouv.filter(function (a) { return a.niv === n; }).length; }
    function carte(t, v, col) { return '<div style="' + CARD + '"><div style="font-size:12px;opacity:.7">' + t + '</div><div style="font-size:24px;font-weight:800;color:' + (col || 'inherit') + '">' + v + '</div></div>'; }
    var h = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-bottom:12px">' +
      carte('À examiner', ouv.length) + carte('🔴 Élevé', cnt(3), '#c0392b') + carte('🟠 Moyen', cnt(2), '#d68910') + carte('🟡 Faible', cnt(1), '#b7950b') +
      carte('🚫 Bloqués', Object.keys(BLOQ_APP).length + Object.keys(BLOQ_CPT).length) + '</div>';
    h += '<div style="' + CARD + '"><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="text-align:left;opacity:.7"><th>Niveau</th><th>Date</th><th>Motif</th><th>Lieu</th><th>Statut</th><th></th></tr>';
    if (!liste.length) h += '<tr><td colspan="6" style="padding:14px 4px;opacity:.7">Aucune alerte dans cette vue. ✅</td></tr>';
    liste.forEach(function (a) {
      h += '<tr style="border-top:1px solid rgba(127,127,127,.25)"><td style="padding:7px 4px;white-space:nowrap;color:' + NIV[a.niv][1] + ';font-weight:700">' + NIV[a.niv][0] + '</td><td style="white-space:nowrap">' + esc(quand(a.t)) + '</td><td>' + esc(a.titre) + '</td><td>' + esc([a.ville, a.pays].filter(Boolean).join(', ') || '—') + '</td><td style="white-space:nowrap">' + esc(STAT[a.statut] || a.statut) + '</td><td><button type="button" data-ins="' + esc(a.id) + '" style="padding:5px 10px;border-radius:10px;border:1px solid #0A7A45;background:transparent;color:inherit;cursor:pointer;font-weight:700">🔍</button></td></tr>';
      if (OUVERT === a.id) h += '<tr><td colspan="6" style="background:rgba(127,127,127,.08);border-radius:8px">' + detailHtml(a) + '</td></tr>';
    });
    h += '</table></div></div>';
    var bl = Object.keys(BLOQ_APP).map(function (id) { return ['appareilsBloques', id, '📱 Appareil', BLOQ_APP[id]]; }).concat(Object.keys(BLOQ_CPT).map(function (id) { return ['comptesBloques', id, '👤 Compte', BLOQ_CPT[id]]; }));
    h += '<div style="' + CARD + 'margin-top:14px"><b>🚫 Appareils et comptes bloqués</b>' + (bl.length ? '<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px">' + bl.map(function (b) { return '<tr style="border-top:1px solid rgba(127,127,127,.25)"><td style="padding:6px 4px">' + b[2] + '</td><td><code>' + esc(b[1]) + '</code></td><td>' + esc((b[3] && b[3].motif) || '') + '</td><td><button type="button" data-deb="' + esc(b[0]) + '|' + esc(b[1]) + '" style="padding:5px 10px;border-radius:10px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer">Débloquer</button></td></tr>'; }).join('') + '</table>' : '<p style="opacity:.7;font-size:13px">Aucun blocage actif.</p>') + '</div>';
    box.innerHTML = h;
    var ouvA = ALERTES.filter(function (a) { return a.id === OUVERT; })[0];
    if (ouvA && ouvA.uid) nomMembre(ouvA.uid, function (n) { var el = document.getElementById('secuNom-' + ouvA.id); if (el) el.textContent = n; });
    document.querySelectorAll('#secuFiltres [data-f]').forEach(function (b) {
      var on = b.getAttribute('data-f') === FILTRE;
      b.style.cssText = 'padding:6px 12px;border-radius:16px;border:1px solid #0A7A45;cursor:pointer;font-weight:700;' + (on ? 'background:#0A7A45;color:#fff;' : 'background:transparent;color:inherit;');
    });
  }

  /* ───────────── Écoute Firestore ───────────── */
  function demarrer() {
    if (demarre) return;
    var d = getDb(), nom = document.getElementById('adminName');
    if (!d || !nom || !nom.textContent) return;
    demarre = true;
    try { ADMIN_UID = firebase.auth().currentUser.uid; } catch (e) { ADMIN_UID = null; }
    var depuis = new Date(Date.now() - 7 * 864e5);
    d.collection('visites').where('dateCreation', '>=', depuis).orderBy('dateCreation', 'desc').limit(3000).onSnapshot(function (snap) {
      VIS = [];
      snap.forEach(function (x) {
        var v = x.data(); if (!v.dateCreation || (v.type !== 'page' && v.type !== 'engagement')) return;
        var j = null; if (v.type === 'engagement') { try { j = JSON.parse(v.titre || '{}'); } catch (e) { j = {}; } }
        VIS.push({ id: x.id, type: v.type, cible: norm(v.cible), session: v.session || x.id, uid: v.uid || null, pays: v.pays || '', ville: v.ville || '', app: v.appareil || '', t: v.dateCreation.toDate(), j: j });
      });
      VIS.sort(function (a, b) { return a.t - b.t; }); calculer();
    }, function (e) { console.warn('sécurité visites :', e); demarre = false; });
    d.collection('securiteDecisions').onSnapshot(function (s) { DEC = {}; s.forEach(function (x) { DEC[x.id] = x.data(); }); calculer(); }, function (e) { console.warn('sécurité décisions :', e); });
    d.collection('appareilsBloques').onSnapshot(function (s) { BLOQ_APP = {}; s.forEach(function (x) { BLOQ_APP[x.id] = x.data(); }); rendre(); }, function () {});
    d.collection('comptesBloques').onSnapshot(function (s) { BLOQ_CPT = {}; s.forEach(function (x) { BLOQ_CPT[x.id] = x.data(); }); rendre(); }, function () {});
  }

  /* ───────────── Injection dans l'admin ───────────── */
  function injecter() {
    try {
      if (document.getElementById('page-securite')) return true;
      var pg = document.getElementById('page-connexions'), navSrc = document.querySelector('a.nav-item[data-page="connexions"]');
      if (!pg || !navSrc) return false;
      var sec = document.createElement('div'); sec.id = 'page-securite'; sec.className = 'page';
      sec.innerHTML = '<h2 style="margin:0 0 4px">🛡️ Sécurité des connexions</h2><p style="margin:0 0 10px;font-size:12px;opacity:.7">Détection d\'activités suspectes sur 7 jours : force brute, comptes partagés ou piratés, robots, accès admin non autorisé, afflux anormal.</p>' +
        '<div id="secuFiltres" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button type="button" data-f="ouvertes">À examiner</button><button type="button" data-f="traitees">Traitées</button><button type="button" data-f="toutes">Toutes</button></div><div id="secuBody">Chargement…</div>';
      var apres = document.getElementById('page-engagement') || pg; apres.parentNode.insertBefore(sec, apres.nextSibling);
      var nav = navSrc.cloneNode(false);
      nav.setAttribute('onclick', "showPage('securite')"); nav.setAttribute('data-page', 'securite'); nav.classList.remove('active');
      nav.innerHTML = '<span class="nav-icon">🛡️</span> Sécurité <span class="nav-badge danger" id="badgeSecu">' + ouvCount() + '</span>';
      var ref = document.querySelector('a.nav-item[data-eng]') || navSrc; ref.parentNode.insertBefore(nav, ref.nextSibling);

      sec.addEventListener('click', function (ev) {
        var f = ev.target.closest('[data-f]'); if (f) { FILTRE = f.getAttribute('data-f'); rendre(); return; }
        var i = ev.target.closest('[data-ins]'); if (i) { var id = i.getAttribute('data-ins'); OUVERT = OUVERT === id ? null : id; rendre(); return; }
        var b = ev.target.closest('[data-act]'); if (b) { var a = ALERTES.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (a) agir(a, b.getAttribute('data-act')); return; }
        var db2 = ev.target.closest('[data-deb]'); if (db2) { var p = db2.getAttribute('data-deb').split('|'); debloquer(p[0], p.slice(1).join('|')); }
      });
      if (window.MutationObserver) new MutationObserver(function () {
        if (!sec.classList.contains('active')) return;
        var en = document.getElementById('page-engagement'); if (en) { en.classList.remove('active'); en.style.display = 'none'; }
        var t = document.getElementById('topbarTitle'); if (t) t.textContent = '🛡️ Sécurité';
        demarrer(); rendre();
      }).observe(sec, { attributes: true, attributeFilter: ['class'] });
      return true;
    } catch (e) { console.warn('sécurité admin :', e); return true; }
  }
  function ouvCount() { return ALERTES.filter(function (a) { return a.statut === 'ouverte'; }).length; }

  var essais = 0;
  var iv = setInterval(function () { essais++; injecter(); demarrer(); if ((demarre && document.getElementById('page-securite')) || essais > 240) clearInterval(iv); }, 1000);
})();
