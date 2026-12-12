/* MALAGA — admin-engagement.js : onglet admin « Engagement » (porte d'entrée incluse) */
(function () {
  'use strict';
  var CACHE = null, JOURS = 7;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s) { s = Math.round(s || 0); if (s < 60) return s + ' s'; var m = Math.floor(s / 60), r = s % 60; return m + ' min' + (r ? ' ' + r + ' s' : ''); }
  function norm(c) { c = String(c || '').toLowerCase().replace(/\.html$/, '').replace(/^\/+/, ''); return (!c || c === 'accueil') ? 'index' : c; }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
  var CARD = 'border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:12px 14px;background:rgba(127,127,127,.07);';
  var TR = '<tr style="border-top:1px solid rgba(127,127,127,.25)">';

  window.engDureeHtml = function (e) {
    if (!e || !e.sec) return '';
    return '<div style="font-size:11px;opacity:.75">⏱ ' + fmt(e.sec) + ' · ' + Object.keys(e.pages).length + ' page(s)</div>';
  };

  function carte(t, v, sub) { return '<div style="' + CARD + '"><div style="font-size:12px;opacity:.7">' + esc(t) + '</div><div style="font-size:22px;font-weight:800;margin:2px 0">' + esc(v) + '</div><div style="font-size:11px;opacity:.65">' + esc(sub || '') + '</div></div>'; }
  function barre(lib, val, tot, col, extra) {
    var p = pct(val, tot);
    return '<div style="margin:7px 0"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span>' + esc(lib) + '</span><span><b>' + val + '</b> · ' + p + ' %' + (extra || '') + '</span></div><div style="height:8px;border-radius:4px;background:rgba(127,127,127,.2)"><div style="height:8px;border-radius:4px;width:' + p + '%;background:' + (col || '#0A7A45') + '"></div></div></div>';
  }
  function getDb() {
    if (window.dbAdmin) return window.dbAdmin;
    try { if (window.firebase && firebase.firestore) return firebase.firestore(); } catch (e) {}
    return null;
  }

  function charger() {
    var box = document.getElementById('engBody'); if (!box) return;
    var dbx = getDb();
    if (!dbx) { box.textContent = 'Base non prête, rouvrez l\'onglet.'; return; }
    box.textContent = 'Chargement…';
    var since = new Date(Date.now() - 30 * 864e5);
    dbx.collection('visites').where('dateCreation', '>=', since).orderBy('dateCreation', 'desc').limit(5000).get().then(function (snap) {
      var docs = [];
      snap.forEach(function (d) {
        var v = d.data();
        if (!v.dateCreation || (v.type !== 'page' && v.type !== 'engagement')) return;
        var j = null;
        if (v.type === 'engagement') { try { j = JSON.parse(v.titre || '{}'); } catch (e) { j = {}; } }
        docs.push({ type: v.type, cible: norm(v.cible), session: v.session || d.id, uid: v.uid || null, app: v.appareil || '', t: v.dateCreation.toDate(), j: j });
      });
      CACHE = docs; rendre();
    }).catch(function (e) { console.error(e); box.textContent = 'Erreur de chargement : ' + e.message; });
  }

  function rendre() {
    var box = document.getElementById('engBody'); if (!box || !CACHE) return;
    var cut;
    if (JOURS === 1) { var d0 = new Date(); d0.setHours(0, 0, 0, 0); cut = d0.getTime(); } else cut = Date.now() - JOURS * 864e5;
    var docs = CACHE.filter(function (o) { return o.t.getTime() >= cut; }).sort(function (a, b) { return a.t - b.t; });
    var S = {}, hasEng = false;
    docs.forEach(function (o) {
      var k = o.session + '|' + o.t.toLocaleDateString('fr-CA');
      var s = S[k] || (S[k] = { k: k, uid: null, vid: null, src: null, app: '', pages: [], pagesEng: {}, lastEng: null, sec: 0, actions: {}, steps: {} });
      if (o.uid) s.uid = o.uid;
      if (o.app && !s.app) s.app = o.app;
      if (o.type === 'page') { if (s.pages[s.pages.length - 1] !== o.cible) s.pages.push(o.cible); return; }
      hasEng = true;
      var j = o.j || {};
      s.sec += j.d || 0; s.lastEng = o.cible;
      if (j.v && !s.vid) s.vid = j.v;
      if (j.r && !s.src) s.src = j.r + (j.c ? ' · ' + j.c : '');
      s.pagesEng[o.cible] = (s.pagesEng[o.cible] || 0) + (j.d || 0);
      var a = j.a || {}; Object.keys(a).forEach(function (n) { s.actions[n] = (s.actions[n] || 0) + a[n]; });
      var st = s.steps[o.cible] || (s.steps[o.cible] = {}); (j.e || []).forEach(function (e) { st[e] = 1; });
    });
    var list = Object.keys(S).map(function (k) { return S[k]; });
    var total = list.length;
    var r = document.getElementById('engResume'); if (r) r.textContent = total + ' session(s) · ' + docs.length + ' mesures';
    if (!total) { box.innerHTML = '<p>Aucune visite sur cette période.</p>'; return; }

    function nbPages(s) { return s.pages.length || Object.keys(s.pagesEng).length; }
    var avecTemps = list.filter(function (s) { return s.sec > 0; });
    var moy = avecTemps.length ? avecTemps.reduce(function (a, s) { return a + s.sec; }, 0) / avecTemps.length : 0;
    var tri = avecTemps.map(function (s) { return s.sec; }).sort(function (a, b) { return a - b; });
    var med = tri.length ? tri[Math.floor(tri.length / 2)] : 0;
    var rebonds = list.filter(function (s) { return nbPages(s) <= 1; }).length;
    var membres = list.filter(function (s) { return s.uid; }).length;
    var pagesMoy = list.reduce(function (a, s) { return a + nbPages(s); }, 0) / total;
    var vids = {};
    list.forEach(function (s) { if (s.vid) { (vids[s.vid] = vids[s.vid] || {})[s.k.split('|')[1]] = 1; } });
    var nv = Object.keys(vids).length;
    var rev = Object.keys(vids).filter(function (v) { return Object.keys(vids[v]).length > 1; }).length;

    var P = {};
    function pp(p) { return P[p] || (P[p] = { vues: 0, sec: 0, nsec: 0, sorties: 0 }); }
    list.forEach(function (s) {
      var seen = {};
      s.pages.forEach(function (p) { seen[p] = 1; });
      Object.keys(s.pagesEng).forEach(function (p) { seen[p] = 1; });
      Object.keys(seen).forEach(function (p) { pp(p).vues++; });
      Object.keys(s.pagesEng).forEach(function (p) { if (s.pagesEng[p] > 0) { pp(p).sec += s.pagesEng[p]; pp(p).nsec++; } });
      var last = s.pages.length ? s.pages[s.pages.length - 1] : s.lastEng;
      if (last) pp(last).sorties++;
    });
    var lignesPages = Object.keys(P).sort(function (a, b) { return P[b].vues - P[a].vues; }).slice(0, 12);

    function entonnoir(re, defs) {
      var ses = list.filter(function (s) { return s.pages.some(function (p) { return re.test(p); }) || Object.keys(s.pagesEng).some(function (p) { return re.test(p); }); });
      function compter(test) { return ses.filter(function (s) { return Object.keys(s.steps).some(function (p) { return re.test(p) && Object.keys(s.steps[p]).some(test); }); }).length; }
      var rows = defs.map(function (d) { return { nom: d[0], val: d[1] ? compter(function (e) { return e === d[1]; }) : ses.length }; });
      var codes = {};
      ses.forEach(function (s) { Object.keys(s.steps).forEach(function (p) { if (re.test(p)) Object.keys(s.steps[p]).forEach(function (e) { if (e.indexOf('erreur:') === 0) codes[e.slice(7)] = (codes[e.slice(7)] || 0) + 1; }); }); });
      return { n: ses.length, rows: rows, err: compter(function (e) { return e.indexOf('erreur') === 0; }), codes: codes };
    }
    function htmlEntonnoir(titre, f) {
      var h = '<div style="' + CARD + '"><b>' + esc(titre) + '</b>';
      if (!f.n) return h + '<p style="opacity:.7;font-size:13px">Aucune visite de cette page sur la période.</p></div>';
      var prev = f.n;
      f.rows.forEach(function (r, i) {
        h += barre(r.nom, r.val, f.n, '#0A7A45', i ? ' <span style="color:#c0392b">(−' + pct(prev - r.val, prev) + ' % vs étape précédente)</span>' : '');
        prev = r.val;
      });
      h += barre('Erreurs vues', f.err, f.n, '#c0392b');
      var cs = Object.keys(f.codes).sort(function (a, b) { return f.codes[b] - f.codes[a]; }).slice(0, 4);
      if (cs.length) h += '<div style="font-size:12px;opacity:.8;margin-top:6px">Erreurs fréquentes : ' + cs.map(function (c) { return '<code>' + esc(c) + '</code> ×' + f.codes[c]; }).join(' · ') + '</div>';
      return h + '</div>';
    }
    var pub = entonnoir(/publier/, [['Formulaire ouvert', null], ['Saisie commencée', 'saisie'], ['Photos ajoutées', 'photos'], ['Envoi tenté', 'envoi']]);
    var ins = entonnoir(/connexion|inscription/, [['Page ouverte', null], ['Saisie commencée', 'saisie'], ['Envoi tenté', 'envoi']]);

    var A = {};
    list.forEach(function (s) { Object.keys(s.actions).forEach(function (n) { A[n] = (A[n] || 0) + s.actions[n]; }); });
    var topA = Object.keys(A).sort(function (a, b) { return A[b] - A[a]; }).slice(0, 15);
    var maxA = topA.length ? A[topA[0]] : 1;

    var D = {};
    list.forEach(function (s) { var t = (s.app || '').split(' · ')[0] || 'Inconnu'; var d = D[t] || (D[t] = { n: 0, sec: 0, ns: 0 }); d.n++; if (s.sec > 0) { d.sec += s.sec; d.ns++; } });

    /* Porte d'entrée et page d'arrivée */
    var SRC = {}, ENT = {};
    list.forEach(function (s) {
      var n = s.src || 'Non mesuré'; var x = SRC[n] || (SRC[n] = { n: 0, reb: 0, sec: 0, ns: 0, mem: 0 });
      x.n++; if (nbPages(s) <= 1) x.reb++; if (s.sec > 0) { x.sec += s.sec; x.ns++; } if (s.uid) x.mem++;
      var p = s.pages[0] || s.lastEng;
      if (p) { var e = ENT[p] || (ENT[p] = { n: 0, reb: 0 }); e.n++; if (nbPages(s) <= 1) e.reb++; }
    });
    var srcTri = Object.keys(SRC).sort(function (a, b) { return SRC[b].n - SRC[a].n; });
    var mauvaise = srcTri.filter(function (n) { return n !== 'Non mesuré' && SRC[n].n >= 5 && pct(SRC[n].reb, SRC[n].n) >= 70; })[0];

    var tips = [];
    if (mauvaise) tips.push('La source <b>' + esc(mauvaise) + '</b> envoie des visiteurs qui repartent aussitôt (rebond <b>' + pct(SRC[mauvaise].reb, SRC[mauvaise].n) + ' %</b>). Pistes : page d\'arrivée en phase avec le message de la publication, bouton d\'action visible sans défiler.');
    if (pct(rebonds, total) >= 50) tips.push('<b>' + pct(rebonds, total) + ' %</b> des visites s\'arrêtent après une seule page. Pistes : annonces et recherche visibles dès l\'ouverture, chargement plus léger, boutons clairs vers « Carte » et « Publier ».');
    if (avecTemps.length >= 5 && moy < 60) tips.push('Visite moyenne courte (<b>' + fmt(moy) + '</b>). Pistes : annonces suggérées en bas de page, filtres mémorisés, favoris pour inciter à revenir.');
    if (pub.n >= 3 && pct(pub.rows[3].val, pub.n) < 40) tips.push('Publication : seulement <b>' + pct(pub.rows[3].val, pub.n) + ' %</b> vont jusqu\'à l\'envoi. Pistes : moins de champs obligatoires, brouillon sauvegardé automatiquement, aide sur les photos.');
    var cp = Object.keys(pub.codes).sort(function (a, b) { return pub.codes[b] - pub.codes[a]; })[0];
    if (pub.err > 0) tips.push('Erreurs à la publication : <b>' + pub.err + '</b> session(s)' + (cp ? ', la plus fréquente « <code>' + esc(cp) + '</code> »' : '') + '. Pistes : nouvelle tentative automatique et barre de progression pour l\'envoi des photos.');
    if (JOURS > 1 && nv >= 5 && pct(rev, nv) < 20) tips.push('Peu de visiteurs reviennent (<b>' + pct(rev, nv) + ' %</b>). Pistes : notifications push pour les nouvelles annonces de leur zone, rappel après 7 jours sans visite, recherches enregistrées.');
    if (pct(membres, total) < 25) tips.push('Seulement <b>' + pct(membres, total) + ' %</b> des visites sont des membres connectés. Pistes : proposer l\'inscription au moment d\'un favori ou d\'un contact, pas dès l\'arrivée.');
    var ex = lignesPages.slice().sort(function (a, b) { return P[b].sorties - P[a].sorties; })[0];
    if (ex && P[ex].sorties > 0) tips.push('Page où l\'on quitte le plus : <b>' + esc(ex) + '</b> (' + P[ex].sorties + ' sorties). C\'est là qu\'il faut une action claire pour retenir le visiteur.');

    var lignesSrc = srcTri.map(function (n) { var x = SRC[n]; return TR + '<td style="padding:6px 4px"><b>' + esc(n) + '</b></td><td>' + x.n + '</td><td>' + pct(x.n, total) + ' %</td><td>' + (x.ns ? fmt(x.sec / x.ns) : '—') + '</td><td>' + pct(x.reb, x.n) + ' %</td><td>' + pct(x.mem, x.n) + ' %</td></tr>'; }).join('');
    var lignesEnt = Object.keys(ENT).sort(function (a, b) { return ENT[b].n - ENT[a].n; }).slice(0, 8).map(function (p) { var x = ENT[p]; return TR + '<td style="padding:6px 4px"><b>' + esc(p) + '</b></td><td>' + x.n + '</td><td>' + pct(x.reb, x.n) + ' %</td></tr>'; }).join('');

    var h = '';
    if (!hasEng) h += '<div style="' + CARD + 'margin-bottom:12px">ℹ️ Les durées, actions et sources commencent à être mesurées après la mise en ligne d\'<code>engagement.js</code>. Les pages vues, le rebond et les sorties ci-dessous sont déjà calculés.</div>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px">' +
      carte('Sessions', total, membres + ' membres · ' + (total - membres) + ' inconnus') +
      carte('Durée moyenne', avecTemps.length ? fmt(moy) : '—', avecTemps.length ? 'médiane ' + fmt(med) : 'en attente de mesures') +
      carte('Taux de rebond', pct(rebonds, total) + ' %', 'une seule page vue') +
      carte('Pages / session', pagesMoy.toFixed(1), '') +
      carte('Visiteurs de retour', (JOURS > 1 && nv) ? pct(rev, nv) + ' %' : '—', nv ? rev + ' sur ' + nv + ' appareils' : 'en attente de mesures') + '</div>';
    if (tips.length) h += '<div style="' + CARD + 'margin-bottom:14px"><b>💡 Constats et pistes pour retenir les visiteurs</b><ul style="margin:8px 0 0 18px;padding:0;font-size:13px;line-height:1.5">' + tips.map(function (t) { return '<li style="margin:4px 0">' + t + '</li>'; }).join('') + '</ul></div>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:14px"><div style="' + CARD + '"><b>🚪 Porte d\'entrée : d\'où viennent les visiteurs</b><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr style="text-align:left;opacity:.7"><th>Source</th><th>Sessions</th><th>Part</th><th>Durée moy.</th><th>Rebond</th><th>Membres</th></tr>' + lignesSrc + '</table></div><div style="font-size:11px;opacity:.65;margin-top:6px">« Direct » = lien reçu par WhatsApp, SMS, QR, favori ou adresse tapée (ces applis ne transmettent pas leur origine). Pour les distinguer, ajoutez <code>?src=tiktok</code> à vos liens.</div></div><div style="' + CARD + '"><b>🛬 Page d\'arrivée</b><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr style="text-align:left;opacity:.7"><th>Page</th><th>Sessions</th><th>Rebond</th></tr>' + lignesEnt + '</table></div></div></div>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:14px">' + htmlEntonnoir('📝 Entonnoir de publication', pub) + htmlEntonnoir('🔐 Connexion / inscription', ins) + '</div>';
    h += '<div style="' + CARD + 'margin-bottom:14px"><b>📄 Pages : vues, temps, sorties</b><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr style="text-align:left;opacity:.7"><th>Page</th><th>Sessions</th><th>Temps moyen</th><th>Sorties</th><th>% sortie</th></tr>' +
      lignesPages.map(function (p) { var x = P[p]; return TR + '<td style="padding:6px 4px"><b>' + esc(p) + '</b></td><td>' + x.vues + '</td><td>' + (x.nsec ? fmt(x.sec / x.nsec) : '—') + '</td><td>' + x.sorties + '</td><td>' + pct(x.sorties, x.vues) + ' %</td></tr>'; }).join('') + '</table></div></div>';
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px"><div style="' + CARD + '"><b>👆 Options les plus utilisées</b>' +
      (topA.length ? topA.map(function (n) { return barre(n, A[n], maxA, '#2d6cdf').replace(/ · \d+ %/, ''); }).join('') : '<p style="opacity:.7;font-size:13px">Aucune action mesurée pour l\'instant.</p>') + '</div>' +
      '<div style="' + CARD + '"><b>📱 Appareils</b>' + Object.keys(D).sort(function (a, b) { return D[b].n - D[a].n; }).map(function (t) { var d = D[t]; return barre(t, d.n, total, '#8e44ad', d.ns ? ' · ⏱ ' + fmt(d.sec / d.ns) : ''); }).join('') + '</div></div>';
    box.innerHTML = h;
  }

  function marquer() {
    document.querySelectorAll('#page-engagement [data-j]').forEach(function (b) {
      var on = (+b.getAttribute('data-j')) === JOURS;
      b.style.cssText = 'padding:6px 12px;border-radius:16px;border:1px solid #0A7A45;cursor:pointer;font-weight:700;' + (on ? 'background:#0A7A45;color:#fff;' : 'background:transparent;color:inherit;');
    });
  }

  function injecter() {
    try {
      if (document.getElementById('page-engagement')) return true;
      var pg = document.getElementById('page-connexions');
      if (!pg) return false;
      var cands = document.querySelectorAll('[onclick*="connexions"]');
      var navSrc = null;
      for (var i = 0; i < cands.length; i++) { if (!cands[i].closest('#page-engagement')) { navSrc = cands[i]; break; } }

      var sec = document.createElement('div');
      sec.id = 'page-engagement';
      sec.className = (pg.className || '').replace(/\bactive\b/g, '').trim();
      sec.style.display = 'none';
      sec.innerHTML = '<h2 style="margin:0 0 10px">📈 Engagement des visiteurs</h2>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">' +
        '<button type="button" data-j="1">Aujourd\'hui</button><button type="button" data-j="7">7 jours</button><button type="button" data-j="30">30 jours</button>' +
        '<button type="button" id="engRefresh" style="padding:6px 12px;border-radius:16px;border:1px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer">↻</button>' +
        '<span id="engResume" style="font-size:12px;opacity:.7"></span></div><div id="engBody"></div>';
      pg.parentNode.insertBefore(sec, pg.nextSibling);

      sec.addEventListener('click', function (ev) {
        var b = ev.target.closest && ev.target.closest('[data-j]');
        if (b) { JOURS = +b.getAttribute('data-j'); marquer(); rendre(); return; }
        if (ev.target.id === 'engRefresh') charger();
      });
      marquer();

      var nav = null;
      if (navSrc) {
        nav = navSrc.cloneNode(true);
        nav.removeAttribute('onclick');
        nav.setAttribute('data-eng', '1');
        nav.classList.remove('active');
        nav.innerHTML = navSrc.innerHTML.replace(/Connexions?/i, 'Engagement').replace(/👥|🔌|🌐|🔗/, '📈');
        navSrc.parentNode.insertBefore(nav, navSrc.nextSibling);
      }

      function ouvrir() {
        try { if (typeof window.showPage === 'function') window.showPage('connexions'); } catch (e) {}
        pg.classList.remove('active'); pg.style.display = 'none';
        sec.classList.add('active'); sec.style.display = 'block';
        if (nav && nav.parentNode) {
          Array.prototype.forEach.call(nav.parentNode.children, function (n) { n.classList.remove('active'); });
          nav.classList.add('active');
        }
        charger();
        try { window.scrollTo(0, 0); } catch (e) {}
      }
      if (nav) nav.addEventListener('click', function (ev) { ev.preventDefault(); ouvrir(); });

      /* Dès qu'un autre onglet est choisi, on referme le nôtre */
      document.addEventListener('click', function (ev) {
        var t = ev.target.closest && ev.target.closest('[onclick*="showPage"]');
        if (t && !t.hasAttribute('data-eng')) {
          sec.classList.remove('active'); sec.style.display = 'none';
          pg.style.display = '';
          if (nav) nav.classList.remove('active');
        }
      }, true);

      window.ouvrirEngagement = ouvrir;
      return true;
    } catch (e) { console.warn('engagement admin :', e); return true; }
  }

  var essais = 0;
  var iv = setInterval(function () { essais++; if (injecter() || essais > 120) clearInterval(iv); }, 500);
})();
