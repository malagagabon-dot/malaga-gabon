import { annoncesVisibles } from "./expiration.js?v=1798861607";
/* ═══════════════════════════════════════════
   MALAGA — app.js (page publique)
   Liste + carte Leaflet synchronisées en temps réel avec Firestore
═══════════════════════════════════════════ */

import {
  auth, db,
  onAuthStateChanged,
  collection, query, where, orderBy, onSnapshot, doc, getDoc, updateDoc, addDoc, increment, serverTimestamp
} from "./firebase-config.js";
import { getProfil } from "./auth.js";
import {
  COMMUNES, PROVINCES, getProvince, ARRONDISSEMENTS, TYPES_BIEN, LIBREVILLE_CENTER, CENTRES, getIconeType, formatPrix,
  ZONES_CARACTERE, MATERIAUX, CUISINE_TYPES, DOUCHE_TYPES, COULEURS_MURALES,
  EQUIPEMENTS, PALIERS_PIECES, escapeHTML, getBadgeVendeur, formatPrixAnnonce, getCategorieVendeur,
  estHebergementHotel, formatPrixNuit, abregeType, couleurTypeBien, estResidence, normaliserResidence
} from "./malaga-reference.js";
import { estFavori, toggleFavori, purgerFavorisInexistants, envoyerPush } from "./nav.js?v=1798700001";
import { numeroAnnonce } from "./malaga-id.js";
import { enregistrerVisite } from "./tracking.js";

let utilisateurCourant = null;
let profilCourant = null;
let mesDemandesVisite = []; // demandesVisite de l'utilisateur connecté, par annonceId

onAuthStateChanged(auth, async (user) => {
  utilisateurCourant = user;
  profilCourant = user ? await getProfil(user.uid) : null;
  if (user) {
    onSnapshot(query(collection(db, "demandesVisite"), where("chercheurId", "==", user.uid)), (snap) => {
      mesDemandesVisite = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    });
  } else {
    mesDemandesVisite = [];
  }
});

let toutesLesAnnonces = [];
let filtres = {
  commune: "", arrondissement: "", type: "", prixMax: "", texte: "", vendeur: "", disponibles: false, recentes: false, zoneSelectionnee: false,
  // Filtres avancés
  quartier: "", rue: "", zone: "", presLocalisation: false,
  chambresMin: "", salonsMin: "", douchesMin: "", doucheType: "", cuisineType: "",
  materiau: "", couleur: "", terrasse: "", carreaux: "",
  prixMin: "", prixMaxAvance: "", equipements: []
};
let modeFavoris = false;
let map, markersParId = {};
let positionUtilisateur = null; // { lat, lng } — utilisée pour le tri "près de moi"
/* Photos utilisées par PLUSIEURS annonces différentes à la fois : signe fiable
   d'une photo générique (par type d'établissement, voir MALAGA_PHOTOS_DEFAUT
   dans admin.js) plutôt qu'une vraie photo individuelle du lieu — voir
   construirePhotosPartagees() / le tri des hôtels dans appliquerFiltres().
   Recalculée à chaque mise à jour de toutesLesAnnonces (ecouterAnnoncesTempsReel). */
let photosPartageesConnues = new Set();

/* ══════════ "PRÈS DE CHEZ MOI" (bouton dédié + rayon ajustable) ══════════
   Distinct du simple tri "presLocalisation" du tiroir de filtres avancés :
   ici on calcule, pour chaque annonce, un "niveau de proximité" (rayon en km,
   puis à défaut même quartier / arrondissement / commune que l'utilisateur),
   on trie la liste par ce niveau, et on met en avant (halo + badge distance)
   les annonces qui sont dans le rayon choisi. */
let presDeMoiActif = false;
let rayonKm = 1;
let positionInfo = null; // { quartier, arrondissement, commune } — reverse-geocoding (best effort)
let cerclePresDeMoi = null;       // L.circle affichant le rayon choisi sur la carte
let markerPositionUtilisateur = null; // L.marker "vous êtes ici"

/* ══════════ TRI PAR STANDING (Hôtels & Motels) ══════════
   Le champ `standing` est du texte libre saisi par l'admin (ex. "4 étoiles",
   "Non classé", "Non classé (à définir)"). On en extrait le nombre d'étoiles
   pour trier les établissements du plus haut standing au plus bas quand la
   catégorie "Hôtels & Motels" est affichée. Les fiches sans étoile détectée
   (non classées, importées OSM en attente...) retombent à 0 et restent en
   fin de liste. */
function extraireEtoiles(standing) {
  const m = String(standing || "").match(/(\d+(?:[.,]\d+)?)\s*[ée]toile/i);
  return m ? parseFloat(m[1].replace(",", ".")) : 0;
}

/* Étoiles affichées sur les fiches Hôtel/Motel/Auberge (badge sur la carte +
   sur la fiche détaillée), pour justifier visuellement le classement par
   standing utilisé au tri (voir appliquerFiltres ci-dessus). Rien ne s'affiche
   si le type n'est pas un hébergement hôtelier ou si aucun nombre d'étoiles
   n'a pu être extrait du champ `standing` (ex. "Non classé"). */
function libelleEtoiles(annonce) {
  if (!estHebergementHotel(annonce.type)) return null;
  const n = extraireEtoiles(annonce.standing);
  if (!n) return null;
  const arrondi = Math.max(1, Math.min(5, Math.round(n)));
  return { nombre: n, texte: n % 1 === 0 ? String(n) : n.toFixed(1), etoiles: "⭐".repeat(arrondi) };
}

/* ══════════ SÉLECTEUR "HÔTELS / MOTELS / AUBERGES" ══════════
   Remplace l'ancien bouton unique par un menu déroulant permettant de choisir
   précisément une catégorie d'hébergement. Chaque option combine le filtre
   vendeur ("hotel", voir getCategorieVendeur) ET le filtre type exact
   (Chambre d'hôtel / de motel / d'auberge, voir TYPES_HEBERGEMENT_HOTEL dans
   malaga-reference.js) — donc réutilise entièrement le pipeline de filtres
   existant (appliquerFiltres) et reste synchronisé avec la carte comme tous
   les autres filtres. Reste aussi synchronisé avec #filterVendeur/#filterType
   si l'utilisateur les modifie ailleurs (voir initFiltres). */
const HEBERGEMENT_OPTIONS = {
  "tous": { vendeur: "", type: "" },
  "hotel-tous": { vendeur: "hotel", type: "" },
  "hotel": { vendeur: "hotel", type: "Chambre d'hôtel" },
  "motel": { vendeur: "hotel", type: "Chambre de motel" },
  "auberge": { vendeur: "hotel", type: "Chambre d'auberge" },
  "residence": { vendeur: "", type: "Résidence meublée" }
};

function onChangeHebergement() {
  const select = document.getElementById("filterHebergement");
  const conf = HEBERGEMENT_OPTIONS[select.value] || HEBERGEMENT_OPTIONS.tous;

  filtres.vendeur = conf.vendeur;
  filtres.type = conf.type;

  // Garde les filtres "Recherches avancées" cohérents avec le choix fait ici.
  const selectVendeur = document.getElementById("filterVendeur");
  const selectType = document.getElementById("filterType");
  if (selectVendeur) selectVendeur.value = conf.vendeur;
  if (selectType) selectType.value = conf.type;

  rendreTout();

  if (conf.vendeur === "hotel") {
    document.getElementById("liste-annonces-grille")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

/* Remet le sélecteur "Hôtels/Motels/Auberges" sur "Services hôteliers" quand
   le vendeur ou le type sont changés manuellement ailleurs, pour éviter un
   menu déroulant qui affiche encore une catégorie qui n'est plus active. */
function resynchroniserSelectHebergement() {
  const select = document.getElementById("filterHebergement");
  if (select) select.value = "tous";
}

function togglePresDeMoi() {
  const btn = document.getElementById("btnPresDeMoi");
  const controle = document.getElementById("rayonControl");

  if (presDeMoiActif) {
    presDeMoiActif = false;
    btn.classList.remove("actif");
    controle.hidden = true;
    rendreTout();
    return;
  }

  if (!navigator.geolocation) {
    toastApp("❌ La géolocalisation n'est pas disponible sur cet appareil.");
    return;
  }

  btn.classList.add("chargement");
  btn.textContent = "⏳ Localisation en cours…";

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      positionUtilisateur = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      presDeMoiActif = true;
      rayonKm = 1;
      btn.classList.remove("chargement");
      btn.classList.add("actif");
      btn.textContent = "📍 Près de chez moi";
      controle.hidden = false;
      document.getElementById("sliderRayon").value = 1;
      document.getElementById("rayonValeur").textContent = "1 km";
      await localiserQuartierApprox();
      rendreTout();
    },
    () => {
      btn.classList.remove("chargement");
      btn.textContent = "📍 Près de chez moi";
      toastApp("❌ Impossible d'obtenir votre position. Vérifiez l'autorisation de localisation dans votre navigateur.");
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function changerRayon(valeur) {
  rayonKm = parseInt(valeur);
  document.getElementById("rayonValeur").textContent = `${rayonKm} km`;
  rendreTout();
}

/* Reverse-geocoding gratuit (Nominatim/OpenStreetMap, déjà utilisé pour la
   carte Leaflet) : permet, quand aucune annonce n'est dans le rayon choisi,
   de replier progressivement la recherche sur le quartier puis
   l'arrondissement puis la commune de l'utilisateur plutôt que sur un rayon
   en km. Best-effort : si la requête échoue (hors-ligne, quota...), le rayon
   continue de fonctionner normalement, seul le repli "quartier/commune" est
   simplement indisponible. */
async function localiserQuartierApprox() {
  if (!positionUtilisateur) return;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${positionUtilisateur.lat}&lon=${positionUtilisateur.lng}&zoom=16&addressdetails=1`;
    const rep = await fetch(url, { headers: { "Accept-Language": "fr" } });
    const data = await rep.json();
    const adresse = data?.address || {};
    positionInfo = {
      quartier: adresse.suburb || adresse.neighbourhood || adresse.quarter || "",
      arrondissement: adresse.city_district || adresse.borough || "",
      commune: adresse.city || adresse.town || adresse.county || ""
    };
  } catch (e) {
    positionInfo = null;
  }
}

/* Petit toast local (app.js n'a pas la fonction toast() d'admin.js) */
function toastApp(message) {
  let el = document.getElementById("toastApp");
  if (!el) {
    el = document.createElement("div");
    el.id = "toastApp";
    el.style.cssText = "position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1A2332;color:#fff;padding:10px 18px;border-radius:10px;font-size:13px;font-weight:600;z-index:9999;box-shadow:0 4px 14px rgba(0,0,0,.25);max-width:90vw;text-align:center;";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.opacity = "1";
  clearTimeout(el._timeout);
  el._timeout = setTimeout(() => { el.style.opacity = "0"; }, 3500);
}

/* Calcule, pour une annonce, son "niveau de proximité" par rapport à
   l'utilisateur :
     0 = dans le rayon choisi (km)
     1 = hors rayon mais même quartier
     2 = hors quartier mais même arrondissement
     3 = hors arrondissement mais même commune
     4 = aucun rapprochement connu
   Retourne aussi la distance en km quand elle est calculable (lat/lng
   présents sur l'annonce), pour affichage et tri fin au sein d'un même
   niveau. */
function calculerProximite(annonce) {
  const aCoords = typeof annonce.lat === "number" && typeof annonce.lng === "number";
  const distance = aCoords && positionUtilisateur ? distanceKm(positionUtilisateur, annonce) : null;

  if (distance !== null && distance <= rayonKm) return { niveau: 0, distance };
  if (positionInfo?.quartier && annonce.quartier === positionInfo.quartier) return { niveau: 1, distance };
  if (positionInfo?.arrondissement && annonce.arrondissement === positionInfo.arrondissement) return { niveau: 2, distance };
  if (positionInfo?.commune && annonce.commune === positionInfo.commune) return { niveau: 3, distance };
  return { niveau: 4, distance };
}

/* ══════════════════════════════════════════════════════════
   SUGGESTIONS DE RECHERCHE (autocomplétion clavier/tactile)
   Propose, pendant la frappe dans la barre de recherche du Hero, jusqu'à 8
   annonces/établissements dont le nom, le titre, le quartier ou la commune
   correspondent — sans appel réseau (filtre sur toutesLesAnnonces déjà
   chargé en temps réel). Navigable au clavier (↑ ↓ Entrée Échap) en plus du
   tactile ; sélectionner une suggestion lance directement la recherche.
══════════════════════════════════════════════════════════ */
let suggestionActiveIndex = -1;
let suggestionsCourantes = [];

function calculerSuggestionsRecherche(saisie) {
  const q = saisie.trim().toLowerCase();
  if (q.length < 2) return [];
  const vus = new Set();
  const resultats = [];
  for (const a of toutesLesAnnonces) {
    const nom = a.nomEtablissement || a.titre || "";
    const cible = [nom, a.quartier, a.arrondissement, a.commune].filter(Boolean).join(" ").toLowerCase();
    if (!cible.includes(q)) continue;
    const cle = nom.toLowerCase() + "|" + (a.quartier || "");
    if (vus.has(cle)) continue; // évite les doublons (ex. plusieurs chambres du même hôtel)
    vus.add(cle);
    resultats.push(a);
    if (resultats.length >= 8) break;
  }
  return resultats;
}

function surlignerSuggestion(texte, saisie) {
  const i = texte.toLowerCase().indexOf(saisie.toLowerCase());
  if (i === -1) return escapeHTML(texte);
  return escapeHTML(texte.slice(0, i)) + "<strong>" + escapeHTML(texte.slice(i, i + saisie.length)) + "</strong>" + escapeHTML(texte.slice(i + saisie.length));
}

function rendreSuggestionsRecherche(saisie) {
  const liste = document.getElementById("search-suggestions");
  if (!liste) return;
  suggestionsCourantes = calculerSuggestionsRecherche(saisie);
  suggestionActiveIndex = -1;
  if (suggestionsCourantes.length === 0) { liste.hidden = true; liste.innerHTML = ""; return; }

  liste.innerHTML = suggestionsCourantes.map((a, i) => {
    const nom = a.nomEtablissement || a.titre || "";
    const sousTitre = [a.quartier, a.commune].filter(Boolean).join(", ");
    return `
      <li role="option" data-index="${i}">
        <span class="sugg-icone">${escapeHTML(abregeType(a.type))}</span>
        <span class="sugg-texte">
          ${surlignerSuggestion(nom, saisie)}
          ${sousTitre ? `<span class="sugg-sous"> — ${escapeHTML(sousTitre)}</span>` : ""}
        </span>
      </li>
    `;
  }).join("");
  liste.hidden = false;

  liste.querySelectorAll("li").forEach(li => {
    li.addEventListener("mousedown", (e) => {
      // mousedown (pas click) : se déclenche avant le blur de l'input, sinon
      // la liste se ferme avant que la sélection soit prise en compte.
      e.preventDefault();
      choisirSuggestionRecherche(parseInt(li.dataset.index, 10));
    });
  });
}

function deplacerSelectionSuggestion(delta) {
  const liste = document.getElementById("search-suggestions");
  if (!liste || liste.hidden || suggestionsCourantes.length === 0) return;
  suggestionActiveIndex = (suggestionActiveIndex + delta + suggestionsCourantes.length) % suggestionsCourantes.length;
  liste.querySelectorAll("li").forEach((li, i) => li.classList.toggle("sugg-active", i === suggestionActiveIndex));
  liste.children[suggestionActiveIndex]?.scrollIntoView({ block: "nearest" });
}

function choisirSuggestionRecherche(index) {
  const a = suggestionsCourantes[index];
  if (!a) return;
  const input = document.getElementById("search-input");
  input.value = a.nomEtablissement || a.titre || "";
  fermerSuggestionsRecherche();
  filtres.texte = input.value.trim().toLowerCase();
  rendreTout();
  // Le résultat cherché est presque toujours unique : ouvrir directement sa
  // fiche évite un clic supplémentaire dans la liste filtrée.
  afficherDetail(a);
}

function fermerSuggestionsRecherche() {
  const liste = document.getElementById("search-suggestions");
  if (liste) { liste.hidden = true; liste.innerHTML = ""; }
  suggestionActiveIndex = -1;
  suggestionsCourantes = [];
}

function initAutocompleteRecherche() {
  return; /* remplacé par les propositions de recherche */
  const input = document.getElementById("search-input");
  const liste = document.getElementById("search-suggestions");
  if (!input || !liste) return;

  input.addEventListener("input", () => rendreSuggestionsRecherche(input.value));
  input.addEventListener("focus", () => { if (input.value.trim().length >= 2) rendreSuggestionsRecherche(input.value); });
  input.addEventListener("blur", () => setTimeout(fermerSuggestionsRecherche, 120));

  input.addEventListener("keydown", (e) => {
    if (liste.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); deplacerSelectionSuggestion(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); deplacerSelectionSuggestion(-1); }
    else if (e.key === "Enter" && suggestionActiveIndex >= 0) { e.preventDefault(); choisirSuggestionRecherche(suggestionActiveIndex); }
    else if (e.key === "Escape") { fermerSuggestionsRecherche(); }
  });
}

/* ══════════════════════════════════════════════════════════
   PARAMÈTRES DU SITE — chargés depuis Firestore parametres/site
   (réglés depuis l'admin, voir "⚙️ Paramètres du site"). Appliqués en
   direct : couleurs de thème, textes d'accueil, coordonnées de contact,
   catégories/équipements personnalisés. Abonnement temps réel (onSnapshot,
   comme le reste du site) : un changement dans l'admin se répercute donc
   sans avoir besoin de recharger la page publique.
══════════════════════════════════════════════════════════ */
function assombrirCouleur(hex, pourcentage) {
  const n = parseInt((hex || "").replace("#", ""), 16);
  if (isNaN(n)) return hex;
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - pourcentage)));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - pourcentage)));
  const b = Math.max(0, Math.round((n & 255) * (1 - pourcentage)));
  return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
}

function appliquerCouleursSite(p) {
  // style.css s'appuie déjà partout sur ces variables (en-tête en dégradé,
  // boutons, badges, prix, puces actives, bouton "Près de chez moi"...) —
  // il suffit donc de les redéfinir ici pour que TOUT le site suive, sans
  // avoir à cibler chaque élément un par un. Les variantes "-fonce" (dégradés,
  // hover) sont calculées automatiquement à ~20% plus sombre.
  const vert = p.couleurPrincipale || "#009E60";
  const jaune = p.couleurAccent || "#FCD116";
  const bleu = p.couleurSecondaire || "#3A75C4";
  const racine = document.documentElement.style;
  racine.setProperty("--vert", vert);
  racine.setProperty("--vert-fonce", assombrirCouleur(vert, 0.2));
  racine.setProperty("--jaune", jaune);
  racine.setProperty("--jaune-fonce", assombrirCouleur(jaune, 0.15));
  racine.setProperty("--bleu", bleu);
  racine.setProperty("--bleu-fonce", assombrirCouleur(bleu, 0.2));
}

function appliquerTextesAccueil(p) {
  if (p.heroTitre) {
    const titre = document.querySelector(".hero h1.titre-lux");
    if (titre) titre.textContent = p.heroTitre;
  }
  if (p.heroDescription) {
    let sousTitre = document.getElementById("hero-sous-titre");
    if (!sousTitre) {
      sousTitre = document.createElement("p");
      sousTitre.id = "hero-sous-titre";
      sousTitre.style.cssText = "text-align:center;color:#fff;opacity:.85;font-size:14px;margin:-10px 0 18px;";
      document.querySelector(".hero h1.titre-lux")?.insertAdjacentElement("afterend", sousTitre);
    }
    sousTitre.textContent = p.heroDescription;
  }
}

function appliquerCoordonneesContact(p) {
  if (p.contactWhatsapp) {
    const numero = p.contactWhatsapp.replace(/[^\d+]/g, "");
    document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a => { a.href = `https://wa.me/${numero.replace("+", "")}`; });
  }
  if (p.contactTelephone) {
    document.querySelectorAll('a[href^="tel:"]').forEach(a => { a.href = `tel:${p.contactTelephone.replace(/\s/g, "")}`; });
  }
  // Pied de page : téléphone/email affichés en toutes lettres (voir footer
  // dans index.html) + liens Facebook/Instagram ajoutés uniquement s'ils
  // sont renseignés, pour ne rien afficher d'inutile sinon.
  const footerContact = document.querySelector(".footer p");
  if (footerContact && (p.contactTelephone || p.contactEmail)) {
    footerContact.innerHTML = [
      p.contactTelephone ? `📞 ${escapeHTML(p.contactTelephone)}` : "",
      p.contactEmail ? `✉️ ${escapeHTML(p.contactEmail)}` : ""
    ].filter(Boolean).join(" &nbsp;|&nbsp; ");
  }
  if ((p.contactFacebook || p.contactInstagram) && !document.getElementById("footer-reseaux")) {
    const ligne = document.createElement("p");
    ligne.id = "footer-reseaux";
    ligne.style.cssText = "font-size:11px;margin-top:8px;";
    ligne.innerHTML = [
      p.contactFacebook ? `<a href="${escapeHTML(p.contactFacebook)}" target="_blank" style="color:rgba(255,255,255,.7);">Facebook</a>` : "",
      p.contactInstagram ? `<a href="${escapeHTML(p.contactInstagram)}" target="_blank" style="color:rgba(255,255,255,.7);">Instagram</a>` : ""
    ].filter(Boolean).join(" &nbsp;·&nbsp; ");
    document.querySelector(".footer .brand")?.insertAdjacentElement("afterend", ligne);
  }
}

// Merge en place des listes de référence (TYPES_BIEN/EQUIPEMENTS restent les
// mêmes tableaux importés, réutilisés partout ailleurs dans ce fichier —
// modifier leur contenu ici suffit donc à répercuter le choix de l'admin
// sur les filtres, sans dupliquer la logique de rendu des selects/chips).
function fusionnerListeCategorie(tableauRef, extra, masques) {
  (masques || []).forEach(nom => {
    const i = tableauRef.indexOf(nom);
    if (i !== -1) tableauRef.splice(i, 1);
  });
  (extra || []).forEach(nom => {
    if (!tableauRef.includes(nom)) tableauRef.push(nom);
  });
}

function appliquerParametresSite(p) {
  if (!p) return;
  appliquerCouleursSite(p);
  appliquerTextesAccueil(p);
  appliquerCoordonneesContact(p);
  try {
    fusionnerListeCategorie(TYPES_BIEN, p.typesBienExtra, p.typesBienMasques);
    fusionnerListeCategorie(EQUIPEMENTS, p.equipementsExtra, p.equipementsMasques);
  } catch (err) {
    // Si TYPES_BIEN/EQUIPEMENTS sont figés (Object.freeze) côté
    // malaga-reference.js, on n'interrompt pas le reste du site pour autant.
    console.warn("Impossible de personnaliser les catégories (tableau figé ?) :", err);
  }
}

/* ══════════ INITIALISATION ══════════ */
document.addEventListener("DOMContentLoaded", async () => {
  // Chargé et appliqué AVANT initFiltres()/initFiltresAvances() : ces deux
  // fonctions construisent les select/chips de types de bien et équipements
  // à partir de TYPES_BIEN/EQUIPEMENTS, qu'appliquerParametresSite() vient
  // de compléter/filtrer selon les réglages admin — l'ordre compte ici.
  try {
    const paramsSnap = await getDoc(doc(db, "parametres", "site"));
    if (paramsSnap.exists()) appliquerParametresSite(paramsSnap.data());
  } catch (err) {
    console.warn("Paramètres du site non chargés (valeurs par défaut conservées) :", err);
  }
  // Recharge en direct si l'admin modifie les couleurs/textes/contact pendant
  // que la page est ouverte — les catégories, elles, restent celles appliquées
  // au chargement (éviter les doublons dans des select déjà construits).
  onSnapshot(doc(db, "parametres", "site"), (snap) => {
    if (snap.exists()) { appliquerCouleursSite(snap.data()); appliquerTextesAccueil(snap.data()); appliquerCoordonneesContact(snap.data()); }
  });

  initCarte();
  initFiltres();
  initFiltresAvances();
  initVueModes();
  initReservationVisite();
  initCatalogues();
  ecouterAnnoncesTempsReel();
  ouvrirAnnonceDepuisURL();

  // Les 3 boutons statistiques de l'accueil appelaient jusqu'ici filtrerDisponibles()
  // etc. via des attributs onclick="..." en HTML — inopérants, car app.js est chargé
  // en type="module" et ses fonctions ne sont donc pas posées sur window par défaut.
  // On les relie ici, comme le reste des écouteurs de la page.
  document.getElementById("btnStatDisponibles")?.addEventListener("click", filtrerDisponibles);
  document.getElementById("btnStatZones")?.addEventListener("click", afficherZones);
  document.getElementById("btnStatRecentes")?.addEventListener("click", afficherPublicationsRecentes);

  // Bouton "Près de chez moi" + slider de rayon — même raison que ci-dessus :
  // pas d'onclick/oninput inline en HTML, tout est relié ici.
  document.getElementById("btnPresDeMoi")?.addEventListener("click", togglePresDeMoi);
  document.getElementById("filterHebergement")?.addEventListener("change", onChangeHebergement);
  document.getElementById("sliderRayon")?.addEventListener("input", (e) => changerRayon(e.target.value));

  document.getElementById("btnRechercher").onclick = () => {
    filtres.texte = document.getElementById("search-input").value.trim().toLowerCase();
    fermerSuggestionsRecherche();
    rendreTout();
  };
  document.getElementById("search-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && suggestionActiveIndex === -1) document.getElementById("btnRechercher").click();
  });
  initAutocompleteRecherche();
  document.getElementById("search-input").addEventListener("input", e => chercher(e.target.value));

  // Bascule vers l'affichage "Mes favoris uniquement" depuis le header ou la barre basse
  const basculerFavoris = (e) => {
    e.preventDefault();
    modeFavoris = !modeFavoris;
    document.querySelectorAll("#bnFavoris, #btnFavorisHeader").forEach(el => el.classList.toggle("actif", modeFavoris));
    rendreTout();
  };
  document.getElementById("btnFavorisHeader")?.addEventListener("click", basculerFavoris);
  document.getElementById("bnFavoris")?.addEventListener("click", basculerFavoris);
  document.getElementById("drawerFavorisLink")?.addEventListener("click", basculerFavoris);

  // Onglet "Carte" de la barre de navigation basse : un simple lien "#carteWrap"
  // alignait le HAUT de la carte sur le HAUT de l'écran, ce qui la faisait
  // passer sous le header sticky (carte coupée, stats invisibles). On scrolle
  // plutôt jusqu'aux statistiques, avec un décalage égal à la hauteur réelle
  // du header sticky, pour arriver sur la vue "stats + carte entière".
  document.getElementById("bnCarte")?.addEventListener("click", (e) => {
    const cible = document.getElementById("statsSection");
    const header = document.querySelector(".header");
    if (!cible) return;
    e.preventDefault();
    const decalage = (header?.offsetHeight || 0) + 8;
    const y = cible.getBoundingClientRect().top + window.scrollY - decalage;
    window.scrollTo({ top: Math.max(y, 0), behavior: "smooth" });
  });

  // Redimensionner la carte quand la fenêtre est redimensionnée
  window.addEventListener("resize", () => {
    if (map) {
      setTimeout(() => map.invalidateSize(), 100);
    }
  });

  // Bouton plein écran de la carte
  document.getElementById("btnPleinEcranCarte")?.addEventListener("click", togglePleinEcranCarte);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && carteEnPleinEcran) togglePleinEcranCarte();
  });
  window.addEventListener("popstate", (e) => {
    if (carteEnPleinEcran && !e.state?.cartePleinEcran) fermerPleinEcranCarte();
  });
});

