import { TYPES_BIEN, abregeType, couleurTypeBien } from "./malaga-reference.js";

const carte = document.getElementById("carteMap");

/* 1. Légende AU-DESSUS de la carte : mêmes types, lettres et couleurs que les bulles */
const lp = document.getElementById("legendePrix");
if (lp && carte && carte.parentNode && carte.parentNode.parentNode) {
  lp.textContent = "";
  lp.style.cssText = "display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;font-size:11.5px;line-height:1.3;";
  const titre = document.createElement("span");
  titre.textContent = "Sur la carte, chaque bulle = un type de logement :";
  titre.style.cssText = "flex-basis:100%;font-weight:700;";
  lp.appendChild(titre);
  const ajoute = (abrege, couleur, nom) => {
    const s = document.createElement("span");
    s.style.cssText = "display:inline-flex;align-items:center;gap:5px;";
    const b = document.createElement("b");
    b.textContent = abrege;
    b.style.cssText = "display:inline-block;min-width:24px;padding:2px 6px;border-radius:12px;color:#fff;font-size:11px;font-weight:800;text-align:center;background:" + couleur + ";";
    s.appendChild(b);
    s.appendChild(document.createTextNode(nom));
    lp.appendChild(s);
  };
  TYPES_BIEN.forEach((t) => ajoute(abregeType(t), couleurTypeBien(t), t));
  ajoute("●", "#9CA3AF", "Occupé");
  carte.parentNode.parentNode.insertBefore(lp, carte.parentNode);
}

/* 2. Bouton « Légende » dans le cadre (utile en plein écran) */
if (carte && carte.parentNode) {
  const wrap = carte.parentNode;
  if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
  const root = document.createElement("div");
  root.style.cssText = "position:absolute;left:8px;bottom:24px;z-index:1000;display:flex;flex-direction:column-reverse;align-items:flex-start;gap:6px;max-width:calc(100% - 16px);";
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.textContent = "🏷️ Légende";
  bouton.style.cssText = "background:rgba(255,255,255,.95);color:#1a1a1a;border:1px solid rgba(0,0,0,.15);border-radius:16px;padding:5px 10px;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.25);cursor:pointer;";
  const panneau = document.createElement("div");
  panneau.hidden = true;
  panneau.style.cssText = "background:rgba(255,255,255,.96);color:#1a1a1a;border-radius:10px;padding:8px;box-shadow:0 2px 8px rgba(0,0,0,.3);display:grid;grid-template-columns:1fr 1fr;gap:5px 10px;font-size:11px;max-height:45vh;overflow:auto;";
  const pastille = (texte, couleur, nom) => {
    const s = document.createElement("div");
    s.style.cssText = "display:flex;align-items:center;gap:5px;";
    const b = document.createElement("b");
    b.textContent = texte;
    b.style.cssText = "flex:none;min-width:24px;padding:2px 6px;border-radius:12px;color:#fff;font-size:11px;font-weight:800;text-align:center;line-height:1.3;background:" + couleur + ";";
    const t = document.createElement("span");
    t.textContent = nom;
    t.style.lineHeight = "1.2";
    s.appendChild(b); s.appendChild(t);
    return s;
  };
  TYPES_BIEN.forEach((t) => panneau.appendChild(pastille(abregeType(t), couleurTypeBien(t), t)));
  panneau.appendChild(pastille("●", "#9CA3AF", "Occupé"));
  bouton.onclick = () => { panneau.hidden = !panneau.hidden; };
  root.appendChild(bouton);
  root.appendChild(panneau);
  wrap.appendChild(root);
}
