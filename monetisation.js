import { auth, db, onAuthStateChanged, collection, query, where, onSnapshot, doc, addDoc, updateDoc, serverTimestamp } from "./firebase-config.js";

import { afficherPaiement } from "./paiement-mobile.js";

const TARIFS = { 1: ["24 h", 1000], 7: ["7 jours", 5000], 30: ["30 jours", 50000] };
const tarif = d => TARIFS[d][0] + " : " + TARIFS[d][1].toLocaleString("fr-FR") + " FCFA";
const WA = "24160141924";
const JOUR = 86400000;
const AVERTISSEMENT = `⚠️ AVANT DE PAYER
• Ne payez rien avant notre accord.
• Réponse en quelques minutes ou quelques heures, 24 h maximum.
• Après accord, vous avez 24 h pour payer par Airtel Money ou Moov Money, puis envoyez l’ID de transaction.
• Validation et activation sous 24 h maximum après votre paiement.
• La durée de l’option commence à l’activation.
• Si nous ne pouvons pas activer, remboursement sous 24 h.
• Ne communiquez jamais votre code PIN.

Aide : WhatsApp +241 60 14 19 24 ou malagagabon@gmail.com`;

let profil = {};
let uid = null, demandes = [], annonces = {}, occ = [null, null], stops = [];
const ouverts = new Set(), choix = {}, saisies = {};
const liste = document.getElementById("listeDashboard");
const ms = t => !t ? 0 : typeof t === "number" ? t : t.toMillis ? t.toMillis() : (t.seconds || 0) * 1000;
const quand = t => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const reste = t => {
  const m = Math.max(1, Math.ceil((t - Date.now()) / 60000)), j = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
};
const categorie = a => (a.sourceFacebook && !String(a.type || "").trim()) ? "Annonces Facebook" : String(a.type || "").trim() || "Autres";
function creneaux(a) {
  const l = (a.uneCreneaux || []).filter(c => c.fin > Date.now());
  const manuel = ms(a.miseEnAvantJusqua);
  if (manuel > Date.now()) l.push({ debut: 0, fin: manuel });
  return l;
}
function fileDe(cat) {
  const tout = new Map([...(occ[0] || []), ...(occ[1] || [])]);
  return [...tout.values()].filter(a => categorie(a) === cat).flatMap(creneaux).sort((a, b) => a.debut - b.debut);
}

function el(tag, texte, style) {
  const e = document.createElement(tag);
  if (texte) e.textContent = texte;
  if (style) e.style.cssText = style;
  return e;
}
function bouton(texte, action, fond = "#FACC15") {
  const b = el("button", texte, `display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:8px;background:${fond};color:#1A2332;font-weight:700;`);
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try { await action(); }
    catch (e) { console.error(e); alert("Action impossible : " + (e.code || e.message)); }
    b.disabled = false;
  };
  return b;
}
function lienWA(id, demandeId, duree, date) {
  const a = annonces[id] || {};
  const nom = [profil.prenom, profil.nomFamille || profil.nom].filter(Boolean).join(" ") || profil.nomEntreprise || profil.displayName || auth.currentUser?.displayName || "Non renseigné";
  const tel = profil.whatsapp || profil.telephone || profil.tel || profil.phone || "Non renseigné";
  const texte = [
    "⭐ Demande « À la une »",
    "Réf. demande : " + demandeId.slice(0, 6),
    "Date : " + quand(date || Date.now()),
    "Durée et tarif : " + tarif(duree),
    "",
    "Demandeur : " + nom,
    "Téléphone : " + tel,
    "Email : " + (auth.currentUser?.email || "Non renseigné"),
    "",
    "Annonce : " + (a.titre || id),
    a.prix ? "Prix : " + Number(a.prix).toLocaleString("fr-FR") + " FCFA" : "",
    a.quartier || a.ville ? "Lieu : " + [a.quartier, a.ville].filter(Boolean).join(", ") : "",
    "",
    "👉 Traiter la demande (admin) :",
    new URL("admin.html?demande=" + encodeURIComponent(demandeId), location.href).href
  ].filter((l, i, t) => l || t[i - 1]).join("\n");
  return `https://wa.me/${WA}?text=${encodeURIComponent(texte)}`;
}
function lienPaiement(d, tx, operateur) {
  const montant = d.montant || TARIFS[d.duree || 7][1];
  const texte = [
    "💰 Paiement déclaré « À la une »",
    "Réf. demande : " + d.id.slice(0, 6),
    "Annonce : " + (annonces[d.annonceId]?.titre || d.annonceId),
    "Montant : " + montant.toLocaleString("fr-FR") + " FCFA",
    "Opérateur : " + (operateur === "moov" ? "Moov Money" : "Airtel Money"),
    "ID de transaction : " + tx,
    "",
    "👉 Vérifier et activer (admin) :",
    new URL("admin.html?demande=" + encodeURIComponent(d.id), location.href).href
  ].join("\n");
  return `https://wa.me/${WA}?text=${encodeURIComponent(texte)}`;
}
const annuler = d => bouton("Annuler ma demande", async () => {
  if (confirm("Annuler cette demande ?")) await updateDoc(doc(db, "demandesPaiement", d.id), { statut: "annulee" });
}, "#E5E7EB");