/* ══════════ PLEIN ÉCRAN DE LA CARTE ══════════
   Bascule la carte entre son aperçu compact (dans le flux de la page) et un
   mode plein écran (position fixed, dimensions exactes de l'écran) pour que
   l'utilisateur voie toute la zone couverte d'un coup d'œil. Un état est
   poussé dans l'historique du navigateur à l'ouverture, pour que le bouton
   "retour" du téléphone referme la carte plutôt que de quitter la page. */
let carteEnPleinEcran = false;

function togglePleinEcranCarte() {
  if (carteEnPleinEcran) {
    // Si l'état d'historique dédié est toujours actif, on revient en arrière
    // pour le dépiler ; sinon (fermeture via Échap par ex.) on ferme directement.
    if (history.state?.cartePleinEcran) {
      history.back();
    } else {
      fermerPleinEcranCarte();
    }
    return;
  }

  const wrap = document.getElementById("carteWrap");
  const btn = document.getElementById("btnPleinEcranCarte");
  if (!wrap) return;

  carteEnPleinEcran = true;
  wrap.classList.add("plein-ecran");
  document.body.classList.add("carte-plein-ecran");
  if (btn) {
    const icone = btn.querySelector(".btn-plein-ecran-icone");
    const label = btn.querySelector(".btn-plein-ecran-label");
    if (icone) icone.textContent = "✕"; else btn.textContent = "✕";
    if (label) label.textContent = "fermer";
    btn.title = "Réduire la carte";
    btn.setAttribute("aria-label", "Réduire la carte");
  }
  history.pushState({ cartePleinEcran: true }, "");

  // Laisse le temps au reflow CSS avant de recalculer la taille Leaflet
  setTimeout(() => map && map.invalidateSize(), 260);
}

function fermerPleinEcranCarte() {
  const wrap = document.getElementById("carteWrap");
  const btn = document.getElementById("btnPleinEcranCarte");

  carteEnPleinEcran = false;
  wrap?.classList.remove("plein-ecran");
  document.body.classList.remove("carte-plein-ecran");
  if (btn) {
    const icone = btn.querySelector(".btn-plein-ecran-icone");
    const label = btn.querySelector(".btn-plein-ecran-label");
    if (icone) icone.textContent = "⛶"; else btn.textContent = "⛶";
    if (label) label.textContent = "plein écran";
    btn.title = "Agrandir la carte";
    btn.setAttribute("aria-label", "Agrandir la carte");
  }

  setTimeout(() => map && map.invalidateSize(), 260);
}

/* ══════════ CARTE LEAFLET ══════════ */
function initCarte() {
  const carteWrap = document.getElementById("carteWrap");
  if (carteWrap && getComputedStyle(carteWrap).position === "static") {
    carteWrap.style.position = "relative";
  }

  // Initialiser la carte Leaflet (la taille est gérée entièrement par le CSS).
  // Zoom 14 plutôt que 13 : resserre la vue sur les quartiers habités de
  // Libreville et évite de montrer une grande zone de mer/forêt vide de
  // logements sur cet aperçu compact de la page d'accueil.
  map = L.map("carteMap").setView([LIBREVILLE_CENTER.lat, LIBREVILLE_CENTER.lng], 14);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; contributeurs OpenStreetMap",
    maxZoom: 19
  }).addTo(map);

  // Forcer Leaflet à recalculer sa taille une fois le layout stabilisé
  setTimeout(() => { map && map.invalidateSize(); }, 150);
  window.addEventListener("load", () => { map && map.invalidateSize(); });

  // Légende miniature "agrandir" sous les boutons +/- de zoom (voir .leaflet-zoom-label dans index.html)
  const zoomEl = carteWrap?.querySelector(".leaflet-control-zoom");
  if (zoomEl && !zoomEl.nextElementSibling?.classList.contains("leaflet-zoom-label")) {
    const label = document.createElement("div");
    label.className = "leaflet-zoom-label";
    label.textContent = "agrandir";
    zoomEl.insertAdjacentElement("afterend", label);
  }

  // Affiche/masque le nom des établissements sur les bulles selon le zoom
  // (voir iconMarqueur / rafraichirIconesSelonZoom ci-dessus).
  map.on("zoomend", rafraichirIconesSelonZoom);
}

/* Recentre/zoome la carte sur la zone choisie dans les filtres (commune → arrondissement),
   même quand aucune annonce géolocalisée n'y correspond, pour que l'utilisateur voie
   toujours la zone qu'il a sélectionnée plutôt qu'une carte figée sur l'ancienne vue. */
function recentrerSurZoneFiltre() {
  let cible = LIBREVILLE_CENTER, zoom = 13;
  if (filtres.province && !filtres.commune) { const c = CENTRES[PROVINCES[filtres.province][0]]; map.flyTo([c.lat, c.lng], 12); return; }
  if (filtres.commune && CENTRES[filtres.commune]) {
    cible = CENTRES[filtres.commune];
    zoom = filtres.arrondissement ? Math.min(cible.zoom + 2, 16) : cible.zoom;
  }
  map.flyTo([cible.lat, cible.lng], zoom, { duration: 0.6 });
}

/* Message flottant sur la carte quand le filtrage courant ne donne aucun marqueur à afficher. */
function afficherMessageCarteVide(texte) {
  let el = document.getElementById("carteVideMsg");
  if (!el) {
    el = document.createElement("div");
    el.id = "carteVideMsg";
    el.style.cssText = "position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:500;background:rgba(255,255,255,.97);border:1px solid #eee;border-radius:10px;padding:8px 14px;font-size:12.5px;font-weight:600;color:#555;box-shadow:0 2px 10px rgba(0,0,0,.1);pointer-events:none;max-width:85%;text-align:center;";
    document.getElementById("carteWrap")?.appendChild(el);
  }
  if (texte) { el.textContent = "📍 " + texte; el.style.display = "block"; }
  else { el.style.display = "none"; }
}

/* Palier de couleur des bulles de prix sur la carte — cohérent avec la légende
   affichée sous la carte (#legendePrix) et avec les cartes stats de l'accueil. */
function palierPrix(prix) {
  if (prix < 100000) return "prix-t1";       // vert
  if (prix < 300000) return "prix-t2";       // bleu
  if (prix < 500000) return "prix-t3";       // orange
  return "prix-t4";                          // violet (haut de gamme)
}

// couleurTypeBien est désormais importée depuis malaga-reference.js (voir
// COULEURS_TYPE_BIEN) : une couleur fixe et distincte par catégorie, au lieu
// d'un hachage de texte qui pouvait faire coïncider deux types différents.

// Zoom à partir duquel une bulle isolée (donc plus lisible, zone type "quartier")
// affiche en plus le nom de l'établissement à côté du rond coloré.
const ZOOM_NOM_ETABLISSEMENT = 16;

function iconMarqueur(annonce, zoomActuel, force) {
  const disponible = annonce.statut === "disponible";
  // La bulle affiche désormais l'abréviation de la catégorie de l'annonce
  // (H, M, Au, AP...) au lieu du prix, dans la couleur stable de son type
  // (voir couleurTypeBien / abregeType) — le prix reste visible dans le
  // popup et sur la carte de la liste.
  const couleur = disponible ? couleurTypeBien(annonce.type) : "var(--gris-clair)";
  const classe = disponible ? "marker-prix" : "marker-prix occupe";
  const abrege = escapeHTML(abregeType(annonce.type));
  const etoileUne = estALaUne(annonce)
    ? `<span style="position:absolute;top:-9px;right:-9px;font-size:15px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6));pointer-events:none;">⭐</span>`
    : "";

  const zoom = typeof zoomActuel === "number" ? zoomActuel : (map ? map.getZoom() : 0);

  // Très zoomé sur un quartier : on ajoute une étiquette avec le nom de
  // l'établissement (nomEtablissement pour un hôtel/motel/résidence/auberge,
  // sinon le titre de l'annonce), accrochée au bord du rond en position
  // absolute — le point d'ancrage du marqueur sur la carte ne bouge donc pas.
  let etiquette = "";
  if (zoom >= ZOOM_NOM_ETABLISSEMENT || force) {
    const nomBrut = (annonce.nomEtablissement || annonce.titre || "").replace(/\s*—\s*à compléter$/i, "");
    let desc = String(annonce.description || "").replace(/Annonce reprise du journal Zoom Hebdo[^\n]*/i, "").replace(/\s+/g, " ").trim();
    if (desc.length > 70) desc = desc.slice(0, 67).trim() + "…";
    let prixTxt = "";
    try { prixTxt = formatPrixAnnonce(annonce) || ""; } catch (e) { prixTxt = ""; }
    const ligne2 = [annonce.type, desc].filter(Boolean).join(" · ");
    if (nomBrut || prixTxt) {
      etiquette = `<div style="position:absolute;left:100%;top:50%;transform:translateY(-50%);margin-left:6px;width:max-content;max-width:190px;background:#fff;color:#000;padding:4px 9px;border-radius:10px;box-shadow:0 1px 5px rgba(0,0,0,.4);line-height:1.25;white-space:normal;text-align:left;">`
        + (prixTxt ? `<div style="font-size:12.5px;font-weight:800;">${prixTxt}</div>` : "")
        + (nomBrut ? `<div style="font-size:11.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${annonce.proprietaireStatutEntreprise === "verifie" ? "✅ " : ""}${escapeHTML(nomBrut)}</div>` : "")
        + (ligne2 ? `<div style="font-size:10.5px;font-weight:600;color:#333;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHTML(ligne2)}</div>` : "")
        + `</div>`;
    }
  }

  return L.divIcon({
    className: "",
    html: `<div class="${classe}" style="background:${couleur};position:relative;${etoileUne ? "box-shadow:0 0 0 2px #FACC15;" : ""}">${abrege}${etoileUne}${etiquette}</div>`,
    iconSize: null
  });
}

