/* Présélection du type via publier.html?type=Villa (bouton admin « Ajouter nouvelle… ») */
(function () {
  var p = new URLSearchParams(location.search).get("type");
  if (!p) return;
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  var cible = norm(p), fait = false;
  function essayer() {
    var s = document.getElementById("type");
    if (!s || fait) return;
    var opts = [].slice.call(s.options), trouve = null, i;
    for (i = 0; i < opts.length && !trouve; i++) { if (norm(opts[i].value) === cible || norm(opts[i].text) === cible) trouve = opts[i]; }
    for (i = 0; i < opts.length && !trouve; i++) { if (norm(opts[i].value).indexOf(cible) === 0 || norm(opts[i].text).indexOf(cible) === 0) trouve = opts[i]; }
    if (trouve) {
      s.value = trouve.value;
      s.dispatchEvent(new Event("change", { bubbles: true }));
      fait = true;
    }
  }
  var s0 = document.getElementById("type");
  if (s0) new MutationObserver(essayer).observe(s0, { childList: true });
  essayer();
  window.addEventListener("load", function () { setTimeout(essayer, 300); setTimeout(essayer, 1200); });
})();
