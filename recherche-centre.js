/* MALAGA : après une recherche, place le premier résultat au centre de l'écran */
(function () {
  'use strict';
  var minuteur = null;
  function centrer() {
    clearTimeout(minuteur);
    minuteur = setTimeout(function () {
      var champ = document.getElementById('search-input');
      if (!champ || !champ.value.trim()) return;
      var cartes = document.querySelectorAll('#liste-annonces-grille .carte-annonce');
      for (var i = 0; i < cartes.length; i++) {
        if (cartes[i].offsetParent !== null) {
          champ.blur();
          cartes[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
    }, 900);
  }
  function surChoix(e) {
    if (e.target.closest && e.target.closest('#mg-propositions, #btnRechercher')) centrer();
  }
  document.addEventListener('mousedown', surChoix, true);
  document.addEventListener('click', surChoix, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'search-input') centrer();
  }, true);
})();