/* Rafraîchit l'icône de chaque marqueur affiché quand le niveau de zoom change,
   pour faire apparaître/disparaître l'étiquette de nom au bon moment (voir
   ZOOM_NOM_ETABLISSEMENT ci-dessus). Chaque marker garde une référence directe
   vers son annonce (marker._annonce, posée dans rendreMarqueurs) pour éviter
   une recherche dans toutesLesAnnonces à chaque zoom. */
function rafraichirIconesSelonZoom() {
  const zoom = map.getZoom();
  Object.values(markersParId).forEach(marker => {
    if (marker._annonce) marker.setIcon(iconMarqueur(marker._annonce, zoom, marker._etiq));
  });
}

/* ══════════ ÉCOUTE TEMPS RÉEL FIRESTORE ══════════
   Les annonces marquées "occupé" disparaissent automatiquement de la liste publique. */
function ecouterAnnoncesTempsReel() {
  let dernier = null, abonnes = [], fermes = "";
  const calculer = () => abonnes.filter(x => x.suspendu || (x.fin?.toMillis?.() || 0) <= Date.now()).map(x => x.id);
  const actualiser = () => {
    const liste = calculer();
    if (liste.join() === fermes) return;
    fermes = liste.join();
    if (dernier) afficher(dernier);
  };
  onSnapshot(collection(db, "abonnes"), (s) => { abonnes = s.docs.map(d => ({ id: d.id, ...d.data() })); actualiser(); }, () => {});
  setInterval(actualiser, 60000);
  const q = query(
    collection(db, "annonces"),
    where("statut", "==", "disponible"),
    orderBy("dateCreation", "desc")
  );
  const afficher = (snap) => {
    const caches = new Set(calculer());
    toutesLesAnnonces = annoncesVisibles(snap.docs.map(d => normaliserResidence({ id: d.id, ...d.data() })).filter(a => !a.masquee && !caches.has(a.proprietaireId) && !caches.has(a.id)));
    photosPartageesConnues = construirePhotosPartagees(toutesLesAnnonces);
    purgerFavorisInexistants(toutesLesAnnonces.map(a => a.id));
    rendreTout();
    mettreAJourStats();
    construireCatalogues();
  };
  onSnapshot(q, (snap) => { dernier = snap; afficher(snap); }, (err) => {
    console.error("Erreur de synchronisation :", err);
    document.getElementById("liste-annonces-grille").innerHTML =
      `<p class="spinner">Impossible de charger les annonces pour le moment.</p>`;
  });
}

/* Une photo utilisée par 2 annonces ou plus est presque certainement une photo
   générique par type d'établissement (voir MALAGA_PHOTOS_DEFAUT dans
   admin.js), pas une vraie photo individuelle — bien plus fiable que le
   drapeau `aCompleter`, qui peut rester à true même après qu'une vraie photo
   a été ajoutée (seul le prix/la description restant à compléter). */
function construirePhotosPartagees(liste) {
  const compte = {};
  liste.forEach(a => {
    const p = a.photos && a.photos[0];
    if (p) compte[p] = (compte[p] || 0) + 1;
  });
  return new Set(Object.keys(compte).filter(p => compte[p] > 1));
}

/* ══════════ FILTRES ══════════ */
function initFiltres() {
  const selectCommune = document.getElementById("filterCommune");
  const selectArrondissement = document.getElementById("filterArrondissement");
  const selectType = document.getElementById("filterType");
  const selectPrix = document.getElementById("filterPrix");
  const selectVendeur = document.getElementById("filterVendeur");
  const inputPrixExact = document.getElementById("filterPrixExact");

  selectCommune.innerHTML += COMMUNES.map(c => `<option>${c}</option>`).join("");
  selectType.innerHTML += TYPES_BIEN.map(t => `<option>${t}</option>`).join("");
  initProvince();
  choisirParDefaut();

  if (selectVendeur) {
    selectVendeur.onchange = () => {
      filtres.vendeur = selectVendeur.value;
      resynchroniserSelectHebergement();
      rendreTout();
    };
  }

  selectCommune.onchange = () => {
    filtres.commune = selectCommune.value;
    filtres.arrondissement = "";
    const liste = ARRONDISSEMENTS[filtres.commune] || [];
    selectArrondissement.innerHTML = '<option value="">Tous les arrondissements</option>' +
      liste.map(a => `<option>${a}</option>`).join("");
    rendreTout();
  };
  selectArrondissement.onchange = () => { filtres.arrondissement = selectArrondissement.value; rendreTout(); };
  selectType.onchange = () => {
    filtres.type = selectType.value;
    resynchroniserSelectHebergement();
    rendreTout();
  };
  const selectPhotos = document.getElementById("filterPhotos");
  if (selectPhotos) selectPhotos.onchange = () => { filtres.photos = selectPhotos.value; rendreTout(); };
  selectPrix.onchange = () => { filtres.prixMax = selectPrix.value; rendreTout(); };
  const selectTri = document.getElementById("filterTri");
  const selectMeuble = document.getElementById("filterMeuble");
  if (selectTri) selectTri.onchange = () => { filtres.tri = selectTri.value; rendreTout(); };
  if (selectMeuble) selectMeuble.onchange = () => { filtres.meuble = selectMeuble.value; rendreTout(); };
  document.getElementById("btnReinitialiserFiltres")?.addEventListener("click", () => {
    filtres.tri = filtres.meuble = "";
    if (selectTri) selectTri.value = "";
    if (selectMeuble) selectMeuble.value = "";
    rendreTout();
  });
  if (inputPrixExact) {
    inputPrixExact.oninput = () => {
      filtres.prixExact = inputPrixExact.value;
      rendreTout();
    };
  }
}

function trierResultat(liste) {
  let r = liste;
  if (filtres.meuble) r = r.filter(a => {
    const t = [a.type, a.titre, (a.equipements || []).join(" "), a.description].join(" ").replace(/non[ -]meubl\S*/gi, "");
    return /meubl/i.test(t);
  });
  const date = a => (a.dateConfirmation || a.dateCreation)?.toMillis?.() || 0;
  if (filtres.tri === "recent") r = [...r].sort((x, y) => date(y) - date(x));
  if (filtres.tri === "prix-asc") r = [...r].sort((x, y) => (x.prix || Infinity) - (y.prix || Infinity));
  if (filtres.tri === "prix-desc") r = [...r].sort((x, y) => (y.prix || 0) - (x.prix || 0));
  return r;
}
function appliquerFiltres(liste) {
  return trierResultat(filtrerListe(liste));
}
function filtrerListe(liste) {
  const resultat = liste.filter(a => {
    const okCommune = !filtres.commune || a.commune === filtres.commune;
    const okArr = (!filtres.arrondissement || a.arrondissement === filtres.arrondissement) && (!filtres.province || getProvince(a.commune) === filtres.province);
    const okType = (!filtres.type || a.type === filtres.type) && (!filtres.photos || (() => { const p = a.photos && a.photos[0]; if (!p) return false; const illu = photosPartageesConnues.has(p); return filtres.photos === "illustratives" ? illu : !illu; })());
    const okPrix = !filtres.prixMax || a.prix <= parseInt(filtres.prixMax);
    const okPrixExact = !filtres.prixExact || a.prix === parseInt(filtres.prixExact);
    const okDisponibles = !filtres.disponibles || !a.statut || a.statut.toLowerCase().includes("dispon");
    const okRecentes = !filtres.recentes || (a.dateCreation?.toMillis?.() > (Date.now() - 7 * 24 * 60 * 60 * 1000));
    (window.mgToutes ||= new Map()).set(a.id, a);
    const okTexte = !filtres.texte || correspond(a, filtres.texte);
    const okFavoris = !modeFavoris || estFavori(a.id);
    const okVendeur = !filtres.vendeur || getCategorieVendeur(a) === filtres.vendeur;

    // ══ Filtres avancés ══
    const okQuartier = !filtres.quartier || (a.quartier || "").toLowerCase().includes(filtres.quartier);
    const okRue = !filtres.rue || (a.pointRepere || "").toLowerCase().includes(filtres.rue);
    const okZone = !filtres.zone || a.zoneCaractere === filtres.zone;
    const okZoneSelectionnee = !filtres.zoneSelectionnee || !!(a.commune || a.arrondissement);
    const okChambres = !filtres.chambresMin || (a.chambres || 0) >= parseInt(filtres.chambresMin);
    const okSalons = !filtres.salonsMin || (a.salons || 0) >= parseInt(filtres.salonsMin);
    const okDouches = !filtres.douchesMin || (a.douches || a.sdb || 0) >= parseInt(filtres.douchesMin);
    const okDoucheType = !filtres.doucheType || a.doucheType === filtres.doucheType;
    const okCuisineType = !filtres.cuisineType || a.cuisineType === filtres.cuisineType;
    const okMateriau = !filtres.materiau || a.materiau === filtres.materiau;
    const okCouleur = !filtres.couleur || a.couleurMurale === filtres.couleur;
    const okTerrasse = !filtres.terrasse || (filtres.terrasse === "oui" ? !!a.terrasse : !a.terrasse);
    const okCarreaux = !filtres.carreaux || (filtres.carreaux === "oui" ? !!a.carreaux : !a.carreaux);
    const okPrixMin = !filtres.prixMin || a.prix >= parseInt(filtres.prixMin);
    const okPrixMaxAv = !filtres.prixMaxAvance || a.prix <= parseInt(filtres.prixMaxAvance);
    const okEquipements = !filtres.equipements.length ||
      filtres.equipements.every(e => (a.equipements || []).includes(e));

    return okCommune && okArr && okType && okPrix && okPrixExact && okDisponibles && okRecentes && okTexte && okFavoris && okVendeur &&
      okQuartier && okRue && okZone && okZoneSelectionnee && okChambres && okSalons && okDouches &&
      okDoucheType && okCuisineType && okMateriau && okCouleur && okTerrasse &&
      okCarreaux && okPrixMin && okPrixMaxAv && okEquipements;
  });

  // Tri "Près de chez moi" (bouton dédié) : niveau de proximité (rayon km,
  // puis quartier/arrondissement/commune) puis distance au sein d'un niveau.
  if (presDeMoiActif && positionUtilisateur) {
    resultat.forEach(a => { a._proximite = calculerProximite(a); });
    resultat.sort((a, b) => {
      if (a._proximite.niveau !== b._proximite.niveau) return a._proximite.niveau - b._proximite.niveau;
      if (a._proximite.distance === null) return 1;
      if (b._proximite.distance === null) return -1;
      return a._proximite.distance - b._proximite.distance;
    });
  } else if (filtres.presLocalisation && positionUtilisateur) {
    // Ancien tri simple (tiroir "Recherches avancées"), conservé pour compat.
    resultat.sort((a, b) => {
      if (typeof a.lat !== "number" || typeof a.lng !== "number") return 1;
      if (typeof b.lat !== "number" || typeof b.lng !== "number") return -1;
      return distanceKm(positionUtilisateur, a) - distanceKm(positionUtilisateur, b);
    });
  } else if (filtres.vendeur === "hotel" || estHebergementHotel(filtres.type)) {
    // Règle par défaut pour tout affichage d'hébergement hôtelier (catégorie
    // "Hôtels & Motels" choisie via le sélecteur dédié, OU simplement un
    // filtre type = Chambre d'hôtel/de motel posé depuis les filtres avancés) :
    // les établissements les plus "réels" et les mieux classés en tête, pour
    // que l'application donne une impression réaliste plutôt que de mettre en
    // avant des fiches encore incomplètes (importées, sans photo ni standing).
    // Seul un tri explicitement choisi par l'utilisateur (les 2 branches
    // "Près de chez moi" / proximité ci-dessus) passe devant cette règle.
    //
    // Score = présence d'une vraie photo (poids fort, décisif) + nombre
    // d'étoiles (poids secondaire, pour départager les établissements déjà
    // photographiés). Tri stable, donc à score égal l'ordre reste celui de
    // la requête Firestore (date de publication décroissante).
    //
    // "Vraie photo" = une photo qui n'est PAS partagée avec une autre annonce
    // (voir photosPartageesConnues / construirePhotosPartagees ci-dessus). Les
    // fiches importées automatiquement (OpenStreetMap) reçoivent par défaut
    // une même photo générique par type d'établissement — donc réutilisée sur
    // toutes les fiches de ce type — tant qu'une vraie photo individuelle n'a
    // pas été ajoutée. On ne se fie plus au drapeau `aCompleter` seul : une
    // fiche peut déjà avoir reçu une vraie photo individuelle alors que son
    // prix/sa description restent encore à compléter.
    const scoreEtablissement = (a) => {
      const photo = a.photos && a.photos[0];
      const aUneVraiePhoto = !!photo && !photosPartageesConnues.has(photo);
      return (aUneVraiePhoto ? 100 : 0) + extraireEtoiles(a.standing);
    };
    resultat.sort((a, b) => scoreEtablissement(b) - scoreEtablissement(a));
  }

  return resultat;
}

/* Date + heure complètes de publication, affichées en miniature sur chaque
   carte d'annonce (a.dateCreation est un Timestamp Firestore). */
function formaterDateHeure(valeur) {
  const date = valeur?.toDate ? valeur.toDate() : (valeur instanceof Date ? valeur : null);
  if (!date) return "";
  const jour = date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const heure = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return `${jour} à ${heure}`;
}

function distanceKm(pos, annonce) {
  const R = 6371;
  const dLat = (annonce.lat - pos.lat) * Math.PI / 180;
  const dLng = (annonce.lng - pos.lng) * Math.PI / 180;
  const lat1 = pos.lat * Math.PI / 180, lat2 = annonce.lat * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ══════════ FILTRE AVANCÉ (tiroir) ══════════ */
function initFiltresAvances() {
  const $ = (id) => document.getElementById(id);
  const remplir = (id, liste, placeholder) => {
    $(id).innerHTML = `<option value="">${placeholder}</option>` + liste.map(v => `<option>${v}</option>`).join("");
  };

  remplir("faZone", ZONES_CARACTERE, "Indifférent");
  remplir("faDoucheType", DOUCHE_TYPES, "Indifférent");
  remplir("faCuisineType", CUISINE_TYPES, "Indifférent");
  remplir("faMateriau", MATERIAUX, "Indifférent");
  remplir("faCouleur", COULEURS_MURALES, "Indifférente");

  const optionsPaliers = '<option value="">Indifférent</option>' +
    PALIERS_PIECES.map(n => `<option value="${n}">${n}+</option>`).join("");
  $("faChambres").innerHTML = optionsPaliers;
  $("faSalons").innerHTML = optionsPaliers;
  $("faDouches").innerHTML = optionsPaliers;

  $("faEquipements").innerHTML = EQUIPEMENTS.map(e => `<div class="chip" data-val="${e}">${e}</div>`).join("");
  $("faEquipements").querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => chip.classList.toggle("actif"));
  });

  // Panneau en ligne, replié par défaut — un clic sur l'en-tête le déplie/replie
  const panneau = $("filtresAvancesPanel");
  const fleche = $("faFleche");
  const basculer = () => {
    const replie = panneau.classList.toggle("replie");
    $("btnFiltresAvances").setAttribute("aria-expanded", String(!replie));
    fleche.setAttribute("aria-label", replie ? "Déplier" : "Réduire");
  };
  $("btnFiltresAvances").onclick = basculer;

  $("faPresLocalisation").onchange = (e) => {
    if (e.target.checked && !positionUtilisateur && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { positionUtilisateur = { lat: pos.coords.latitude, lng: pos.coords.longitude }; },
        () => { alert("Impossible de récupérer votre position."); e.target.checked = false; }
      );
    }
  };

  $("btnAppliquerFiltres").onclick = () => {
    filtres.quartier = $("faQuartier").value.trim().toLowerCase();
    filtres.rue = $("faRue").value.trim().toLowerCase();
    filtres.zone = $("faZone").value;
    filtres.presLocalisation = $("faPresLocalisation").checked;
    filtres.chambresMin = $("faChambres").value;
    filtres.salonsMin = $("faSalons").value;
    filtres.douchesMin = $("faDouches").value;
    filtres.doucheType = $("faDoucheType").value;
    filtres.cuisineType = $("faCuisineType").value;
    filtres.materiau = $("faMateriau").value;
    filtres.couleur = $("faCouleur").value;
    filtres.terrasse = $("faTerrasse").value;
    filtres.carreaux = $("faCarreaux").value;
    filtres.prixMin = $("faPrixMin").value;
    filtres.prixMaxAvance = $("faPrixMax").value;
    filtres.equipements = Array.from($("faEquipements").querySelectorAll(".chip.actif")).map(c => c.dataset.val);

    mettreAJourBadgeFiltres();
    rendreTout();
  };

  $("btnReinitialiserFiltres").onclick = () => {
    // Panneau "Recherches avancées"
    ["faQuartier", "faRue", "faPrixMin", "faPrixMax"].forEach(id => $(id).value = "");
    ["faZone", "faChambres", "faSalons", "faDouches", "faDoucheType", "faCuisineType",
      "faMateriau", "faCouleur", "faTerrasse", "faCarreaux"].forEach(id => $(id).value = "");
    $("faPresLocalisation").checked = false;
    $("faEquipements").querySelectorAll(".chip.actif").forEach(c => c.classList.remove("actif"));

    // Barre de filtres rapides (commune, arrondissement, type, budget, prix exact, vendeur)
    const selectCommune = $("filterCommune");
    const selectArrondissement = $("filterArrondissement");
    selectCommune.value = "";
    if ($("filterProvince")) { $("filterProvince").value = ""; remplirCommunes(""); }
    selectArrondissement.innerHTML = '<option value="">Tous les arrondissements</option>';
    $("filterType").value = "";
    if ($("filterPhotos")) $("filterPhotos").value = "";
    filtres.photos = "";
    $("filterPrix").value = "";
    $("filterPrixExact").value = "";
    if ($("filterVendeur")) $("filterVendeur").value = "";

    // Sélecteur "Hôtels / Motels / Auberges"
    if ($("filterHebergement")) $("filterHebergement").value = "tous";

    // Barre de recherche du héros
    document.querySelectorAll("#search-input, #mg-recherche input").forEach(c => c.value = "");

    // Bouton "Près de chez moi" (géolocalisation + rayon)
    if (presDeMoiActif) togglePresDeMoi();

    // Filtres liés à la barre rapide, à la recherche et aux boutons de statistiques
    Object.assign(filtres, {
      commune: "", arrondissement: "", type: "", prixMax: "", prixExact: "",
      texte: "", vendeur: "", disponibles: false, recentes: false, zoneSelectionnee: false,
      quartier: "", rue: "", zone: "", presLocalisation: false,
      chambresMin: "", salonsMin: "", douchesMin: "", doucheType: "", cuisineType: "",
      materiau: "", couleur: "", terrasse: "", carreaux: "",
      prixMin: "", prixMaxAvance: "", equipements: []
    });
    mettreAJourBadgeFiltres();
    rendreTout();
  };
}

