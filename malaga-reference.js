/* ═══════════════════════════════════════════════════════════
   MALAGA — Données de référence géographiques
   Communes, arrondissements et quartiers réels de l'agglomération
   de Libreville, compilés à partir de sources officielles
   (Journal Officiel gabonais — répartition des sièges électoraux 2018)
   et de sources municipales publiques.
═══════════════════════════════════════════════════════════ */

// Les 3 communes de l'agglomération couvertes au lancement
export const COMMUNES = ["Libreville", "Akanda", "Owendo"];

export const ARRONDISSEMENTS = {
  "Libreville": [
    "1er arrondissement", "2e arrondissement", "3e arrondissement",
    "4e arrondissement", "5e arrondissement", "6e arrondissement"
  ],
  "Akanda": ["1er arrondissement", "2e arrondissement"],
  "Owendo": ["1er arrondissement", "2e arrondissement"]
};

// Quartiers réels par commune + arrondissement (clé : "Commune|Arrondissement")
export const QUARTIERS = {
  "Libreville|1er arrondissement": [
    "Aéroport", "Okala Sud", "Mikolongo", "Alibandeng", "Camp de Gaulle", "Tahiti",
    "Ambowé", "Charbonnages", "Cité de la Démocratie", "Lac Bleu", "Diba-Diba",
    "Ondogo", "Bel-Air", "Gué-Gué", "Bas de Gué-Gué", "Haut de Gué-Gué", "Ongongo",
    "Kalikak", "Camp des Boys", "Derrière la Prison", "Cité Pompidou",
    "Gros-Bouquet I", "Gros-Bouquet II", "Trois-Quartiers", "Batterie IV",
    "Quaben", "Louis", "Jeanne Ebori", "Plaine-Orety"
  ],
  "Libreville|2e arrondissement": [
    "Université Omar Bongo", "Plaine Orety", "Saint-Nicolas", "Pont Deemin",
    "Camp Boirot", "Derrière Mbolo", "Port-Môle", "Vallée Sainte-Marie",
    "Archevêché", "Jean-Paul II", "Bessieux", "Hôtel de Ville", "Fonction Publique",
    "Cocotiers", "Atong-Abé", "Nkembo Messanza", "Nkembo Marché", "La Campagne",
    "Sotega", "Sociga", "Avéa", "Atsib-Ntsos", "IUSO", "Cité de la Caisse",
    "Cité Mébiame", "Rio Cuvette"
  ],
  "Libreville|3e arrondissement": [
    "Sorbonne", "Mont-Bouet", "Sainte-Anne", "Akémindjogoni", "Abénélang",
    "Cinq Palmiers", "Carrefour Hassan", "Présidence", "CHUL", "Avenue de Cointet",
    "Derrière l'Hôpital", "Montagne Sainte", "Petit-Paris", "Peyrie Dakar",
    "Akébé-Ville", "Nombakélé-Nord", "Stade Omnisports", "STFO", "Venez-Voir",
    "Likouala", "Akébé Plaine", "La Peyrie", "Belle-Vue", "Belle-Vue II",
    "Kinguélé I", "Kinguélé II", "Plein Ciel", "Akébé Frontière", "PK5", "PK6",
    "PK7", "PK8"
  ],
  "Libreville|4e arrondissement": [
    "Ambilambani", "Baraka", "Carrefour Boulingui", "Camp Baraka", "Plaine Niger",
    "Awendjé", "Poste Centrale", "Hollando", "BICIG Centre", "Waterman",
    "Chambre de Commerce", "Saint-Benoît", "Nombakélé-Sud", "Batavéa", "London",
    "Saint-Michel", "Toulon", "Baraka Mission", "Glass"
  ],
  "Libreville|5e arrondissement": [
    "Plein-Ciel", "Cité Damas", "Bisségué", "Beau-Séjour", "Terre Nouvelle",
    "FOPI", "Mindoubé I", "Mindoubé II", "IAI", "Golf", "Ozangué", "Melen ENA",
    "Nzeng-Miang", "PK10", "PK11", "PK12", "Bizango-Rail", "Lalala", "ACAE",
    "SODUCO", "Zone Industrielle d'Oloumi", "INJS"
  ],
  "Libreville|6e arrondissement": [
    "Ondogo 2", "Montalier", "PK9", "PK10", "PK11", "Derrière l'Hôpital Militaire",
    "Melen", "Oveng", "Bambouchine", "Akougbe", "Sibang-Nkol-Ogoum",
    "Sibang-Arboretum", "Adzébé-Sibang", "Marché-Bananes", "Nzeng-Ayong"
  ],
  "Akanda|1er arrondissement": [
    "Marseille", "Mveng-Ayong", "1er Campement", "Makwengue", "Iyalala",
    "Malibé 1", "Malibé 2", "Santa-Clara", "Bolokobouet", "Cap Estérias",
    "Gabaga", "Île Mbanié", "Beau-Lieu"
  ],
  "Akanda|2e arrondissement": [
    "Sablière", "Avormbam", "Cité Amissa", "Angondjé", "Cap Caravane", "Okala",
    "Delta Postal", "Entraco"
  ],
  "Owendo|1er arrondissement": [
    "Akournam 1", "Cité SNI", "Cité OCTRA", "Agoungou", "Service Civique",
    "Alénakiri", "Owendo Port", "Virié"
  ],
  "Owendo|2e arrondissement": [
    "Akournam 2", "Igoumié", "Mbila-Nyambi", "Pointe Claire", "Île Coniquet",
    "Cité COMILOG"
  ]
};

