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

/* publier.html?fb=1 : amène directement sur la case « Collez le lien ici » */
(function () {
  if (new URLSearchParams(location.search).get("fb") !== "1") return;
  var fait = false, mo = null;
  function viser() {
    if (fait) return;
    var i = document.querySelector('input[placeholder*="Collez le lien"]');
    if (!i) return;
    fait = true;
    if (mo) mo.disconnect();
    i.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(function () { try { i.focus(); } catch (e) {} }, 500);
  }
  mo = new MutationObserver(viser);
  mo.observe(document.documentElement, { childList: true, subtree: true });
  viser();
  window.addEventListener("load", function () { setTimeout(viser, 400); });
  setTimeout(function () { if (mo) mo.disconnect(); }, 20000);
})();
