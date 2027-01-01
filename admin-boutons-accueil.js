import { auth, db, onAuthStateChanged } from "./firebase-config.js";
import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
const ADMIN = "malagagabon@gmail.com";
const GENRE = {"maison":"nouvelle","villa":"nouvelle","appartement":"nouvel","studio":"nouveau","chambre":"nouvelle","hotel":"nouvel","motel":"nouveau","residence-hoteliere":"nouvelle","auberge":"nouvelle","residence-meublee":"nouvelle","chambre-d-hotel":"nouvelle","chambre-de-motel":"nouvelle","chambre-d-auberge":"nouvelle","bureau":"nouveau","local-commercial":"nouveau","box":"nouveau"};
function estAdmin() {
  const u = auth.currentUser;
  return !!(u && u.email && u.email.toLowerCase() === ADMIN.toLowerCase());
}
function norm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function bouton(texte, fond, couleur) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texte;
  b.style.cssText = "display:block;width:100%;min-height:48px;padding:12px;margin-top:8px;background:" + fond + ";color:" + couleur + ";border:none;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;";
  return b;
}
function ouvrir(url) {
  return (e) => { e.stopPropagation(); e.preventDefault(); location.assign(url); };
}

/* Boutons d'ajout : une seule fois, sous le titre de chaque catégorie */
function ajouterSousTitres(grille) {
  grille.querySelectorAll(".titre-famille").forEach(h => {
    if (h.nextElementSibling?.classList.contains("admin-ajout-cat")) return;
    const fb = h.id === "famille-annonces-facebook";
    const nom = h.querySelector(".nom-cat")?.textContent.trim() || "";
    const carte = grille.querySelector('.carte-annonce[data-famille="' + h.id + '"]');
    const teinte = (carte && getComputedStyle(carte).getPropertyValue("--c").trim()) || "#FB923C";
    const zone = document.createElement("div");
    zone.className = "admin-ajout-cat";
    zone.dataset.famille = h.id; /* suit le pliage de la catégorie */
    zone.style.gridColumn = "1 / -1";
    if (h.querySelector(".fleche-fam")?.textContent === "▶") zone.style.display = "none";
    if (!fb) {
      const bAjout = bouton("➕ Ajouter " + (GENRE[norm(nom)] || "nouveau") + " " + nom, teinte, "#0B1220");
      bAjout.onclick = ouvrir("publier.html?type=" + encodeURIComponent(nom));
      zone.appendChild(bAjout);
    }
    const bFb = bouton("➕ Ajouter lien Facebook" + (fb ? "" : " · " + nom), "#5B9DFF", "#0B1220");
    bFb.onclick = ouvrir("publier.html?fb=1" + (fb ? "" : "&type=" + encodeURIComponent(nom)));
    zone.appendChild(bFb);
    h.after(zone);
  });
}

/* Sur l'annonce en tête de catégorie : Modifier et Supprimer seulement */
function ajouterBarres() {
  const grille = document.getElementById("liste-annonces-grille");
  if (!grille || !estAdmin()) return;
  ajouterSousTitres(grille);
  grille.querySelectorAll(".carte-autre .admin-3btn").forEach(x => x.remove());
  grille.querySelectorAll('[id^="carte-"][data-famille]:not(.carte-autre)').forEach(carte => {
    if (carte.dataset.famille === "famille-annonces-facebook") return;
    if (carte.querySelector(".admin-3btn")) return;
    const id = carte.id.replace(/^carte-/, "");
    const titre = (carte.querySelector("h3,h2,.carte-titre,.titre")?.textContent || "").trim() || "cette annonce";
    const barre = document.createElement("div");
    barre.className = "admin-3btn";
    barre.style.cssText = "padding:0 12px 12px;";

    const bModif = bouton("✏️ Modifier l'annonce", "#0A7A45", "#fff");
    bModif.onclick = ouvrir("admin.html?modifier=" + encodeURIComponent(id));

    const bSuppr = bouton("🗑️ Supprimer", "#EF4444", "#fff");
    bSuppr.onclick = async (e) => {
      e.stopPropagation(); e.preventDefault();
      if (!confirm("Supprimer définitivement « " + titre + " » ?")) return;
      bSuppr.disabled = true; bSuppr.textContent = "Suppression…";
      try {
        await deleteDoc(doc(db, "annonces", id));
        carte.remove();
        setTimeout(() => location.reload(), 600);
      } catch (err) {
        console.error(err);
        bSuppr.disabled = false; bSuppr.textContent = "🗑️ Supprimer";
        alert("Suppression refusée : " + (err.code || err.message));
      }
    };

    barre.appendChild(bModif);
    barre.appendChild(bSuppr);
    carte.appendChild(barre);
  });
}
const grille = document.getElementById("liste-annonces-grille");
if (grille) new MutationObserver(ajouterBarres).observe(grille, { childList: true });
onAuthStateChanged(auth, ajouterBarres);
ajouterBarres();
