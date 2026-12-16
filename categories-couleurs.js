/* Palette partagée des catégories — MALAGA (accueil, admin, mes annonces) */
(function () {
  var P = {"maison":"#FB923C","villa":"#A78BFA","appartement":"#60A5FA","studio":"#F472B6","chambre":"#2DD4BF","hotel":"#FCD34D","motel":"#FB7185","residence-hoteliere":"#22D3EE","auberge":"#E879F9","chambre-d-hotel":"#FACC15","chambre-de-motel":"#F87171","chambre-d-auberge":"#F0ABFC","bureau":"#CBD5E1","local-commercial":"#A3E635","box":"#4ADE80","annonces-facebook":"#5B9DFF"};
  var ALIAS = {"chambre-hotel":"chambre-d-hotel","chambre-motel":"chambre-de-motel","chambre-auberge":"chambre-d-auberge","local":"local-commercial","residence":"residence-hoteliere"};
  var DEF = "#94A3B8";
  var KEYS = Object.keys(P).sort(function (a, b) { return b.length - a.length; });
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  function cle(nom) { var n = norm(nom); if (ALIAS[n]) n = ALIAS[n]; if (P[n]) return n; for (var i = 0; i < KEYS.length; i++) { if (n.indexOf(KEYS[i]) === 0) return KEYS[i]; } return null; }
  function couleur(nom) { var k = cle(nom); return k ? P[k] : DEF; }
  function fond(nom) { var c = couleur(nom); return "linear-gradient(90deg," + c + ",color-mix(in srgb," + c + " 78%,white))"; }
  function styleGroupe(nom) { return "background:" + fond(nom) + ";color:#0B1220;font-weight:800;padding:8px 12px;letter-spacing:.3px;border-bottom:3px solid color-mix(in srgb," + couleur(nom) + " 65%,#0b1220);"; }
  window.MALAGA_CAT = { couleur: couleur, fond: fond, styleGroupe: styleGroupe, cle: cle, palette: P };
})();
