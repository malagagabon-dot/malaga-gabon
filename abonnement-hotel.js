/* MALAGA : carte d'abonnement côté propriétaire Hôtel / Motel / Résidence */
import { auth, db, onAuthStateChanged, doc, onSnapshot } from "./firebase-config.js";
import { FORMULES, ALERTE_JOURS, ADMIN_TEL, ADMIN_MAIL, etat, LIBELLES, horloge, finDe, dateFr, fcfa, numeroWa, esc } from "./forfait-commun.js?v=2";

let profil = null, forfait, tarifs = {}, site = {}, uid = "", stops = [], signature = "", erreur = false;
const page = location.pathname.split("/").pop();
const publication = page === "publier.html" || page === "residences.html";
const estPro = () => ["hotel", "entreprise"].includes(profil?.compteType);
const bloque = () => estPro() && !["actif", "essai"].includes(etat(forfait, Date.now()));

const boite = document.createElement("section");
boite.style.cssText = "display:none;max-width:700px;margin:12px auto;padding:14px;border-radius:14px;background:#fff;color:#1A2332;border:3px solid #FACC15;box-shadow:0 4px 14px rgba(0,0,0,.2);text-align:center;";
const entete = document.querySelector("header.header");
if (entete) entete.after(boite); else document.body.prepend(boite);

/* Publication bloquée tant que l'abonnement n'est pas ouvert (les règles Firebase la refusent aussi) */
document.addEventListener("submit", (e) => {
  if (!publication || !bloque()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  alert("Publication bloquée : " + LIBELLES[etat(forfait, Date.now())] + ". Contactez l'administrateur MALAGA.");
  boite.scrollIntoView({ behavior: "smooth" });
}, true);

function dessiner() {
  if (!estPro() || forfait === undefined) { boite.style.display = "none"; return; }
  boite.style.display = "block";
  const t = Date.now(), e = etat(forfait, t), ouvert = e === "actif" || e === "essai";
  const bientot = ouvert && finDe(forfait) - t < ALERTE_JOURS * 86400000;
  const chrono = boite.querySelector("[data-chrono]");
  if (chrono) chrono.textContent = horloge(forfait, t);
  const cle = [e, bientot, finDe(forfait), JSON.stringify(tarifs), JSON.stringify(site), erreur].join("|");
  if (cle === signature) return;
  signature = cle;
  boite.style.borderColor = ouvert ? (bientot ? "#F59E0B" : "#0A9D58") : e === "attente" ? "#FACC15" : "#DC2626";

  const nom = profil.raisonSociale || profil.nom || "";
  const lien = new URL("admin.html?hotel=" + uid, location.href).href;
  const texte = (f) => "Bonjour MALAGA, " + (e === "attente" || e === "refuse" ? "je demande la validation de mon profil" : "je souhaite renouveler l'abonnement") +
    " « " + nom + " » (" + (profil.typeEntreprise || "Hôtel / Motel") + ")" + (f ? ", formule " + FORMULES[f][0] : "") + ". Tél : " + (profil.entrepriseTel || profil.tel || "") + ". Dossier : " + lien;
  const wa = numeroWa(site.contactWhatsapp) || ADMIN_TEL;
  const tel = numeroWa(site.contactTelephone) || wa;
  const mail = site.contactEmail || ADMIN_MAIL;
  const btn = (href, libelle, fond) => `<a href="${esc(href)}" target="_blank" rel="noopener" style="display:inline-block;margin:4px;padding:11px 16px;border-radius:12px;font-weight:800;text-decoration:none;background:${fond};color:#fff;">${libelle}</a>`;
  const messages = {
    attente: "Votre profil est enregistré et accessible. La publication des annonces s'ouvrira après validation par l'administrateur. Envoyez-lui votre demande ci-dessous.",
    refuse: "Motif : " + (forfait?.motif || "non précisé") + ". Corrigez puis recontactez l'administrateur.",
    suspendu: "Vos annonces sont masquées, rien n'est supprimé.",
    pause: "Vos annonces sont masquées et votre temps restant est conservé.",
    expire: "Vos annonces sont masquées, rien n'est supprimé. Renouvelez pour les réafficher.",
    essai: "Profitez de votre période d'essai.",
    actif: "Vos annonces sont visibles."
  };
  boite.innerHTML = `<div style="font-weight:800;font-size:17px;">${LIBELLES[e]}</div>
    <p style="margin:6px 0;font-size:14px;">${esc(messages[e])}</p>
    ${ouvert ? `<div data-chrono style="font:800 30px monospace;background:#0f172a;color:${bientot ? "#fbbf24" : "#4ade80"};border-radius:10px;padding:8px;">${horloge(forfait, t)}</div><div style="font-size:13px;margin-top:4px;">Échéance : ${dateFr(finDe(forfait))}</div>` : ""}
    ${bientot ? `<p role="alert" style="font-weight:800;color:#B45309;">⚠️ Fin proche : pensez à renouveler.</p>` : ""}
    ${!ouvert || bientot ? `<div style="margin-top:6px;">${Object.entries(FORMULES).map(([f, [l]]) => btn("https://wa.me/" + wa + "?text=" + encodeURIComponent(texte(f)), l + (tarifs[f] ? " : " + fcfa(tarifs[f]) : ""), "#1D4ED8")).join("")}</div>
    <div>${btn("tel:+" + tel, "📞 Appeler", "#0A7A45")}${btn("https://wa.me/" + wa + "?text=" + encodeURIComponent(texte()), "💬 WhatsApp", "#16a34a")}${btn("mailto:" + mail + "?subject=" + encodeURIComponent("MALAGA : " + nom) + "&body=" + encodeURIComponent(texte()), "✉️ E-mail", "#334155")}</div>` : ""}
    ${erreur ? `<p style="font-size:12px;color:#B91C1C;">Lecture de l'abonnement impossible pour le moment.</p>` : ""}`;
}

onAuthStateChanged(auth, (user) => {
  stops.forEach((s) => s()); stops = []; profil = null; forfait = undefined; signature = ""; uid = user?.uid || "";
  dessiner();
  if (!user || user.isAnonymous) return;
  stops.push(onSnapshot(doc(db, "users", uid), (s) => { profil = s.data() || null; signature = ""; dessiner(); }, () => {}));
  stops.push(onSnapshot(doc(db, "forfaits", uid), (s) => { erreur = false; forfait = s.exists() ? s.data() : null; dessiner(); }, () => { erreur = true; forfait = null; dessiner(); }));
  stops.push(onSnapshot(doc(db, "parametres", "tarifsHotels"), (s) => { tarifs = s.data() || {}; dessiner(); }, () => {}));
  stops.push(onSnapshot(doc(db, "parametres", "site"), (s) => { site = s.data() || {}; dessiner(); }, () => {}));
});
setInterval(dessiner, 1000);
