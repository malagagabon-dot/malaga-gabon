/* MALAGA admin : validation et abonnements des comptes Hôtel / Motel / Résidence */
import { FORMULES, ALERTE_JOURS, etat, LIBELLES, horloge, finDe, dateFr, fcfa, numeroWa, esc, nouvelleFin } from "./forfait-commun.js?v=1";

const ADMIN = "malagagabon@gmail.com";
const db = window.dbAdmin, F = () => window.firebase.firestore;
let comptes = [], forfaits = {}, tarifs = {}, lance = false, erreur = "";
const cible = new URLSearchParams(location.search).get("hotel");
let ouvertSurCible = false;

const menu = document.getElementById("navHotels");
const badge = document.getElementById("badgeHotels");
const panneau = document.createElement("div");
panneau.style.cssText = "display:none;position:fixed;inset:0;z-index:100000;overflow:auto;background:#f1f5f9;color:#1A2332;padding:12px;";
panneau.innerHTML = `<div style="max-width:760px;margin:0 auto;">
  <button type="button" data-fermer style="padding:10px 16px;border:0;border-radius:10px;font-weight:800;background:#1A2332;color:#fff;">← Fermer</button>
  <h2 style="margin:10px 0;">🏨 Abonnements Hôtels, Motels, Résidences</h2>
  <details style="background:#fff;border-radius:12px;padding:10px;margin-bottom:10px;"><summary style="font-weight:800;">💰 Tarifs affichés aux établissements (FCFA)</summary>
    <form data-tarifs>${Object.entries(FORMULES).map(([k, [l]]) => `<label style="display:block;margin:6px 0;">${l} <input name="${k}" type="number" min="0" style="width:100%;padding:8px;"></label>`).join("")}
    <button style="padding:10px 16px;border:0;border-radius:10px;background:#0A7A45;color:#fff;font-weight:800;">Enregistrer les tarifs</button></form></details>
  <div data-liste></div></div>`;
document.body.appendChild(panneau);
const liste = panneau.querySelector("[data-liste]");
menu?.addEventListener("click", (e) => { e.preventDefault(); panneau.style.display = "block"; dessiner(); });
panneau.querySelector("[data-fermer]").onclick = () => { panneau.style.display = "none"; };
panneau.querySelector("[data-tarifs]").onsubmit = (e) => {
  e.preventDefault();
  const v = {};
  new FormData(e.target).forEach((val, k) => { if (val) v[k] = Number(val); });
  db.collection("parametres").doc("tarifsHotels").set(v).then(() => alert("Tarifs enregistrés ✓")).catch((err) => alert("Refusé : " + err.code));
};

/* Écrit l'abonnement complet (privé) et son résumé public (échéance seule) */
function ecrire(uid, prive, fin, suspendu) {
  const lot = db.batch();
  lot.set(db.collection("forfaits").doc(uid), prive, { merge: true });
  if (fin) lot.set(db.collection("abonnes").doc(uid), { fin: F().Timestamp.fromDate(fin), suspendu: !!suspendu });
  return lot.commit().then(() => true).catch((err) => alert("Action impossible : " + (err.code || err.message)));
}

/* Ouvre WhatsApp avec le message rédigé ; il reste à appuyer sur envoyer */
function prevenir(c, texte) {
  const tel = numeroWa(c?.entrepriseTel || c?.tel);
  if (!tel) { alert("Aucun numéro pour ce compte : prévenez-le par e-mail."); return; }
  const url = "https://wa.me/" + tel + "?text=" + encodeURIComponent("MALAGA : " + (c.raisonSociale || c.nom || "") + ", " + texte);
  if (!window.open(url, "_blank")) location.assign(url);
}