export function getQuartiers(commune, arrondissement) {
  return QUARTIERS[`${commune}|${arrondissement}`] || [];
}

// Centres approximatifs pour recentrer la carte selon la sélection
export const CENTRES = {
  "Libreville": { lat: 0.3924, lng: 9.4536, zoom: 12 },
  "Akanda": { lat: 0.4870, lng: 9.4290, zoom: 13 },
  "Owendo": { lat: 0.2870, lng: 9.5010, zoom: 13 }
};

export const TYPES_BIEN = [
  "Maison", "Appartement", "Studio", "Chambre", "Villa", "Bureau", "Local commercial", "Box",
  "Chambre d'hôtel", "Chambre de motel", "Chambre d'auberge",
  "Résidence meublée"
];

/* Résidence meublée : une seule catégorie, le modèle (Studio, F2…) est dans le champ "modele" */
export const TYPE_RESIDENCE = "Résidence meublée";
export const SOUS_TYPES_RESIDENCE = ["Studio", "F2", "F3", "F4", "F5 et plus"];
export const EQUIPEMENTS_RESIDENCE = [
  "Climatisation", "Wifi gratuit", "Cuisine équipée", "Réfrigérateur", "Chauffe-eau",
  "Machine à laver", "Télévision", "Groupe électrogène", "Réservoir d'eau",
  "Parking gratuit", "Gardiennage 24h/24", "Piscine", "Ménage inclus", "Ascenseur"
];
const ANCIEN_MEUBLE = /^(Studio|F2|F3|F4) meublé \(résidence\)$/;
export function estResidence(type) {
  return type === TYPE_RESIDENCE || ANCIEN_MEUBLE.test(type || "");
}
export function normaliserResidence(a) {
  const m = ANCIEN_MEUBLE.exec(a?.type || "");
  return m ? { ...a, type: TYPE_RESIDENCE, modele: a.modele || m[1] } : a;
}

/* Types de biens "à vivre" (habitation), pour lesquels les champs chambres / salons /
   cuisine / douche ont un sens. Les biens commerciaux ou de stockage (Bureau, Local
   commercial, Box) n'affichent pas ces champs — ils ont leurs propres notions de
   pièces (bureaux, surface de vente, box de stockage...). */
export const TYPES_RESIDENTIELS = ["Maison", "Appartement", "Studio", "Chambre", "Villa"];
export function estResidentiel(type) {
  return TYPES_RESIDENTIELS.includes(type);
}

/* Types d'hébergement hôtelier — publiés uniquement par un compte "Hôtel / Motel"
   (compteType === "hotel", voir auth.js et connexion.html). Chaque annonce de ce
   type représente une catégorie de chambre (pas une réservation en ligne : le
   visiteur contacte l'établissement par WhatsApp, comme pour les autres annonces). */