/* ══════════ MODE D'AFFICHAGE (grande / moyenne / compacte / liste) ══════════ */
function initVueModes() {
  const grille = document.getElementById("liste-annonces-grille");
  const boutons = document.querySelectorAll("#vueModes button");
  const modeSauvegarde = localStorage.getItem("malaga_vue_mode") || "moyenne";

  const appliquerVue = (mode) => {
    grille.classList.remove("vue-grande", "vue-moyenne", "vue-compacte", "vue-liste");
    grille.classList.add(`vue-${mode}`);
    grille.dataset.vueManuelle = "1";
    grille.style.removeProperty("--tile-min");
    grille.style.removeProperty("--tile-img-h");
    boutons.forEach(b => b.classList.toggle("actif", b.dataset.vue === mode));
    localStorage.setItem("malaga_vue_mode", mode);
  };

  boutons.forEach(b => b.addEventListener("click", () => appliquerVue(b.dataset.vue)));
  appliquerVue(modeSauvegarde);
}

function mettreAJourBadgeFiltres() {
  const cles = ["quartier", "rue", "zone", "chambresMin", "salonsMin", "douchesMin",
    "doucheType", "cuisineType", "materiau", "couleur", "terrasse", "carreaux", "prixMin", "prixMaxAvance"];
  let n = cles.filter(c => filtres[c]).length + (filtres.presLocalisation ? 1 : 0) + filtres.equipements.length;
  const badge = document.getElementById("badgeFiltresActifs");
  badge.hidden = n === 0;
  badge.textContent = n;
}

/* ══════════ RENDU LISTE + CARTE ══════════ */
function rendreTout() {
  const filtrees = appliquerFiltres(toutesLesAnnonces);
  rendreListe(filtrees);
  rendreMarqueurs(filtrees);
  document.getElementById("count-annonces").textContent = `${filtrees.length} annonce(s)`;
  mettreAJourStatutPresDeMoi(filtrees);
}

/* Message sous le slider de rayon : combien d'annonces sont dans le rayon
   choisi, et si aucune, à quel niveau la recherche a été élargie
   (quartier / arrondissement / commune) pour ne jamais laisser l'utilisateur
   devant une liste vide sans explication. */
function mettreAJourStatutPresDeMoi(liste) {
  const statutEl = document.getElementById("rayonStatut");
  if (!statutEl || !presDeMoiActif) return;

  const dansLeRayon = liste.filter(a => a._proximite?.niveau === 0).length;
  if (dansLeRayon > 0) {
    statutEl.textContent = `📍 ${dansLeRayon} logement(s) à moins de ${rayonKm} km`;
    return;
  }

  const meilleurNiveau = liste.reduce((min, a) => Math.min(min, a._proximite?.niveau ?? 4), 4);
  const libelles = {
    1: "Aucun logement à moins de " + rayonKm + " km — résultats de votre quartier en tête.",
    2: "Aucun logement à moins de " + rayonKm + " km ni dans votre quartier — résultats de votre arrondissement en tête.",
    3: "Aucun logement à moins de " + rayonKm + " km — résultats de votre commune en tête.",
    4: rayonKm < 5
      ? `Aucun logement à moins de ${rayonKm} km. Essayez d'élargir le rayon.`
      : "Aucun logement à proximité connue. Essayez une autre zone via les filtres."
  };
  statutEl.textContent = libelles[meilleurNiveau] || "";
}

/* Par défaut, une seule annonce (la plus récente) est affichée ; un bouton permet
   de voir toutes les annonces. Dès qu'un filtre / une recherche / les favoris / « près de
   moi » est actif, toute la liste filtrée s'affiche. */
let afficherToutesAnnonces = false;
function filtresActifs() {
  if (modeFavoris || presDeMoiActif) return true;
  return Object.keys(filtres).some(k => Array.isArray(filtres[k]) ? filtres[k].length > 0 : !!filtres[k]);
}
function timestampAnnonce(a) {
  const d = a.dateCreation;
  return d?.toMillis ? d.toMillis() : (d?.seconds ? d.seconds * 1000 : (d instanceof Date ? d.getTime() : 0));
}

function msALaUne(a) {
  const n = Date.now();
  const c = ((a && a.uneCreneaux) || []).find(x => x.debut <= n && x.fin > n);
  const t = a && a.miseEnAvantJusqua;
  let m = !t ? 0 : typeof t.toMillis === "function" ? t.toMillis() : typeof t.seconds === "number" ? t.seconds * 1000 : new Date(t).getTime() || 0;
  return Math.max(m, c ? c.fin : 0);
}
function estALaUne(a) { return msALaUne(a) > Date.now(); }
function nbLikesAnnonce(a) {
  const v = a && (a.likes ?? a.nbLikes ?? a.likesCount ?? a.likeCount ?? a.nombreLikes);
  if (Array.isArray(v)) return v.length;
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}
const famillesPliees = new Set();
const famillesVues = new Set();
let photosDefautAccueil = {};
function slugPhotoDefautAccueil(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
window.MALAGA_PHOTOS_DEFAUT = window.MALAGA_PHOTOS_DEFAUT || {
  obtenir(t) {
    const k = slugPhotoDefautAccueil(t);
    if (photosDefautAccueil[k]) return photosDefautAccueil[k];
    if (k.indexOf("hotel") !== -1) return photosDefautAccueil.hotel || null;
    if (k.indexOf("motel") !== -1) return photosDefautAccueil.motel || null;
    if (k.indexOf("auberge") !== -1) return photosDefautAccueil.auberge || null;
    return null;
  }
};
async function chargerPhotosDefautAccueil() {
  try {
    const snap = await getDoc(doc(db, "parametres", "photosDefaut"));
    photosDefautAccueil = snap.exists() ? (snap.data() || {}) : {};
    try { rendreTout(); } catch (e2) { /* la liste n'est pas encore prête : elle utilisera les photos au premier rendu */ }
  } catch (e) { console.warn("Photos par défaut non chargées :", e); }
}
chargerPhotosDefautAccueil();
function photoDefautType(a) {
  try {
    const u = window.MALAGA_PHOTOS_DEFAUT && window.MALAGA_PHOTOS_DEFAUT.obtenir(a && a.type);
    return (typeof u === "string" && u) ? u : (k => { const f = ["studio","chambre","villa","appartement","maison","local"].find(n => k.includes(n)) || (/bureau|boutique|commerc|magasin/.test(k) ? "local" : ""); return f ? "img/cat/malaga-" + f + ".jpg" : ""; })(slugPhotoDefautAccueil(a && a.type));
  } catch (e) { return ""; }
}
const famillesAutresOuvertes = new Set();
(function () {
  const st = document.createElement("style");
  st.textContent = ".carte-autre-cachee{display:none !important;}.titre-famille{gap:8px;}.titre-famille > span:first-child{color:#FACC15;display:flex;align-items:center;gap:8px;flex:1 1 auto;min-width:0;font-size:18px;line-height:1.15;text-shadow:0 1px 2px rgba(0,0,0,.35);}.titre-famille > button{flex:0 0 auto;white-space:nowrap !important;font-size:11px !important;padding:4px 10px !important;margin-left:0 !important;}.titre-famille .fleche-fam{flex:0 0 auto;color:#FACC15;}";
  document.head.appendChild(st);
})();
function aVraiePhotoAnnonce(a) {
  const ph = a && a.photos && a.photos[0];
  return !!ph && !photosPartageesConnues.has(ph);
}
function majFlechesFamilles() {
  document.querySelectorAll(".titre-famille").forEach(h => {
    const f = h.querySelector(".fleche-fam");
    if (f) f.textContent = famillesPliees.has(h.id) ? "▶" : "▼";
  });
}
function basculerFamille(fid) {
  const plier = !famillesPliees.has(fid);
  if (plier) famillesPliees.add(fid); else famillesPliees.delete(fid);
  document.querySelectorAll('[data-famille="' + fid + '"]').forEach(c => { c.style.display = plier ? "none" : ""; });
  majFlechesFamilles();
}
const ORDRE_FAMILLES = ["Maison","Villa","Appartement","Studio","Chambre","Hôtel","Motel","Résidence hôtelière","Auberge","Chambre d'hôtel","Chambre de motel","Chambre d'auberge","Résidence meublée","Bureau","Local commercial","Box"];
function nomFamille(a) {
  if (a.sourceFacebook && !String(a.type || "").trim()) return "Annonces Facebook";
  return String(a.type || "").trim() || "Autres";
}
function idFamille(nom) {
  return "famille-" + nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
/* Ordre dans une catégorie : la plus récente (avec photo d'abord) en 1re place,
   puis les annonces à la une, puis les autres du plus récent au plus ancien. */
function aPhotoPresente(a) { return !!(a && Array.isArray(a.photos) && a.photos[0] && String(a.photos[0]).trim()); }
function ordonnerFamille(items) {
  const parDate = (x, y) => timestampAnnonce(y) - timestampAnnonce(x);
  const parPhotoDate = (x, y) => (Number(aPhotoPresente(y)) - Number(aPhotoPresente(x))) || parDate(x, y);
  const unes = items.filter(estALaUne).sort(parDate);
  const autres = items.filter(a => !estALaUne(a)).sort(parPhotoDate);
  if (!unes.length) return autres;
  if (!autres.length) return unes;
  return [...unes, ...autres];
}
function grouperParFamille(liste) {
  const m = {};
  liste.forEach(a => { const n = nomFamille(a); (m[n] = m[n] || []).push(a); });
  const rang = n => { if (n === "Annonces Facebook") return -1; const i = ORDRE_FAMILLES.indexOf(n); return i < 0 ? 99 : i; };
  const scoreBloc = n => { const a = ordonnerVitrine(m[n])[0]; return (lotVitrine(a) % 3) * 2 + (a.proprietaireStatutEntreprise === "verifie" ? 0 : 1); };
  return Object.keys(m)
    .sort((x, y) => (Number(x === "Annonces Facebook") - Number(y === "Annonces Facebook")) || (scoreBloc(x) - scoreBloc(y)) || (rang(x) - rang(y)) || x.localeCompare(y))
    .map(n => { if (!famillesVues.has(n)) { famillesVues.add(n); /* toutes les catégories restent dépliées */ } return { nom: n, items: ordonnerFamille(m[n]) }; });
}
/* Regroupement par quartier */
const MOTS_QUARTIERS = [
  ["Nzeng-Ayong","nzeng ?ayong"],["Okala","okala|mikolongo"],["Angondjé","angondje"],
  ["Delta","delta"],["Avorbam","avorbam"],["Charbonnages","charbonnages?"],
  ["Sablière","sabliere"],["Glass","glass"],["Louis","quartier louis|a louis"],
  ["Akébé","akebe"],["PK8","pk ?8"],["Akanda","akanda"],["Owendo","owendo"]
];
const SANS_QUARTIER = "Quartier non précisé";
function quartierDe(a) {
  const norm = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/-/g, " ").trim();
  const chercher = t => MOTS_QUARTIERS.find(([, m]) => new RegExp("\\b(" + m + ")\\b").test(norm(t)));
  const champ = String(a.quartier || "").trim();
  if (champ && !["libreville", "gabon"].includes(norm(champ))) return chercher(champ)?.[0] || champ;
  return chercher((a.titre || "") + " " + (a.description || ""))?.[0] || SANS_QUARTIER;
}
function lotVitrine(a) {
  const p = a.photos && a.photos[0];
  const niveau = (aVraiePhotoAnnonce(a) && !String(p).includes("img/cat/")) ? 0 : (/^https:\/\//i.test(a.proprietaireLogoUrl || "") ? 1 : 2);
  return (estALaUne(a) ? 0 : 3) + niveau;
}
function ordonnerVitrine(items) {
  const proche = presDeMoiActif && positionUtilisateur;
  return [...items].sort((a, b) => (lotVitrine(a) - lotVitrine(b)) || (proche ? 0 : timestampAnnonce(b) - timestampAnnonce(a)));
}
function trierParQuartier(items) {
  const m = new Map();
  items.forEach(a => { const q = quartierDe(a); if (!m.has(q)) m.set(q, []); m.get(q).push(a); });
  return [...m.keys()].sort((x, y) => (x === SANS_QUARTIER) - (y === SANS_QUARTIER) || x.localeCompare(y, "fr")).flatMap(q => m.get(q));
}
document.head.insertAdjacentHTML("beforeend", "<style>.titre-quartier{display:none!important}</style>");

/* Recherche au-dessus de la liste */
var motRecherche = "", annoncesRecherche = [];
const simplifier = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-’']/g, " ");
function chercher(valeur) {
  document.querySelectorAll("#search-input, #mg-recherche input").forEach(c => { if (c.value !== valeur) c.value = valeur; });
  motRecherche = "";
  filtres.texte = valeur.trim().toLowerCase();
  rendreTout();
}
function filtrerRecherche(liste, container) {
  annoncesRecherche = liste;
  if (!document.getElementById("mg-recherche")) {
    const cadre = document.createElement("div");
    cadre.id = "mg-recherche";
    cadre.style.cssText = "grid-column:1/-1;margin:8px 0;padding:10px;border:2px solid #FACC15;border-radius:14px;background:#0A7A45;";
    cadre.innerHTML = '<input type="search" placeholder="🔎 Quartier, type, prix, mot-clé…" aria-label="Rechercher une annonce" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px 12px;border:0;border-radius:10px;background:#fff;color:#1A2332;"><datalist id="mg-suggestions"></datalist>';
    container.parentElement.insertBefore(cadre, container);
    cadre.querySelector("input").addEventListener("input", e => {
      chercher(e.target.value);
    });
  }
  const choix = [...new Set(liste.flatMap(a => [quartierDe(a), a.type]).filter(v => v && v !== SANS_QUARTIER))].sort((x, y) => x.localeCompare(y, "fr"));
  document.getElementById("mg-suggestions").innerHTML = choix.map(v => '<option value="' + escapeHTML(v) + '"></option>').join("");
  if (!motRecherche) return liste;
  const mots = motRecherche.replace(/(\d)[ .](?=\d{3}\b)/g, "$1").match(/\d+ (chambre|salon|douche|toilette|piece)s?\b|\S+/g) || [];
  return liste.filter(a => {
    const texte = texteComplet(a);
    return mots.every(m => /^\d+ /.test(m) ? new RegExp("(^|\\D)" + m.replace(/s$/, "")).test(texte) : texte.includes(m));
  });
}
function texteComplet(a) {
  const morceaux = [quartierDe(a), numeroAnnonce(a.id)];
  const lire = (v, cle) => {
    if (/^(id|uid|userId|photos?|images?|lien|url|date|lat|lng|lon|timestamp|_)|password|token/i.test(cle)) return;
    const nom = cle.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^(nombre|nb)( de)? /i, "");
    if (v === true || /^oui$/i.test(v)) morceaux.push(nom);
    else if (typeof v === "number") morceaux.push(v + " " + nom);
    else if (typeof v === "string") {
      if (/^(https?:|data:)|^non\b/i.test(v)) return;
      morceaux.push(/^\d+$/.test(v) ? v + " " + nom : v);
    }
    else if (Array.isArray(v)) v.forEach(x => lire(x, cle));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => lire(x, k));
  };
  Object.entries(a).forEach(([k, v]) => lire(v, k));
  return simplifier(morceaux.join(" | ")).replace(/(\d)[\s.](?=\d{3}\b)/g, "$1");
}

