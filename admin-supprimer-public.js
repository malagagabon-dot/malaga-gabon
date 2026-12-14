import { auth, db, onAuthStateChanged } from "./firebase-config.js";
import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
const ADMIN = "malagagabon@gmail.com";
function estAdmin() {
  const u = auth.currentUser;
  return !!(u && u.email && u.email.toLowerCase() === ADMIN.toLowerCase());
}
function ajouterBouton() {
  const p = document.getElementById("detailPanneau");
  const a = window.__annonceOuverte;
  if (!p || !a || !a.id || !estAdmin() || p.querySelector("#adminSupprAnnonce") || p.querySelector("#adminModifAnnonce")) return;
  const zone = p.lastElementChild || p;
  const b = document.createElement("button");
  b.id = "adminSupprAnnonce";
  b.type = "button";
  b.textContent = "🗑️ Supprimer cette annonce";
  b.style.cssText = "display:block;width:100%;margin-top:16px;padding:12px;background:#EF4444;color:#fff;border:none;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;";
  b.onclick = async () => {
    if (!confirm("Supprimer définitivement « " + (a.titre || "cette annonce") + " » ?")) return;
    b.disabled = true; b.textContent = "Suppression…";
    try {
      await deleteDoc(doc(db, "annonces", a.id));
      const f = document.getElementById("fermerModal"); if (f) f.click();
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      console.error(e);
      b.disabled = false; b.textContent = "🗑️ Supprimer cette annonce";
      alert("Suppression refusée : " + (e.code || e.message));
    }
  };
  const m = document.createElement("button");
  m.id = "adminModifAnnonce";
  m.type = "button";
  m.textContent = "✏️ Modifier cette annonce";
  m.style.cssText = "display:block;width:100%;margin-top:16px;padding:12px;background:#0A7A45;color:#fff;border:none;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;";
  m.onclick = () => { window.open("admin.html?modifier=" + encodeURIComponent(a.id), "_blank"); };
  zone.appendChild(m);
  zone.appendChild(b);
}
const panneau = document.getElementById("detailPanneau");
if (panneau) new MutationObserver(ajouterBouton).observe(panneau, { childList: true });
onAuthStateChanged(auth, ajouterBouton);
