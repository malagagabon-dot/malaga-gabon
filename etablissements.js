/* MALAGA accueil : agences et hôtels dont l'abonnement est ouvert, même sans annonce */
import { db, collection, doc, getDoc, onSnapshot } from "./firebase-config.js";
const grille = document.getElementById("liste-annonces-grille");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const simple = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const boite = document.createElement("section");
boite.style.cssText = "display:none;margin:10px 0;padding:10px;border:2px solid #FACC15;border-radius:14px;background:#fff;color:#1A2332;";
grille?.parentElement.insertBefore(boite, grille);
let motif = "", tour = 0;

function filtrer() {
  boite.querySelectorAll("a").forEach((a) => { a.style.display = a.dataset.texte.includes(motif) ? "flex" : "none"; });
}
document.addEventListener("input", (e) => {
  if (!e.target.matches("#search-input, #mg-recherche input")) return;
  motif = simple(e.target.value.trim()); filtrer();
});

if (grille) onSnapshot(collection(db, "abonnes"), async (s) => {
  const moi = ++tour;
  const ouverts = s.docs.filter((d) => !d.data().suspendu && (d.data().fin?.toMillis?.() || 0) > Date.now());
  const profils = (await Promise.all(ouverts.map((d) => getDoc(doc(db, "profilsPublics", d.id))
    .then((u) => u.exists() ? { ...u.data(), id: d.id } : null).catch(() => null))))
    .filter((u) => u && (u.compteType === "hotel" || u.compteType === "entreprise"));
  if (moi !== tour) return;
  /* avec logo d'abord */
  profils.sort((a, b) => Number(!!b.logoUrl) - Number(!!a.logoUrl) || String(a.raisonSociale || a.nom).localeCompare(String(b.raisonSociale || b.nom), "fr"));
  boite.style.display = profils.length ? "block" : "none";
  boite.innerHTML = '<div style="font-weight:800;margin-bottom:8px;">✅ Établissements validés</div>' + profils.map((u) => {
    const nom = u.raisonSociale || u.nom || "Établissement", hotel = u.compteType === "hotel";
    const logo = /^https:\/\//i.test(u.logoUrl || "")
      ? `<img src="${esc(u.logoUrl)}" alt="" style="width:52px;height:52px;border-radius:10px;object-fit:cover;flex:none;">`
      : `<span style="font-size:32px;flex:none;">${hotel ? "🏨" : "🏢"}</span>`;
    return `<a href="entreprise.html?id=${encodeURIComponent(u.id)}" data-texte="${esc(simple(nom + " " + u.typeEntreprise + " " + u.entrepriseAdresse))}" style="display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #e2e8f0;color:inherit;text-decoration:none;">${logo}<span style="min-width:0;overflow-wrap:anywhere;"><b>${esc(nom)}</b><br><small>${esc(u.typeEntreprise || (hotel ? "Hôtel" : "Agence"))}${u.entrepriseAdresse ? " · " + esc(u.entrepriseAdresse) : ""}</small></span></a>`;
  }).join("");
  filtrer();
}, (e) => console.warn("Établissements :", e));