/* Propositions de recherche */
(function () {
  let minuteur;
  const fermer = () => { clearTimeout(minuteur); document.getElementById("mg-propositions")?.remove(); };
  function proposer(champ) {
    fermer();
    const saisie = simplifier(champ.value).trim();
    const liste = [...(window.mgToutes?.values() || [])], trouves = new Map();
    const ajouter = (icone, texte, a) => {
      if (!texte || (saisie && !simplifier(texte).includes(saisie))) return;
      if (!trouves.has(texte)) trouves.set(texte, { icone, texte, ids: new Set() });
      trouves.get(texte).ids.add(a.id);
    };
    liste.forEach(a => {
      const q = quartierDe(a);
      if (q !== SANS_QUARTIER) ajouter("📍", q, a);
      ajouter("🏠", a.type, a);
      (texteComplet(a).match(/\b[1-9] chambres?\b/g) || []).forEach(c => ajouter("🛏️", parseInt(c) + (parseInt(c) > 1 ? " chambres" : " chambre"), a));
    });
    const rubriques = [...trouves.values()].sort((x, y) => y.ids.size - x.ids.size).slice(0, 5);
    trouves.clear();
    if (saisie) liste.forEach(a => ajouter("🔎", a.titre, a));
    const choix = rubriques.concat([...trouves.values()].slice(0, 3));
    if (!choix.length) return;
    const panneau = document.createElement("div");
    panneau.id = "mg-propositions";
    panneau.style.cssText = "margin-top:8px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.35);opacity:0;transition:opacity .2s;";
    choix.forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.style.cssText = "display:flex;width:100%;gap:10px;align-items:center;padding:11px 12px;border:0;border-bottom:1px solid #E5E7EB;background:none;color:#1A2332;font-size:14px;text-align:left;";
      [c.icone, c.texte, c.ids.size].forEach((t, i) => {
        const e = document.createElement("span");
        e.textContent = t;
        if (i === 1) e.style.cssText = "flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;";
        if (i === 2) e.style.cssText = "background:#E8F7EF;color:#0A7A45;border-radius:10px;padding:1px 8px;font-size:12px;font-weight:800;";
        b.appendChild(e);
      });
      b.onclick = ev => {
        ev.stopPropagation();
        champ.value = c.texte;
        champ.dispatchEvent(new Event("input", { bubbles: true }));
        fermer();
        champ.blur();
        document.getElementById("btnRechercher").click();
      };
      panneau.appendChild(b);
    });
    if (champ.id === "search-input") panneau.style.cssText += "position:absolute;left:0;right:0;z-index:1000;top:" + (champ.offsetTop + champ.offsetHeight) + "px;";
    champ.parentElement.appendChild(panneau);
    requestAnimationFrame(() => { panneau.style.opacity = "1"; });
    minuteur = setTimeout(fermer, 6000);
  }
  const estChamp = e => e.target.matches?.("#mg-recherche input, #search-input");
  document.addEventListener("input", e => { if (estChamp(e)) proposer(e.target); });
  document.addEventListener("focusin", e => { if (estChamp(e)) proposer(e.target); });
  document.addEventListener("keydown", e => { if (estChamp(e) && (e.key === "Enter" || e.key === "Escape")) { fermer(); e.target.blur(); if (e.key === "Enter" && e.target.id !== "search-input") document.getElementById("btnRechercher").click(); } });
  document.addEventListener("click", e => { if (!e.target.closest?.("#mg-recherche, .search-bar")) fermer(); }, true);
})();

function correspond(a, saisie) {
  const mots = simplifier(saisie).replace(/(\d)[ .](?=\d{3}\b)/g, "$1").match(/\d+ (chambre|salon|douche|toilette|piece)s?\b|\S+/g) || [];
  const texte = texteComplet(a);
  return mots.every(m => /^\d+ /.test(m) ? new RegExp("(^|\\D)" + m.replace(/s$/, "")).test(texte) : texte.includes(m));
}
document.addEventListener("click", e => {
  if (e.target.closest?.("#btnRechercher")) setTimeout(() => {
    document.getElementById("mg-propositions")?.remove();
    document.getElementById("search-input").blur();
    const grille = document.getElementById("liste-annonces-grille");
    const cible = grille?.querySelector(".carte-annonce") || grille;
    grille?.scrollIntoView();
    cible?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (!document.getElementById("mg-fluo-style")) document.head.insertAdjacentHTML("beforeend", '<style id="mg-fluo-style">.mg-fluo{outline:3px solid #39FF14;outline-offset:2px;animation:mgFluo 1s ease-in-out infinite}@keyframes mgFluo{0%,100%{outline-color:#39FF14;box-shadow:0 0 8px #39FF14,0 0 22px #39FF14}50%{outline-color:transparent;box-shadow:none}}</style>');
    const trouvees = grille?.querySelectorAll(".carte-annonce") || [];
    if (document.getElementById("search-input").value.trim()) trouvees.forEach(c => c.classList.add("mg-fluo"));
    clearTimeout(window.mgFinFluo);
  }, 300);
});

document.head.insertAdjacentHTML("beforeend", '<style id="mg-fluo-style">.mg-fluo{outline:3px solid #39FF14;outline-offset:2px;animation:mgFluo 1s ease-in-out infinite}@keyframes mgFluo{0%,100%{outline-color:#39FF14;box-shadow:0 0 8px #39FF14,0 0 22px #39FF14}50%{outline-color:transparent;box-shadow:none}}</style>');

function majSousTitres(listeComplete) {
  const bouton = document.getElementById("count-annonces")?.parentElement;
  if (!bouton) return;
  let bar = document.getElementById("mg-sous-titres");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "mg-sous-titres";
    bar.style.cssText = "grid-column:1/-1;grid-row:3;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px;";
    bouton.appendChild(bar);
  }
  bar.innerHTML = "";
  grouperParFamille(listeComplete).forEach(g => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.innerHTML = `${escapeHTML(g.nom)} <span class="mg-badge-n" style="display:inline-block;min-width:20px;text-align:center;margin-left:5px;padding:1px 7px;border-radius:12px;background:#fff;color:#1E40AF;font-weight:800;">${g.items.length}</span>`;
    chip.style.cssText = "border:0;border-radius:14px;padding:5px 11px;background:rgba(255,255,255,.2);color:#fff;font-size:12px;font-weight:700;cursor:pointer;";
    chip.onclick = (e) => {
      e.stopPropagation(); e.preventDefault();
      document.querySelector(".liste-col")?.classList.remove("mg-repli");
      const fid = idFamille(g.nom);
      famillesPliees.delete(fid);
      document.querySelectorAll('[data-famille="' + fid + '"]').forEach(c => { c.style.display = ""; });
      majFlechesFamilles();
      setTimeout(() => document.getElementById(idFamille(g.nom))?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    };
    bar.appendChild(chip);
  });
  const tout = document.createElement("button");
  tout.type = "button";
  tout.textContent = famillesPliees.size ? "▼ Tout déplier" : "▲ Tout plier";
  tout.style.cssText = "border:0;border-radius:14px;padding:5px 11px;background:#fff;color:#1E40AF;font-size:12px;font-weight:800;cursor:pointer;";
  tout.onclick = (e) => {
    e.stopPropagation(); e.preventDefault();
    if (famillesPliees.size) famillesPliees.clear();
    else grouperParFamille(listeComplete).forEach(g => famillesPliees.add(idFamille(g.nom)));
    rendreTout();
  };
  bar.appendChild(tout);
}

function rendreListe(listeComplete) {
  const container = document.getElementById("liste-annonces-grille");
  container.innerHTML = "";
  document.getElementById("btn-toutes-annonces")?.remove();

  let liste = filtrerRecherche(listeComplete, container);
  const reduire = false; // tout voir toujours
  if (reduire) {
    const plusRecente = listeComplete.reduce((m, a) => timestampAnnonce(a) > timestampAnnonce(m) ? a : m, listeComplete[0]);
    liste = [plusRecente];
  }

  majSousTitres(listeComplete);

  if (liste.length === 0) {
    container.innerHTML = modeFavoris
      ? `<div class="etat-vide"><div class="icone">💔</div><p>Aucun favori pour le moment.<br>Touchez le cœur d'une annonce pour l'ajouter ici.</p></div>`
      : `<p class="spinner">Aucune annonce trouvée. Modifiez vos critères.</p>`;
    return;
  }

  grouperParFamille(liste).forEach(g => {
    const cadre = document.createElement("div");
    cadre.className = "cadre-famille";
    container.appendChild(cadre);
    if (!reduire) {
      const h = document.createElement("div");
      h.id = idFamille(g.nom);
      h.className = "titre-famille";
      h.style.cssText = "grid-column:1/-1;background:#0A7A45;color:#fff;font-weight:800;padding:8px 12px;border-radius:10px;margin:10px 0 2px;scroll-margin-top:70px;";
      h.style.cursor = "pointer";
      h.style.display = "flex";
      h.style.justifyContent = "space-between";
      h.style.alignItems = "center";
      h.innerHTML = `<span><span class="nom-cat">${escapeHTML(g.nom)}</span> <span class="mg-badge-n" style="display:inline-block;min-width:22px;text-align:center;margin-left:6px;padding:1px 9px;border-radius:12px;background:#fff;color:#0A7A45;font-weight:800;">${g.items.length}</span></span><span class="fleche-fam">${famillesPliees.has(h.id) ? "▶" : "▼"}</span>`;
      h.onclick = () => basculerFamille(h.id);
      const nbUne = g.items.filter(estALaUne).length;
      if (g.items.length > 1) {
        const nbAutres = g.items.length - 1;
        const b = document.createElement("button");
        const maj = () => { b.textContent = famillesAutresOuvertes.has(g.nom) ? "Réduire" : "Voir tout (" + nbAutres + ")"; };
        b.style.cssText = "background:#FACC15;color:#1A2332;border:0;border-radius:20px;padding:5px 12px;font-size:12px;font-weight:800;margin-left:8px;";
        maj();
        b.onclick = (e) => {
          e.stopPropagation();
          if (famillesAutresOuvertes.has(g.nom)) famillesAutresOuvertes.delete(g.nom); else famillesAutresOuvertes.add(g.nom);
          const ouvert = famillesAutresOuvertes.has(g.nom);
          document.querySelectorAll('.carte-autre[data-famille="' + h.id + '"]').forEach((c) => c.classList.toggle("carte-autre-cachee", !ouvert));
          maj();
        };
        h.insertBefore(b, h.children[1] || null);
      }
      cadre.appendChild(h);
      cadre.style.setProperty("--c", getComputedStyle(h).getPropertyValue("--c"));
    }
    ordonnerVitrine(g.items).forEach((a, idxCarte, tous) => {
    const carte = document.createElement("div");
    const paletteType = couleurTypeBien(a.type);
    const paletteTier = palierPrix(a.prix);
    const dansLeRayon = presDeMoiActif && a._proximite?.niveau === 0;
    carte.className = `carte-annonce ${paletteTier}${dansLeRayon ? " carte-proche" : ""}`;
    carte.id = `carte-${a.id}`;
    carte.dataset.famille = idFamille(g.nom);
    if (motRecherche || filtres.texte) carte.classList.add("mg-fluo");
    if (!(motRecherche || filtres.texte) && famillesPliees.has(idFamille(g.nom))) carte.style.display = "none";
    if (estALaUne(a)) carte.style.boxShadow = "0 0 0 2px #FACC15";
    if (idxCarte > 0) {
      carte.classList.add("carte-autre");
      if (!(motRecherche || filtres.texte) && !famillesAutresOuvertes.has(g.nom)) carte.classList.add("carte-autre-cachee");
    }
    carte.style.setProperty("--couleur-type", paletteType);
    const photoReelle = a.photos && a.photos[0];
    const logo = !photoReelle && /^https:\/\//i.test(a.proprietaireLogoUrl || "") ? a.proprietaireLogoUrl : "";
    const photo = photoReelle || logo || photoDefautType(a);
    const badgeVendeur = getBadgeVendeur(a);
    const etoiles = libelleEtoiles(a);
    const distanceTexte = dansLeRayon && a._proximite.distance !== null
      ? (a._proximite.distance < 1 ? `${Math.round(a._proximite.distance * 1000)} m` : `${a._proximite.distance.toFixed(1)} km`)
      : "";
    carte.innerHTML = `
      <div class="visuel">
        ${photo ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(a.titre)}" loading="lazy"${logo ? ' style="object-fit:contain;background:#fff"' : ""}>` : getIconeType(a.type)}
        <button class="btn-favori ${estFavori(a.id) ? "actif" : ""}" data-id="${a.id}" aria-label="Ajouter aux favoris">${estFavori(a.id) ? "❤️" : "🤍"}</button>
        <span class="badge badge-disponible" style="position:absolute;top:8px;right:8px;">🟢 Disponible</span>
        ${estALaUne(a) ? `<span class="badge-alune" style="position:absolute;top:36px;right:8px;background:#FACC15;color:#1A2332;font-size:11px;font-weight:800;padding:3px 9px;border-radius:20px;box-shadow:0 1px 4px rgba(0,0,0,.4);">⭐ À la une</span>` : ""}
        <span class="badge ${badgeVendeur.classe}" style="position:absolute;bottom:8px;left:8px;">${badgeVendeur.texte}</span>
        ${(photo && !logo && (!photoReelle || photosPartageesConnues.has(photo))) ? `<span style="position:absolute;bottom:${etoiles ? 38 : 8}px;right:8px;background:rgba(0,0,0,.65);color:#fff;font-size:10px;font-style:italic;padding:3px 8px;border-radius:12px;">Image illustrative</span>` : ""}
        ${etoiles ? `<span class="badge-etoiles" title="Classement ${etoiles.texte} étoile${etoiles.nombre > 1 ? "s" : ""}" style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,.75);color:#FFD700;font-size:11px;font-weight:700;padding:3px 8px;border-radius:20px;letter-spacing:.3px;white-space:nowrap;">${etoiles.etoiles} ${etoiles.texte}</span>` : ""}
        ${distanceTexte ? `<span class="badge-distance">📍 ${distanceTexte}</span>` : ""}
      </div>
      <div class="carte-info">
        <h3>${escapeHTML(a.titre)}</h3>
        ${a.type ? `<span class="type-tag">${escapeHTML(a.type)}${estResidence(a.type) && a.modele ? " · " + escapeHTML(a.modele) : ""}</span>` : ""}
        <div class="prix">${formatPrixAnnonce(a)}</div>
        <div class="localisation">📍 ${escapeHTML(a.quartier || "")}${a.quartier ? " — " : ""}${escapeHTML(a.arrondissement || "")}, ${escapeHTML(a.commune || "")}</div>
        ${(a.etage && a.etage !== "Non précisé") || (a.vue && a.vue !== "Non précisé") ? `
        <div class="localisation" style="margin-top:2px;">${a.etage && a.etage !== "Non précisé" ? "🪜 " + escapeHTML(a.etage) : ""}${a.etage && a.etage !== "Non précisé" && a.vue && a.vue !== "Non précisé" ? " · " : ""}${a.vue && a.vue !== "Non précisé" ? "🌅 " + escapeHTML(a.vue) : ""}</div>` : ""}
        ${a.dateCreation ? `<span class="date-publication">🕒 Publiée le ${escapeHTML(formaterDateHeure(a.dateCreation))}</span>` : ""}
        <div class="numero-annonce" title="Numéro d'identification MALAGA">${numeroAnnonce(a.id)}</div>
      </div>
    `;
    carte.querySelector(".btn-favori").onclick = (e) => {
      e.stopPropagation();
      const actif = toggleFavori(a);
      e.currentTarget.classList.toggle("actif", actif);
      e.currentTarget.textContent = actif ? "❤️" : "🤍";
      if (modeFavoris && !actif) rendreTout();
    };
    carte.onclick = () => afficherDetail(a);
    carte.addEventListener("mouseenter", () => survolerMarqueur(a.id, true));
    carte.addEventListener("mouseleave", () => survolerMarqueur(a.id, false));
    if (a.sourceFacebook) {
      carte.style.gridColumn = "1 / -1";
      carte.innerHTML = `<a href="${escapeHTML(/^https?:\/\//i.test(a.lienFacebook) ? a.lienFacebook : "#")}" target="_blank" rel="noopener noreferrer" style="display:block;width:100%;text-decoration:none;color:inherit;"><div style="display:flex;gap:10px;align-items:flex-start;">${photo ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(a.titre)}" loading="lazy" style="flex:0 0 96px;width:96px;height:112px;object-fit:cover;display:block;">` : ""}<div style="flex:1;min-width:0;padding:8px 10px 4px ${photo ? "0" : "10px"};"><div style="font-weight:700;font-size:14px;line-height:1.25;">${escapeHTML(a.titre)}</div><div style="font-weight:400;font-size:12px;line-height:1.35;margin-top:3px;word-break:break-word;">${escapeHTML((a.description || "").replace(/\s+/g, " "))}</div></div></div><div style="color:#1877f2;font-size:12px;font-weight:700;padding:4px 10px 10px;">📘 Voir sur Facebook ↗</div></a>`;
      carte.onclick = null;
    }

    // Filet de sécurité : si la photo ne charge pas (lien expiré, réseau lent...),
    // on la remplace par l'icône du type de bien au lieu de laisser une image cassée.
    const imgEl = carte.querySelector(".visuel img");
    if (imgEl) {
      imgEl.addEventListener("error", () => {
        const remplacement = document.createRange().createContextualFragment(getIconeType(a.type));
        imgEl.replaceWith(remplacement);
      }, { once: true });
    }

    const q = quartierDe(a);
    if (idxCarte === 0 || quartierDe(tous[idxCarte - 1]) !== q || lotVitrine(tous[idxCarte - 1]) !== lotVitrine(a)) {
      const t = document.createElement("div");
      t.className = "titre-quartier";
      t.dataset.famille = carte.dataset.famille;
      t.textContent = "📍 " + q + " (" + tous.filter(x => quartierDe(x) === q && lotVitrine(x) === lotVitrine(a)).length + ")";
      t.style.cssText = "grid-column:1/-1;font-weight:800;font-size:14px;padding:6px 10px;margin-top:6px;border-left:4px solid #FACC15;background:rgba(0,0,0,.55);color:#fff;border-radius:6px;";
      if (!(motRecherche || filtres.texte) && famillesPliees.has(t.dataset.famille)) t.style.display = "none";
      if (idxCarte > 0) {
        t.classList.add("carte-autre");
        if (!(motRecherche || filtres.texte) && !famillesAutresOuvertes.has(g.nom)) t.classList.add("carte-autre-cachee");
      }
      cadre.appendChild(t);
    }
    cadre.appendChild(carte);
  });
  });
  // Bouton « Voir toutes / Réduire » (seulement quand aucun filtre n'est actif)
  if (false) {
    const btn = document.createElement("button");
    btn.id = "btn-toutes-annonces";
    btn.type = "button";
    btn.style.cssText = "display:block;width:100%;margin:12px 0;padding:12px;border:0;border-radius:12px;background:#009E60;color:#fff;font-weight:700;font-size:15px;cursor:pointer;grid-column:1/-1;";
    btn.textContent = reduire ? `📋 Voir les ${listeComplete.length} annonces` : "▲ Réduire";
    btn.onclick = () => { afficherToutesAnnonces = !afficherToutesAnnonces; rendreTout(); };
    container.appendChild(btn);
  }
}

