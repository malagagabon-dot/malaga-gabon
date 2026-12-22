/* MALAGA : photo par défaut de l'admin à la place de l'icône (liste publique) */
(function () {
  'use strict';
  function reparer() {
    var d = window.MALAGA_PHOTOS_DEFAUT;
    if (!d) return;
    document.querySelectorAll('#liste-annonces-grille .carte-annonce').forEach(function (carte) {
      var v = carte.querySelector('.visuel');
      var tag = carte.querySelector('.type-tag');
      if (!v || !tag || v.dataset.repli) return;
      var img = v.querySelector('img');
      if (img && !(img.complete && img.naturalWidth === 0 && img.getAttribute('loading') !== 'lazy')) return;
      var url = d.obtenir(tag.textContent.trim());
      if (!url) return;
      v.dataset.repli = '1';
      if (img) img.remove();
      Array.prototype.slice.call(v.childNodes).forEach(function (n) { if (n.nodeType === 3) v.removeChild(n); });
      var neuve = document.createElement('img');
      neuve.alt = tag.textContent.trim();
      var mention = document.createElement('span');
      mention.textContent = 'Image illustrative';
      mention.style.cssText = 'position:absolute;bottom:38px;right:8px;background:rgba(0,0,0,.65);color:#fff;font-size:10px;font-style:italic;padding:3px 8px;border-radius:12px;';
      neuve.onerror = function () { neuve.remove(); mention.remove(); };
      neuve.src = url;
      v.insertBefore(neuve, v.firstChild);
      v.appendChild(mention);
    });
  }
  setInterval(reparer, 1000);
})();
