/* ═══════════════════════════════════════════
   MALAGA — tracking.js
   Enregistre les visites de page et les consultations d'annonces
   dans Firestore ("visites"), pour le tableau de bord admin.
═══════════════════════════════════════════ */
import { db, auth, addDoc, collection, serverTimestamp, onAuthStateChanged } from "./firebase-config.js";

function getSessionId() {
  let id = sessionStorage.getItem("malaga_session");
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem("malaga_session", id);
  }
  return id;
}

// À l'ouverture d'une page, Firebase Auth n'a pas encore fini de restaurer
// la session de l'utilisateur connecté (ça prend quelques centaines de ms).
// Lire auth.currentUser trop tôt renvoie donc systématiquement null, même
// pour un membre connecté — c'est ce qui faisait apparaître tout le monde
// comme "Visiteur anonyme". On attend ici la toute première résolution de
// l'état d'authentification avant d'enregistrer la visite.
let authPret = null;
function attendreAuth() {
  if (!authPret) {
    authPret = new Promise((resolve) => {
      const arreter = onAuthStateChanged(auth, (user) => {
        arreter();
        resolve(user);
      });
    });
  }
  return authPret;
}

// Géolocalisation approximative par IP (gratuite, sans clé, sans demande de
// permission au visiteur) — mise en cache pour n'être interrogée qu'une
// fois par session. Best-effort : si la requête échoue, la visite est quand
// même enregistrée, simplement sans ville/pays.
let geoloc = null;
async function obtenirGeoloc() {
  if (geoloc !== null) return geoloc;
  try {
    const rep = await fetch("https://ipwho.is/");
    const data = await rep.json();
    geoloc = data?.success ? { ville: data.city || null, pays: data.country || null, region: data.region || null } : { ville: null, pays: null, region: null };
  } catch (e) {
    geoloc = { ville: null, pays: null, region: null };
  }
  return geoloc;
}

// Détection de l'appareil du visiteur : « Type · Système · Navigateur ».
// (Le modèle exact du téléphone n'est pas fourni par les navigateurs.)
function detecterAppareil() {
  try {
    const ua = navigator.userAgent || "";
    const type = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? "Tablette"
      : /Mobi|Android|iPhone|iPod/i.test(ua) ? "Mobile" : "Ordinateur";
    const os = /Android/i.test(ua) ? "Android"
      : /iPhone|iPad|iPod/i.test(ua) ? "iOS"
      : /Windows/i.test(ua) ? "Windows"
      : /Mac OS/i.test(ua) ? "macOS"
      : /Linux/i.test(ua) ? "Linux" : "Autre";
    const nav = /Edg\//i.test(ua) ? "Edge"
      : /OPR|Opera/i.test(ua) ? "Opera"
      : /SamsungBrowser/i.test(ua) ? "Samsung Internet"
      : /Firefox|FxiOS/i.test(ua) ? "Firefox"
      : /Chrome|CriOS/i.test(ua) ? "Chrome"
      : /Safari/i.test(ua) ? "Safari" : "Autre";
    return `${type} · ${os} · ${nav}`;
  } catch (e) { return null; }
}

export async function enregistrerVisite(type, cible, titre = null) {
  try {
    const [{ ville, pays, region }, user] = await Promise.all([obtenirGeoloc(), attendreAuth()]);
    await addDoc(collection(db, "visites"), {
      type, cible, titre,
      uid: user?.uid || null,
      session: getSessionId(),
      ville, pays, region,
      appareil: detecterAppareil(),
      dateCreation: serverTimestamp()
    });
  } catch (e) {
    console.error("Erreur d'enregistrement de visite :", e);
  }
}