function rendreMarqueurs(liste) {
  Object.values(markersParId).forEach(m => map.removeLayer(m));
  markersParId = {};

  const bounds = [];
  liste.forEach(a => {
    if (typeof a.lat !== "number" || typeof a.lng !== "number") return;
    const marker = L.marker([a.lat, a.lng], { icon: iconMarqueur(a, map.getZoom()) }).addTo(map);
    marker._annonce = a;
    if (estALaUne(a)) marker.setZIndexOffset(500);
    marker.bindPopup(`
      <div class="popup-annonce">
        <h4>${escapeHTML(a.titre)}</h4>
        <div class="prix">${formatPrixAnnonce(a)}</div>
        <div style="font-size:11px;color:#888;">📍 ${escapeHTML(a.quartier || "")} — ${escapeHTML(a.arrondissement || "")}, ${escapeHTML(a.commune || "")}</div>
      </div>
    `);
    marker.on("click", () => {
      try { afficherDetail(a); } catch (e) { console.error(e); alert("Fiche impossible : " + (e && e.message ? e.message : e)); }
      try { map.closePopup(); marker._etiq = true; marker.setZIndexOffset(1000); marker.setIcon(iconMarqueur(a, map.getZoom(), true)); } catch (e) {}
    });
    markersParId[a.id] = marker;
    bounds.push([a.lat, a.lng]);
  });

  // Message adapté selon ce que le filtre courant produit (le recentrage/zoom,
  // lui, est décidé juste après : priorité au rayon "Près de chez moi" s'il
  // est actif, sinon comportement habituel).
  if (liste.length === 0) {
    afficherMessageCarteVide("Aucune annonce ne correspond à ces critères.");
  } else if (bounds.length === 0) {
    afficherMessageCarteVide("Ces annonces n'ont pas encore de position exacte renseignée.");
  } else {
    afficherMessageCarteVide(null);
  }

  mettreAJourCerclePresDeMoi();

  if (presDeMoiActif && positionUtilisateur) {
    // Le zoom est piloté par mettreAJourCerclePresDeMoi() ci-dessus : la carte
    // se cale sur le rayon choisi (1 à 5 km) plutôt que sur l'ensemble des
    // annonces affichées, qui peuvent inclure des résultats de repli hors
    // rayon (quartier/arrondissement/commune).
  } else if (bounds.length > 0) {
    // Marge réduite + zoom max relevé : resserre la vue sur le nuage de
    // points réel (au lieu de laisser une large bande de mer/forêt vide
    // autour), sans toucher à la taille du cadre de la carte (gérée en CSS).
    const zone = (filtres.commune || filtres.province) ? bounds : liste.filter(a => ["Libreville","Akanda","Owendo","Ntoum"].includes(a.commune) ? a.lat : false).map(a => [a.lat, a.lng]);
    map.flyToBounds(zone.length ? zone : bounds, { padding: [10, 10], maxZoom: 16, duration: 0.6 });
  } else {
    recentrerSurZoneFiltre();
  }
}

/* Dessine (ou retire) sur la carte le cercle du rayon choisi et un marqueur
   "vous êtes ici", et zoome/dézoome la vue pour cadrer exactement ce cercle
   à chaque changement de rayon (curseur 1-5 km). Permet au chercheur de voir
   d'un coup d'œil s'il y a un logement géolocalisé dans sa zone — les
   annonces sans position exacte restent signalées par le texte de statut
   sous le curseur plutôt que sur la carte. */
function mettreAJourCerclePresDeMoi() {
  if (cerclePresDeMoi) { map.removeLayer(cerclePresDeMoi); cerclePresDeMoi = null; }
  if (markerPositionUtilisateur) { map.removeLayer(markerPositionUtilisateur); markerPositionUtilisateur = null; }

  if (!presDeMoiActif || !positionUtilisateur) return;

  cerclePresDeMoi = L.circle([positionUtilisateur.lat, positionUtilisateur.lng], {
    radius: rayonKm * 1000,
    color: "#10B981", weight: 2, fillColor: "#10B981", fillOpacity: 0.08
  }).addTo(map);

  markerPositionUtilisateur = L.marker([positionUtilisateur.lat, positionUtilisateur.lng], {
    icon: L.divIcon({
      className: "marqueur-moi",
      html: '<div class="pin-moi"><div class="pin-moi-pulse"></div></div>',
      iconSize: [16, 16], iconAnchor: [8, 8]
    }),
    zIndexOffset: 1000
  }).addTo(map).bindPopup("📍 Vous êtes ici");

  map.flyToBounds(cerclePresDeMoi.getBounds(), { padding: [24, 24], duration: 0.6 });
}

function survolerMarqueur(id, actif) {
  const marker = markersParId[id];
  if (marker) marker.getElement()?.classList.toggle("survolee", actif);
  document.getElementById(`carte-${id}`)?.classList.toggle("survolee", actif);
}

/* ══════════ OUVERTURE DIRECTE D'UNE ANNONCE VIA L'URL (?annonce=ID) ══════════
   Utilisé par le catalogue d'une agence (entreprise.html) et par tout lien
   partagé pointant vers une annonce précise. On va chercher le document
   directement par son id (getDoc), plutôt que de compter sur la liste déjà
   affichée sur la page : celle-ci ne contient que les biens "disponible",
   alors qu'un bien "occupé" reste visible dans le catalogue d'une agence. */
async function ouvrirAnnonceDepuisURL() {
  const id = new URLSearchParams(window.location.search).get("annonce");
  if (!id) return;
  try {
    const snap = await getDoc(doc(db, "annonces", id));
    if (snap.exists()) {
      afficherDetail({ id: snap.id, ...snap.data() });
    } else {
      alert("Cette annonce n'existe plus ou a été retirée.");
    }
  } catch (err) {
    console.error("Impossible d'ouvrir l'annonce depuis le lien :", err);
  }
}

/* ══════════ MODAL DÉTAIL ══════════ */
/* ══════════ PARTAGE DEPUIS LA FICHE (visible par tous, sans connexion) ══════════ */
const URL_PUBLIQUE_PARTAGE = "https://malagagabon-dot.github.io/malaga-gabon/";

function ajouterPartageDetail(panneau, a) {
  if (!panneau || panneau.querySelector(".partage-annonce")) return;
  if (!document.getElementById("styleSharePartage")) {
    const st = document.createElement("style");
    st.id = "styleSharePartage";
    st.textContent = ".partage-annonce{margin-top:16px;padding:12px;background:#f4f7f5;border:1px solid #dfe8e2;border-radius:12px;}"
      + ".partage-annonce h3{font-size:14px;font-weight:700;margin:0 0 8px;color:#1A2332;}"
      + ".partage-lien{font-size:11.5px;color:#0a6b42;word-break:break-all;margin-bottom:8px;user-select:all;}"
      + ".partage-boutons{display:flex;flex-wrap:wrap;gap:6px;}"
      + ".partage-boutons button,.partage-boutons a{font-size:12px;font-weight:700;padding:8px 12px;border-radius:8px;border:1px solid #009E60;background:#fff;color:#009E60;text-decoration:none;cursor:pointer;}"
      + ".partage-boutons .p-wa{background:#25D366;border-color:#25D366;color:#fff;}"
      + ".partage-boutons .p-fb{background:#1877F2;border-color:#1877F2;color:#fff;}";
    document.head.appendChild(st);
  }
  const lien = "https://malaga-partage.malagagabon.workers.dev/a/" + encodeURIComponent(a.id);
  const prix = String(formatPrixAnnonce(a) || "").replace(/<[^>]*>/g, "").trim();
  const texte = "🏠 " + (a.titre || "Annonce") + (prix ? " — " + prix : "") + (a.quartier ? " — 📍 " + a.quartier : "") + "\nVoir l'annonce sur MALAGA :";
  const texteComplet = texte + " " + lien;

  const bloc = document.createElement("div");
  bloc.className = "partage-annonce";
  const titre = document.createElement("h3");
  titre.textContent = "🔗 Partager cette annonce";
  bloc.appendChild(titre);

  const zoneLien = document.createElement("div");
  zoneLien.className = "partage-lien";
  zoneLien.textContent = lien;
  bloc.appendChild(zoneLien);

  const boutons = document.createElement("div");
  boutons.className = "partage-boutons";

  const btnCopier = document.createElement("button");
  btnCopier.type = "button";
  btnCopier.textContent = "📋 Copier le lien";
  btnCopier.onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(lien); ok = true; } catch (e) {}
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = lien; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
    }
    if (ok) { btnCopier.textContent = "✅ Copié"; setTimeout(() => btnCopier.textContent = "📋 Copier le lien", 2000); }
    else { window.prompt("Copiez ce lien :", lien); }
  };
  boutons.appendChild(btnCopier);

  if (navigator.share) {
    const btnNatif = document.createElement("button");
    btnNatif.type = "button";
    btnNatif.textContent = "📤 Partager";
    btnNatif.onclick = () => { navigator.share({ title: a.titre || "MALAGA", text: texte, url: lien }).catch(() => {}); };
    boutons.appendChild(btnNatif);
  }

  const wa = document.createElement("a");
  wa.className = "p-wa"; wa.target = "_blank"; wa.rel = "noopener";
  wa.href = "https://wa.me/?text=" + encodeURIComponent(texteComplet);
  wa.textContent = "💬 WhatsApp";
  boutons.appendChild(wa);

  const fb = document.createElement("a");
  fb.className = "p-fb"; fb.target = "_blank"; fb.rel = "noopener";
  fb.href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(lien) + "&quote=" + encodeURIComponent(texte);
  /*desc-fb*/ fb.onclick = () => { const pl = (k, m) => Number(a[k]) ? a[k] + " " + m + (a[k] > 1 ? "s" : "") : ""; const tel = a.proprietaireTel || a.whatsapp; const txt = [a.titre, a.prix ? "💰 " + Number(a.prix).toLocaleString("fr-FR") + " FCFA" + (a.uniteTarif ? "/" + a.uniteTarif : "") : "", "📍 " + [a.quartier, a.commune].filter(Boolean).join(", "), [pl("chambres", "chambre"), pl("salons", "salon"), pl("sdb", "salle de bain")].filter(Boolean).join(", "), a.description, tel ? "📞 " + tel : "", lien].filter(Boolean).join("\n"); if (navigator.clipboard) { navigator.clipboard.writeText(txt).catch(() => {}); alert("Description copiée : colle-la dans « Quoi de neuf ? »"); } };
  fb.textContent = "📘 Facebook";
  boutons.appendChild(fb);

  bloc.appendChild(boutons);
  const conteneur = panneau.querySelector('div[style*="padding:20px;"]') || panneau;
  conteneur.appendChild(bloc);
}

/* Description de la fiche : blocs justifiés, centrés, un paragraphe par ligne de saisie,
   dernière ligne centrée, césure française automatique. */