export const TYPES_HEBERGEMENT_HOTEL = ["Chambre d'hôtel", "Chambre de motel", "Chambre d'auberge", "Résidence meublée", "Studio meublé (résidence)", "F2 meublé (résidence)", "F3 meublé (résidence)", "F4 meublé (résidence)"];
export function estHebergementHotel(type) {
  return TYPES_HEBERGEMENT_HOTEL.includes(type);
}

export const EQUIPEMENTS = [
  "Meublé", "Climatisé", "Clôturé", "Parking", "Jardin", "Piscine",
  "Fibre optique", "Groupe électrogène", "Forage", "Gardiennage", "Interphone"
];

/* Moyens de paiement que le propriétaire accepte pour le règlement du loyer.
   Choisis par le propriétaire lui-même au moment de la publication de
   l'annonce (voir publier.html) ; MALAGA ne collecte ni ne garantit aucun
   paiement, cette liste sert uniquement d'information pour le locataire. */
export const MOYENS_PAIEMENT = [
  "Espèces", "Airtel Money", "Moov Money", "Carte bancaire", "Versement bancaire"
];

export const ICONES_PAIEMENT = {
  "Espèces": "💵",
  "Airtel Money": "📱",
  "Moov Money": "📱",
  "Carte bancaire": "💳",
  "Versement bancaire": "🏦"
};

/* ═══════════════════════════════════════════════════════════
   COMPTES PROFESSIONNELS (agences / entreprises)
═══════════════════════════════════════════════════════════ */
export const TYPES_ENTREPRISE = ["Agence immobilière", "Société privée"];

/* ═══════════════════════════════════════════════════════════
   COMPTES HÔTEL / MOTEL — profil de compte dédié à l'hôtellerie
   (compteType: "hotel", voir auth.js). Réutilise le même mécanisme
   de vérification admin que les Agences/Entreprises (statutEntreprise).
═══════════════════════════════════════════════════════════ */
export const TYPES_ETABLISSEMENT_HOTEL = ["Hôtel", "Motel", "Résidence hôtelière", "Auberge"];
export const STANDING_HOTEL = ["Non classé", "1 étoile", "2 étoiles", "3 étoiles", "4 étoiles", "5 étoiles"];
export const TYPES_LIT = ["Simple", "Double", "Twin (2 lits simples)", "King size", "Plusieurs lits"];
export const EQUIPEMENTS_HOTEL = [
  "Wifi gratuit", "Climatisation", "Petit-déjeuner inclus", "Piscine", "Parking gratuit",
  "Restaurant sur place", "Bar", "Room service", "Salle de sport", "Ascenseur",
  "Coffre-fort en chambre", "Accès PMR", "Groupe électrogène", "Gardiennage 24h/24"
];

export const STATUTS_ENTREPRISE = {
  attente: { label: "⏳ En attente de vérification", badge: "badge-yellow" },
  verifie: { label: "✅ Certifié", badge: "badge-green" },
  suspendu: { label: "⛔ Suspendu", badge: "badge-red" }
};

export const EAU_OPTIONS = ["SEEG (réseau)", "Forage", "Aucune"];
export const ELECTRICITE_OPTIONS = ["SEEG (réseau)", "Groupe électrogène", "Aucune"];
export const COMPTEUR_OPTIONS = ["Individuel", "Commun"];
export const ETAT_BATIMENT = ["Neuf", "Bon état", "À rénover"];

/* ═══════════════════════════════════════════════════════════
   RECHERCHE AVANCÉE — Construction, finitions & zonage
   Ajouté pour le filtre avancé (public + admin). Ces listes
   restent volontairement courtes et fermées pour que le filtre
   reste fiable (données cohérentes en base) ; un champ "Autre"
   avec saisie libre est prévu là où le terrain l'exige.
═══════════════════════════════════════════════════════════ */

// Nature du zonage / caractère du secteur (en plus du quartier administratif)
export const ZONES_CARACTERE = [
  "Résidentiel calme", "Centre-ville", "Bord de mer / lagune", "Axe principal",
  "Zone commerciale", "Zone industrielle", "Périphérie / semi-rural"
];

