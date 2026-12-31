/* MALAGA : bouton Fermer sur les pages secondaires */
(function () {
  var b = document.createElement("button");
  b.type = "button";
  b.id = "mg-fermer";
  b.textContent = "✕ Fermer";
  b.style.cssText = "position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9000;min-height:44px;padding:10px 18px;border:2px solid #fff;border-radius:30px;background:#1A2332;color:#fff;font-weight:800;font-size:15px;box-shadow:0 2px 10px rgba(0,0,0,.35);";
  b.onclick = function () {
    if (history.length > 1 && document.referrer.indexOf(location.origin) === 0) history.back();
    else location.href = "index.html";
  };
  var s = document.createElement("style");
  s.textContent = "body{padding-bottom:140px !important}@media print{#mg-fermer{display:none !important}}";
  document.head.appendChild(s);
  document.body.appendChild(b);
  [800, 2500, 5000].forEach(function (t) { setTimeout(function () {
    var barre = [].some.call(document.querySelectorAll("body *"), function (e) {
      if (e === b || getComputedStyle(e).position !== "fixed") return false;
      var r = e.getBoundingClientRect();
      return r.width > innerWidth * 0.9 && r.height > 40 && r.height < 140 && r.bottom >= innerHeight - 4;
    });
    if (barre) { b.remove(); s.remove(); }
  }, t); });
})();
