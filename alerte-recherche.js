/* MALAGA : alerte "nouvelle annonce" selon la recherche, sur cet appareil. */
import { db } from "./firebase-config.js";
import { collection, query, where, orderBy, limit, getDocs, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const CLE = "malaga_alerte_recherche";
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; } };
const ecrire = (x) => localStorage.setItem(CLE, JSON.stringify(x));
const val = (id) => document.getElementById(id)?.value || "";
const bouton = document.getElementById("btnAlerteRecherche");

function libelle() {
  if (bouton) bouton.textContent = lire() ? "🔕 Désactiver mon alerte" : "🔔 M'alerter pour cette recherche";
}

if (bouton) bouton.onclick = async () => {
  if (lire()) { localStorage.removeItem(CLE); libelle(); return; }
  const a = { commune: val("filterCommune"), type: val("filterType"), prixMax: val("filterPrix"), depuis: Date.now() };
  const resume = [a.type || "Tous types", a.commune || "toutes communes", a.prixMax ? "jusqu'à " + Number(a.prixMax).toLocaleString("fr-FR") + " FCFA" : "tout budget"].join(", ");
  if (!confirm("Activer une alerte pour : " + resume + " ?\nElle s'affiche quand vous ouvrez MALAGA.")) return;
  ecrire(a);
  libelle();
  try { if ("Notification" in window) await Notification.requestPermission(); } catch {}
};

async function verifier() {
  const a = lire();
  if (!a) return;
  try {
    const snap = await getDocs(query(collection(db, "annonces"), where("statut", "==", "disponible"),
      where("dateCreation", ">", Timestamp.fromMillis(a.depuis)), orderBy("dateCreation", "desc"), limit(30)));
    if (snap.empty) return;
    const nouvelles = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    a.depuis = nouvelles[0].dateCreation.toMillis();
    ecrire(a);
    const ok = nouvelles.filter(x => (!a.commune || x.commune === a.commune) && (!a.type || x.type === a.type) && (!a.prixMax || x.prix <= Number(a.prixMax)));
    if (!ok.length) return;
    const texte = ok.length + " nouvelle(s) annonce(s) pour votre recherche";
    const lien = document.createElement("a");
    lien.href = "index.html?annonce=" + encodeURIComponent(ok[0].id);
    lien.textContent = "🔔 " + texte + " : voir la plus récente";
    lien.style.cssText = "position:fixed;left:12px;right:12px;bottom:90px;z-index:100000;background:#009E60;color:#fff;padding:14px;border-radius:12px;text-align:center;font-weight:700;text-decoration:none";
    document.body.appendChild(lien);
    setTimeout(() => lien.remove(), 15000);
    if ("Notification" in window && Notification.permission === "granted") {
      const sw = await navigator.serviceWorker?.getRegistration();
      sw?.showNotification("MALAGA", { body: texte, icon: "img/icon-192-v2.png", tag: "malaga-recherche", data: { url: lien.href } });
    }
  } catch (e) { console.warn("Alerte recherche :", e); }
}

libelle();
verifier();
