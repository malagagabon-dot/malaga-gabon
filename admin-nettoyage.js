/* MALAGA : suppression groupée par période (admin) */
import { auth, onAuthStateChanged, db } from "./firebase-config.js";
import { collection, getDocs, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { age, exempteur } from "./expiration.js?v=1797946489";
const PERIODES = [["Semaine dernière (7 à 14 jours)",7,14],["Avant-dernière (14 à 21 jours)",14,21],["3 semaines (21 à 28 jours)",21,28],["1 mois (28 à 60 jours)",28,60],["2 mois et plus",60,1e9]];
const el = (tag, texte, css) => { const e = document.createElement(tag); if (texte) e.textContent = texte; if (css) e.style.cssText = css; return e; };
const BTN = "border:0;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;";

async function charger(zone) {
  zone.textContent = "Chargement…";
  try {
    const snap = await getDocs(collection(db, "annonces"));
    const toutes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const exempt = exempteur(toutes.filter(a => a.statut === "disponible"));
    const cibles = toutes.filter(a => !exempt(a));
    zone.textContent = "";
    PERIODES.forEach(([nom, min, max]) => {
      const lot = cibles.filter(a => age(a) >= min && age(a) < max);
      const bloc = el("details", "", "border:1px solid #ddd;border-radius:10px;padding:10px;margin-bottom:8px");
      bloc.appendChild(el("summary", nom + " : " + lot.length, "font-weight:700"));
      const coches = lot.map(a => {
        const l = el("label", "", "display:block;padding:6px 0;font-size:13px");
        const c = el("input"); c.type = "checkbox"; c.checked = true; c.value = a.id;
        l.append(c, " " + (a.titre || "Sans titre") + " · " + (a.quartier || a.commune || "") + " · " + a.dateCreation.toDate().toLocaleDateString("fr-FR"));
        bloc.appendChild(l); return c;
      });
      if (lot.length) {
        const b = el("button", "Supprimer la sélection", BTN + "background:#c0392b;color:#fff");
        b.onclick = async () => {
          const ids = coches.filter(c => c.checked).map(c => c.value);
          if (!ids.length) return;
          if (!confirm("Voulez-vous supprimer cette ou ces annonces ? (" + ids.length + ")")) return;
          if (!confirm("Confirmer la suppression ? Elle est définitive.")) return;
          b.disabled = true;
          try { for (let i = 0; i < ids.length; i++) { b.textContent = (i + 1) + "/" + ids.length; await deleteDoc(doc(db, "annonces", ids[i])); } }
          catch (e) { alert("Erreur : " + e.message); }
          charger(zone);
        };
        bloc.appendChild(b);
      }
      zone.appendChild(bloc);
    });
  } catch (e) { zone.textContent = "Erreur : " + e.message; }
}

function injecter() {
  if (document.getElementById("btnNettoyage")) return;
  const ouvrir = el("button", "🧹 Nettoyage", BTN + "position:fixed;left:12px;bottom:12px;z-index:9998;background:#0A7A45;color:#fff");
  ouvrir.id = "btnNettoyage";
  const panneau = el("div", "", "display:none;position:fixed;inset:0;z-index:9999;background:#fff;color:#111;overflow:auto;padding:16px");
  const fermer = el("button", "✕ Fermer", BTN + "background:#eee;color:#111;margin-bottom:12px");
  const zone = el("div");
  panneau.append(fermer, zone);
  ouvrir.onclick = () => { panneau.style.display = "block"; charger(zone); };
  fermer.onclick = () => { panneau.style.display = "none"; };
  document.body.append(ouvrir, panneau);
}
onAuthStateChanged(auth, u => { if (u && (u.email || "").toLowerCase() === "malagagabon@gmail.com") injecter(); });
