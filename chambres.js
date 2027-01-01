import { auth, db } from "./firebase-config.js";
import { collection, query, where, onSnapshot, doc, getDoc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const id = new URLSearchParams(location.search).get("id");
const x = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
let chambres = [], publiques = new Set(), ferme = false;
const bloc = document.createElement("div");
bloc.className = "ent-section";

function afficher() {
  const moi = auth.currentUser?.uid === id || auth.currentUser?.email === "malagagabon@gmail.com";
  const liste = ferme && !moi ? [] : [...chambres].sort((a, b) => String(a.numeroBien).localeCompare(String(b.numeroBien), "fr", { numeric: true }));
  bloc.style.display = liste.length ? "" : "none";
  const meuble = (c) => /meublée?( \(résidence\))?$/.test(c.type || "");
  bloc.innerHTML = (liste.length && liste.every(meuble) ? "<h2>🛋️ Nos logements meublés</h2>" : "<h2>🛏️ Nos chambres</h2>") + liste.map((c) => {
    const tel = String(c.whatsapp || "").replace(/\D/g, "");
    const msg = encodeURIComponent("Bonjour, je souhaite visiter " + (meuble(c) ? "le logement " : "la chambre ") + c.numeroBien + " (" + c.titre + ") vue sur MALAGA.");
    return `<details style="border:1px solid var(--vert);border-radius:12px;padding:12px;margin-bottom:10px;">
      <summary><strong>N° ${x(c.numeroBien)} · ${x(c.modele || c.type)}</strong> · ${x(Number(c.prix).toLocaleString("fr-FR"))} FCFA/${x(meuble(c) ? c.uniteTarif || "nuit" : "nuit")}</summary>
      <p>${x(c.titre)}<br>${x([c.qualite, c.standing, c.typeLit, c.capacitePersonnes ? c.capacitePersonnes + " personne(s)" : ""].filter(Boolean).join(" · "))}</p>
      ${c.caution ? `<p>Caution : ${x(Number(c.caution).toLocaleString("fr-FR"))} FCFA</p>` : ""}${c.dureeMin ? `<p>Séjour minimum : ${x(c.dureeMin)} nuit(s)</p>` : ""}
      <p>${x(c.description)}</p><p>${x((c.equipements || []).join(", "))}</p>
      ${(c.photos || []).map((p) => `<img src="${x(p)}" alt="" style="width:100%;border-radius:10px;margin-bottom:6px;">`).join("")}
      ${c.video ? `<video src="${x(c.video)}" controls style="width:100%;"></video>` : ""}
      ${tel ? `<a class="loc-btn" href="https://wa.me/${tel}?text=${msg}" target="_blank" rel="noopener">📅 Demander une visite</a>` : ""}
      ${moi ? `<p><button type="button" class="btn btn-vert" data-a="liste" data-id="${c.id}">${publiques.has(c.id) ? "Retirer de la liste publique" : "Mettre en liste publique"}</button>
      <button type="button" class="btn btn-blanc" data-a="suppr" data-id="${c.id}">Supprimer</button></p>` : ""}
    </details>`;
  }).join("");
}

bloc.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-a]");
  if (!b) return;
  const c = chambres.find((k) => k.id === b.dataset.id);
  b.disabled = true;
  try {
    if (b.dataset.a === "suppr") {
      if (!confirm("Supprimer ?")) return;
      if (publiques.has(c.id)) await deleteDoc(doc(db, "annonces", c.id));
      await deleteDoc(doc(db, "chambres", c.id));
    } else if (publiques.has(c.id)) {
      await deleteDoc(doc(db, "annonces", c.id));
    } else {
      const u = (await getDoc(doc(db, "users", id))).data();
      const { id: cid, ...d } = c;
      await setDoc(doc(db, "annonces", cid), { ...d, statut: "disponible", proprietaireStatutEntreprise: u.statutEntreprise || "", dateCreation: serverTimestamp(), dateModification: serverTimestamp() });
    }
  } catch (err) {
    alert("Action refusée : " + (err.code || err.message));
  } finally {
    b.disabled = false;
  }
});

if (id) {
  document.getElementById("sectionLocalisation").before(bloc);
  getDoc(doc(db, "abonnes", id)).then((s) => {
    ferme = s.exists() && (s.data().suspendu || s.data().fin.toMillis() <= Date.now());
    afficher();
  }).catch(() => {});
  onSnapshot(query(collection(db, "chambres"), where("proprietaireId", "==", id)), (s) => {
    chambres = s.docs.map((d) => ({ ...d.data(), id: d.id }));
    afficher();
  });
  onSnapshot(query(collection(db, "annonces"), where("proprietaireId", "==", id)), (s) => {
    publiques = new Set(s.docs.map((d) => d.id));
    afficher();
  });
  auth.onAuthStateChanged(afficher);
}
