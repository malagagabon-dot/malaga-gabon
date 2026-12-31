/* MALAGA accueil : bouton d'abonnement sur chaque établissement, pour l'admin seul */
import { auth, onAuthStateChanged } from "./firebase-config.js";
const grille = document.getElementById("liste-annonces-grille");
function ajouter() {
  if (!grille || auth.currentUser?.email?.toLowerCase() !== "malagagabon@gmail.com") return;
  grille.querySelectorAll(".carte-annonce[data-famille]").forEach((c) => {
    if (!/hotel|motel|auberge/.test(c.dataset.famille) || c.querySelector(".mg-abo")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mg-abo";
    b.textContent = "🔑 Abonnement";
    b.style.cssText = "display:block;width:calc(100% - 24px);margin:0 12px 12px;min-height:44px;border:0;border-radius:10px;background:#FACC15;color:#1A2332;font-weight:800;";
    b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); location.assign("admin.html?etab=" + encodeURIComponent(c.id.replace(/^carte-/, ""))); };
    c.appendChild(b);
  });
}
if (grille) new MutationObserver(ajouter).observe(grille, { childList: true, subtree: true });
onAuthStateChanged(auth, ajouter);
