import { auth, db, onAuthStateChanged, collection, query, where, onSnapshot, doc, addDoc, updateDoc, serverTimestamp } from "./firebase-config.js";

const TARIFS = { 1: ["24 h", 1000], 7: ["7 jours", 5000], 30: ["30 jours", 50000] };
const tarif = d => TARIFS[d][0] + " : " + TARIFS[d][1].toLocaleString("fr-FR") + " FCFA";
const choix = {};
const WA = "24160141924";
const AVERTISSEMENT = `⚠️ AVANT DE PAYER
• Ne payez rien avant notre accord.
• Réponse immédiate si nous sommes en ligne, sinon sous 2 h, de 8 h à 22 h.
• Demande envoyée après 22 h : réponse le lendemain avant 10 h.
• Après accord, payez sous 2 h par Airtel Money ou Moov Money, puis envoyez l’ID de transaction.
• Activation sous 1 h après vérification du paiement, de 8 h à 22 h (paiement vérifié après 22 h : le lendemain avant 10 h).
• La durée de l’option commence à l’activation.
• Si nous ne pouvons pas activer, remboursement sous 24 h.
• Ne communiquez jamais votre code PIN.

Aide : WhatsApp +241 60 14 19 24 ou malagagabon@gmail.com`;

let uid = null, demandes = [], annonces = {}, stops = [];
const ouverts = new Set();
const liste = document.getElementById("listeDashboard");
const ms = t => t && t.toMillis ? t.toMillis() : 0;

function el(tag, texte, style) {
  const e = document.createElement(tag);
  if (texte) e.textContent = texte;
  if (style) e.style.cssText = style;
  return e;
}
function bouton(texte, action) {
  const b = el("button", texte, "display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:8px;background:#FACC15;color:#1A2332;font-weight:700;");
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try { await action(); }
    catch (e) { console.error(e); alert("Action impossible : " + (e.code || e.message)); }
    b.disabled = false;
  };
  return b;
}
function lienWA(id, ref, duree) {
  const texte = `Bonjour MALAGA, je demande l'option « À la une » (${tarif(duree)}).\nRéférence : ${ref}\nAnnonce : ${annonces[id]?.titre || id}\nhttps://malaga-partage.malagagabon.workers.dev/a/${encodeURIComponent(id)}`;
  return `https://wa.me/${WA}?text=${encodeURIComponent(texte)}`;
}

function remplir(bloc, id) {
  bloc.replaceChildren();
  const fin = ms(annonces[id]?.miseEnAvantJusqua);
  if (fin > Date.now()) {
    bloc.append(el("b", "⭐ À la une jusqu'au " + new Date(fin).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })));
    return;
  }
  const d = demandes.filter(x => x.annonceId === id && x.option === "alaune")
    .sort((a, b) => ms(b.dateCreation) - ms(a.dateCreation))[0];
  if (d && d.statut === "demandee") {
    const a = el("a", "💬 Envoyer la demande sur WhatsApp", "display:block;margin-top:6px;font-weight:700;");
    a.href = lienWA(id, d.id.slice(0, 6), d.duree || 7);
    bloc.append(el("b", "⏳ Demande enregistrée. Ne payez pas avant notre accord."), a);
    return;
  }
  if (d && d.statut === "acceptee") {
    const op = el("select", "", "width:100%;margin-top:8px;padding:8px;");
    op.append(new Option("Airtel Money", "airtel"), new Option("Moov Money", "moov"));
    const tx = el("input", "", "width:100%;box-sizing:border-box;margin-top:8px;padding:8px;");
    tx.placeholder = "ID de transaction";
    tx.maxLength = 60;
    bloc.append(el("div", "Montant : " + tarif(d.duree || 7)), el("b", "✅ Demande acceptée : payez au numéro indiqué sur WhatsApp, puis saisissez l'ID."), op, tx,
      bouton("Envoyer l'ID de transaction", async () => {
        const v = tx.value.trim();
        if (!v) return alert("Saisissez l'ID de transaction.");
        await updateDoc(doc(db, "demandesPaiement", d.id), { statut: "paiement_declare", transactionId: v, operateur: op.value });
      }));
    return;
  }
  if (d && d.statut === "paiement_declare") {
    bloc.append(el("b", "🔎 Paiement déclaré, vérification en cours."));
    return;
  }
  if (d && d.statut === "refusee") bloc.append(el("div", "🚫 Dernière demande refusée."));
  if (!ouverts.has(id)) {
    bloc.append(bouton("⭐ Mettre à la une (dès 1 000 FCFA)", () => { ouverts.add(id); remplir(bloc, id); }));
    return;
  }
  const duree = el("select", "", "width:100%;margin-bottom:8px;padding:8px;");
  Object.keys(TARIFS).forEach(k => duree.append(new Option(tarif(k), k)));
  duree.value = choix[id] || "7";
  duree.onchange = () => { choix[id] = duree.value; };
  bloc.append(duree, el("div", AVERTISSEMENT, "white-space:pre-line;font-size:13px;line-height:1.5;"),
    bouton("Activer", async () => {
      const ref = await addDoc(collection(db, "demandesPaiement"), {
        userId: uid, annonceId: id, option: "alaune", duree: Number(duree.value), statut: "demandee", dateCreation: serverTimestamp()
      });
      ouverts.delete(id);
      location.href = lienWA(id, ref.id.slice(0, 6), duree.value);
    }));
}

function afficher(forcer) {
  if (!uid) return;
  liste.querySelectorAll(".partage-annonce").forEach(partage => {
    const lien = partage.querySelector(".partage-lien");
    if (!lien) return;
    const id = decodeURIComponent(lien.textContent.split("/a/")[1] || "");
    if (!id) return;
    let bloc = partage.querySelector(".bloc-alaune");
    if (bloc && !forcer) return;
    if (!bloc) {
      bloc = el("div", "", "margin-top:10px;padding:10px;border:2px solid #FACC15;border-radius:10px;");
      bloc.className = "bloc-alaune";
      partage.append(bloc);
    }
    remplir(bloc, id);
  });
}

new MutationObserver(() => afficher(false)).observe(liste, { childList: true, subtree: true });

onAuthStateChanged(auth, user => {
  stops.forEach(s => s()); stops = [];
  uid = user ? user.uid : null;
  if (!uid) return;
  const erreur = e => console.error("À la une :", e);
  stops.push(onSnapshot(query(collection(db, "demandesPaiement"), where("userId", "==", uid)), s => {
    demandes = s.docs.map(x => ({ id: x.id, ...x.data() }));
    afficher(true);
  }, erreur));
  stops.push(onSnapshot(query(collection(db, "annonces"), where("proprietaireId", "==", uid)), s => {
    annonces = Object.fromEntries(s.docs.map(x => [x.id, x.data()]));
    afficher(true);
  }, erreur));
});
