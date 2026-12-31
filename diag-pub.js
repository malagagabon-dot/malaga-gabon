/* MALAGA : rend visibles les blocages à la publication */
(function () {
  var deja = false;
  document.addEventListener("invalid", function (e) {
    if (deja) return;
    deja = true; setTimeout(function () { deja = false; }, 1500);
    var c = e.target, l = (c.labels && c.labels[0]) || (c.parentElement && c.parentElement.querySelector("label"));
    alert("Champ à corriger : " + (l ? l.textContent.trim() : c.id || c.name) + "\n" + c.validationMessage);
  }, true);
  var m = document.getElementById("erreurMsg");
  if (m) new MutationObserver(function () {
    if (m.classList.contains("visible")) alert(m.textContent);
  }).observe(m, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("error", function (e) { if (e.message) alert("Erreur : " + e.message); });
})();