function remplir(bloc, id) {
  bloc.replaceChildren();
  const a = annonces[id];
  if (!a) return;
  if (!occ[0] || !occ[1]) return bloc.append(el("div", "Vérification de la disponibilité…"));
  const cat = categorie(a), file = fileDe(cat), miens = creneaux(a);
  const enCours = miens.find(c => c.debut <= Date.now());
  const prevu = miens.find(c => c.debut > Date.now());
  if (enCours) bloc.append(el("b", "⭐ À la une jusqu'au " + quand(enCours.fin)));
  if (prevu) {
    const rang = file.filter(c => c.debut > Date.now() && c.debut < prevu.debut).length + 1;
    return bloc.append(el("div", `🗓️ Réservé (n° ${rang} dans la file) : du ${quand(prevu.debut)} au ${quand(prevu.fin)}`));
  }
  const d = demandes.filter(x => x.annonceId === id && x.option === "alaune")
    .sort((x, y) => ms(y.dateCreation) - ms(x.dateCreation))[0];
  const duree = d?.duree || 7;
  if (d?.statut === "demandee") {
    const l = el("a", "💬 Envoyer la demande sur WhatsApp", "display:block;margin-top:6px;font-weight:700;");
    l.href = lienWA(id, d.id, duree, ms(d.dateCreation));
    return bloc.append(el("div", "⏳ Demande enregistrée. Ne payez pas avant notre accord."), l, annuler(d));
  }
  const expiree = d?.statut === "acceptee" && ms(d.dateAccord) && Date.now() - ms(d.dateAccord) > JOUR;
  if (d?.statut === "acceptee" && !expiree) {
    const s = saisies[id] = saisies[id] || { tx: "", op: "airtel" };
    const op = el("select", "", "width:100%;margin-top:8px;padding:8px;");
    op.append(new Option("Airtel Money", "airtel"), new Option("Moov Money", "moov"));
    op.value = s.op; op.onchange = () => { s.op = op.value; };
    const tx = el("input", "", "width:100%;box-sizing:border-box;margin-top:8px;padding:8px;");
    tx.placeholder = "ID de transaction"; tx.maxLength = 60; tx.value = s.tx;
    tx.oninput = () => { s.tx = tx.value; };
    const zone = el("div");
    afficherPaiement(zone, d.montant || TARIFS[duree][1], v => { s.op = v; op.value = v; });
    return bloc.append(el("b", "✅ Demande acceptée : payez avec un des boutons, puis saisissez l'ID."), zone, op, tx,
      bouton("Envoyer l'ID de transaction", async () => {
        const v = tx.value.trim();
        if (!v) return alert("Saisissez l'ID de transaction.");
        await updateDoc(doc(db, "demandesPaiement", d.id), { statut: "paiement_declare", transactionId: v, operateur: op.value });
        delete saisies[id];
        location.href = lienPaiement(d, v, op.value);
      }), annuler(d));
  }
  if (d?.statut === "paiement_declare") {
    const l = el("a", "💬 Prévenir MALAGA sur WhatsApp", "display:block;margin-top:6px;font-weight:700;");
    l.href = lienPaiement(d, d.transactionId, d.operateur);
    return bloc.append(el("div", "🔎 Paiement déclaré, vérification en cours. Votre place dans la file sera fixée à la validation."), l);
  }
  if (expiree) bloc.append(el("div", "⌛ Accord expiré (24 h sans paiement). Vous pouvez refaire une demande."));
  if (d?.statut === "reportee") bloc.append(el("div", "🕒 Pas disponible pour le moment." + (d.motifRefus ? " " + d.motifRefus : "") + " Vous pouvez renvoyer une demande plus tard."));
  if (d?.statut === "refusee") bloc.append(el("div", "🚫 Dernière demande refusée." + (d.motifRefus ? " Motif : " + d.motifRefus : "")));
  if ((a.statut && a.statut !== "disponible") || a.masquee) return bloc.append(el("div", "Option indisponible : annonce non disponible."));

  const libre = Math.max(0, ...file.map(c => c.fin));
  const attente = file.filter(c => c.debut > Date.now()).length;
  bloc.append(el("div", libre
    ? `⏳ La une « ${cat} » est occupée encore ${reste(libre)} (jusqu'au ${quand(libre)}). Réservations en attente : ${attente}.`
    : `✅ La une « ${cat} » est libre.`, "margin-top:6px;"));
  const titre = enCours ? "⭐ Prolonger" : libre ? "🗓️ Réserver la prochaine place" : "⭐ Mettre à la une";
  if (!ouverts.has(id)) return bloc.append(bouton(titre, () => { ouverts.add(id); remplir(bloc, id); }));

  const sel = el("select", "", "width:100%;margin-top:8px;padding:8px;");
  Object.keys(TARIFS).forEach(k => sel.append(new Option(tarif(k), k)));
  sel.value = choix[id] || "7";
  const apercu = el("div", "", "margin:8px 0;font-weight:700;");
  const maj = () => {
    choix[id] = sel.value;
    const debut = libre || Date.now();
    apercu.textContent = libre
      ? `Votre tour (estimation) : du ${quand(debut)} au ${quand(debut + sel.value * JOUR)}`
      : `Durée : ${TARIFS[sel.value][0]} à partir de l'activation`;
  };
  sel.onchange = maj; maj();
  bloc.append(sel, apercu, el("div", AVERTISSEMENT + (libre ? "\n• File d'attente : l'ordre est celui des paiements vérifiés. Les dates sont confirmées à la validation." : ""), "white-space:pre-line;font-size:13px;line-height:1.5;"),
    bouton(libre ? "Réserver" : "Activer", async () => {
      const ref = await addDoc(collection(db, "demandesPaiement"), {
        userId: uid, annonceId: id, option: "alaune", duree: Number(sel.value), montant: TARIFS[sel.value][1], statut: "demandee", dateCreation: serverTimestamp()
      });
      ouverts.delete(id);
      location.href = lienWA(id, ref.id, sel.value);
    }),
    bouton("Fermer", () => { ouverts.delete(id); remplir(bloc, id); }, "#E5E7EB"));
}

