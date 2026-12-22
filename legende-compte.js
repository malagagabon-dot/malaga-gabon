/* MALAGA : nombre d'annonces sur la légende + défilement vers la catégorie */
(function () {
  'use strict';
  var lp = document.getElementById('legendePrix');
  if (!lp) return;
  var compte = {}, cible = '';

  var st = document.createElement('style');
  st.textContent = '.mg-fluo-titre{outline:3px solid #39FF14;outline-offset:2px;animation:mgFluoT 1s ease-in-out infinite}' +
    '@keyframes mgFluoT{0%,100%{outline-color:#39FF14;box-shadow:0 0 8px #39FF14,0 0 22px #39FF14}50%{outline-color:transparent;box-shadow:none}}';
  document.head.appendChild(st);

  function courant() { var s = document.getElementById('filterType'); return s ? (s.value || '') : ''; }
  function idFam(n) {
    return 'famille-' + n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }

  function majComptes() {
    var lus = {}, nb = 0;
    document.querySelectorAll('#mg-sous-titres button').forEach(function (c) {
      var b = c.querySelector('.mg-badge-n');
      if (!b || !c.firstChild) return;
      lus[c.firstChild.textContent.trim()] = b.textContent;
      nb++;
    });
    if (!nb) return;
    if (!courant()) compte = lus;
    else Object.keys(lus).forEach(function (k) { compte[k] = lus[k]; });
    lp.querySelectorAll('[data-type]').forEach(function (el) {
      var m = el.querySelector('em');
      if (!m) {
        m = document.createElement('em');
        m.style.cssText = 'margin-left:auto;flex:none;min-width:20px;text-align:center;padding:0 6px;border-radius:10px;background:#0A7A45;color:#fff;font-style:normal;font-size:11px;font-weight:800;line-height:18px;';
        el.appendChild(m);
      }
      var v = compte[el.dataset.type] || (courant() ? '' : '0');
      if (m.textContent !== v) m.textContent = v;
      m.style.display = v ? '' : 'none';
    });
  }

  function marquer() {
    if (cible && courant() !== cible) cible = '';
    var id = cible ? idFam(cible) : '';
    document.querySelectorAll('.titre-famille').forEach(function (h) {
      h.classList.toggle('mg-fluo-titre', h.id === id);
    });
  }

  function aller(nom, essai) {
    if (courant() !== nom) return;
    var h = document.getElementById(idFam(nom));
    if (!h) { if (essai < 15) setTimeout(function () { aller(nom, essai + 1); }, 200); return; }
    var col = document.querySelector('.liste-col');
    if (col) col.classList.remove('mg-repli');
    var g = document.getElementById('liste-annonces-grille');
    if (g) g.scrollIntoView();
    var f = h.querySelector('.fleche-fam');
    if (f && f.textContent === '▶') h.click();
    marquer();
    setTimeout(function () { h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150);
  }

  lp.querySelectorAll('[data-type]').forEach(function (el) {
    function choisir() {
      var nom = el.dataset.type;
      cible = courant() === nom ? nom : '';
      marquer();
      if (cible) setTimeout(function () { aller(nom, 0); }, 300);
    }
    el.addEventListener('click', choisir);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') choisir(); });
  });

  setInterval(function () { majComptes(); marquer(); }, 600);
})();
