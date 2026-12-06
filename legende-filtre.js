/* MALAGA — les pastilles de la légende (Ma, St, Vi…) filtrent la carte par type de logement */
(function () {
  'use strict';
  var lp = document.getElementById('legendePrix');
  if (!lp) return;
  var pas = [], btn = null, dernier = null;

  function getSel() { return document.getElementById('filterType'); }
  function courant() { var s = getSel(); return s ? (s.value || '') : ''; }

  function setType(nom) {
    var s = getSel();
    if (!s) return;
    if (nom) {
      var existe = false;
      for (var i = 0; i < s.options.length; i++) { if (s.options[i].value === nom) { existe = true; break; } }
      if (!existe) s.appendChild(new Option(nom, nom));
    }
    s.value = nom || '';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('change', { bubbles: true }));
    maj(true);
  }

  function maj(force) {
    var cur = courant();
    if (!force && cur === dernier) return;
    dernier = cur;
    pas.forEach(function (el) {
      var actif = cur && el.dataset.type === cur;
      el.style.opacity = cur ? (actif ? '1' : '0.35') : '1';
      el.style.boxShadow = actif ? '0 0 0 2px #0b3d91' : 'none';
      el.style.background = actif ? '#eef4ff' : 'transparent';
      el.setAttribute('aria-pressed', actif ? 'true' : 'false');
    });
    if (btn) btn.style.display = cur ? 'block' : 'none';
  }

  Array.prototype.forEach.call(lp.children, function (el) {
    var sp = el.querySelector && el.querySelector('span');
    if (!sp) return;
    var nom = (sp.textContent || '').trim();
    if (!nom || nom === 'Occupé') return;
    el.dataset.type = nom;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-pressed', 'false');
    el.tabIndex = 0;
    el.style.cursor = 'pointer';
    el.style.borderRadius = '10px';
    el.style.padding = '3px 5px';
    el.style.transition = 'opacity .15s, background .15s, box-shadow .15s';
    el.style.webkitTapHighlightColor = 'transparent';
    el.addEventListener('click', function () { setType(courant() === nom ? '' : nom); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setType(courant() === nom ? '' : nom); }
    });
    pas.push(el);
  });
  if (!pas.length) return;

  btn = document.createElement('div');
  btn.textContent = '✕ Tout afficher';
  btn.setAttribute('role', 'button');
  btn.style.cssText = 'grid-column:1/-1;display:none;text-align:center;padding:8px;margin-top:2px;border-radius:10px;background:#0b3d91;color:#fff;font-size:13px;font-weight:800;cursor:pointer;';
  btn.addEventListener('click', function () { setType(''); });
  lp.appendChild(btn);

  var s = getSel();
  if (s) s.addEventListener('change', function () { maj(false); });
  setInterval(function () { maj(false); }, 800);
  maj(true);
})();
