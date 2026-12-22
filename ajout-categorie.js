/* MALAGA : boutons d'ajout sous le titre de la catégorie, plus sur chaque annonce */
(function () {
  'use strict';
  var motifs = [/Ajouter nouve/i, /Ajouter lien Facebook/i];
  function placer() {
    document.querySelectorAll('#liste-annonces-grille .titre-famille').forEach(function (h) {
      var originaux = [null, null];
      document.querySelectorAll('#liste-annonces-grille .carte-annonce[data-famille="' + h.id + '"]').forEach(function (carte) {
        carte.querySelectorAll('button, a').forEach(function (b) {
          motifs.forEach(function (m, i) {
            if (!m.test(b.textContent)) return;
            if (!originaux[i]) originaux[i] = b;
            b.style.setProperty('display', 'none', 'important');
          });
        });
      });
      var zone = h.nextElementSibling;
      if (!zone || !zone.classList.contains('mg-ajout-cat')) {
        if (!originaux[0] && !originaux[1]) return;
        zone = document.createElement('div');
        zone.className = 'mg-ajout-cat';
        zone.style.cssText = 'grid-column:1/-1;display:flex;flex-direction:column;gap:8px;';
        h.parentNode.insertBefore(zone, h.nextSibling);
      }
      originaux.forEach(function (o, i) {
        if (!o || zone.querySelector('[data-i="' + i + '"]')) return;
        var s = getComputedStyle(o);
        var n = document.createElement('button');
        n.type = 'button';
        n.dataset.i = i;
        n.textContent = o.textContent.trim();
        n.style.cssText = 'order:' + i + ';min-height:48px;border:0;border-radius:14px;padding:10px;font-size:15px;font-weight:800;background:' + s.backgroundColor + ';color:' + s.color + ';';
        n.onclick = function (e) {
          e.stopPropagation();
          var carte = document.querySelectorAll('#liste-annonces-grille .carte-annonce[data-famille="' + h.id + '"]');
          for (var c = 0; c < carte.length; c++) {
            var cible = Array.prototype.find.call(carte[c].querySelectorAll('button, a'), function (b) { return motifs[i].test(b.textContent); });
            if (cible) { cible.click(); return; }
          }
        };
        zone.appendChild(n);
      });
    });
  }
  setInterval(placer, 700);
})();
