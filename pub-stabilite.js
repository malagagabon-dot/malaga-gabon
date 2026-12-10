/* pub-stabilite.js — MALAGA
   1) brouillon de la publication : survit à un rechargement de la page
   2) l'admin reste sur sa page après un rechargement
   3) journal d'incidents (ajouter ?journal=1 à l'adresse pour l'afficher) */
(function () {
  'use strict';
  var KJ = 'malaga_journal', KB = 'malaga_brouillon_pub', KP = 'malaga_admin_page';

  function lire(s, k, def) { try { var v = JSON.parse(s.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function ecrire(s, k, v) { try { s.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function noter(type, detail) {
    var j = lire(localStorage, KJ, []);
    j.push({
      t: new Date().toISOString().slice(0, 19).replace('T', ' '),
      p: location.pathname.split('/').pop() || '/',
      type: type,
      d: String(detail == null ? '' : detail).slice(0, 160)
    });
    ecrire(localStorage, KJ, j.slice(-25));
  }

  /* ---- Pourquoi la page est-elle chargée ? ---- */
  var nav = '?';
  try { nav = (performance.getEntriesByType('navigation')[0] || {}).type || '?'; } catch (e) {}
  var rechargee = !!document.wasDiscarded || nav === 'reload' || nav === 'back_forward';
  if (document.wasDiscarded) noter('rechargee-memoire', 'onglet decharge par le navigateur');
  else if (nav === 'reload') noter('rechargement', 'reload');
  var raison = document.wasDiscarded
    ? 'Page rechargée par le navigateur (mémoire du téléphone saturée).'
    : 'Page rechargée.';

  window.addEventListener('error', function (e) {
    noter('erreur', (e.message || '') + ' @' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || ''));
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    noter('promesse', (r && (r.code || r.message)) || r);
  });

  /* ---- Petits éléments d'interface ---- */
  function banniere(txt) {
    if (!document.body) return;
    var d = document.createElement('div');
    d.textContent = txt;
    d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:78px;z-index:2147483000;background:#7a4b00;color:#fff;padding:10px 12px;border-radius:10px;font:13px/1.35 sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.4)';
    d.onclick = function () { d.remove(); };
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.remove(); }, 10000);
  }
  function afficherJournal() {
    var txt = JSON.stringify(lire(localStorage, KJ, []), null, 1);
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483001;background:#111;color:#0f0;padding:12px;overflow:auto;font:12px/1.35 monospace';
    var st = 'padding:8px 14px;margin:0 8px 8px 0';
    var b = document.createElement('button'); b.textContent = 'Copier'; b.style.cssText = st;
    b.onclick = function () {
      try { navigator.clipboard.writeText(txt); b.textContent = 'Copié ✔'; } catch (e) { b.textContent = 'Sélectionnez le texte'; }
    };
    var x = document.createElement('button'); x.textContent = 'Fermer'; x.style.cssText = st;
    x.onclick = function () { d.remove(); };
    var pre = document.createElement('pre'); pre.style.whiteSpace = 'pre-wrap'; pre.textContent = txt;
    d.appendChild(b); d.appendChild(x); d.appendChild(pre);
    document.body.appendChild(d);
  }

  /* ---- 2) Admin : rester sur sa page après un rechargement ---- */
  function pageActive() {
    var p = document.querySelector('.page.active');
    return p && p.id ? p.id.replace(/^page-/, '') : null;
  }
  function allerA(id) {
    var el = document.querySelector('.nav-item[data-page="' + id + '"]') || document.querySelector('[data-page="' + id + '"]');
    if (el) el.click();
    else if (typeof window.showPage === 'function') window.showPage(id);
  }
  function initAdmin() {
    var restauration = false;
    var obs = new MutationObserver(function () {
      var id = pageActive();
      if (id && !restauration) ecrire(sessionStorage, KP, { id: id, t: Date.now() });
    });
    [].slice.call(document.querySelectorAll('.page')).forEach(function (p) {
      obs.observe(p, { attributes: true, attributeFilter: ['class'] });
    });

    var cible = lire(sessionStorage, KP, null);
    if (!rechargee || !cible || cible.id === 'dashboard' || Date.now() - cible.t > 30 * 60 * 1000) return;

    var essais = 0;
    var iv = setInterval(function () {
      essais++;
      var ov = document.getElementById('loginOverlay');
      var pret = ov && ov.classList.contains('hidden') && window.dbAdmin;
      if (pret) {
        clearInterval(iv);
        restauration = true;
        var rebonds = 0;
        var surveille = setInterval(function () {
          if (pageActive() === 'dashboard' && rebonds < 3) {
            rebonds++;
            allerA(cible.id);
            if (rebonds === 1) banniere(raison + ' Retour à votre page.');
          }
        }, 700);
        setTimeout(function () {
          clearInterval(surveille);
          restauration = false;
          var id = pageActive();
          if (id) ecrire(sessionStorage, KP, { id: id, t: Date.now() });
        }, 6000);
      } else if (essais > 80) {
        clearInterval(iv);
      }
    }, 500);
  }

  /* ---- 1) Publication : brouillon du formulaire ---- */
  var minuteur = null, saisieFaite = false, termine = false;
  function pourParam() {
    try { return new URLSearchParams(location.search).get('pour') || ''; } catch (e) { return ''; }
  }
  function champsForm() {
    var f = document.getElementById('formAnnonce');
    if (!f) return [];
    return [].slice.call(f.querySelectorAll('input,select,textarea')).filter(function (el) {
      return el.type !== 'file' && el.type !== 'password' && el.type !== 'button' && el.type !== 'submit' && (el.id || el.name);
    });
  }
  function cle(el) {
    var base = el.id || el.name;
    return (el.type === 'checkbox' || el.type === 'radio') ? base + ':' + el.value : base;
  }
  function sauver() {
    if (termine || !saisieFaite) return;
    var o = {};
    champsForm().forEach(function (el) {
      o[cle(el)] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
    });
    ecrire(sessionStorage, KB, { pour: pourParam(), t: Date.now(), v: o });
  }
  function surSaisie(e) {
    if (!e.isTrusted || !e.target || !e.target.closest || !e.target.closest('#formAnnonce')) return;
    saisieFaite = true;
    clearTimeout(minuteur);
    minuteur = setTimeout(sauver, 400);
  }
  document.addEventListener('input', surSaisie, true);
  document.addEventListener('change', surSaisie, true);
  document.addEventListener('click', surSaisie, true);
  // Juste avant que l'onglet passe en arrière-plan (galerie photo, appareil photo…)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') sauver();
  });
  window.addEventListener('pagehide', sauver);

  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function restaurerBrouillon() {
    var b = lire(sessionStorage, KB, null);
    if (!rechargee || !b || b.pour !== pourParam() || Date.now() - b.t > 12 * 3600 * 1000) return;
    var restaure = 0;
    for (var passe = 0; passe < 2; passe++) {
      var els = champsForm();
      for (var i = 0; i < els.length; i++) {
        var el = els[i], k = cle(el);
        if (!(k in b.v)) continue;
        var v = b.v[k];
        if (el.type === 'checkbox' || el.type === 'radio') {
          if (el.checked !== v) { el.click(); restaure++; await attendre(40); }
        } else if (v !== '' && el.value !== v) {
          el.value = v;
          if (el.value !== v) continue; // option pas encore disponible : 2e passe
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          restaure++;
          await attendre(80);
        }
      }
    }
    if (restaure) banniere(raison + ' Votre saisie est restaurée. Replacez le repère sur la carte et ajoutez de nouveau les photos.');
  }
  function surveillerSucces() {
    var s = document.getElementById('ecranSucces');
    if (!s) return;
    new MutationObserver(function () {
      if (getComputedStyle(s).display !== 'none') {
        termine = true;
        try { sessionStorage.removeItem(KB); } catch (e) {}
      }
    }).observe(s, { attributes: true, attributeFilter: ['style', 'class'] });
  }

  function demarrer() {
    if (/[?&]journal=1/.test(location.search)) afficherJournal();
    if (document.getElementById('formAnnonce')) { surveillerSucces(); setTimeout(restaurerBrouillon, 400); }
    if (document.getElementById('loginOverlay') && document.querySelector('.page')) initAdmin();
  }
  if (document.readyState === 'complete') setTimeout(demarrer, 300);
  else window.addEventListener('load', function () { setTimeout(demarrer, 300); });
})();
