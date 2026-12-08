/* anonyme.js v1 — « Continuer sans compte » (propriétaire ou chercheur), via Firebase Auth anonyme */
import { auth, db, doc, setDoc, serverTimestamp, signInAnonymously } from "./firebase-config.js";

const btn = document.getElementById("btnAnonyme");
const msg = document.getElementById("msgAnonyme");
function dire(t) { if (msg) { msg.textContent = t; msg.style.display = t ? "block" : "none"; } }

if (btn) {
  btn.addEventListener("click", async () => {
    const carte = document.querySelector(".role-carte.selectionne");
    const role = carte && carte.dataset.role === "chercheur" ? "chercheur" : "proprietaire";
    btn.disabled = true; dire("");
    const texte = btn.textContent; btn.textContent = "Un instant…";
    try {
      let user = auth.currentUser;
      if (!user) user = (await signInAnonymously(auth)).user;
      if (user.isAnonymous) {
        const profil = {
          nom: role === "proprietaire" ? "Annonceur anonyme" : "Visiteur anonyme",
          tel: "", email: "", role, anonyme: true,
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
