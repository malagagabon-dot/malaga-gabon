import { TYPES_BIEN, abregeType, couleurTypeBien } from "./malaga-reference.js";

const carte = document.getElementById("carteMap");
const lp = document.getElementById("legendePrix");

/* Légende au-dessus de la carte : carte blanche sur 2 colonnes, mêmes types, lettres et couleurs que les bulles */
if (lp && carte && carte.parentNode && carte.parentNode.parentNode) {
  lp.textContent = "";
  lp.style.cssText = "background:rgba(255,255,255,.96);color:#000;font-weight:800;border-radius:10px;padding:7px;margin:8px 14px;box-shadow:0 2px 8px rgba(0,0,0,.3);display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;font-size:12px;";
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
  const tailles = { F2: "1 chambre, salon, cuisine, douche", F3: "2 chambres, salon, cuisine, douche", F4: "3 chambres, salon, cuisine, douche" };
  const cadre = document.createElement("div");
  cadre.style.cssText = "order:1;grid-column:1/-1;display:none;grid-template-columns:1fr;gap:4px;border:2px solid #0b3d91;border-radius:12px;padding:6px;";
  TYPES_BIEN.forEach((t) => {
    const p = pastille(abregeType(t), couleurTypeBien(t), t);
    p.dataset.nom = t;
    const f = t.slice(0, 2);
    if (tailles[f]) { p.querySelector("span").textContent = tailles[f]; cadre.appendChild(p); }
    else lp.appendChild(p);
  });
  const ligne = pastille("RM", "#0b3d91", "Résidences meublées ▼");
  ligne.setAttribute("role", "button");
  ligne.setAttribute("aria-expanded", "false");
  ligne.tabIndex = 0;
  ligne.style.cursor = "pointer";
  ligne.style.padding = "3px 5px";
  const total = document.createElement("i");
  total.style.cssText = "margin-left:auto;flex:none;width:auto;height:auto;min-width:20px;text-align:center;padding:0 6px;border-radius:10px;background:#0A7A45;color:#fff;font-style:normal;font-size:11px;font-weight:800;line-height:18px;";
  total.textContent = "0";
  ligne.appendChild(total);
  const basculer = () => {
    const ouvrir = cadre.style.display === "none";
    cadre.style.display = ouvrir ? "grid" : "none";
    ligne.setAttribute("aria-expanded", String(ouvrir));
    ligne.querySelector("span").textContent = "Résidences meublées " + (ouvrir ? "▲" : "▼");
  };
  ligne.addEventListener("click", basculer);
  ligne.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); basculer(); } });
  setInterval(() => {
    total.textContent = String([...cadre.querySelectorAll("em")].reduce((s, m) => s + (parseInt(m.textContent, 10) || 0), 0));
  }, 700);
  lp.append(ligne, cadre);
  lp.appendChild(pastille("●", "#9CA3AF", "Occupé"));
  carte.parentNode.parentNode.insertBefore(lp, carte.parentNode);
  const astuce = document.createElement("div");
  astuce.id = "legendeAstuce";
  astuce.textContent = "Cliquez sur le type d'appartement recherché";
  astuce.style.cssText = "margin:8px 14px -4px;text-align:center;font-size:11px;font-weight:600;line-height:1.2;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  lp.parentNode.insertBefore(astuce, lp);
}