// Matériau principal de construction
export const MATERIAUX = ["Dur (parpaing / béton)", "Bois", "Semi-dur", "Autre"];

// Cuisine et douche : implantation par rapport au bâtiment principal
export const CUISINE_TYPES = ["Interne", "Externe"];
export const DOUCHE_TYPES = ["Interne", "Externe"];

// Couleurs de peinture murale les plus courantes sur le marché locatif de Libreville
export const COULEURS_MURALES = [
  "Blanc", "Crème / Ivoire", "Beige", "Gris", "Bleu ciel", "Vert", "Jaune",
  "Saumon / Rose", "Marron / Terracotta", "Autre"
];

// Options binaires affichées en toggle Oui / Non / Indifférent (formulaires + filtre)
export const OPTIONS_OUI_NON = ["Oui", "Non"];

/* ═══════════════════════════════════════════════════════════
   DÉTAILS ENRICHIS — repérage précis du logement
   Utile surtout pour les agences/entreprises qui gèrent plusieurs
   biens dans un même immeuble ou une même résidence (numéro de
   villa/porte, étage, vue). Restent optionnels pour un particulier
   qui loue un bien unique.
═══════════════════════════════════════════════════════════ */

// Vue depuis le logement — valorise les biens en hauteur ou bord de mer/forêt
export const VUES = [
  "Non précisé", "Vue mer", "Vue lagune", "Vue forêt", "Vue jardin",
  "Vue sur la ville", "Vue dégagée", "Vue cour intérieure"
];

// Étage — jusqu'au 20e, avec rez-de-chaussée et sous-sol en options spéciales
export const ETAGES = [
  "Non précisé", "Rez-de-chaussée", "Sous-sol",
  ...Array.from({ length: 20 }, (_, i) => `${i + 1}${i === 0 ? "er" : "e"} étage`)
];

// Paliers utilisés par les sélecteurs "au moins N" du filtre avancé (chambres, salons, douches)
export const PALIERS_PIECES = [1, 2, 3, 4, 5];

// Centre par défaut de la carte au chargement (agglomération de Libreville)
export const LIBREVILLE_CENTER = { lat: 0.3924, lng: 9.4536 };

/* ═══════════════════════════════════════════════════════════
   CATÉGORIES DE VENDEUR — agences, sociétés privées, particuliers
   Chaque catégorie a sa couleur/icône propre, utilisée à la fois pour
   les tuiles de la liste et pour le regroupement (clusters) sur la carte.
   NB : distingue "agence" de "entreprise" (société privée) via le champ
   proprietaireTypeEntreprise, dénormalisé sur l'annonce à la publication
   au même titre que proprietaireRaisonSociale / proprietaireStatutEntreprise
   (voir publier.html). Si ce champ n'est pas encore renseigné pour une
   société, elle retombe par défaut dans la catégorie "entreprise".
═══════════════════════════════════════════════════════════ */
export const CATEGORIES_VENDEUR = {
  particulier: { label: "Particulier", icone: "🏠", couleur: "#009E60" },
  agence: { label: "Agence immobilière", icone: "🏢", couleur: "#2563EB" },
  entreprise: { label: "Société privée", icone: "🏛️", couleur: "#7C3AED" },
  hotel: { label: "Hôtel / Motel", icone: "🏨", couleur: "#D97706" }
};

export function getCategorieVendeur(annonce) {
  if (annonce.proprietaireCompteType === "hotel") return "hotel";
  if (annonce.proprietaireCompteType !== "entreprise") return "particulier";
  return annonce.proprietaireTypeEntreprise === "Agence immobilière" ? "agence" : "entreprise";
}

/* Badge "vendeur" affiché sur les annonces : distingue les biens publiés par une
   agence, une société privée ou un particulier (avec ou sans vérification admin
   pour les deux premières). Les infos sont dénormalisées sur l'annonce à la
   publication (voir publier.html) pour éviter une lecture supplémentaire par
   carte affichée. */
