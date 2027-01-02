/* MALAGA : détection commune des annonces en double. En cas d'erreur, la publication continue. */
import { db, collection, query, where, getDocs } from "./firebase-config.js";

const txt = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tel = (t) => String(t || "").replace(/\D/g, "").slice(-8);
function cleLien(l) {
  try {
    const u = new URL(l);
    const gardes = ["story_fbid", "fbid", "id", "v"].filter((k) => u.searchParams.has(k)).map((k) => k + "=" + u.searchParams.get(k));
    return u.hostname.replace(/^(www|m|web)\./, "") + u.pathname.replace(/\/$/, "") + (gardes.length ? "?" + gardes.join("&") : "");
  } catch { return ""; }
}
async function chercher(c) {
  const lire = async (...w) => (await getDocs(query(collection(db, "annonces"), ...w))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const liens = (c.liens || []).map(cleLien).filter(Boolean);
  if (liens.length) {
    const avecLien = await lire(where("lienFacebook", ">", ""));
    const x = avecLien.find((a) => liens.includes(cleLien(a.lienFacebook)) || liens.includes(cleLien(a.lienFacebookIntegre)));
    if (x) return { annonce: x, exact: true };
  }
  const prix = Number(c.prix) || 0;
  const candidats = [];
  if (prix > 0) candidats.push(...await lire(where("prix", "==", prix)));
  if (c.titre) candidats.push(...await lire(where("titre", "==", c.titre)));
  const numero = tel(c.telephone || c.whatsapp || c.proprietaireTel);
  const x = candidats.find((a) =>
    (txt(a.titre) && txt(a.titre) === txt(c.titre)) ||
    (prix > 0 && a.prix === prix && ((c.quartier && a.type === c.type && txt(a.quartier) === txt(c.quartier)) ||
      (numero.length === 8 && tel(a.whatsapp || a.proprietaireTel || a.tel) === numero))));
  return x ? { annonce: x, exact: false } : null;
}

function demander(trouve, titre) {
  return new Promise((repondre) => {
    const a = trouve.annonce;
    const fond = document.createElement("div");
    fond.style.cssText = "position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:18px";
    const boite = document.createElement("div");
    boite.style.cssText = "background:#fff;color:#1A2332;border-radius:16px;padding:18px;width:100%;max-width:340px;text-align:center";
    const ajouter = (tag, texte, css) => {
      const e = document.createElement(tag);
      e.textContent = texte;
      e.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:8px;" + css;
      boite.appendChild(e);
      return e;
    };
    const style = (fondBouton, couleur) => "padding:11px;border-radius:10px;border:1px solid #009E60;font-weight:700;background:" + fondBouton + ";color:" + couleur;
    ajouter("b", trouve.exact ? "Cette publication est déjà présente" : "Une annonce similaire est déjà présente", "font-size:16px");
    ajouter("div", (a.titre || "Annonce") + (a.prix ? " : " + Number(a.prix).toLocaleString("fr-FR") + " FCFA" : ""), "font-size:13px");
    const voir = ajouter("a", "Voir l'annonce existante", "font-size:13px;color:#3A75C4");
    voir.href = "index.html?annonce=" + encodeURIComponent(a.id);
    voir.target = "_blank";
    const fin = (r) => { fond.remove(); repondre(r); };
    ajouter("button", "Annuler", style("#fff", "#009E60")).onclick = () => fin({ annuler: true, titre });
    if (!trouve.exact) {
      ajouter("button", "Ajouter quand même", style("#009E60", "#fff")).onclick = () => fin({ annuler: false, titre });
      const champ = ajouter("input", "", "padding:10px;border-radius:10px;border:1px solid #ccc");
      champ.value = titre || "";
      ajouter("button", "Changer le nom et ajouter", style("#fff", "#009E60")).onclick = () => {
        const nouveau = champ.value.trim();
        if (!nouveau || txt(nouveau) === txt(titre)) { champ.focus(); return; }
        fin({ annuler: false, titre: nouveau });
      };
    }
    fond.appendChild(boite);
    document.body.appendChild(fond);
  });
}

export async function verifier(c) {
  let trouve = null;
  try { trouve = await chercher(c); } catch (e) { console.warn("Controle doublon :", e); }
  return trouve ? demander(trouve, c.titre) : { annuler: false, titre: c.titre };
}
