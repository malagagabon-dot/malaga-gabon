/* MALAGA : publier une annonce avec le seul lien Facebook (admin) */
import { auth, onAuthStateChanged, db } from "./firebase-config.js";
import { TYPES_BIEN, TYPES_ETABLISSEMENT_HOTEL } from "./malaga-reference.js";
import { doc, collection, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { verifier } from "./doublons.js?v=1798865752";
const RESOLVE = "https://malaga-fb-resolve.malagagabon.workers.dev";
const normType = (t) => String(t || "").toLowerCase().replace(/[\u2019`]/g, "'").trim();
const TYPE_DEMANDE = normType(new URLSearchParams(location.search).get("type"));
const TYPE_FB = [...TYPES_BIEN, ...TYPES_ETABLISSEMENT_HOTEL].find((t) => normType(t) === TYPE_DEMANDE) || "";
const echapper = (t) => String(t).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

async function copierImage(source) {
  const fd = new FormData();
  const blob = await (await fetch(RESOLVE + "/?img=" + encodeURIComponent(source))).blob();
  if (!blob.type.startsWith("image/")) throw new Error("image inaccessible");
  fd.append("file", blob, "photo.jpg"); fd.append("upload_preset", "malaga_photos");
  const r = await fetch("https://api.cloudinary.com/v1_1/enpphgwu/image/upload", { method: "POST", body: fd });
  const j = await r.json();
  if (!j.secure_url) throw new Error(j.error?.message || "image refusée");
  return j.secure_url;
}

async function publier() {
  const champ = document.getElementById("fbLienSeul"), etat = document.getElementById("fbEtat"), btn = document.getElementById("fbPublier");
  let u;
  try { u = new URL((champ.value.match(/https?:\/\/[^\s<>"']+/) || [""])[0]); } catch (e) { etat.textContent = "⚠️ Collez un lien Facebook."; return; }
  if (!/^((www|m|web)\.)?facebook\.com$|^fb\.watch$/i.test(u.hostname)) { etat.textContent = "⚠️ Ce n'est pas un lien Facebook."; return; }
  btn.disabled = true; etat.textContent = "⏳ Publication…";
  try {
    let d = { url: u.href };
    if (u.pathname.startsWith("/share/")) {
      d = await (await fetch(RESOLVE + "/?u=" + encodeURIComponent(u.href) + "&t=" + Date.now())).json();
      if (!d.url && !d.image) throw new Error("Publication inaccessible (est-elle publique ?)");
    }
    const titreFb = (d.title || (d.description || "").split("\n")[0] || "Annonce Facebook").slice(0, 100);
    const avis = await verifier({ liens: [u.href, d.url], titre: titreFb, prix: 0, type: TYPE_FB });
    if (avis.annuler) { etat.textContent = "Publication annulée."; btn.disabled = false; return; }
    let photos = [], note = "";
    if (d.image) { try { photos = [await copierImage(d.image)]; } catch (e) { note = " Image non copiée : " + e.message; } }
    const texte = d.description || "";
    await setDoc(doc(collection(db, "annonces")), {
      proprietaireId: auth.currentUser.uid, proprietaireNom: "Publication Facebook",
      proprietaireCompteType: "particulier", sourceFacebook: true,
      lienFacebook: u.href, lienFacebookIntegre: d.url || u.href,
      titre: avis.titre,
      description: texte, type: TYPE_FB, prix: 0, commune: "Libreville", arrondissement: "", quartier: "",
      whatsapp: "", photos, equipements: [], statut: "disponible", dateCreation: serverTimestamp()
    });
    champ.value = ""; etat.textContent = "✅ Annonce publiée" + (TYPE_FB ? " dans la catégorie " + TYPE_FB : "") + "." + note;
    if (photos[0]) { const img = new Image(); img.src = photos[0]; img.style.cssText = "display:block;width:100%;margin-top:8px;border-radius:10px"; etat.appendChild(img); }
  } catch (e) { etat.textContent = "✗ " + e.message; }
  btn.disabled = false;
}

function creer() {
  const box = document.createElement("div");
  box.id = "fbLienBox";
  box.style.cssText = "margin:0 0 14px;padding:14px;border:1px solid rgba(24,119,242,.45);border-radius:14px";
  box.innerHTML = '<b>🔗 Publier un lien Facebook' + (TYPE_FB ? ' — catégorie : ' + echapper(TYPE_FB) : '') + '</b><input type="url" id="fbLienSeul" placeholder="Collez le lien ici" style="width:100%;box-sizing:border-box;padding:11px;margin:10px 0;border-radius:10px;border:1px solid #ccc"><button type="button" id="fbPublier" style="width:100%;padding:12px;border:0;border-radius:12px;background:#1877f2;color:#fff;font-weight:700">Publier le lien</button><div id="fbEtat" style="margin-top:8px;font-size:13px"></div>';
  box.querySelector("#fbPublier").onclick = publier;
  return box;
}

function placer() {
  const ancien = document.getElementById("fbPanel")?.parentElement;
  if (ancien) { document.getElementById("fbLienBox") ? ancien.remove() : ancien.replaceWith(creer()); return; }
  const form = document.getElementById("formAnnonce");
  if (form && !document.getElementById("fbLienBox")) form.parentNode.insertBefore(creer(), form);
}
let lance = false;
onAuthStateChanged(auth, (u) => {
  if (lance || (u?.email || "").toLowerCase() !== "malagagabon@gmail.com") return;
  lance = true; placer();
  new MutationObserver(placer).observe(document.body, { childList: true, subtree: true });
});