function agir(uid, action, formule) {
  const x = forfaits[uid], c = comptes.find((u) => u.id === uid), nom = c?.raisonSociale || c?.nom || "ce compte";
  if (action === "activer") {
    const prix = tarifs[formule];
    if (!confirm("Activer " + FORMULES[formule][0] + " pour « " + nom + " » ?" + (prix ? "\nPaiement reçu : " + fcfa(prix) + " ?" : "\nAvez-vous reçu le paiement ?"))) return;
    const fin = nouvelleFin(x, FORMULES[formule][1]);
    ecrire(uid, { statut: "actif", formule, motif: "", fin: F().Timestamp.fromDate(fin), historique: F().FieldValue.arrayUnion({ formule, montant: prix || 0, le: F().Timestamp.now() }) }, fin)
      .then((ok) => ok && prevenir(c, "votre abonnement " + FORMULES[formule][0].toLowerCase() + " est actif jusqu'au " + dateFr(fin.getTime()) + ". Vous pouvez publier vos chambres."));
  } else if (action === "essai") {
    if (!confirm("Offrir 14 jours d'essai à « " + nom + " » ?")) return;
    const fin = new Date(Date.now() + 14 * 86400000);
    ecrire(uid, { statut: "essai", motif: "", fin: F().Timestamp.fromDate(fin) }, fin)
      .then((ok) => ok && prevenir(c, "votre profil est validé avec un essai gratuit jusqu'au " + dateFr(fin.getTime()) + ". Vous pouvez publier vos chambres."));
  } else if (action === "refuser") {
    const motif = (prompt("Motif du refus") || "").trim();
    if (motif) ecrire(uid, { statut: "refuse", motif }).then((ok) => ok && prevenir(c, "votre demande n'est pas acceptée. Motif : " + motif));
  } else if (action === "suspendre") {
    const s = x.statut !== "suspendu";
    if (confirm((s ? "Suspendre « " : "Réactiver « ") + nom + " » ?")) ecrire(uid, { statut: s ? "suspendu" : "actif" }, new Date(finDe(x)), s);
  }
}
liste.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const carte = b.closest("[data-uid]");
  agir(carte.dataset.uid, b.dataset.action, carte.querySelector("select").value);
});

const rang = (u) => ({ attente: 0, expire: 1, suspendu: 2, essai: 3, actif: 3, refuse: 4 })[etat(forfaits[u.id], Date.now())];
const proche = (x, t) => ["actif", "essai"].includes(etat(x, t)) && finDe(x) - t < ALERTE_JOURS * 86400000;

