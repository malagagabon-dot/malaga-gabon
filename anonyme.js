/* anonyme.js v3 — page anonyme.html : propriétaire ou chercheur, téléphone obligatoire, sans compte */
import { auth, db, doc, setDoc, serverTimestamp, signInAnonymously } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const btn = $("btnAnonyme"), msg = $("msgAnonyme"), detail = $("detailAnonyme");
let role = new URLSearchParams(location.search).get("role") === "chercheur" ? "chercheur" : "proprietaire";

function libelle() { return role === "proprietaire" ? "Continuer et publier mon annonce" : "Continuer et chercher un logement"; }
function majRole() {
  document.querySelectorAll(".r-carte").forEach((c) => c.classList.toggle("on", c.dataset.role === role));
  if (btn && !btn.disabled) btn.textContent = libelle();
}
document.querySelectorAll(".r-carte").forEach((c) => c.addEventListener("click", () => { role = c.dataset.role; majRole(); }));
majRole();

function dire(t, d) {
  if (msg) { msg.textContent = t || ""; msg.style.display = t ? "block" : "none"; }
  if (detail) detail.textContent = d || "";
}
function telValide() {
  const brut = ($("anonTel") || {}).value ? $("anonTel").value.trim() : "";
  let n = brut;
  try { if (typeof window.normaliserTelGabon === "function") n = window.normaliserTelGabon(brut) || brut; } catch (e) {}
  const chiffres = String(n || "").replace(/\D/g, "");
  return chiffres.length >= 8 && chiffres.length <= 15 ? String(n).trim() : "";
}

if (btn) {
  btn.addEventListener("click", async () => {
    dire("");
    const dejaConnecteReel = auth.currentUser && !auth.currentUser.isAnonymous;
    let tel = "";
    if (!dejaConnecteReel) {
      tel = telValide();
      if (!tel) {
        dire("Entrez un numéro de téléphone valide (8 chiffres minimum) : il permet de vous joindre et de répondre à vos demandes.");
        $("anonTel").focus();
        return;
      }
    }
    const pseudo = (($("anonNom") || {}).value || "").trim().slice(0, 40);
    btn.disabled = true; btn.textContent = "Un instant…";
    try {
      let user = auth.currentUser;
      if (!user) { await auth.authStateReady(); user = auth.currentUser; }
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
      const code = (err && err.code) || "";
      let texte = "Impossible de continuer pour le moment. Réessayez dans un instant ou créez un compte.";
      if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
        texte = "Le mode anonyme n'est pas encore activé sur ce site (réglage Firebase : Authentication, Anonyme). Vous pouvez créer un compte en attendant.";
      } else if (code === "permission-denied" || code === "firestore/permission-denied") {
        texte = "Votre profil n'a pas pu être enregistré (autorisation refusée). Réessayez ou créez un compte.";
      } else if (code === "auth/network-request-failed") {
        texte = "Connexion internet instable. Vérifiez votre réseau et réessayez.";
      }
      dire(texte, code ? "Code : " + code : String((err && err.message) || ""));
      btn.disabled = false; majRole();
    }
  });
}
