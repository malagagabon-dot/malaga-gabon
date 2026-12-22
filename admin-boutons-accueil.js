import { auth, db, onAuthStateChanged } from "./firebase-config.js";
import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
const ADMIN = "malagagabon@gmail.com";
const GENRE = {"maison":"nouvelle","villa":"nouvelle","appartement":"nouvel","studio":"nouveau","chambre":"nouvelle","hotel":"nouvel","motel":"nouveau","residence-hoteliere":"nouvelle","auberge":"nouvelle","chambre-d-hotel":"nouvelle","chambre-de-motel":"nouvelle","chambre-d-auberge":"nouvelle","bureau":"nouveau","local-commercial":"nouveau","box":"nouveau"};
function estAdmin() {
  const u = auth.currentUser;
  return !!(u && u.email && u.email.toLowerCase() === ADMIN.toLowerCase());
}
function norm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function nomCategorie(carte) {
  const h = document.getElementById(carte.dataset.famille || "");
  const n = h && h.querySelector(".nom-cat");
  return (n && n.textContent.trim()) || "";
}
function bouton(texte, fond, couleur) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texte;
  b.style.cssText = "display:block;width:100%;padding:12px;margin-top:8px;background:" + fond + ";color:" + couleur + ";border:none;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;";
  return b;
}
function ajouterBarres() {
  const grille = document.getElementById("liste-annonces-grille");
  if (!grille || !estAdmin()) return;
  /* Nettoyage : jamais de boutons sur les cartes masquées derrière « Voir tout » */
  grille.querySelectorAll(".carte-autre .admin-3btn").forEach(x => x.remove());
  /* Uniquement l'annonce unique visible en tête de chaque catégorie */
  grille.querySelectorAll('[id^="carte-"][data-famille]:not(.carte-autre)').forEach(carte => {
    if (carte.dataset.famille === "famille-annonces-facebook") return;
    if (carte.querySelector(".admin-3btn")) return;
    const id = carte.id.replace(/^carte-/, "");
    const nom = nomCategorie(carte);
    const genre = GENRE[norm(nom)] || "nouveau";
    const titre = (carte.querySelector("h3,h2,.carte-titre,.titre")?.textContent || "").trim() || "cette annonce";

    const barre = document.createElement("div");
    barre.className = "admin-3btn";
    barre.style.cssText = "padding:0 12px 12px;";

    const bAjout = bouton("➕ Ajouter " + genre + (nom ? " " + nom : ""), "var(--c,#0A7A45)", "#0B1220");
    bAjout.onclick = (e) => {
      e.stopPropagation(); e.preventDefault();
      window.open("publier.html" + (nom ? "?type=" + encodeURIComponent(nom) : ""), "_blank");
    };

    const bFb = bouton("➕ Ajouter lien Facebook" + (nom ? " · " + nom : ""), "#5B9DFF", "#0B1220");
    bFb.onclick = (e) => {
      e.stopPropagation(); e.preventDefault();
      window.open("publier.html?fb=1" + (nom ? "&type=" + encodeURIComponent(nom) : ""), "_blank");
    };

    const bModif = bouton("✏️ Modifier l'annonce", "#0A7A45", "#fff");
    bModif.onclick = (e) => {
      e.stopPropagation(); e.preventDefault();
      window.open("admin.html?modifier=" + encodeURIComponent(id), "_blank");
    };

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

    barre.appendChild(bAjout);
    barre.appendChild(bFb);
    barre.appendChild(bModif);
    barre.appendChild(bSuppr);
    carte.appendChild(barre);
  });
}
const grille = document.getElementById("liste-annonces-grille");
if (grille) new MutationObserver(ajouterBarres).observe(grille, { childList: true });
onAuthStateChanged(auth, ajouterBarres);
ajouterBarres();

/* Catégorie Annonces Facebook : bouton « Ajouter lien Facebook » au-dessus de « Supprimer » */
function ajouterBoutonFacebook() {
  const g = document.getElementById("liste-annonces-grille");
  if (!g || !estAdmin()) return;
  g.querySelectorAll('[id^="carte-"][data-famille="famille-annonces-facebook"]:not(.carte-autre)').forEach(carte => {
    if (carte.querySelector(".admin-fb-ajout")) return;
    const barre = document.createElement("div");
    barre.className = "admin-fb-ajout";
    barre.style.cssText = "padding:0 12px;";
    const b = bouton("➕ Ajouter lien Facebook", "var(--c,#5B9DFF)", "#0B1220");
    b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); window.open("publier.html?fb=1", "_blank"); };
    barre.appendChild(b);
    const suppr = carte.querySelector(".fb-suppr-admin");
    if (suppr) carte.insertBefore(barre, suppr); else carte.appendChild(barre);
  });
}
if (grille) new MutationObserver(ajouterBoutonFacebook).observe(grille, { childList: true });
onAuthStateChanged(auth, ajouterBoutonFacebook);
ajouterBoutonFacebook();
