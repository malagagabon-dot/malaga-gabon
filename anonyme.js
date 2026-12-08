/* anonyme.js v2 — « Continuer sans compte » avec téléphone obligatoire (pour les retours entre chercheurs et propriétaires) */
import { auth, db, doc, setDoc, serverTimestamp, signInAnonymously } from "./firebase-config.js";

const btn = document.getElementById("btnAnonyme");
const msg = document.getElementById("msgAnonyme");
function dire(t) { if (msg) { msg.textContent = t; msg.style.display = t ? "block" : "none"; } }

function telValide() {
  const champ = document.getElementById("anonTel");
  const brut = champ ? champ.value.trim() : "";
  let n = brut;
  try { if (typeof window.normaliserTelGabon === "function") n = window.normaliserTelGabon(brut) || brut; } catch (e) {}
  const chiffres = String(n || "").replace(/\D/g, "");
  return chiffres.length >= 8 && chiffres.length <= 15 ? String(n).trim() : "";
}

if (btn) {
  btn.addEventListener("click", async () => {
    const carte = document.querySelector(".role-carte.selectionne");
    const role = carte && carte.dataset.role === "chercheur" ? "chercheur" : "proprietaire";
    dire("");
    const dejaConnecteReel = auth.currentUser && !auth.currentUser.isAnonymous;
    let tel = "";
    if (!dejaConnecteReel) {
      tel = telValide();
      if (!tel) {
        dire("Entrez un numéro de téléphone valide (8 chiffres minimum) : il permet de vous joindre et de répondre à vos demandes.");
        const c = document.getElementById("anonTel"); if (c) c.focus();
        return;
      }
    }
    const pseudo = ((document.getElementById("anonNom") || {}).value || "").trim().slice(0, 40);
    btn.disabled = true;
    const texte = btn.textContent; btn.textContent = "Un instant…";
    try {
      let user = auth.currentUser;
      if (!user) user = (await signInAnonymously(auth)).user;
      if (user.isAnonymous) {
        const profil = {
          nom: pseudo || (role === "proprietaire" ? "Annonceur anonyme" : "Visiteur anonyme"),
          tel, email: "", role, anonyme: true,
          dateCreation: serverTimestamp()
        };
        if (role === "proprietaire") profil.compteType = "particulier";
        await setDoc(doc(db, "users", user.uid), profil, { merge: true });
      }
      window.location.href = role === "proprietaire" ? "publier.html?premiereFois=1&anonyme=1" : "index.html";
    } catch (err) {
      console.error(err);
      const code = err && err.code;
      dire(code === "auth/operation-not-allowed"
        ? "Le mode anonyme n'est pas encore activé sur ce site. Merci de créer un compte."
        : "Impossible de continuer sans compte pour le moment. Réessayez ou créez un compte.");
      btn.disabled = false; btn.textContent = texte;
    }
  });
}