function htmlDescription(texte) {
  const STYLE = "margin:0 0 10px;font-size:13px;line-height:1.65;color:var(--texte-secondaire);text-align:justify !important;text-align-last:center !important;hyphens:auto;-webkit-hyphens:auto;overflow-wrap:break-word;";
  const brut = String(texte || "").replace(/\r/g, "").trim();
  if (!brut) return `<p style="${STYLE}">Aucune description.</p>`;
  const paras = brut
    .replace(/\s*(Annonce reprise du journal)/i, "\n$1")
    .split(/\n+/)
    .map(t => t.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return `<div style="max-width:34em;margin:0 auto;">${paras.map(t => `<p style="${STYLE}">${escapeHTML(t)}</p>`).join("")}</div>`;
}

function afficherDetail(a) {
  if (a?.sourceFacebook) { window.open(a.lienFacebook, "_blank", "noopener"); return; }
  enregistrerVisite("annonce", a.id, a.titre);
  window.__annonceOuverte = a;
  const modal = document.getElementById("detailModal");
  const panneau = document.getElementById("detailPanneau");
  // Harmonisation avec la carte : si la fiche est ouverte alors que la carte
  // est en plein écran (ex. clic sur une bulle d'établissement), elle
  // s'affiche elle aussi en plein écran du téléphone, au-dessus de la carte
  // (voir règles CSS #detailModal.ouverte / .modal-plein-ecran).
  modal.classList.toggle("modal-plein-ecran", carteEnPleinEcran);
  const numeroWhatsApp = normaliserTelGabon(a.whatsapp || a.tel);
  const texteWhatsAppContact = encodeURIComponent(
    `Bonjour${a.proprietaireNom ? " " + a.proprietaireNom : ""}, je suis intéressé(e) par votre annonce "${a.titre}" (${formatPrixAnnonce(a)}) sur MALAGA. Pouvez-vous me préciser les modalités de paiement du loyer ?`
  );

  const badgeVendeurDetail = getBadgeVendeur(a);
  const etoilesDetail = libelleEtoiles(a);
  panneau.innerHTML = `
    <div style="background:linear-gradient(135deg,var(--vert) 0%,var(--vert-fonce) 100%);padding:24px 20px;color:#fff;position:relative;">
      <button id="fermerModal" style="position:absolute;top:14px;right:14px;background:rgba(255,255,255,.25);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:16px;">✕</button>
      <div style="font-size:44px;margin-bottom:6px;">${getIconeType(a.type)}</div>
      <span class="badge ${badgeVendeurDetail.classe}" style="display:inline-block;margin-bottom:6px;">${badgeVendeurDetail.texte}</span>
      ${etoilesDetail ? `<span title="Classement ${etoilesDetail.texte} étoile${etoilesDetail.nombre > 1 ? "s" : ""}" style="display:inline-block;margin-left:6px;margin-bottom:6px;background:rgba(255,255,255,.22);color:#FFD700;font-size:12px;font-weight:700;padding:3px 10px;border-radius:20px;white-space:nowrap;">${etoilesDetail.etoiles} ${etoilesDetail.texte}</span>` : ""}
      <h2 style="font-size:18px;font-weight:800;padding-right:36px;">${escapeHTML(a.titre)}</h2>
      <div style="font-size:21px;font-weight:900;color:var(--jaune);margin-top:4px;">${formatPrixAnnonce(a)}</div>
      <div style="opacity:.9;font-size:13px;margin-top:2px;">📍 ${escapeHTML(a.quartier || "")} — ${escapeHTML(a.arrondissement || "")}, ${escapeHTML(a.commune || "")}</div>
      <div style="opacity:.85;font-size:11px;margin-top:6px;font-family:'Courier New',monospace;font-weight:700;letter-spacing:.4px;">${numeroAnnonce(a.id)}</div>
      ${["entreprise", "hotel"].includes(a.proprietaireCompteType) ? `<a href="entreprise.html?id=${escapeHTML(a.proprietaireId || "")}" style="display:inline-block;margin-top:8px;font-size:12px;color:#fff;text-decoration:underline;">🏢 Voir tous les biens de ${escapeHTML(a.proprietaireRaisonSociale || a.proprietaireNom || "cette entreprise")}</a>` : ""}
    </div>
    <div style="padding:20px;">
      ${a.photos && a.photos.length ? `
        <div style="display:flex;gap:8px;overflow-x:auto;margin-bottom:16px;">
          ${a.photos.map(p => `<img class="photo-fiche" src="${escapeHTML(p)}" alt="Photo de l'annonce" style="height:130px;border-radius:10px;flex-shrink:0;cursor:zoom-in;">`).join("")}
        </div>
        ${(typeof photosPartageesConnues !== "undefined" && photosPartageesConnues.has(a.photos[0])) ? `<div style="font-size:11px;font-style:italic;color:#7a828e;text-align:center;margin:-8px 0 16px;">Image illustrative : aucune photo n'a été fournie par le propriétaire.</div>` : ""}` : ""}
      ${a.lienFacebook && /^https?:\/\/((www|m|web)\.)?(facebook\.com|fb\.com|fb\.watch)/i.test(a.lienFacebook) ? `<div style="text-align:center;margin:0 0 16px;"><a href="${escapeHTML(/^https?:\/\//i.test(a.lienFacebook) ? a.lienFacebook : "#")}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:9px 16px;border-radius:999px;background:#1877f2;color:#fff;font-weight:700;text-decoration:none;font-size:14px;">📘 Voir la publication Facebook</a></div>` : ""}
      ${a.video ? `<video src="${escapeHTML(a.video)}" controls style="width:100%;border-radius:10px;margin-bottom:16px;"></video>` : ""}

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;">
        ${a.chambres ? `<div style="background:#f5f5f5;padding:12px;border-radius:8px;text-align:center;"><div style="font-weight:700;color:#1A2332;">🛏️ ${a.chambres}</div><div style="font-size:11px;color:#666;">Chambres</div></div>` : ""}
        ${a.salons ? `<div style="background:#f5f5f5;padding:12px;border-radius:8px;text-align:center;"><div style="font-weight:700;color:#1A2332;">🛋️ ${a.salons}</div><div style="font-size:11px;color:#666;">Salons</div></div>` : ""}
        ${a.sdb ? `<div style="background:#f5f5f5;padding:12px;border-radius:8px;text-align:center;"><div style="font-weight:700;color:#1A2332;">🚿 ${a.sdb}</div><div style="font-size:11px;color:#666;">S. bain</div></div>` : ""}
        ${a.surface ? `<div style="background:#f5f5f5;padding:12px;border-radius:8px;text-align:center;"><div style="font-weight:700;color:#1A2332;">📐 ${a.surface}</div><div style="font-size:11px;color:#666;">m²</div></div>` : ""}
      </div>

      <div style="margin-bottom:16px;">
        <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;">Description</h3>
        ${htmlDescription(a.description)}
      </div>

      <div style="margin-bottom:16px;font-size:13px;color:var(--texte-secondaire);line-height:1.9;">
        ${a.cloture ? "✓ Clôturé &nbsp;" : ""}${a.eau ? `✓ Eau : ${escapeHTML(a.eau)} &nbsp;` : ""}${a.electricite ? `✓ Électricité : ${escapeHTML(a.electricite)}` : ""}
        ${a.compteur ? `<br>✓ Compteur ${escapeHTML(a.compteur)}` : ""}
        ${a.etat ? `<br>✓ État du bâtiment : ${escapeHTML(a.etat)}` : ""}
        ${a.materiau ? `<br>✓ Matériau : ${escapeHTML(a.materiau)}` : ""}
        ${a.couleurMurale ? ` &nbsp;✓ Peinture murale : ${escapeHTML(a.couleurMurale)}` : ""}
        ${a.cuisineType ? `<br>✓ Cuisine ${escapeHTML(a.cuisineType.toLowerCase())}` : ""}
        ${a.doucheType ? ` &nbsp;✓ Douche ${escapeHTML(a.doucheType.toLowerCase())}` : ""}
        ${a.terrasse ? "<br>✓ Terrasse" : ""}${a.carreaux ? " &nbsp;✓ Sol carrelé" : ""}
        ${a.zoneCaractere ? `<br>✓ Zone : ${escapeHTML(a.zoneCaractere)}` : ""}
        ${a.pointRepere ? `<br>✓ Repère : ${escapeHTML(a.pointRepere)}` : ""}
        ${a.numeroBien ? `<br>✓ Repérage : ${escapeHTML(a.numeroBien)}` : ""}
        ${a.etage && a.etage !== "Non précisé" ? `<br>✓ Étage : ${escapeHTML(a.etage)}` : ""}
        ${a.vue && a.vue !== "Non précisé" ? `<br>✓ Vue : ${escapeHTML(a.vue)}` : ""}
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;">${[String(a.modele || "").replace(/[<>&"]/g, ""), String(a.qualite || "").replace(/[<>&"]/g, ""), a.standingCertifie ? "✔ Classement certifié" : "", /toile/.test(a.standing || "") ? "" : String(a.standing || "").replace(/[<>&"]/g, ""), a.capacitePersonnes ? "👥 " + Number(a.capacitePersonnes) + " personne(s)" : "", a.typeLit ? "🛏️ Lit : " + escapeHTML(a.typeLit) : "", a.nbChambresCategorie ? "🚪 " + Number(a.nbChambresCategorie) + (estResidence(a.type) ? " logement(s) de ce modèle" : " chambre(s) de ce type") : "", a.caution ? "🔐 Caution : " + Number(a.caution).toLocaleString("fr-FR") + " FCFA" : "", a.dureeMin ? "📆 Minimum " + Number(a.dureeMin) + " nuit(s)" : ""].filter(Boolean).map(t => `<span style="background:#E8F5EE;color:var(--vert);padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;">${t}</span>`).join("")}</div>
      ${a.equipements && a.equipements.length ? `
        <div style="margin-bottom:16px;">
          <h3 style="font-size:14px;font-weight:700;margin-bottom:8px;">Équipements</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${a.equipements.map(e => `<span style="background:#E8F5EE;color:var(--vert);padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;">✓ ${escapeHTML(e)}</span>`).join("")}
          </div>
        </div>` : ""}

      ${typeof a.lat === "number" && typeof a.lng === "number" ? `
        <div style="margin-bottom:16px;">
          <h3 style="font-size:14px;font-weight:700;margin-bottom:8px;">📍 Localisation</h3>
          <div id="detailMiniMap" style="width:100%;height:200px;border-radius:12px;overflow:hidden;border:1px solid #eee;margin-bottom:10px;"></div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            <a href="https://www.google.com/maps?q=${a.lat},${a.lng}" target="_blank" rel="noopener" style="text-align:center;background:#fff;border:1.5px solid #eee;border-radius:10px;padding:10px 4px;font-size:11.5px;font-weight:700;text-decoration:none;color:#222;">🗺️<br>Google Maps</a>
            <a href="https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}" target="_blank" rel="noopener" style="text-align:center;background:#fff;border:1.5px solid #eee;border-radius:10px;padding:10px 4px;font-size:11.5px;font-weight:700;text-decoration:none;color:#222;">🧭<br>Itinéraire</a>
            ${numeroWhatsApp ? `<a href="https://wa.me/${numeroWhatsApp}?text=${encodeURIComponent(`Bonjour, voici la position exacte de l'annonce "${a.titre}" sur MALAGA : https://www.google.com/maps?q=${a.lat},${a.lng}`)}" target="_blank" rel="noopener" style="text-align:center;background:#fff;border:1.5px solid #eee;border-radius:10px;padding:10px 4px;font-size:11.5px;font-weight:700;text-decoration:none;color:#222;">💬<br>Partager</a>` : `<div></div>`}
          </div>
        </div>` : `
        <div style="margin-bottom:16px;background:#FFF7E6;border:1px solid #FDE7B0;border-radius:10px;padding:10px 12px;font-size:12px;color:#8a6b1f;">
          ⚠️ Position exacte non renseignée par le propriétaire.
        </div>`}

      <div style="background:#f5f5f5;padding:16px;border-radius:12px;margin-bottom:16px;color:#1A2332;" id="blocReservationVisite"></div>

      <div style="margin-bottom:16px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="btn-paiement-info" data-cible="blocModalites" style="background:#fff;border:1.5px solid #eee;border-radius:10px;padding:11px 6px;font-size:12.5px;font-weight:700;cursor:pointer;color:#1A2332;">📋 Modalités de paiement</button>
          <button type="button" class="btn-paiement-info" data-cible="blocMoyens" style="background:#fff;border:1.5px solid #eee;border-radius:10px;padding:11px 6px;font-size:12.5px;font-weight:700;cursor:pointer;color:#1A2332;">💳 Moyens de paiement</button>
        </div>
        <div id="blocModalites" style="display:none;margin-top:10px;background:#FFF7E6;border:1px solid #FDE7B0;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#6b551a;line-height:1.6;">
          Le loyer, la caution, l'avance éventuelle et la durée d'engagement sont à convenir <strong>directement avec le propriétaire</strong>, lors d'une visite ou d'une rencontre en personne. MALAGA n'impose ni ne garantit aucune de ces conditions.
        </div>
        <div id="blocMoyens" style="display:none;margin-top:10px;background:#FFF7E6;border:1px solid #FDE7B0;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#6b551a;line-height:1.6;">
          ${a.moyensPaiement && a.moyensPaiement.length ? `
            <div style="margin-bottom:10px;">
              <strong>Moyens acceptés par le propriétaire :</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                ${a.moyensPaiement.map(m => `<span style="background:#fff;border:1px solid #FDE7B0;color:#6b551a;padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;">${escapeHTML(m)}</span>`).join("")}
              </div>
            </div>` : `
            <div style="margin-bottom:10px;">Le propriétaire n'a pas encore précisé ses moyens de paiement acceptés.</div>`}
          Toute transaction se conclut uniquement via le numéro WhatsApp fourni par le propriétaire, après une rencontre en personne. <strong>MALAGA ne collecte, ne gère et ne garantit aucun paiement</strong>, et n'est pas responsable des transactions conclues en dehors de ce cadre.
        </div>
      </div>

      <div style="background:#f5f5f5;padding:16px;border-radius:12px;">
        <h3 style="font-size:14px;font-weight:700;margin-bottom:10px;color:#1A2332;">${estHebergementHotel(a.type) ? "Contacter l'établissement" : "Contacter le propriétaire"}</h3>
        <div style="font-size:13px;margin-bottom:10px;color:#1A2332;"><strong>${escapeHTML(/zoom.?hebdo/i.test(a.proprietaireNom || "") ? "" : (a.proprietaireNom || ""))}</strong></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${numeroWhatsApp ? `<a href="https://wa.me/${numeroWhatsApp}?text=${texteWhatsAppContact}" target="_blank" class="btn btn-vert">💬 WhatsApp</a>` : ""}
          ${(a.proprietaireTel || a.tel || a.whatsapp) ? `<a href="tel:${escapeHTML(a.proprietaireTel || a.tel || a.whatsapp)}" class="btn btn-bleu">📞 Appeler</a>` : ""}
          ${a.proprietaireEmail ? `<a href="mailto:${escapeHTML(a.proprietaireEmail)}" class="btn btn-outline">✉️ Email</a>` : ""}
          ${a.source === "externe" && !numeroWhatsApp && !a.proprietaireTel && !a.tel && /^https?:\/\//i.test(a.origineUrl || "") ? `<a href="${escapeHTML(a.origineUrl)}" target="_blank" rel="noopener" class="btn btn-vert">🔗 Contacter sur le site d'origine</a>` : ""}
          <button type="button" class="btn btn-outline" onclick="window.ouvrirSignalementAnnonce && window.ouvrirSignalementAnnonce('${escapeHTML(String(a.id))}', ${escapeHTML(JSON.stringify(a.titre || ""))})">🚩 Signaler</button>
        </div>
        ${a.statut !== "occupe" && !estHebergementHotel(a.type) ? `<button type="button" class="btn btn-outline" style="width:100%;margin-top:10px;" onclick="window.signalerDejaLoue && window.signalerDejaLoue('${escapeHTML(String(a.id))}', ${escapeHTML(JSON.stringify(a.titre || ""))})">Signaler : logement déjà loué</button>` : ""}
      </div>
    </div>
  `;
  ajouterPartageDetail(panneau, a);
  modal.classList.add("ouverte");
  document.getElementById("fermerModal").onclick = () => modal.classList.remove("ouverte");
  modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("ouverte"); };
  panneau.querySelectorAll(".btn-paiement-info").forEach(b => {
    b.onclick = () => {
      const cible = document.getElementById(b.dataset.cible);
      const ouvert = cible.style.display !== "none";
      cible.style.display = ouvert ? "none" : "block";
      b.style.background = ouvert ? "#fff" : "#0F766E";
      b.style.color = ouvert ? "#222" : "#fff";
      b.style.borderColor = ouvert ? "#eee" : "#0F766E";
    };
  });
  rendreBlocReservation(a);
  {
    const maj = (a.dateConfirmation || a.dateModification || a.dateCreation)?.toDate?.();
    const lignes = [];
    if (maj) lignes.push("Dernière actualisation : " + maj.toLocaleDateString("fr-FR"));
    if (a.disponibleLe && a.statut !== "occupe") lignes.push("Disponible à partir du " + a.disponibleLe.split("-").reverse().join("/"));
    const p = document.createElement("div");
    p.style.cssText = "font-size:12.5px;color:#5B6472;margin:8px 0;white-space:pre-line";
    p.textContent = lignes.join("\n");
    panneau.appendChild(p);
  }
  {
    const c = document.createElement("div");
    c.style.cssText = "background:#FFF8E6;border:1px solid #FDE7B0;color:#6b551a;border-radius:12px;padding:12px;margin:10px 0;font-size:12.5px;line-height:1.5;white-space:pre-line";
    c.textContent = "🛡️ Conseils de sécurité\n• Visitez le logement avant tout engagement.\n• Vérifiez l'identité du propriétaire et les documents.\n• N'envoyez aucune avance avant ces vérifications.";
    panneau.appendChild(c);
  }
  if (a.statut === "occupe") {
    panneau.querySelectorAll('a[href^="https://wa.me/"], a[href^="tel:"], a[href^="mailto:"]').forEach(x => x.remove());
    panneau.querySelectorAll("a.btn").forEach(x => { if (x.textContent.includes("site d'origine")) x.remove(); });
    document.getElementById("blocReservationVisite")?.remove();
    const avis = document.createElement("div");
    avis.textContent = "Déjà loué : annonce indisponible";
    avis.style.cssText = "background:#FDECEA;color:#B42318;font-weight:800;text-align:center;padding:12px;border-radius:12px;margin:10px 0";
    panneau.prepend(avis);
  }
  initDetailMiniMap(a);

  // Comptage des vues, best-effort (n'empêche pas l'affichage si ça échoue)
  updateDoc(doc(db, "annonces", a.id), { vues: increment(1) }).catch(() => {});
}

/* Mini-carte de géolocalisation dans le détail d'une annonce.
   Le conteneur #detailMiniMap est recréé à chaque ouverture (innerHTML plus haut),
   donc on détruit toujours l'ancienne instance Leaflet avant d'en créer une nouvelle. */
let detailMiniMap = null;
function initDetailMiniMap(a) {
  if (detailMiniMap) { detailMiniMap.remove(); detailMiniMap = null; }
  const conteneur = document.getElementById("detailMiniMap");
  if (!conteneur || typeof a.lat !== "number" || typeof a.lng !== "number") return;
  detailMiniMap = L.map("detailMiniMap", { zoomControl: false, dragging: false, scrollWheelZoom: false })
    .setView([a.lat, a.lng], 15);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap" }).addTo(detailMiniMap);
  L.marker([a.lat, a.lng]).addTo(detailMiniMap).bindPopup(escapeHTML(a.titre || "Position du bien"));
  setTimeout(() => detailMiniMap?.invalidateSize(), 150);
}

/* ══════════ RÉSERVATION DE VISITE / DE CHAMBRE (gratuite, via WhatsApp) ══════════
   Le chercheur propose une date/heure (logement classique) ou des dates
   d'arrivée/départ (chambre d'hôtel/motel, voir estHebergementHotel) ; la
   demande est écrite dans Firestore (demandesVisite, avec typeDemande pour
   distinguer les deux cas) ET envoyée par WhatsApp au propriétaire/
   établissement avec un lien vers son panneau accepter/refuser sur
   profil.html. */
function rendreBlocReservation(a) {
  const bloc = document.getElementById("blocReservationVisite");
  if (!bloc) return;
  const estHotel = estHebergementHotel(a.type);
  const meuble = estResidence(a.type);

  if (a.statutReservation === "reserve") {
    bloc.innerHTML = estHotel ? `
      <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;color:#1A2332;">${meuble ? "🛋️ Logement" : "🏨 Chambre"}</h3>
      <p style="font-size:13px;color:#5B6472;">${meuble ? "Ce logement est actuellement occupé." : "Cette chambre est actuellement occupée."} Réessayez plus tard si elle redevient disponible.</p>` : `
      <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;color:#1A2332;">📅 Visite</h3>
      <p style="font-size:13px;color:#5B6472;">Ce bien fait déjà l'objet d'une visite programmée. Réessayez plus tard s'il redevient disponible.</p>`;
    return;
  }

  const demandeExistante = mesDemandesVisite.find(d => d.annonceId === a.id && ["en_attente", "confirmee"].includes(d.statut));
  if (demandeExistante) {
    const labels = estHotel
      ? { en_attente: "🟡 En attente de réponse de l'établissement", confirmee: "🔵 Réservation confirmée" }
      : { en_attente: "🟡 En attente de réponse du propriétaire", confirmee: "🔵 Visite programmée" };
    bloc.innerHTML = `
      <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;color:#1A2332;">${estHotel ? "🏨 Votre demande de réservation" : "📅 Votre demande de visite"}</h3>
      <p style="font-size:13px;color:#5B6472;">${labels[demandeExistante.statut]}</p>
      <p style="font-size:12px;color:#5B6472;margin-top:4px;">Suivez son statut dans votre <a href="profil.html" style="color:var(--vert);font-weight:700;">profil</a>.</p>`;
    return;
  }

  bloc.innerHTML = estHotel ? `
    <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;color:#1A2332;">${meuble ? "🛋️ Réserver ce logement" : "🏨 Réserver cette chambre"}</h3>
    <p style="font-size:12.5px;color:#5B6472;margin-bottom:10px;">C'est gratuit et sans engagement. Proposez vos dates d'arrivée et de départ : votre demande part directement à l'établissement par WhatsApp.</p>
    <button type="button" class="btn btn-jaune" id="btnOuvrirReservation" style="width:100%;">${meuble ? "🛋️ Réserver ce logement" : "🏨 Réserver cette chambre"}</button>
  ` : `
    <h3 style="font-size:14px;font-weight:700;margin-bottom:6px;color:#1A2332;">📅 Réserver une visite</h3>
    <p style="font-size:12.5px;color:#5B6472;margin-bottom:10px;">C'est gratuit. Proposez une date et une heure : votre demande part directement au propriétaire par WhatsApp.</p>
    <button type="button" class="btn btn-jaune" id="btnOuvrirReservation" style="width:100%;">📅 Réserver une visite</button>
  `;
  document.getElementById("btnOuvrirReservation").onclick = () => ouvrirModalReservation(a);
}

function ouvrirModalReservation(a) {
  const estHotel = estHebergementHotel(a.type);

  if (!utilisateurCourant) {
    if (confirm(`Vous devez être connecté pour ${estHotel ? "réserver une chambre" : "réserver une visite"}. Aller à la page de connexion ?`)) {
      // On repasse par ?annonce=ID (voir ouvrirAnnonceDepuisURL) pour que la personne
      // retrouve directement cette même fiche ouverte une fois connectée, au lieu
      // d'atterrir sur l'accueil et devoir rechercher le bien une seconde fois.
      const retour = encodeURIComponent(`index.html?annonce=${a.id}`);
      window.location.href = `connexion.html?retour=${retour}`;
    }
    return;
  }

  document.getElementById("resaAnnonceTitre").textContent = a.titre;
  document.getElementById("formReservation").reset();
  document.getElementById("resaErreur").classList.remove("visible");
  document.getElementById("resaSucces").classList.remove("visible");
  document.getElementById("formReservation").style.display = "block";

  // Bascule les textes et champs du formulaire selon qu'il s'agit d'une
  // visite classique (date + heure) ou d'une réservation de chambre
  // d'hôtel/motel (date d'arrivée + date de départ, sans heure).
  document.getElementById("resaTitre").textContent = estResidence(a.type) ? "🛋️ Réserver ce logement" : estHotel ? "🏨 Réserver cette chambre" : "📅 Réserver une visite";
  document.getElementById("resaIntro").textContent = estHotel
    ? "C'est gratuit et sans engagement. Indiquez vos dates d'arrivée et de départ : votre demande est envoyée à l'établissement par WhatsApp, avec un lien pour qu'il confirme ou refuse directement."
    : "C'est gratuit. Indiquez la date et l'heure souhaitées : votre demande est envoyée au propriétaire par WhatsApp, avec un lien pour qu'il accepte ou refuse directement le rendez-vous.";
  document.getElementById("resaDateLabel").textContent = estHotel ? "Date d'arrivée *" : "Date souhaitée *";
  document.getElementById("champHeure").style.display = estHotel ? "none" : "block";
  document.getElementById("resaHeure").required = !estHotel;
  document.getElementById("champDateDepart").style.display = estHotel ? "block" : "none";
  document.getElementById("resaDateDepart").required = estHotel;
  document.getElementById("resaRecapNuits").style.display = "none";

  const champDate = document.getElementById("resaDate");
  const champDateDepart = document.getElementById("resaDateDepart");
  const aujourdHui = new Date().toISOString().split("T")[0];
  if (champDate) champDate.min = aujourdHui;
  if (champDateDepart) champDateDepart.min = aujourdHui;

  const recapNuits = document.getElementById("resaRecapNuits");
  const mettreAJourRecapNuits = () => {
    const arrivee = champDate.value, depart = champDateDepart.value;
    if (!arrivee || !depart) { recapNuits.style.display = "none"; return; }
    champDateDepart.min = arrivee;
    const nuits = Math.round((new Date(depart) - new Date(arrivee)) / 86400000);
    if (nuits <= 0) {
      recapNuits.textContent = "⚠️ La date de départ doit être après la date d'arrivée.";
      recapNuits.style.display = "block";
      return;
    }
    const total = a.prix && !["semaine", "mois"].includes(a.uniteTarif) ? Number(a.prix) * nuits : null;
    recapNuits.textContent = `🛏️ ${nuits} nuit${nuits > 1 ? "s" : ""}${total ? ` — soit environ ${total.toLocaleString("fr-FR")} FCFA` : ""}`;
    recapNuits.style.display = "block";
  };
  champDate.onchange = estHotel ? mettreAJourRecapNuits : null;
  champDateDepart.onchange = estHotel ? mettreAJourRecapNuits : null;

  const modal = document.getElementById("reservationModal");
  modal.classList.add("ouverte");
  modal.dataset.annonceId = a.id;
  modal.dataset.annonceTitre = a.titre;
  modal.dataset.annoncePrix = a.prix ?? "";
  modal.dataset.proprietaireId = a.proprietaireId || "";
  modal.dataset.proprietaireNom = a.proprietaireNom || "";
  modal.dataset.proprietaireWhatsapp = normaliserTelGabon(a.whatsapp || a.tel);
  modal.dataset.estHotel = estHotel ? "1" : "";
  modal.dataset.meuble = estResidence(a.type) ? "1" : "";
  modal.dataset.unite = estResidence(a.type) ? (a.uniteTarif || "nuit") : "nuit";
  modal.dataset.dureeMin = estResidence(a.type) ? (a.dureeMin || "") : "";
}