let panne = "";
function afficher(forcer) {
  if (!uid) return;
  liste.querySelectorAll(".ligne-annonce[data-id]").forEach(ligne => {
    let bloc = ligne.querySelector(".bloc-alaune");
    if (bloc && !forcer) return;
    if (!bloc) {
      bloc = el("div", "", "margin-top:10px;padding:10px;border:2px solid #FACC15;border-radius:10px;width:100%;box-sizing:border-box;");
      bloc.className = "bloc-alaune";
      (ligne.querySelector(".ligne-actions") || ligne).append(bloc);
    }
    remplir(bloc, ligne.dataset.id);
    if (panne) bloc.append(el("div", "Erreur : " + panne));
  });
}

new MutationObserver(() => afficher(false)).observe(liste, { childList: true, subtree: true });
setInterval(() => { if (!liste.contains(document.activeElement)) afficher(true); }, 60000);

onAuthStateChanged(auth, user => {
  stops.forEach(s => s()); stops = [];
  uid = user ? user.uid : null;
  occ = [null, null];
  profil = {};
  if (!uid) return;
  stops.push(onSnapshot(doc(db, "users", uid), s => { profil = s.data() || {}; afficher(true); }, e => console.error(e)));
  const erreur = e => { console.error("À la une :", e); panne = e.code || e.message; afficher(true); };
  stops.push(onSnapshot(query(collection(db, "demandesPaiement"), where("userId", "==", uid)), s => {
    demandes = s.docs.map(x => ({ id: x.id, ...x.data() }));
    afficher(true);
  }, erreur));
  stops.push(onSnapshot(query(collection(db, "annonces"), where("proprietaireId", "==", uid)), s => {
    annonces = Object.fromEntries(s.docs.map(x => [x.id, x.data()]));
    afficher(true);
  }, erreur));
  ["uneFin", "miseEnAvantJusqua"].forEach((champ, i) => {
    stops.push(onSnapshot(query(collection(db, "annonces"), where(champ, ">", new Date())), s => {
      occ[i] = s.docs.map(x => [x.id, x.data()]);
      afficher(true);
    }, erreur));
  });
});
