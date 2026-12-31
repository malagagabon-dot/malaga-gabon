/* MALAGA admin : listes compactes, lignes pliantes sur téléphone et tri de chaque tableau */
(function () {
  "use strict";
  const css = document.createElement("style");
  css.textContent = `
  .mc-tri{display:flex;justify-content:flex-end;align-items:center;gap:6px;margin:4px 6px;font-size:12px;font-weight:700;}
  .mc-tri select{font-size:13px;padding:6px 8px;border-radius:8px;border:1px solid #cbd5e1;max-width:70%;}
  .table-wrap td,.table-wrap th{padding-top:6px;padding-bottom:6px;}
  @media (max-width:768px){
    .table-wrap{overflow-x:visible;}
    .table-wrap table,.table-wrap tbody{display:block;width:100%!important;min-width:0!important;}
    .table-wrap thead{display:none;}
    .table-wrap tr{display:block;}
    .table-wrap td{display:block;min-width:0!important;max-width:100%!important;white-space:normal!important;overflow-wrap:anywhere;text-align:left;border:0!important;}
    .table-wrap tr.mc-carte{position:relative;border:1px solid #e2e8f0;border-radius:10px;margin:5px 4px;padding:5px 34px 5px 8px;cursor:pointer;}
    .table-wrap tr.mc-carte::after{content:"▼";position:absolute;right:10px;top:9px;font-size:11px;color:#64748b;}
    .table-wrap tr.mc-carte.mc-ouvert::after{content:"▲";}
    .table-wrap tr.mc-carte>td{display:none;padding:2px 0!important;font-size:12.5px!important;box-shadow:none!important;}
    .table-wrap tr.mc-carte>td.mc-titre,.table-wrap tr.mc-carte>td.mc-sous{display:block;}
    .table-wrap tr.mc-carte>td.mc-titre{font-size:13.5px!important;font-weight:700;}
    .table-wrap tr.mc-carte>td.mc-sous{font-size:11.5px!important;opacity:.8;}
    .table-wrap tr.mc-carte.mc-ouvert>td{display:block;}
    .table-wrap tr.mc-carte.mc-ouvert>td:not(.mc-titre)::before{content:attr(data-l) " : ";font-weight:700;color:#64748b;}
    .table-wrap tr.mc-groupe{margin:8px 4px 2px;}
    .table-wrap tr.mc-groupe>td{padding:7px 10px!important;border-radius:8px;cursor:pointer;}
  }
  .table-wrap tr.mc-plie{display:none!important;}
  .table-wrap tr.mc-groupe>td{cursor:pointer;}
  .table-wrap tr.mc-groupe>td::before{content:"▼";float:left;margin-right:8px;}
  .table-wrap tr.mc-groupe.mc-ferme>td::before{content:"▶";}`;
  document.head.appendChild(css);

  const MOIS = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];
  function lireDate(t) {
    let m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\D+(\d{1,2})[:h](\d{2}))?/);
    if (m) return new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1], +m[4] || 0, +m[5] || 0).getTime();
    m = t.toLowerCase().match(/(\d{1,2})(?:er)?\s+([a-zéû]{3,9})\.?(?:\s+(\d{4}))?(?:\D+(\d{1,2})[:h](\d{2}))?/);
    const mois = m ? MOIS.findIndex((x) => m[2].startsWith(x)) : -1;
    if (mois >= 0) return new Date(+m[3] || new Date().getFullYear(), mois, +m[1], +m[4] || 0, +m[5] || 0).getTime();
    m = t.match(/^\s*(\d{1,2})[:h](\d{2})/);
    return m ? m[1] * 60 + +m[2] : null;
  }
  const lireNombre = (t) => { const m = t.replace(/[\s\u00a0\u202f]/g, "").match(/-?\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(",", ".")) : null; };
  const texte = (tr, i) => (tr.cells[i]?.textContent || "").trim();
  const estLigne = (tr) => tr.cells.length > 1;

  const cleGroupe = (g) => g.textContent.replace(/\(\d+\)[\s\S]*/, "").trim();
  function plierGroupe(g, plier) {
    g.classList.toggle("mc-ferme", plier);
    for (let tr = g.nextElementSibling; tr && !tr.classList.contains("mc-groupe"); tr = tr.nextElementSibling) tr.classList.toggle("mc-plie", plier);
  }

  function installer(table) {
    const corps = table.tBodies[0];
    if (!corps || !table.tHead) return;
    const titres = [...table.tHead.rows[0].cells].map((c) => c.textContent.replace("⇅", "").trim());
    const trouver = (re) => titres.findIndex((t) => re.test(t));
    const colDate = trouver(/date|inscrit|soumis|demandé|depuis|heure/i);
    let colNom = trouver(/^nom|bien$|membre|propriétaire|entreprise|titre|^qui$/i);
    if (colNom < 0) colNom = titres.length > 1 ? 1 : 0;
    const colNombre = trouver(/prix|vues|likes|biens|rang/i);
    let colSous = trouver(/statut/i);
    if (colSous < 0 || colSous === colNom) colSous = colDate >= 0 && colDate !== colNom ? colDate : (colNom === 0 ? 1 : 0);

    const barre = document.createElement("label");
    barre.className = "mc-tri";
    const options = [["defaut", colDate >= 0 ? "🕒 Plus récentes" : "Ordre par défaut"]];
    if (colDate >= 0) options.push(["vieux", "Plus anciennes"]);
    options.push(["az", "A → Z"], ["za", "Z → A"]);
    if (colNombre >= 0) options.push(["plus", titres[colNombre] + " ↓"], ["moins", titres[colNombre] + " ↑"]);
    barre.innerHTML = "Trier <select>" + options.map(([v, l]) => `<option value="${v}">${l}</option>`).join("") + "</select>";
    const wrap = table.closest(".table-wrap") || table;
    wrap.before(barre);
    const choix = barre.querySelector("select");

    let rang = 0;
    function comparer(a, b) {
      const v = choix.value;
      const origine = a.dataset.mcI - b.dataset.mcI;
      if (v === "az" || v === "za") return (texte(a, colNom).localeCompare(texte(b, colNom), "fr", { numeric: true, sensitivity: "base" }) * (v === "az" ? 1 : -1)) || origine;
      const nombre = v === "plus" || v === "moins";
      if (!nombre && colDate < 0) return origine;
      const lire = nombre ? lireNombre : lireDate, col = nombre ? colNombre : colDate;
      const x = lire(texte(a, col)), y = lire(texte(b, col));
      if (x === null || y === null) return (x === null) - (y === null) || origine;
      return ((v === "vieux" || v === "moins") ? x - y : y - x) || origine;
    }
    function ranger() {
      veille.disconnect();
      const lignes = [...corps.rows];
      let bloc = [];
      const vider = (avant) => { bloc.sort(comparer).forEach((tr) => corps.insertBefore(tr, avant)); bloc = []; };
      lignes.forEach((tr) => {
        if (!estLigne(tr)) {
          vider(tr);
          if (tr.cells[0] && !tr.cells[0].classList.contains("table-empty")) tr.classList.add("mc-groupe");
          return;
        }
        if (!tr.dataset.mcI) tr.dataset.mcI = ++rang;
        tr.classList.add("mc-carte");
        [...tr.cells].forEach((td, i) => { td.dataset.l = titres[i] || "Détail"; td.classList.toggle("mc-titre", i === colNom); td.classList.toggle("mc-sous", i === colSous); });
        bloc.push(tr);
      });
      vider(null);
      /* Fermées par défaut, sauf pendant une recherche */
      const page = table.closest('[id^="page-"]');
      const cherche = [...(page?.querySelectorAll("input.filter-input") || [])].some((i) => i.value.trim());
      corps.querySelectorAll("tr.mc-groupe").forEach((g) => plierGroupe(g, !cherche && !corps.mcOuverts.has(cleGroupe(g))));
      veille.observe(corps, { childList: true });
    }
    corps.mcOuverts = new Set();
    const veille = new MutationObserver(ranger);
    choix.onchange = ranger;
    ranger();
  }

  /* Toucher une ligne la déplie ; toucher un titre de catégorie plie la catégorie */
  document.addEventListener("click", (e) => {
    if (e.target.closest("button,a,input,select,textarea,label,img")) return;
    const groupe = e.target.closest("tr.mc-groupe");
    if (groupe) {
      const plier = !groupe.classList.contains("mc-ferme");
      const ouverts = groupe.parentNode.mcOuverts;
      if (ouverts) ouverts[plier ? "delete" : "add"](cleGroupe(groupe));
      plierGroupe(groupe, plier);
      return;
    }
    e.target.closest("tr.mc-carte")?.classList.toggle("mc-ouvert");
  });

  document.querySelectorAll(".table-wrap table").forEach(installer);
})();