function dessiner() {
  const t = Date.now();
  const n = comptes.filter((u) => ["attente", "expire"].includes(etat(forfaits[u.id], t)) || proche(forfaits[u.id], t)).length;
  if (badge) { badge.textContent = n; badge.style.display = n ? "" : "none"; }
  if (panneau.style.display === "none") return;
  const btn = (a, l, fond) => `<button type="button" data-action="${a}" style="margin:3px;padding:10px 14px;border:0;border-radius:10px;font-weight:800;color:#fff;background:${fond};">${l}</button>`;
  const lien = (h, l) => `<a href="${esc(h)}" target="_blank" rel="noopener" style="display:inline-block;margin:3px;padding:9px 13px;border-radius:10px;background:#e2e8f0;color:#1A2332;font-weight:800;text-decoration:none;">${l}</a>`;
  liste.innerHTML = erreur ? `<p>${esc(erreur)}</p>` : !comptes.length ? "<p>Aucun compte Hôtel / Motel inscrit.</p>" : [...comptes].sort((a, b) => (a.id === cible ? -1 : b.id === cible ? 1 : rang(a) - rang(b) || finDe(forfaits[a.id]) - finDe(forfaits[b.id]))).map((u) => {
    const x = forfaits[u.id], e = etat(x, t), ouvert = e === "actif" || e === "essai";
    const tel = numeroWa(u.entrepriseTel || u.tel), mail = u.entrepriseEmail || u.email;
    const msg = "MALAGA : " + (u.raisonSociale || u.nom || "") + ", " + (ouvert ? "votre abonnement se termine le " + dateFr(finDe(x)) + "." : e === "attente" ? "nous avons reçu votre demande de validation." : "votre abonnement n'est pas actif (" + LIBELLES[e].slice(2) + ").");
    return `<div data-uid="${esc(u.id)}" style="background:#fff;border-radius:14px;padding:12px;margin-bottom:10px;border:3px solid ${u.id === cible ? "#1D4ED8" : ouvert ? (proche(x, t) ? "#F59E0B" : "#0A9D58") : e === "attente" ? "#FACC15" : "#DC2626"};">
      <strong>${esc(u.raisonSociale || u.nom || "Sans nom")}</strong> · ${esc(u.typeEntreprise || "Hôtel / Motel")}<br>
      <small>${esc(u.nom)} · ${esc(u.entrepriseTel || u.tel)} · ${esc(mail)}<br>${esc(u.entrepriseAdresse)}${u.nombreChambresTotal ? " · " + esc(u.nombreChambresTotal) + " chambres" : ""}</small>
      <div style="font-weight:800;margin:6px 0;">${LIBELLES[e]}${x?.motif && e === "refuse" ? " : " + esc(x.motif) : ""}</div>
      ${ouvert ? `<div style="font:800 24px monospace;background:#0f172a;color:${proche(x, t) ? "#fbbf24" : "#4ade80"};border-radius:10px;padding:6px;text-align:center;"><span data-chrono>${horloge(x, t)}</span></div><small>Échéance : ${dateFr(finDe(x))}</small><br>` : ""}
      <select aria-label="Formule" style="padding:9px;border-radius:10px;">${Object.entries(FORMULES).map(([k, [l]]) => `<option value="${k}">${l}${tarifs[k] ? " : " + fcfa(tarifs[k]) : ""}</option>`).join("")}</select>
      ${btn("activer", ouvert ? "🔄 Renouveler" : "✅ Accepter", "#0A7A45")}${!x || e === "attente" ? btn("essai", "Essai 14 j", "#1D4ED8") : ""}${e === "attente" ? btn("refuser", "Refuser", "#DC2626") : ""}${x && finDe(x) ? btn("suspendre", e === "suspendu" ? "Réactiver" : "Suspendre", "#64748b") : ""}
      <div>${tel ? lien("tel:+" + tel, "📞 Appeler") + lien("https://wa.me/" + tel + "?text=" + encodeURIComponent(msg), "💬 WhatsApp") : ""}${mail ? lien("mailto:" + mail + "?subject=MALAGA&body=" + encodeURIComponent(msg), "✉️ E-mail") : ""}</div>
      ${(x?.historique || []).map((h) => `<small style="display:block;">${h.le.toDate().toLocaleDateString("fr-FR")} : ${FORMULES[h.formule]?.[0] || ""}${h.montant ? ", " + fcfa(h.montant) : ""}</small>`).join("")}
    </div>`;
  }).join("");
}

/* Chaque seconde : on ne met à jour que les horloges, pour ne pas fermer les listes ouvertes */
let etats = "";
setInterval(() => {
  const t = Date.now(), cle = comptes.map((u) => etat(forfaits[u.id], t) + proche(forfaits[u.id], t)).join();
  if (cle !== etats) { etats = cle; dessiner(); return; }
  liste.querySelectorAll("[data-uid]").forEach((c) => { const s = c.querySelector("[data-chrono]"); if (s) s.textContent = horloge(forfaits[c.dataset.uid], t); });
}, 1000);

window.authAdmin.onAuthStateChanged((user) => {
  if (!user || user.email !== ADMIN || lance) return;
  lance = true;
  const rate = (e) => { erreur = "Lecture impossible : " + e.code; dessiner(); };
  db.collection("users").where("compteType", "==", "hotel").onSnapshot((s) => {
    comptes = s.docs.map((d) => ({ ...d.data(), id: d.id })); dessiner();
    if (cible && !ouvertSurCible) { ouvertSurCible = true; panneau.style.display = "block"; dessiner(); }
  }, rate);
  db.collection("forfaits").onSnapshot((s) => { forfaits = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); dessiner(); }, rate);
  db.collection("parametres").doc("tarifsHotels").onSnapshot((s) => {
    tarifs = s.data() || {};
    Object.keys(FORMULES).forEach((k) => { panneau.querySelector(`[name=${k}]`).value = tarifs[k] || ""; });
    dessiner();
  }, () => {});
});
