import { TYPES_BIEN, abregeType, couleurTypeBien } from "./malaga-reference.js";

const carte = document.getElementById("carteMap");
const lp = document.getElementById("legendePrix");

/* Légende au-dessus de la carte : carte blanche sur 2 colonnes, mêmes types, lettres et couleurs que les bulles */
if (lp && carte && carte.parentNode && carte.parentNode.parentNode) {
  lp.textContent = "";
  lp.style.cssText = "background:rgba(255,255,255,.96);color:#000;font-weight:800;border-radius:10px;padding:10px;margin:10px 14px;box-shadow:0 2px 8px rgba(0,0,0,.3);display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;font-size:12px;";
  const pastille = (texte, couleur, nom) => {
    const s = document.createElement("div");
    s.style.cssText = "display:flex;align-items:center;gap:6px;";
    const b = document.createElement("b");
    b.textContent = texte;
    b.style.cssText = "flex:none;min-width:26px;padding:2px 7px;border-radius:12px;color:#fff;font-size:11.5px;font-weight:800;text-align:center;line-height:1.3;background:" + couleur + ";";
    const t = document.createElement("span");
    t.textContent = nom;
    t.style.cssText = "line-height:1.2;color:#000;font-weight:800;font-size:13.5px;";
    s.appendChild(b); s.appendChild(t);
    return s;
  };
  TYPES_BIEN.forEach((t) => lp.appendChild(pastille(abregeType(t), couleurTypeBien(t), t)));
  lp.appendChild(pastille("●", "#9CA3AF", "Occupé"));
  carte.parentNode.parentNode.insertBefore(lp, carte.parentNode);
  const astuce = document.createElement("div");
  astuce.id = "legendeAstuce";
  astuce.textContent = "Cliquez sur le type d'appartement recherché";
  astuce.style.cssText = "margin:8px 14px -4px;text-align:center;font-size:11px;font-weight:600;line-height:1.2;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  lp.parentNode.insertBefore(astuce, lp);
}
