/* MALAGA : publier une annonce avec le seul lien Facebook (admin) */
import { auth, onAuthStateChanged, db } from "./firebase-config.js";
import { doc, collection, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
const ADMIN = "malagagabon@gmail.com";
const RESOLVE = "https://green-bread-a77fgsc-fb-resolve.gabonsportconnectgsc.workers.dev";

async function publier() {
  const champ = document.getElementById("fbLienSeul"), etat = document.getElementById("fbEtat"), btn = document.getElementById("fbPublier");
  const lien = (champ.value.match(/https?:\/\/[^\s<>"']+/) || [""])[0];
  let u;
  try { u = new URL(lien); } catch (e) { etat.textContent = "⚠️ Collez un lien Facebook."; return; }
  if (!/^((www|m|web)\.)?facebook\.com$|^fb\.watch$/i.test(u.hostname)) { etat.textContent = "⚠️ Ce n'est pas un lien Facebook."; return; }
  btn.disabled = true; etat.textContent = "⏳ Publication…";
  try {
    let d = { url: u.href };
    if (u.pathname.startsWith("/share/")) {
      const r = await fetch(RESOLVE + "/?u=" + encodeURIComponent(u.href));
      d = await r.json();
      if (!d.url) throw new Error("Facebook ne donne pas accès à cette publication (est-elle publique ?)");
    }
    const texte = d.description || "";
    await setDoc(doc(collection(db, "annonces")), {
      proprietaireId: auth.currentUser.uid, proprietaireNom: "Publication Facebook",
      proprietaireCompteType: "particulier", sourceFacebook: true,
      lienFacebook: u.href, lienFacebookIntegre: d.url,
      titre: (texte.split("\n")[0] || d.title || "Annonce Facebook").slice(0, 100),
      description: texte, type: "", prix: 0, commune: "Libreville", arrondissement: "", quartier: "",
      whatsapp: "", photos: [], equipements: [], statut: "disponible", dateCreation: serverTimestamp()
    });
    champ.value = ""; etat.textContent = "✅ Annonce publiée.";
  } catch (e) { etat.textContent = "✗ " + e.message; }
  btn.disabled = false;
}

function injecter() {
  const form = document.getElementById("formAnnonce");
  if (!form) return;
  const retirer = () => document.getElementById("fbPanel")?.parentElement.remove();
  retirer(); new MutationObserver(retirer).observe(document.body, { childList: true, subtree: true });
  if (document.getElementById("fbLienBox")) return;
  const box = document.createElement("div");
  box.id = "fbLienBox";
  box.style.cssText = "margin:0 0 14px;padding:14px;border:1px solid rgba(24,119,242,.45);border-radius:14px";
  box.innerHTML = '<b>🔗 Publier un lien Facebook</b><input type="url" id="fbLienSeul" placeholder="Collez le lien ici" style="width:100%;box-sizing:border-box;padding:11px;margin:10px 0;border-radius:10px;border:1px solid #ccc"><button type="button" id="fbPublier" style="width:100%;padding:12px;border:0;border-radius:12px;background:#1877f2;color:#fff;font-weight:700">Publier le lien</button><div id="fbEtat" style="margin-top:8px;font-size:13px"></div>';
  form.parentNode.insertBefore(box, form);
  document.getElementById("fbPublier").onclick = publier;
}
onAuthStateChanged(auth, (u) => { if (u && (u.email || "").toLowerCase() === ADMIN) injecter(); });
