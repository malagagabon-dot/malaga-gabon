/* MALAGA : alertes, barre du bas, profil */
(function () {
  var css = document.createElement("style");
  css.textContent =
    "#alertesPanel.ouvert{max-height:70vh;overflow-y:auto}" +
    "#alertesPanel.mg-reglages .alertes-liste{display:none!important}" +
    "#bnUne{display:none!important}";
  document.head.appendChild(css);

  /* 1. Reglages des alertes affiches seuls */
  var reglages = false;
  function appliquer() {
    var p = document.getElementById("alertesPanel");
    var b = document.getElementById("alertesPrefsBloc");
    if (!p || !b) return;
    p.classList.toggle("mg-reglages", reglages);
    var voulu = reglages ? "block" : "none";
    if (b.style.display !== voulu) b.style.display = voulu;
  }
  document.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    if (e.target.closest("#alertesPrefsToggle")) {
      if (!document.querySelector("#alertesPrefsBloc input") && window.malagaPrefs) {
        e.preventDefault(); e.stopImmediatePropagation(); reglages = false;
        document.getElementById("alertesPanel").classList.remove("ouvert");
        window.malagaPrefs(); return;
      }
      reglages = !reglages; setTimeout(appliquer, 0);
    }
    else if (e.target.closest("#btnAlertes")) { reglages = false; setTimeout(appliquer, 0); }
    /* 4. Avatar : ouvre le profil si connecte */
    var a = e.target.closest("#btnCompte");
    if (a && (a.getAttribute("href") || "").indexOf("connexion") === -1) {
      e.preventDefault(); e.stopImmediatePropagation(); location.assign("profil.html");
    }
  }, true);
  new MutationObserver(function () { if (reglages) appliquer(); })
    .observe(document.body, { childList: true, subtree: true });

  /* 3. Barre du bas : Parametres, ou Panneau pour l'admin */
  var une = document.getElementById("bnUne");
  if (!une) return;
  var lien = document.createElement("a");
  lien.className = "bn-item";
  lien.id = "bnReglage";
  une.parentNode.insertBefore(lien, une);
  var drawer = document.getElementById("drawerAdmin");
  function maj() {
    var admin = drawer && getComputedStyle(drawer).display !== "none";
    lien.href = admin ? "admin.html" : "parametres.html";
    lien.innerHTML = '<span class="bn-icon">' + (admin ? "🛠️" : "⚙️") + "</span><span>" +
      (admin ? "Panneau" : "Paramètres") + "</span>";
  }
  maj();
  if (drawer) new MutationObserver(maj).observe(drawer, { attributes: true });
})();