function initReservationVisite() {
  document.getElementById("fermerReservation")?.addEventListener("click", () => {
    document.getElementById("reservationModal").classList.remove("ouverte");
  });
  document.getElementById("reservationModal")?.addEventListener("click", (e) => {
    if (e.target.id === "reservationModal") document.getElementById("reservationModal").classList.remove("ouverte");
  });

  document.getElementById("formReservation")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const erreurEl = document.getElementById("resaErreur");
    const succesEl = document.getElementById("resaSucces");
    erreurEl.classList.remove("visible");
    succesEl.classList.remove("visible");

    const modal = document.getElementById("reservationModal");
    const estHotel = modal.dataset.estHotel === "1";

    const dateSouhaitee = document.getElementById("resaDate").value;
    const heureSouhaitee = document.getElementById("resaHeure").value;
    const dateDepart = document.getElementById("resaDateDepart").value;
    const message = document.getElementById("resaMessage").value.trim();

    let nuits = null;
    if (estHotel) {
      if (!dateSouhaitee || !dateDepart) {
        erreurEl.textContent = "❌ Merci d'indiquer une date d'arrivée et une date de départ.";
        erreurEl.classList.add("visible");
        return;
      }
      nuits = Math.round((new Date(dateDepart) - new Date(dateSouhaitee)) / 86400000);
      if (nuits > 0 && nuits < Number(modal.dataset.dureeMin || 0)) {
        erreurEl.textContent = "❌ Séjour minimum : " + modal.dataset.dureeMin + " nuits.";
        erreurEl.classList.add("visible");
        return;
      }
      if (nuits <= 0) {
        erreurEl.textContent = "❌ La date de départ doit être après la date d'arrivée.";
        erreurEl.classList.add("visible");
        return;
      }
    } else if (!dateSouhaitee || !heureSouhaitee) {
      erreurEl.textContent = "❌ Merci d'indiquer une date et une heure.";
      erreurEl.classList.add("visible");
      return;
    }

    const { annonceId, annonceTitre, annoncePrix, proprietaireId, proprietaireNom, proprietaireWhatsapp } = modal.dataset;
    const btn = document.getElementById("resaBtn");
    btn.disabled = true; btn.textContent = "⏳ Envoi...";

    try {
      const montantEstime = estHotel && annoncePrix && modal.dataset.unite === "nuit" ? Number(annoncePrix) * nuits : null;
      const ref = await addDoc(collection(db, "demandesVisite"), {
        chercheurId: utilisateurCourant.uid,
        chercheurNom: profilCourant?.nom || "",
        chercheurTel: profilCourant?.tel || "",
        proprietaireId: proprietaireId || "",
        annonceId,
        annonceTitre,
        typeDemande: estHotel ? "reservation_chambre" : "visite",
        dateSouhaitee,
        heureSouhaitee: estHotel ? "" : heureSouhaitee,
        ...(estHotel ? { dateDepart, nuits, montantEstime } : {}),
        message,
        statut: "en_attente",
        dateCreation: serverTimestamp()
      });

      succesEl.textContent = proprietaireWhatsapp
        ? `✅ Demande envoyée ! Ouverture de WhatsApp pour prévenir ${estHotel ? "l'établissement" : "le propriétaire"}…`
        : "✅ Demande envoyée ! Suivez sa réponse dans votre profil.";
      succesEl.classList.add("visible");
      document.getElementById("formReservation").style.display = "none";

      envoyerPush(
        proprietaireId,
        estHotel ? "🏨 Nouvelle demande de réservation" : "📅 Nouvelle demande de visite",
        estHotel
          ? `${profilCourant?.nom || "Un client"} souhaite réserver « ${annonceTitre} »`
          : `${profilCourant?.nom || "Un chercheur"} souhaite visiter « ${annonceTitre} »`,
        `profil.html?demande=${ref.id}`
      );

      if (proprietaireWhatsapp) {
        const lienReponse = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}profil.html?demande=${ref.id}`;
        let texte;
        if (estHotel) {
          const arriveeLisible = new Date(dateSouhaitee).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
          const departLisible = new Date(dateDepart).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
          const montantTxt = montantEstime ? ` — soit environ ${montantEstime.toLocaleString("fr-FR")} FCFA` : "";
          texte = `Bonjour${proprietaireNom ? " " + proprietaireNom : ""}, je souhaite réserver ${modal.dataset.meuble ? "le logement" : "la chambre"} "${annonceTitre}"${annoncePrix ? " (" + Number(annoncePrix).toLocaleString("fr-FR") + " FCFA/" + modal.dataset.unite + ")" : ""} sur MALAGA.\n🏨 Du ${arriveeLisible} au ${departLisible} (${nuits} nuit${nuits > 1 ? "s" : ""})${montantTxt}.${message ? "\n📝 " + message : ""}\n\n👉 Merci de confirmer ou refuser cette réservation ici : ${lienReponse}`;
        } else {
          const dateLisible = new Date(`${dateSouhaitee}T${heureSouhaitee}`).toLocaleString("fr-FR", {
            weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"
          });
          texte = `Bonjour${proprietaireNom ? " " + proprietaireNom : ""}, je suis intéressé(e) par votre annonce "${annonceTitre}"${annoncePrix ? " (" + formatPrix(Number(annoncePrix)) + ")" : ""} sur MALAGA.\n📅 Je souhaite une visite le ${dateLisible}.${message ? "\n📝 " + message : ""}\n\n👉 Merci de confirmer ou refuser ce rendez-vous ici : ${lienReponse}`;
        }
        window.open(`https://wa.me/${proprietaireWhatsapp}?text=${encodeURIComponent(texte)}`, "_blank");
      }

      setTimeout(() => modal.classList.remove("ouverte"), 2200);
    } catch (err) {
      console.error("Erreur envoi demande de réservation :", err);
      erreurEl.textContent = "❌ Une erreur est survenue. Réessayez.";
      erreurEl.classList.add("visible");
    } finally {
      btn.disabled = false; btn.textContent = "📲 Envoyer via WhatsApp";
    }
  });
}

/* ══════════ STATISTIQUES ══════════ */
function mettreAJourStats() {
  const zones = new Set(toutesLesAnnonces.filter(a => !a.sourceFacebook).map(a => getProvince(a.commune)).filter(Boolean)).size;
  const uneSemaine = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentes = toutesLesAnnonces.filter(a => a.dateCreation?.toMillis?.() > uneSemaine).length;

  document.getElementById("statDisponibles").textContent = toutesLesAnnonces.length;
  document.getElementById("statZones").textContent = zones;
  document.getElementById("statAujourdhui").textContent = recentes;
}

// Actions boutons statistiques
function filtrerDisponibles() {
  filtres.disponibles = !filtres.disponibles;
  filtres.recentes = false;
  rendreTout();
}

function afficherZones() {
  filtres.zoneSelectionnee = !filtres.zoneSelectionnee;
  rendreTout();
}

function afficherPublicationsRecentes() {
  filtres.recentes = !filtres.recentes;
  filtres.disponibles = false;
  rendreTout();
}

/* ══════════ CATALOGUES D'AGENCES / ENTREPRISES ══════════
   Reconstruit à partir de toutesLesAnnonces (déjà chargé en temps réel) : aucune
   requête Firestore supplémentaire. On regroupe les annonces par proprietaireId
   pour les comptes de type "entreprise" (champs dénormalisés proprietaireCompteType/
   proprietaireRaisonSociale/proprietaireLogoUrl, écrits par publier.html et connexion.html). */
function initCatalogues() {
  const btn = document.getElementById("btnCatalogues");
  const panel = document.getElementById("cataloguesPanel");
  const fleche = document.getElementById("catFleche");
  if (!btn || !panel) return;
  btn.addEventListener("click", () => {
    const ouvert = panel.classList.toggle("replie") === false;
    btn.classList.toggle("actif", ouvert);
    if (fleche) fleche.textContent = ouvert ? "▴" : "▾";
  });
}

function construireCatalogues() {
  const conteneur = document.getElementById("cataloguesListe");
  if (!conteneur) return;

  const parEntreprise = {};
  toutesLesAnnonces
    .filter(a => (a.proprietaireCompteType === "entreprise" || a.proprietaireCompteType === "hotel") && a.proprietaireId)
    .forEach(a => {
      const id = a.proprietaireId;
      if (!parEntreprise[id]) {
        parEntreprise[id] = {
          id,
          nom: a.proprietaireRaisonSociale || a.proprietaireNom || "Entreprise",
          logoUrl: a.proprietaireLogoUrl || "",
          estHotel: a.proprietaireCompteType === "hotel",
          total: 0
        };
      }
      parEntreprise[id].total++;
    });

  const entreprises = Object.values(parEntreprise).sort((a, b) => b.total - a.total);

  if (entreprises.length === 0) {
    conteneur.innerHTML = `<div class="catalogues-vide">Aucune agence, entreprise ou hôtel/motel n'a encore publié de catalogue.</div>`;
    return;
  }

  conteneur.innerHTML = entreprises.map(e => `
    <a class="catalogue-carte" href="entreprise.html?id=${encodeURIComponent(e.id)}">
      <div class="logo">${e.logoUrl ? `<img src="${escapeHTML(e.logoUrl)}" alt="">` : (e.estHotel ? "🏨" : "🏢")}</div>
      <div class="infos">
        <div class="nom">${escapeHTML(e.nom)}</div>
        <div class="desc">${e.total} ${e.estHotel ? "chambre" : "logement"}${e.total > 1 ? "s" : ""} disponible${e.total > 1 ? "s" : ""}</div>
      </div>
    </a>
  `).join("");
}





function normaliserTelGabon(t){let n=String(t||"").replace(/[^\d]/g,"");if(!n)return "";if(n.startsWith("00"))n=n.slice(2);if(n.startsWith("241"))return n;if(n.startsWith("0"))return "241"+n.replace(/^0+/,"");if(n.length<=8)return "241"+n;return n;}


/* ══════════════════════════════════════════════════════════
   PHOTOS DE LA FICHE EN PLEIN ÉCRAN (malagaLightbox)
   Clic sur une photo de la fiche → visionneuse plein écran : balayage
   gauche/droite, flèches, compteur, double tap pour zoomer, glisser vers
   le bas / ✕ / bouton Retour du téléphone pour fermer.
══════════════════════════════════════════════════════════ */
(function malagaLightbox() {
  var lb = null, img = null, cpt = null, srcs = [], idx = 0, sc = 1, ox = 0, oy = 0, ouvert = false;

  function maj() { if (img) img.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + sc + ')'; }
  function aller(i) {
    if (!srcs.length) return;
    idx = (i + srcs.length) % srcs.length; sc = 1; ox = 0; oy = 0;
    img.style.transition = 'none'; img.style.opacity = '1'; img.src = srcs[idx]; maj();
    cpt.textContent = (idx + 1) + ' / ' + srcs.length;
  }
  function fermer(depuisPop) {
    if (!ouvert) return;
    ouvert = false;
    if (lb && lb.parentNode) lb.parentNode.removeChild(lb);
    lb = null; img = null;
    document.removeEventListener('keydown', touche, true);
    if (!depuisPop && history.state && history.state.malagaLb) history.back();
  }
  function touche(e) {
    if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
    else if (e.key === 'ArrowRight') aller(idx + 1);
    else if (e.key === 'ArrowLeft') aller(idx - 1);
  }
  function bouton(txt, css, label, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', label);
    b.style.cssText = 'position:absolute;background:rgba(0,0,0,.55);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:50%;width:44px;height:44px;font-size:22px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;' + css;
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
    return b;
  }
  function basculerZoom() { sc = sc > 1 ? 1 : 2.5; ox = 0; oy = 0; img.style.transition = 'transform .2s'; maj(); }

  function ouvrir(liste, i) {
    if (ouvert) return;
    srcs = liste; ouvert = true;
    lb = document.createElement('div');
    lb.id = 'malagaLightbox';
    lb.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.95);display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden';
    img = document.createElement('img');
    img.draggable = false; img.alt = 'Photo en plein écran';
    img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;transform-origin:center;will-change:transform';
    img.addEventListener('dblclick', basculerZoom);
    cpt = document.createElement('div');
    cpt.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 18px);left:50%;transform:translateX(-50%);color:#fff;font:700 14px system-ui,sans-serif;background:rgba(0,0,0,.55);padding:4px 12px;border-radius:14px';
    lb.appendChild(img); lb.appendChild(cpt);
    lb.appendChild(bouton('✕', 'top:calc(env(safe-area-inset-top,0px) + 10px);right:12px;', 'Fermer', function () { fermer(); }));
    if (srcs.length > 1) {
      lb.appendChild(bouton('‹', 'top:50%;left:10px;transform:translateY(-50%);', 'Photo précédente', function () { aller(idx - 1); }));
      lb.appendChild(bouton('›', 'top:50%;right:10px;transform:translateY(-50%);', 'Photo suivante', function () { aller(idx + 1); }));
    }

    var t0 = null, dx = 0, dy = 0, dernier = 0, pan0 = null;
    lb.addEventListener('touchstart', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      if (e.touches.length !== 1) { t0 = null; return; }
      var t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY }; dx = 0; dy = 0; pan0 = { x: ox, y: oy };
      img.style.transition = 'none';
      var now = Date.now();
      if (now - dernier < 300) { basculerZoom(); dernier = 0; t0 = null; } else dernier = now;
    }, { passive: true });
    lb.addEventListener('touchmove', function (e) {
      if (!t0 || e.touches.length !== 1) return;
      var t = e.touches[0]; dx = t.clientX - t0.x; dy = t.clientY - t0.y;
      if (sc > 1) { ox = pan0.x + dx; oy = pan0.y + dy; }
      else if (Math.abs(dx) >= Math.abs(dy)) { ox = dx; oy = 0; img.style.opacity = '1'; }
      else { ox = 0; oy = dy > 0 ? dy : 0; img.style.opacity = String(Math.max(.3, 1 - oy / 400)); }
      maj();
    }, { passive: true });
    lb.addEventListener('touchend', function () {
      if (!t0) return; t0 = null;
      img.style.transition = 'transform .2s, opacity .2s';
      if (sc === 1) {
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && srcs.length > 1) aller(idx + (dx < 0 ? 1 : -1));
        else if (dy > 100 && dy > Math.abs(dx)) fermer();
        else { ox = 0; oy = 0; img.style.opacity = '1'; maj(); }
      }
    }, { passive: true });

    document.body.appendChild(lb);
    document.addEventListener('keydown', touche, true);
    try { history.pushState({ malagaLb: 1 }, ''); } catch (e) {}
    aller(i);
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('.photo-fiche');
    if (!el || !el.parentElement) return;
    e.preventDefault();
    var liste = [], i = 0;
    el.parentElement.querySelectorAll('.photo-fiche').forEach(function (x, k) { liste.push(x.currentSrc || x.src); if (x === el) i = k; });
    ouvrir(liste, i);
  }, true);
  window.addEventListener('popstate', function () { if (ouvert) fermer(true); });
})();

function remplirCommunes(province) {
  const s = document.getElementById("filterCommune");
  const premier = s.options[0].outerHTML;
  s.innerHTML = premier + (province ? PROVINCES[province] : COMMUNES).map(c => `<option>${c}</option>`).join("");
}
function choisirParDefaut() {
  filtres.province = "Estuaire";
  filtres.commune = "Libreville";
  document.getElementById("filterProvince").value = "Estuaire";
  remplirCommunes("Estuaire");
  document.getElementById("filterCommune").value = "Libreville";
  document.getElementById("filterArrondissement").innerHTML = '<option value="">Tous les arrondissements</option>' +
    (ARRONDISSEMENTS["Libreville"] || []).map(a => "<option>" + a + "</option>").join("");
}

function initProvince() {
  const commune = document.getElementById("filterCommune");
  if (document.getElementById("filterProvince")) return;
  const s = document.createElement("select");
  s.id = "filterProvince";
  s.className = commune.className;
  s.innerHTML = '<option value="">Toutes les provinces</option>' + Object.keys(PROVINCES).map(p => `<option>${p}</option>`).join("");
  commune.before(s);
  s.onchange = () => {
    filtres.province = s.value;
    filtres.commune = "";
    filtres.arrondissement = "";
    remplirCommunes(s.value);
    document.getElementById("filterArrondissement").innerHTML = '<option value="">Tous les arrondissements</option>';
    rendreTout();
  };
}

window.mgOuvrirFiche = afficherDetail;
window.mgAnnonces = () => toutesLesAnnonces;
window.mgEstALaUne = estALaUne;