export function getBadgeVendeur(annonce) {
  const cat = getCategorieVendeur(annonce);
  const { icone } = CATEGORIES_VENDEUR[cat];

  if (cat === "particulier") {
    return { texte: `${icone} Particulier`, classe: "badge-vendeur-particulier" };
  }
  const libelle = { agence: "Agence immobilière", hotel: "Hôtel / Motel", entreprise: "Société privée" }[cat];
  const uid = String(annonce.proprietaireId || "").replace(/[^\w-]/g, "");
  const prive = annonce.proprietaireStatutEntreprise === "verifie" ? `<span class="mg-valide" data-p="${uid}"> · ✅ Certifié</span>` : "";
  return { texte: `${icone} ${libelle}${prive}`, classe: "badge-vendeur-entreprise" };
}

export function getIconeType(type) {
  const icons = {
    Villa: "🏡", Appartement: "🏢", Studio: "🛏️", Maison: "🏠",
    Chambre: "🚪", Bureau: "🏗️", "Local commercial": "🏪", Box: "📦",
    "Chambre d'hôtel": "🏨", "Chambre de motel": "🏨", "Chambre d'auberge": "🎒", "Résidence meublée": "🛋️"
  };
  return icons[type] || "🏠";
}

/* ══════════ ABRÉVIATION DE TYPE (bulles de la carte) ══════════
   Au lieu d'afficher le prix, chaque bulle de la carte affiche désormais
   l'abréviation de la catégorie de l'annonce (voir app.js → iconMarqueur),
   colorée de façon stable par type (voir couleurTypeBien dans app.js). */
export function abregeType(type) {
  const abreges = {
    "Maison": "Ma",
    "Appartement": "AP",
    "Studio": "St",
    "Chambre": "Ch",
    "Villa": "Vi",
    "Bureau": "Bu",
    "Local commercial": "LC",
    "Box": "Bo",
    "Chambre d'hôtel": "H",
    "Chambre de motel": "M",
    "Chambre d'auberge": "Au",
    "Résidence meublée": "RM"
  };
  return abreges[type] || (type || "?").slice(0, 2);
}

/* ══════════ COULEUR PAR TYPE DE BIEN (bulles carte + bordure des cartes) ══════════
   Une couleur fixe et distincte par catégorie — plus de hasard par hachage de
   texte, qui pouvait faire retomber deux types différents sur la même couleur
   (ex. Chambre d'hôtel et Chambre de motel toutes deux violettes). La couleur
   des types "hôtel/motel/auberge" reprend/prolonge la couleur du bouton
   "Hôtel / Motel" (#D97706, voir CATEGORIES_VENDEUR) pour rester cohérente
   avec le badge vendeur affiché sur ces mêmes annonces. */
export const COULEURS_TYPE_BIEN = {
  "Maison": "#92400E",            // bronze
  "Appartement": "#1D4ED8",       // bleu
  "Studio": "#0D9488",            // émeraude/teal
  "Chambre": "#475569",           // ardoise
  "Villa": "#7C3AED",             // violet
  "Bureau": "#0891B2",            // cyan
  "Local commercial": "#BE185D",  // magenta/bordeaux
  "Box": "#4338CA",               // indigo
  "Chambre d'hôtel": "#D97706",   // ambre (= couleur du bouton "Hôtel/Motel")
  "Chambre de motel": "#DC2626",  // rouge
  "Chambre d'auberge": "#16A34A",  // vert
  "Résidence meublée": "#0E7490"
};
const PALETTE_TYPES_BIEN_INCONNUS = [
  "#0F766E", "#B45309", "#1E3A8A", "#7C2D12", "#6D28D9",
  "#9D174D", "#065F46", "#92400E", "#374151", "#0369A1"
];
export function couleurTypeBien(type) {
  if (COULEURS_TYPE_BIEN[type]) return COULEURS_TYPE_BIEN[type];
  // Filet de sécurité pour un type qui n'existerait pas encore dans la table
  // ci-dessus (ex. nouveau type ajouté sans mise à jour de cette liste).
  const s = (type || "Autre").toString();
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE_TYPES_BIEN_INCONNUS[hash % PALETTE_TYPES_BIEN_INCONNUS.length];
}

