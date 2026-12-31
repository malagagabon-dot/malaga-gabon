/* MALAGA : mention « Validé » visible du seul propriétaire et de l'admin */
import { auth, onAuthStateChanged } from "./firebase-config.js";
const style = document.head.appendChild(document.createElement("style"));
onAuthStateChanged(auth, (u) => {
  const admin = u?.email?.toLowerCase() === "malagagabon@gmail.com";
  style.textContent = !u ? "" : `.mg-valide${admin ? "" : `[data-p="${u.uid}"]`}[hidden]{display:inline!important}`;
});
