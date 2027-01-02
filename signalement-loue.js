/* MALAGA : signalement "logement déjà loué". Ne modifie jamais l'annonce. */
import { db, doc, setDoc, serverTimestamp } from "./firebase-config.js";

function visiteur() {
  let id = localStorage.getItem("malaga_signal_id");
  if (!id) {
    id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("malaga_signal_id", id);
  }
  return id;
}

window.signalerDejaLoue = (annonceId, titre) => {
  const fond = document.createElement("div");
  fond.style.cssText = "position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px";
  fond.innerHTML = '<div style="background:#fff;color:#1A2332;border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center">'
    + '<p class="sl-texte" style="font-size:15px;margin:0 0 16px">Pensez-vous que ce logement est déjà loué ou n\'est plus disponible ?</p>'
    + '<div style="display:flex;gap:10px"><button type="button" class="btn btn-outline sl-non" style="flex:1">Annuler</button>'
    + '<button type="button" class="btn btn-vert sl-oui" style="flex:1">Confirmer</button></div></div>';
  document.body.appendChild(fond);
  const texte = fond.querySelector(".sl-texte");
  const oui = fond.querySelector(".sl-oui");
  const non = fond.querySelector(".sl-non");
  const finir = (message) => {
    texte.textContent = message;
    oui.remove();
    non.remove();
    setTimeout(() => fond.remove(), 2500);
  };
  non.onclick = () => finir("Aucun signalement n'a été envoyé.");
  oui.onclick = async () => {
    oui.disabled = non.disabled = true;
    const cle = "malaga_loue_" + annonceId;
    const deja = "Vous avez déjà signalé cette annonce.";
    try {
      if (localStorage.getItem(cle)) return finir(deja);
      await setDoc(doc(db, "signalements", "loue_" + annonceId + "_" + visiteur()), {
        type: "Bien déjà loué",
        annonceId,
        annonceTitre: titre || "Non précisée",
        signalePar: "Anonyme",
        desc: "Signalé depuis la fiche : logement déjà loué ou indisponible.",
        traite: false,
        dateCreation: serverTimestamp()
      });
      localStorage.setItem(cle, "1");
      window.MALAGA_EMAIL?.envoyerEmail("Signalement", {
        nom: "Anonyme",
        sujet: "🚩 Signalement : Bien déjà loué",
        message: "Annonce concernée : " + (titre || annonceId)
      });
      finir("Merci. Votre signalement a été transmis pour vérification.");
    } catch (e) {
      console.error(e);
      finir(e.code === "permission-denied" ? deja : "Envoi impossible. Réessayez.");
    }
  };
};
