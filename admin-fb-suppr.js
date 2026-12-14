import { auth, db, onAuthStateChanged } from "./firebase-config.js";
import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
const ADMIN = "malagagabon@gmail.com";
function estAdmin() {
  const u = auth.currentUser;
  return !!(u && u.email && u.email.toLowerCase() === ADMIN.toLowerCase());
}
function ajouterBarres() {
  const grille = document.getElementById("liste-annonces-grille");
  if (!grille || !estAdmin()) return;
  grille.querySelectorAll('[id^="carte-"][data-famille="famille-annonces-facebook"]').forEach(carte => {
    if (carte.querySelector(".fb-suppr-admin")) return;
    const id = carte.id.replace(/^carte-/, "");
    const titre = (carte.querySelector("a > div")?.firstChild?.textContent || "").trim() || "cette annonce Facebook";
    const barre = document.createElement("div");
    barre.className = "fb-suppr-admin";
    barre.style.cssText = "padding:0 12px 12px;";
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "🗑️ Supprimer cette annonce";
    b.style.cssText = "display:block;width:100%;padding:12px;background:#EF4444;color:#fff;border:none;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;";
    b.onclick = async (e) => {
      e.stopPropagation(); e.preventDefault();
      if (!confirm("Supprimer définitivement « " + titre + " » ?")) return;
      b.disabled = true; b.textContent = "Suppression…";
      try {
        await deleteDoc(doc(db, "annonces", id));
        carte.remove();
        setTimeout(() => location.reload(), 600);
      } catch (err) {
        console.error(err);
        b.disabled = false; b.textContent = "🗑️ Supprimer cette annonce";
        alert("Suppression refusée : " + (err.code || err.message));
      }
    };
    barre.appendChild(b);
    carte.appendChild(barre);
  });
}
const grille = document.getElementById("liste-annonces-grille");
if (grille) new MutationObserver(ajouterBarres).observe(grille, { childList: true });
onAuthStateChanged(auth, ajouterBarres);
ajouterBarres();
