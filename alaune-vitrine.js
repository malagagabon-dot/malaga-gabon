const PAUSE = 10 * 60000, CLE = "mgUneFermee";
let rang = 0, carte = null, idAffiche = null;
const unes = () => (window.mgAnnonces?.() || []).filter(a =>
  window.mgEstALaUne?.(a) && !a.masquee && (!a.statut || a.statut === "disponible"));
const fermeeLe = () => { try { return Number(localStorage.getItem(CLE)) || 0; } catch { return 0; } };
function retirer() { carte?.remove(); carte = null; }
function el(tag, texte, style) {
  const e = document.createElement(tag);
  e.textContent = texte || "";
  e.style.cssText = style || "";
  return e;
}
function montrer(a) {
  retirer();
  idAffiche = a?.id;
  carte = el("div", "", "position:fixed;left:10px;right:10px;bottom:calc(82px + env(safe-area-inset-bottom,0px));max-width:420px;margin:auto;z-index:900;display:flex;gap:10px;align-items:center;padding:8px;background:#1A2332;color:#fff;border:2px solid #FACC15;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.4);cursor:pointer;");
  const p = a && (a.photos?.[0] || a.images?.[0] || a.photo || a.image || a.imageUrl);
  const src = typeof p === "string" ? p : p?.url;
  if (src) {
    const img = el("img", "", "width:58px;height:58px;object-fit:cover;border-radius:8px;");
    img.src = src; img.alt = "";
    carte.append(img);
  }
  const txt = el("div", "", "flex:1;min-width:0;font-size:13px;");
  if (a) {
    txt.append(el("div", "⭐ Recommandé", "color:#FACC15;font-weight:700;font-size:11px;"),
      el("div", a.titre || a.type || "Annonce", "font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"),
      el("div", a.prix ? Number(a.prix).toLocaleString("fr-FR") + " FCFA" : "Voir la fiche"));
    carte.onclick = () => { retirer(); window.mgOuvrirFiche(a); };
  } else txt.textContent = "Aucune annonce à la une pour le moment.";
  const x = el("button", "✕", "background:none;border:0;color:#fff;font-size:18px;padding:8px;");
  x.setAttribute("aria-label", "Fermer");
  x.onclick = e => {
    e.stopPropagation(); retirer();
    try { localStorage.setItem(CLE, Date.now()); } catch {}
  };
  carte.append(txt, x);
  document.body.append(carte);
}
function tourner() {
  if (Date.now() - fermeeLe() < PAUSE) return;
  const l = unes();
  if (!l.length) return retirer();
  const a = l[rang++ % l.length];
  if (!carte || a.id !== idAffiche) montrer(a);
}
document.querySelectorAll("#bnUne, #btnUneHeader").forEach(b => b.addEventListener("click", e => {
  e.preventDefault();
  const l = unes();
  retirer();
  if (l.length) window.mgOuvrirFiche(l[rang++ % l.length]);
  else montrer(null);
}));
setTimeout(tourner, 5000);
setInterval(tourner, 30000);