export function formatPrix(prix) {
  return Number(prix).toLocaleString("fr-FR") + " FCFA/mois";
}

/* Prix par nuit — utilisé pour les annonces d'hébergement hôtelier
   (voir estHebergementHotel). Ne remplace pas formatPrix() : les annonces
   de logement classique restent au mois. */
export function formatPrixNuit(prix) {
  return Number(prix).toLocaleString("fr-FR") + " FCFA/nuit";
}

/* Formate le prix d'une annonce en choisissant automatiquement l'unité
   (nuit pour un hébergement hôtelier, mois sinon) — à utiliser partout où
   une annonce complète est disponible (cartes, détail, mes-annonces). */
export function formatPrixAnnonce(annonce) {
  if (annonce?.sourceFacebook) return "Prix sur Facebook";
  const prixNum = Number(annonce?.prix);
  if (!prixNum || prixNum <= 0 || isNaN(prixNum)) return "Prix non disponible";
  if (estResidence(annonce.type)) return prixNum.toLocaleString("fr-FR") + " FCFA/" + (["semaine", "mois"].includes(annonce.uniteTarif) ? annonce.uniteTarif : "nuit");
  return estHebergementHotel(annonce.type) ? formatPrixNuit(annonce.prix) : formatPrix(annonce.prix);
}

/* ══════════ SÉCURITÉ : échappement HTML ══════════
   Empêche l'injection de code (XSS) via des données saisies par les
   utilisateurs (titre d'annonce, quartier, message...) puis affichées
   avec innerHTML. À utiliser sur TOUTE valeur d'origine utilisateur
   avant de l'insérer dans un template HTML. */
export function escapeHTML(valeur) {
  const div = document.createElement("div");
  div.textContent = valeur === undefined || valeur === null ? "" : String(valeur);
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ══ EXTENSION NATIONALE : les 9 provinces ══ */
export const PROVINCES = {
  "Estuaire": ["Libreville", "Akanda", "Owendo", "Pointe-Denis"],
  "Haut-Ogooué": ["Franceville", "Moanda"],
  "Moyen-Ogooué": ["Lambaréné"],
  "Ngounié": ["Mouila"],
  "Nyanga": ["Tchibanga", "Mayumba"],
  "Ogooué-Ivindo": ["Makokou"],
  "Ogooué-Lolo": ["Koulamoutou", "Lastoursville"],
  "Ogooué-Maritime": ["Port-Gentil", "Omboué"],
  "Woleu-Ntem": ["Oyem", "Bitam"]
};
export function getProvince(commune) {
  return Object.keys(PROVINCES).find(p => PROVINCES[p].includes(commune)) || "";
}
const VILLES = {
  "Pointe-Denis": [0.33, 9.36], "Franceville": [-1.633, 13.583],
  "Moanda": [-1.567, 13.2], "Lambaréné": [-0.7, 10.24],
  "Mouila": [-1.869, 11.056], "Tchibanga": [-2.933, 10.983],
  "Mayumba": [-3.432, 10.655], "Makokou": [0.574, 12.864],
  "Koulamoutou": [-1.137, 12.464], "Lastoursville": [-0.817, 12.72],
  "Port-Gentil": [-0.719, 8.781], "Omboué": [-1.575, 9.263],
  "Oyem": [1.6, 11.579], "Bitam": [2.076, 11.491]
};
for (const [ville, [lat, lng]] of Object.entries(VILLES)) {
  COMMUNES.push(ville);
  ARRONDISSEMENTS[ville] = ["Toute la commune"];
  QUARTIERS[`${ville}|Toute la commune`] = ["Centre-ville", "Autre quartier"];
  CENTRES[ville] = { lat, lng, zoom: 13 };
}

/* Ntoum (Estuaire) */
PROVINCES["Estuaire"].push("Ntoum");
COMMUNES.push("Ntoum");
ARRONDISSEMENTS["Ntoum"] = ["Toute la commune"];
QUARTIERS["Ntoum|Toute la commune"] = ["Centre-ville", "Autre quartier"];
CENTRES["Ntoum"] = { lat: 0.39, lng: 9.761, zoom: 13 };
